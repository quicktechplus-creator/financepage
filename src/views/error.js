import { brand, html, icon } from '../html.js';

export function errorPage({ status = 500, title = 'Something went wrong', message = '', user = null }) {
  return html`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${status} · ${title}</title>
  <link rel="icon" href="/assets/favicon.svg" type="image/svg+xml">
  <link rel="stylesheet" href="/assets/styles.css">
</head>
<body class="error-body">
  <main class="error-shell">
    ${brand({ href: user ? '/dashboard' : '/' })}
    <div class="error-card">
      <span class="error-code">${status}</span>
      <h1>${title}</h1>
      <p>${message || 'The page could not be loaded.'}</p>
      <div class="error-actions">
        <a class="btn btn-primary" href="${user ? '/dashboard' : '/'}">${icon('arrowUpRight', 17)} ${user ? 'Back to dashboard' : 'Back to home'}</a>
        ${user ? html`<a class="btn btn-outline" href="/transactions">View transactions</a>` : html`<a class="btn btn-outline" href="/login">Sign in</a>`}
      </div>
    </div>
  </main>
</body>
</html>`;
}
