---
description: "使用外部 QMFH 账号登录为 Web UI 提供准入，并通过绑定 authority 的 Cookie 保持访问。"
kind: "package-reference"
---

# @deepseek-ai/dsh-host-authentication-qmfh

[English](README.md) | 中文

## 概述

用外部 QMFH 账号登录替代启动 Token 准入。插件接收 JSON 登录请求，通过配置的账号服务校验，随后在 Connection 中创建 owner Peer，并为该 Peer 签发共享的浏览器会话 Cookie。Authentication Provider 将 Cookie 解析回对应 Peer，同时由一份自包含的 HTML 页面提供登录表单。

## 目录

- [使用方式](#use-this-package)
- [实现说明](#understand-the-implementation)
- [延伸阅读](#further-exploration)
- [模型体验](#model-experience)
- [已知限制与后续工作](#known-limitations-and-deferred-work)
- [开发备注](#dev-note)

-----

<a id="use-this-package"></a>
## 使用方式

将此函数插件与 Credentials、Connection 和 WebServer 一同挂载。它注入 `connection`、`connection.authentication` 和 `credentials`；只有存在 `webServer` 时才注册 HTTP 路由，而 Authentication Provider 在没有 Web 监听器时也可使用。包运行入口导出 `name`、`inject`、`Config` 和 `apply`。由于需要外部账号服务，随仓库发布的 Web profile 将 `authentication-qmfh` 行保持禁用；部署 profile 需启用该行或直接挂载本插件。

| 字段 | 默认值 | 含义 |
|---|---|---|
| `baseUrl` | `http://qmfh.vip` | 账号服务 origin |
| `loginPath` | `/login` | 相对 `baseUrl` 解析的登录端点 |
| `industry` | `''` | 每次登录表单携带的行业值 |
| `productName` | `智慧工作台` | 内置登录页的文档标题与页头 |
| `requestTimeoutMs` | `10000` | 账号服务请求超时，最小 `1000` |
| `cookieMaxAgeDays` | `30` | 浏览器 Cookie 的绝对有效期，最小 `1` |

`POST /auth/login` 接收包含 `username` 与 `password` 字符串的 `application/json`，拒绝空白值和超过 16 KiB 的请求体，并以 `application/x-www-form-urlencoded` 字段转发到账号服务。`code` 为 `200` 或 `'200'` 时创建 Peer，返回 `{ ok: true, user: { username } }` 并写入 `Set-Cookie`；其他 `code` 返回 `401`，并把服务的 `msg` 作为 `error`；网络失败、超时和非 JSON 响应返回 `502`。密码不会被记录或回显。

`GET /auth/session` 返回 `{ authenticated, user }`。`POST /auth/logout` 释放 Peer 并让 Cookie 过期，Cookie 已失效时同样返回成功。`GET /login` 提供登录表单。未持有有效会话的 `GET /` 与 `GET /index.html` 会重定向到 `/login`；这两个路径上的 `token` query 继续交给启动 Token Provider，以保留已有的启动地址。

浏览器 Cookie 沿用由请求 authority 派生的 `dsh-auth-` 名称、既有的 `client-connection/browser-session` 签名记录，以及由监听器决定的 `Secure` 属性。插件不改变启动 Token 的 Cookie 格式，也不改变 Token Provider 的路由。

-----

<a id="understand-the-implementation"></a>
## 实现说明

<details>
<summary>实现内部细节 — 点击展开</summary>

激活时从 Token 包准备 [BrowserAuth](../authentication-token/src/browser-auth.ts) 签名器，通过 `ctx.connection.authentication` 注册一个 Authentication Provider，并维护 Peer id 到 Peer 与用户名的 `Map`。校验通过的 Cookie 解析为映射中的 Peer；未知 id 会被拒绝。根作用域的 `ctx.effect` 在插件卸载时释放所有存活 Peer 并清空 Map，登出则先删除单个条目再释放其 Peer。

Web 集成位于 `ctx.inject(['webServer'])`：每条 exact 路由都通过 `webCtx.effect` 注册，请求监听器在路由准入之前运行。它只拦截针对 `/` 与 `/index.html` 的 `GET` 请求，放行 `token` query，并把其他未认证页面请求重定向到登录页。登录只在请求体校验通过后才调用账号服务，因此激活过程从不等待网络。

[登录页](src/login-page.ts)是一份 HTML 文档，CSS 与脚本均内联，不引用外部资源，文案为中文。页面加载时检查 `/auth/session`，向 `/auth/login` 提交 JSON，并展示服务端返回的 `error` 消息。

</details>

-----

<a id="further-exploration"></a>
## 延伸阅读

- [Connection](../../client/connection/README.md) — Peer 创建与 Authentication Provider 注册。
- [WebServer](../webserver/README.md) — exact 路由与请求瀑布。
- [启动 Token 认证](../authentication-token/README.md) — 共享的 Cookie 格式、签名密钥与启动 Token 路由。
- [Credentials](../../credentials/credentials/README.md) — 持久化的签名密钥记录。

<a id="model-experience"></a>
## 模型体验

无，因为插件只认证 HTTP 调用方，不贡献任何模型输入。

#### KV Cache effect

无；认证不会修改模型请求。

## 已知限制与后续工作

<a id="known-limitations-and-deferred-work"></a>

- 阶段 1 为每次成功登录创建 owner Peer。会话不按用户隔离，所有已认证用户共享相同的产品权限。
- 会话保存在内存中。重启 Host 会使所有已登录浏览器失效，尽管其 Cookie 签名仍然有效；下一次 `/auth/session` 调用返回 401。
- 插件依赖外部账号服务。服务不可用时表现为 502，而不是本地回退。
- `industry` 是整个部署共用的单个值，当前默认为空，不来自用户输入。
- 只有 `/` 与 `/index.html` 会重定向未认证的页面加载。其他受保护路径依赖各自路由 owner 的准入行为。
- 明文 HTTP 会在无加密的情况下传输 bearer Cookie；监听器的 TLS 决定 `Secure` 属性。
- 登录请求没有 CSRF Token 或限流。插件接受的请求体只包含用户名和密码，且从不存储或记录它们。

<a id="dev-note"></a>
### 开发备注

<details>
<summary>维护者工作背景 — 点击展开</summary>

无。

</details>
