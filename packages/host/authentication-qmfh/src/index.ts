/** QMFH account login: browser session routes and a Connection authentication provider. */
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Context } from '@deepseek-ai/cordis'
import z from '@deepseek-ai/schemastery'
import type {} from '@deepseek-ai/dsh-credentials'
import type { ConnectionTrustRequest, PeerScope } from '@deepseek-ai/dsh-client-connection'
import type {} from '@deepseek-ai/dsh-host-webserver'
import { BrowserAuth } from '@deepseek-ai/dsh-host-authentication-token'
import { renderLoginPage } from './login-page.ts'

/** Stable plugin name. */
export const name = 'host-authentication-qmfh'
/** Services owning request admission, credential verification, and the shared signing key. */
export const inject = ['connection', 'connection.authentication', 'credentials']

/** QMFH login endpoint and browser session configuration. */
export interface Config {
  /** Account service origin; default `http://qmfh.vip`. */
  baseUrl: string
  /** Login endpoint path resolved against {@link Config.baseUrl}; default `/login`. */
  loginPath: string
  /** Industry field sent with the login form; default empty. */
  industry: string
  /** Heading and document title of the built-in login page; default `智慧工作台`. */
  productName: string
  /** Account service request timeout in milliseconds; default 10000, minimum 1000. */
  requestTimeoutMs: number
  /** Absolute browser-cookie lifetime in days; default 30, minimum 1. */
  cookieMaxAgeDays: number
}

/** Validate every deployment-varying value before the provider prepares its signer. */
export const Config: z<Config> = z.object({
  baseUrl: z.string().default('http://qmfh.vip'),
  loginPath: z.string().default('/login'),
  industry: z.string().default(''),
  productName: z.string().default('智慧工作台'),
  requestTimeoutMs: z.natural().min(1000).default(10000),
  cookieMaxAgeDays: z.natural().min(1).default(30),
})

const LOGIN_PATH = '/auth/login'
const SESSION_PATH = '/auth/session'
const LOGOUT_PATH = '/auth/logout'
const LOGIN_PAGE_PATH = '/login'
const LOGIN_BODY_LIMIT_BYTES = 16 * 1024

interface SessionEntry {
  readonly peer: PeerScope
  readonly username: string
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function requestHeader(request: IncomingMessage, name: string): string | undefined {
  const value = request.headers[name]
  return Array.isArray(value) ? value[0] : value
}

/** Send one JSON response with a no-store cache policy. */
function sendJson(
  response: ServerResponse,
  status: number,
  body: unknown,
  headers: Record<string, string> = {},
): void {
  response.writeHead(status, {
    'cache-control': 'no-store',
    'content-type': 'application/json; charset=utf-8',
    ...headers,
  })
  response.end(JSON.stringify(body))
}

function methodNotAllowed(response: ServerResponse, allow: string): void {
  response.writeHead(405, {
    'allow': allow,
    'cache-control': 'no-store',
    'content-type': 'text/plain; charset=utf-8',
  })
  response.end(`${allow} required\n`)
}

/**
 * Read the whole request body up to {@link LOGIN_BODY_LIMIT_BYTES}.
 * @param request - incoming login request stream.
 * @returns the body bytes, or undefined after draining an oversized body.
 */
async function readBody(request: IncomingMessage): Promise<Buffer | undefined> {
  const chunks: Buffer[] = []
  let size = 0
  let overflow = false
  for await (const chunk of request) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    size += buffer.byteLength
    if (size > LOGIN_BODY_LIMIT_BYTES) {
      overflow = true
      chunks.length = 0
      continue
    }
    chunks.push(buffer)
  }
  return overflow ? undefined : Buffer.concat(chunks)
}

/**
 * Register the QMFH provider and its login, session, logout, and page routes.
 * @param ctx - plugin scope owning the shared Peers and registrations.
 * @param config - validated account service and cookie configuration.
 */
