/** QMFH login routes and provider behavior through the real WebServer composition. */
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import { connect } from 'node:net'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Context } from '@deepseek-ai/cordis'
import * as Connection from '@deepseek-ai/dsh-client-connection'
import LocalCredentials from '@deepseek-ai/dsh-credentials-local'
import WebServer from '@deepseek-ai/dsh-host-webserver'
import { expect, it, onTestFinished, vi } from 'vitest'
import * as Qmfh from '../src/index.ts'

interface LoginCall {
  readonly username: string | null
  readonly password: string | null
  readonly industry: string | null
}

/** Loopback account service: alice succeeds, string-code returns a string success code, others refuse. */
function accountService(): { server: Server; calls: LoginCall[] } {
  const calls: LoginCall[] = []
  const server = createServer((request, response) => {
    const chunks: Buffer[] = []
    request.on('data', (chunk: Buffer) => { chunks.push(chunk) })
    request.on('end', () => {
      const params = new URLSearchParams(Buffer.concat(chunks).toString('utf8'))
      const username = params.get('username')
      calls.push({ username, password: params.get('password'), industry: params.get('industry') })
      const json = (body: unknown): void => {
        response.writeHead(200, { 'content-type': 'application/json' })
        response.end(JSON.stringify(body))
      }
      if (username === 'alice' && params.get('password') === 'secret') json({ code: 200, msg: 'ok', data: {} })
      else if (username === 'string-code') json({ code: '200', msg: 'ok', data: {} })
      else if (username === 'not-json') {
        response.writeHead(200, { 'content-type': 'text/plain' })
        response.end('ok')
      } else if (username === 'not-record') json('ok')
      else json({ code: 401, msg: '账号或密码错误' })
    })
  })
  return { server, calls }
}

async function listening(): Promise<{ server: Server; origin: string; calls: LoginCall[] }> {
  const fixture = accountService()
  await new Promise<void>((resolve, reject) => {
    fixture.server.once('error', reject)
    fixture.server.listen(0, '127.0.0.1', () => { resolve() })
  })
  const address = fixture.server.address()
  if (address === null || typeof address === 'string') throw new Error('account service did not bind a TCP port')
  onTestFinished(async () => {
    const closed = new Promise<void>((resolve) => { fixture.server.once('close', () => { resolve() }) })
    fixture.server.closeAllConnections()
    fixture.server.close()
    await closed
  })
  return { ...fixture, origin: `http://127.0.0.1:${String(address.port)}` }
}

/** Real Credentials, WebServer, Connection, and QMFH plugins on one loopback origin. */
async function composed(accountOrigin: string, overrides: Partial<Qmfh.Config> = {}) {
  const root = await mkdtemp(join(tmpdir(), 'dsh-qmfh-plugin-'))
  const ctx = new Context()
  onTestFinished(async () => {
    await ctx.fiber.dispose()
    await rm(root, { recursive: true, force: true })
  })
  const credentials = ctx.plugin(LocalCredentials, { path: join(root, '.credentials.yaml'), watch: false })
  const webServer = ctx.plugin(WebServer, {
    host: '127.0.0.1', port: 0, compression: 'none', compressionLevel: 1, compressionThresholdBytes: 1024,
  })
  const connection = ctx.plugin(Connection)
  const plugin = ctx.plugin(Qmfh, {
    baseUrl: accountOrigin,
    loginPath: '/login',
    industry: '',
    productName: '测试工作台',
    requestTimeoutMs: 1000,
    cookieMaxAgeDays: 30,
    ...overrides,
  })
  await credentials.await()
  await webServer.await()
  await connection.await()
  await plugin.await()
  const origin = `http://127.0.0.1:${String(ctx.webServer.port)}`
  return { ctx, plugin, origin }
}

function cookies(response: Response): string[] {
  return response.headers.getSetCookie()
}

async function login(origin: string, body: unknown, contentType: string | undefined = 'application/json'): Promise<Response> {
  return fetch(new URL('/auth/login', origin), {
    method: 'POST',
    headers: contentType === undefined ? {} : { 'content-type': contentType },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  })
}

function session(origin: string, cookie?: string): Promise<Response> {
  return fetch(new URL('/auth/session', origin), cookie === undefined ? {} : { headers: { cookie } })
}

function logout(origin: string, cookie?: string): Promise<Response> {
  return fetch(new URL('/auth/logout', origin), {
    method: 'POST',
    headers: cookie === undefined ? {} : { cookie },
  })
}

/** Write one raw HTTP/1.0 request so the server sees no Host header. */
function rawRequest(origin: string, body: string): Promise<string> {
  const target = new URL(origin)
  const payload = `POST /auth/login HTTP/1.0\r\nContent-Type: application/json\r\nContent-Length: ${String(Buffer.byteLength(body))}\r\n\r\n${body}`
  return new Promise((resolve, reject) => {
    const socket = connect(Number(target.port), target.hostname, () => { socket.write(payload) })
    let received = ''
    socket.setEncoding('utf8')
    socket.on('data', chunk => { received += chunk })
    socket.on('end', () => { resolve(received) })
    socket.on('error', reject)
  })
}

