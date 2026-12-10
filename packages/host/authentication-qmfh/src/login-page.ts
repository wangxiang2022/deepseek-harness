/** Standalone sign-in page served by the QMFH authentication provider. */

/** Inputs the login page renders; the product name is the only deployment-owned text. */
export interface LoginPageOptions {
  /** Heading and document title shown to the user. */
  readonly productName: string
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

/**
 * Render the self-contained login page: inline styles and script, no external resources.
 * @param options - deployment text shown in the document title and heading.
 * @returns a complete HTML document with the QMFH sign-in form.
 */
export function renderLoginPage(options: LoginPageOptions): string {
  const productName = escapeHtml(options.productName)
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${productName}</title>
<style>
:root { color-scheme: light; }
* { box-sizing: border-box; }
body {
  margin: 0;
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  background: #f5f6f5;
  color: #1f2523;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
}
main {
  width: min(360px, calc(100vw - 32px));
  padding: 32px 28px;
  background: #ffffff;
  border: 1px solid #e1e5e2;
  border-radius: 12px;
  box-shadow: 0 12px 32px rgba(24, 39, 32, 0.08);
}
h1 { margin: 0 0 4px; font-size: 22px; font-weight: 600; }
.hint { margin: 0 0 24px; font-size: 13px; color: #68726c; }
label { display: block; margin: 16px 0 6px; font-size: 13px; color: #3d4641; }
input {
  width: 100%;
  height: 40px;
  padding: 0 12px;
  border: 1px solid #cdd4cf;
  border-radius: 8px;
  background: #ffffff;
  color: inherit;
  font-size: 14px;
}
input:focus { outline: 2px solid #1f8f4e; outline-offset: 1px; border-color: #1f8f4e; }
button {
  width: 100%;
  height: 42px;
  margin-top: 24px;
  border: 0;
  border-radius: 8px;
  background: #1f8f4e;
  color: #ffffff;
  font-size: 15px;
  font-weight: 600;
  cursor: pointer;
}
button:hover { background: #187a42; }
button:disabled { opacity: 0.65; cursor: progress; }
.error {
  margin: 16px 0 0;
  padding: 8px 10px;
  border: 1px solid #f0c2c2;
  border-radius: 8px;
  background: #fdf2f2;
  color: #a12a2a;
  font-size: 13px;
  line-height: 1.4;
}
</style>
</head>
<body>
<main>
  <h1>${productName}</h1>
  <p class="hint">使用 QMFH 账号登录</p>
  <form id="login-form" novalidate>
    <label for="username">用户名</label>
    <input id="username" name="username" autocomplete="username" spellcheck="false" required>
    <label for="password">密码</label>
    <input id="password" name="password" type="password" autocomplete="current-password" required>
    <p id="error" class="error" role="alert" hidden></p>
    <button id="submit" type="submit">登录</button>
  </form>
</main>
<script>
(function () {
  'use strict'
  var form = document.getElementById('login-form')
  var error = document.getElementById('error')
  var submit = document.getElementById('submit')

  function showError(message) {
    error.textContent = message
    error.hidden = false
  }

  fetch('/auth/session').then(function (response) {
    return response.ok ? response.json() : undefined
  }).then(function (session) {
    if (session && session.authenticated) location.replace('/')
  }).catch(function (reason) {
    // An unavailable session check leaves the form usable; sign-in still reports its own failures.
    console.debug('session check failed', reason)
  })

  form.addEventListener('submit', function (event) {
    event.preventDefault()
    error.hidden = true
    var username = document.getElementById('username').value.trim()
    var password = document.getElementById('password').value
    if (!username || !password) {
      showError('请输入用户名和密码')
      return
    }
    submit.disabled = true
    fetch('/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ username: username, password: password })
    }).then(function (response) {
      if (response.ok) {
        location.replace('/')
        return undefined
      }
      return response.json().then(function (body) {
        showError(typeof body.error === 'string' ? body.error : '登录失败，请检查用户名和密码')
      }).catch(function (reason) {
        // A non-JSON refusal still has a status; report the generic message.
        console.debug('login error body unavailable', reason)
        showError('登录失败，请检查用户名和密码')
      })
    }).catch(function () {
      showError('网络异常，请稍后重试')
    }).then(function () {
      submit.disabled = false
    })
  })
})()
</script>
</body>
</html>
`
}