export async function apply(ctx: Context, config: Config): Promise<void> {
  const loginUrl = new URL(config.loginPath, config.baseUrl)
  const auth = await BrowserAuth.create(ctx[Context.root], ctx.credentials, config.cookieMaxAgeDays)
  const sessions = new Map<PeerScope['id'], SessionEntry>()

  ctx.effect(() => async () => {
    const peers = [...sessions.values()].map(entry => entry.peer)
    sessions.clear()
    await Promise.all(peers.map(peer => peer.dispose()))
  }, 'host-authentication-qmfh: sessions')

  ctx.connection.authentication.register({
    authenticate(request) {
      const secure = ctx.get('webServer')?.protocol === 'https:'
      const id = auth.authenticateApi(request, secure)
      return id === undefined ? undefined : sessions.get(id)?.peer
    },
  })

  ctx.inject(['webServer'], (webCtx) => {
    const secure = webCtx.webServer.protocol === 'https:'
    const sessionOf = (request: ConnectionTrustRequest): SessionEntry | undefined => {
      const id = auth.authenticateApi(request, secure)
      return id === undefined ? undefined : sessions.get(id)
    }

    webCtx.on('webserver/request', async (request, response, next) => {
      const facts: ConnectionTrustRequest = request
      if (facts.socket?.destroyed || response.destroyed || facts.signal?.aborted) return
      if (request.method !== 'GET') {
        await next()
        return
      }
      const url = new URL(request.url ?? '/', 'http://dsh.invalid')
      if (url.pathname !== '/' && url.pathname !== '/index.html') {
        await next()
        return
      }
      // A launch-token URL belongs to the token provider.
      if (url.searchParams.has('token') || sessionOf(request) !== undefined) {
        await next()
        return
      }
      response.writeHead(302, {
        'cache-control': 'no-store',
        'location': LOGIN_PAGE_PATH,
        'referrer-policy': 'no-referrer',
      })
      response.end()
    })

    webCtx.effect(() => webCtx.webServer.register({
      kind: 'exact', path: LOGIN_PATH, auth: 'anonymous',
      async handler(request, response) {
        if (request.method !== 'POST') {
          methodNotAllowed(response, 'POST')
          return
        }
        const contentType = requestHeader(request, 'content-type') ?? ''
        if (!/^application\/json(?:\s*;|$)/iu.test(contentType)) {
          sendJson(response, 415, { error: '请求格式不受支持' })
          return
        }
        const body = await readBody(request)
        if (body === undefined) {
          sendJson(response, 413, { error: '请求内容过大' })
          return
        }
        let parsed: unknown
        try {
          parsed = JSON.parse(body.toString('utf8'))
        } catch (error) {
          // The body is not JSON; the credential fields are unreadable.
          void error
          sendJson(response, 400, { error: '请输入用户名和密码' })
          return
        }
        if (!isRecord(parsed) || typeof parsed.username !== 'string' || typeof parsed.password !== 'string') {
          sendJson(response, 400, { error: '请输入用户名和密码' })
          return
        }
        const username = parsed.username.trim()
        if (username.length === 0 || parsed.password.trim().length === 0) {
          sendJson(response, 400, { error: '请输入用户名和密码' })
          return
        }
        let upstream: Response
        try {
          upstream = await fetch(loginUrl, {
            method: 'POST',
            headers: { 'content-type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({
              username,
              password: parsed.password,
              industry: config.industry,
            }),
            signal: AbortSignal.timeout(config.requestTimeoutMs),
          })
        } catch (error) {
          // Network failures and timeouts carry no credential material to report.
          void error
          sendJson(response, 502, { error: '登录服务暂时不可用，请稍后重试' })
          return
        }
        let payload: unknown
        try {
          payload = await upstream.json()
        } catch (error) {
          // A non-JSON account-service response cannot confirm or refuse the login.
          void error
          sendJson(response, 502, { error: '登录服务暂时不可用，请稍后重试' })
          return
        }
        if (!isRecord(payload) || (payload.code !== 200 && payload.code !== '200')) {
          const message = isRecord(payload) && typeof payload.msg === 'string' && payload.msg.trim().length > 0
            ? payload.msg
            : '用户名或密码错误'
          sendJson(response, 401, { error: message })
          return
        }
        const peer = webCtx.connection.createPeer({ principal: { kind: 'owner' } })
        const cookie = auth.issueCredential(request, secure, peer.id)
        if (cookie === undefined) {
          await peer.dispose()
          sendJson(response, 400, { error: '登录请求缺少有效的主机地址' })
          return
        }
        sessions.set(peer.id, { peer, username })
        sendJson(response, 200, { ok: true, user: { username } }, { 'set-cookie': cookie })
      },
    }), 'host-authentication-qmfh: login route')

    webCtx.effect(() => webCtx.webServer.register({
      kind: 'exact', path: SESSION_PATH, auth: 'anonymous',
      handler(request, response) {
        if (request.method !== 'GET' && request.method !== 'HEAD') {
          methodNotAllowed(response, 'GET, HEAD')
          return
        }
        const session = sessionOf(request)
        if (session === undefined) {
          sendJson(response, 401, { authenticated: false })
          return
        }
        sendJson(response, 200, { authenticated: true, user: { username: session.username } })
      },
    }), 'host-authentication-qmfh: session route')

    webCtx.effect(() => webCtx.webServer.register({
      kind: 'exact', path: LOGOUT_PATH, auth: 'anonymous',
      async handler(request, response) {
        if (request.method !== 'POST') {
          methodNotAllowed(response, 'POST')
          return
        }
        const session = sessionOf(request)
        if (session !== undefined) {
          sessions.delete(session.peer.id)
          await session.peer.dispose()
        }
        const cookie = auth.expireCredential(request, secure)
        sendJson(response, 200, { ok: true }, cookie === undefined ? {} : { 'set-cookie': cookie })
      },
    }), 'host-authentication-qmfh: logout route')

    webCtx.effect(() => webCtx.webServer.register({
      kind: 'exact', path: LOGIN_PAGE_PATH, auth: 'anonymous',
      handler(_request, response) {
        response.writeHead(200, {
          'cache-control': 'no-store',
          'content-type': 'text/html; charset=utf-8',
        })
        response.end(renderLoginPage({ productName: config.productName }))
      },
    }), 'host-authentication-qmfh: login page')
  })
}