it('serves the login page, gates the index, and reports an unauthenticated session', async () => {
  const account = await listening()
  const { ctx, origin } = await composed(account.origin)

  const unauthenticated = await session(origin)
  expect(unauthenticated.status).toBe(401)
  expect(await unauthenticated.json()).toEqual({ authenticated: false })

  for (const path of ['/', '/index.html']) {
    const redirect = await fetch(new URL(path, origin), { redirect: 'manual' })
    expect(redirect.status).toBe(302)
    expect(redirect.headers.get('location')).toBe('/login')
  }
  expect((await fetch(new URL('/other', origin))).status).toBe(404)
  expect((await fetch(new URL('/?token=fake', origin), { redirect: 'manual' })).status).toBe(404)

  const page = await fetch(new URL('/login', origin))
  expect(page.status).toBe(200)
  expect(page.headers.get('content-type')).toBe('text/html; charset=utf-8')
  expect(page.headers.get('cache-control')).toBe('no-store')
  const html = await page.text()
  expect(html).toContain('测试工作台')
  expect(html).toContain("fetch('/auth/login'")

  expect((await fetch(new URL('/auth/login', origin))).status).toBe(405)
  expect((await fetch(new URL('/auth/logout', origin))).status).toBe(405)
  expect((await fetch(new URL('/auth/session', origin), { method: 'POST' })).status).toBe(405)

  const next = vi.fn(async () => {})
  await ctx.waterfall('webserver/request', {
    url: '/', method: 'GET', headers: { host: 'localhost' },
  } as IncomingMessage, { destroyed: true } as ServerResponse, next)
  expect(next).not.toHaveBeenCalled()
})

it('rejects malformed and oversized login bodies without calling the account service', async () => {
  const account = await listening()
  const { origin } = await composed(account.origin)

  expect((await login(origin, { username: 'alice', password: 'secret' }, undefined)).status).toBe(415)
  expect((await login(origin, '{not json')).status).toBe(400)
  expect((await login(origin, [])).status).toBe(400)
  expect((await login(origin, { username: '   ', password: 'secret' })).status).toBe(400)
  expect((await login(origin, { username: 'alice', password: '   ' })).status).toBe(400)
  const oversized = await login(origin, { username: 'alice', password: 'x'.repeat(17 * 1024) })
  expect(oversized.status).toBe(413)
  expect(account.calls).toHaveLength(0)
})

it('reports upstream refusals and failures as login errors', async () => {
  const account = await listening()
  const { origin } = await composed(account.origin)

  const refused = await login(origin, { username: 'alice', password: 'wrong' })
  expect(refused.status).toBe(401)
  expect(await refused.json()).toEqual({ error: '账号或密码错误' })
  expect(account.calls.at(-1)).toEqual({ username: 'alice', password: 'wrong', industry: '' })

  const unavailable = await login(origin, { username: 'not-json', password: 'secret' })
  expect(unavailable.status).toBe(502)

  const unreadable = await login(origin, { username: 'not-record', password: 'secret' })
  expect(unreadable.status).toBe(401)
  expect(await unreadable.json()).toEqual({ error: '用户名或密码错误' })
})

it('signs a cookie, authenticates the session, and clears it on logout', async () => {
  const account = await listening()
  const { ctx, origin } = await composed(account.origin)

  const signedIn = await login(origin, { username: 'alice', password: 'secret' })
  expect(signedIn.status).toBe(200)
  expect(await signedIn.json()).toEqual({ ok: true, user: { username: 'alice' } })
  expect(signedIn.headers.get('cache-control')).toBe('no-store')
  const cookie = cookies(signedIn)[0]?.split(';', 1)[0]
  if (cookie === undefined) throw new Error('login did not set a session cookie')

  const authenticated = await session(origin, cookie)
  expect(authenticated.status).toBe(200)
  expect(await authenticated.json()).toEqual({ authenticated: true, user: { username: 'alice' } })

  const facts = { headers: { host: new URL(origin).host, cookie } }
  const admission = ctx.connection.authentication.authenticate(facts)
  if ('rejection' in admission) throw new Error('QMFH cookie was refused')
  expect(ctx.connection.authentication.authenticate(facts)).toEqual(admission)
  expect((await fetch(new URL('/', origin), { headers: { cookie } })).status).toBe(404)

  const signedOut = await logout(origin, cookie)
  expect(signedOut.status).toBe(200)
  expect(await signedOut.json()).toEqual({ ok: true })
  const expired = cookies(signedOut)[0]
  expect(expired).toContain('Max-Age=0')
  expect(expired).toContain('Expires=Thu, 01 Jan 1970 00:00:00 GMT')
  expect(admission.peer.signal.aborted).toBe(true)

  expect((await session(origin, cookie)).status).toBe(401)
  expect(ctx.connection.authentication.authenticate(facts)).toEqual({ rejection: 401 })

  const anonymousLogout = await logout(origin)
  expect(anonymousLogout.status).toBe(200)
  expect(cookies(anonymousLogout)[0]).toContain('Max-Age=0')

  const stringCode = await login(origin, { username: 'string-code', password: 'secret' })
  expect(stringCode.status).toBe(200)
  expect(await stringCode.json()).toEqual({ ok: true, user: { username: 'string-code' } })
})

it('refuses to sign a cookie without a Host authority', async () => {
  const account = await listening()
  const { origin } = await composed(account.origin)

  const response = await rawRequest(origin, JSON.stringify({ username: 'alice', password: 'secret' }))
  expect(response.startsWith('HTTP/1.1 400')).toBe(true)
  expect(response).toContain('登录请求缺少有效的主机地址')
})

it('disposes live sessions when the plugin unloads', async () => {
  const account = await listening()
  const { ctx, plugin, origin } = await composed(account.origin)

  const signedIn = await login(origin, { username: 'alice', password: 'secret' })
  const cookie = cookies(signedIn)[0]?.split(';', 1)[0]
  if (cookie === undefined) throw new Error('login did not set a session cookie')
  const facts = { headers: { host: new URL(origin).host, cookie } }
  const admission = ctx.connection.authentication.authenticate(facts)
  if ('rejection' in admission) throw new Error('QMFH cookie was refused')

  await plugin.dispose()
  expect(admission.peer.signal.aborted).toBe(true)
  expect(ctx.connection.authentication.authenticate(facts)).toEqual({ rejection: 401 })
})
