---
description: "Gate the Web UI behind an external QMFH account login and retain access through an authority-bound Cookie."
kind: "package-reference"
---

# @deepseek-ai/dsh-host-authentication-qmfh

English | [中文](README.zh.md)

## Summary

Replace the launch-token gate with an external QMFH account login. The plugin accepts a JSON sign-in request, validates it against the configured account service, creates an owner Peer in Connection, and signs the shared browser-session Cookie for that Peer. An Authentication Provider resolves the Cookie back to its Peer, and a self-contained HTML page serves the sign-in form.

## Table of Contents

- [Use this package](#use-this-package)
- [Understand the implementation](#understand-the-implementation)
- [Further Exploration](#further-exploration)
- [Model Experience](#model-experience)
- [Known Limitations and Deferred Work](#known-limitations-and-deferred-work)
- [Dev Note](#dev-note)

-----

<a id="use-this-package"></a>
## Use this package

Mount this function plugin beside Credentials, Connection, and WebServer. It injects `connection`, `connection.authentication`, and `credentials`; HTTP routes appear only when `webServer` exists, while the Authentication Provider also works without a Web listener. The package's runtime entry exports `name`, `inject`, `Config`, and `apply`. The shipped Web profile keeps the `authentication-qmfh` row disabled because it requires an external account service; enable that row or mount the plugin from a deployment profile.

| Field | Default | Meaning |
|---|---|---|
| `baseUrl` | `http://qmfh.vip` | Account service origin |
| `loginPath` | `/login` | Login endpoint resolved against `baseUrl` |
| `industry` | `''` | Industry value sent with every login form |
| `productName` | `智慧工作台` | Document title and heading on the built-in login page |
| `requestTimeoutMs` | `10000` | Account service request timeout; minimum `1000` |
| `cookieMaxAgeDays` | `30` | Absolute browser Cookie lifetime; minimum `1` |

`POST /auth/login` accepts `application/json` with `username` and `password` strings, rejects blank values and bodies over 16 KiB, and forwards `application/x-www-form-urlencoded` fields to the account service. A `code` of `200` or `'200'` creates the Peer and returns `{ ok: true, user: { username } }` with a `Set-Cookie`; another `code` returns `401` with the service's `msg` as `error`; network failures, timeouts, and non-JSON responses return `502`. Passwords are never logged or echoed.

`GET /auth/session` reports `{ authenticated, user }`. `POST /auth/logout` disposes the Peer and expires the Cookie, and remains successful when the Cookie is already invalid. `GET /login` serves the form. `GET /` and `GET /index.html` without a valid session redirect to `/login`; a `token` query on those paths continues to the launch-token provider so an existing startup URL keeps working.

Browser Cookies keep the existing `dsh-auth-` name derived from the request authority, the existing `client-connection/browser-session` signing record, and the listener-controlled `Secure` attribute. The plugin does not change the launch-token Cookie format or the token provider's routes.

-----

<a id="understand-the-implementation"></a>
## Understand the implementation

<details>
<summary>Implementation internals — click to expand</summary>

Activation prepares a [BrowserAuth](../authentication-token/src/browser-auth.ts) signer from the token package, registers one Authentication Provider through `ctx.connection.authentication`, and owns a `Map` from Peer id to Peer and username. A verified Cookie resolves to the mapped Peer; an unknown id is refused. A root `ctx.effect` disposes every live Peer and clears the map when the plugin unloads, and logout removes one entry before disposing its Peer.

The Web integration lives in `ctx.inject(['webServer'])`: each exact route registers through `webCtx.effect`, and the request listener runs before route admission. It intercepts only `GET` requests for `/` and `/index.html`, delegates `token` queries, and redirects other unauthenticated page loads to the login page. Login calls the account service only after the request body is validated, so activation never blocks on the network.

The [login page](src/login-page.ts) is one HTML document with inline CSS and script, no external resources, and Chinese copy. It checks `/auth/session` on load, submits JSON to `/auth/login`, and reports the server's `error` message.

</details>

-----

<a id="further-exploration"></a>
## Further Exploration

- [Connection](../../client/connection/README.md) — Peer creation and Authentication Provider registration.
- [WebServer](../webserver/README.md) — exact routes and the request waterfall.
- [Launch-token authentication](../authentication-token/README.md) — the shared Cookie format, signing secret, and launch-token routes.
- [Credentials](../../credentials/credentials/README.md) — the persistent signing-key record.

<a id="model-experience"></a>
## Model Experience

None, as the plugin authenticates HTTP callers and contributes no model input.

#### KV Cache effect

None; authentication does not modify model requests.

## Known Limitations and Deferred Work

<a id="known-limitations-and-deferred-work"></a>

- Stage 1 creates an owner Peer for every successful login. Sessions are not isolated per user, and all authenticated users share the same product permissions.
- Sessions live in memory. Restarting the Host invalidates every signed-in browser even though its Cookie remains signed; the next `/auth/session` call returns 401.
- The plugin depends on the external account service. Outages surface as 502 responses rather than a local fallback.
- `industry` is a single deployment-wide value, currently empty by default, not per-user input.
- Only `/` and `/index.html` redirect unauthenticated page loads. Other protected paths rely on the route owner's admission behavior.
- Plain HTTP transports bearer Cookies without encryption; the listener's TLS determines the `Secure` attribute.
- Login requests carry no CSRF token or rate limiting. The only body content the plugin accepts is a username and password, and it never stores or logs them.

<a id="dev-note"></a>
### Dev Note

<details>
<summary>Working context for maintainers — click to expand</summary>

None.

</details>
