import { html, icon } from '../html.js';
import { authLayout, csrfInput } from './layout.js';

function passwordField({ id = 'password', name = 'password', label = 'Password', autocomplete = 'current-password', hint = '' }) {
  return html`<div class="field">
    <label for="${id}">${label}</label>
    <div class="input-wrap">
      <span class="input-icon">${icon('lock', 17)}</span>
      <input id="${id}" name="${name}" type="password" autocomplete="${autocomplete}" required minlength="8" placeholder="••••••••">
      <button class="password-toggle" type="button" data-password-toggle="${id}" aria-label="Show password">${icon('eye', 18)}</button>
    </div>
    ${hint ? html`<p class="field-hint">${hint}</p>` : ''}
  </div>`;
}

export function loginPage({ csrf, next = '/dashboard', email = '', error = null, demoMode = false }) {
  const content = html`<form method="post" action="/login" class="auth-form" novalidate>
    ${csrfInput(csrf)}
    <input type="hidden" name="next" value="${next}">
    <div class="field">
      <label for="email">Email address</label>
      <div class="input-wrap">
        <span class="input-icon">${icon('mail', 17)}</span>
        <input id="email" name="email" type="email" autocomplete="email" required value="${email}" placeholder="you@example.com" autofocus>
      </div>
    </div>
    ${passwordField({ label: 'Password', autocomplete: 'current-password' })}
    <div class="form-row form-row-between">
      <label class="checkbox-label"><input type="checkbox" name="remember" value="1" checked> <span>Keep me signed in</span></label>
      <span class="muted-small">30-day session</span>
    </div>
    <button class="btn btn-primary btn-block btn-large" type="submit">Sign in ${icon('arrowUpRight', 18)}</button>
  </form>
  <p class="auth-switch">New to Ledgerly? <a href="/register">Create an account</a></p>
  <p class="auth-legal">By signing in you agree to keep your own backups. This is self-hosted software.</p>`;
  return authLayout({ title: 'Welcome back', content, csrf, mode: 'login', demoMode, error });
}

export function registerPage({ csrf, name = '', email = '', error = null, demoMode = false }) {
  const content = html`<form method="post" action="/register" class="auth-form" novalidate>
    ${csrfInput(csrf)}
    <div class="field">
      <label for="name">Your name</label>
      <div class="input-wrap">
        <span class="input-icon">${icon('user', 17)}</span>
        <input id="name" name="name" type="text" autocomplete="name" required maxlength="80" value="${name}" placeholder="Alex Morgan" autofocus>
      </div>
    </div>
    <div class="field">
      <label for="email">Email address</label>
      <div class="input-wrap">
        <span class="input-icon">${icon('mail', 17)}</span>
        <input id="email" name="email" type="email" autocomplete="email" required value="${email}" placeholder="you@example.com">
      </div>
    </div>
    ${passwordField({
      label: 'Password',
      autocomplete: 'new-password',
      hint: 'At least 8 characters, with one letter and one number.',
    })}
    <div class="strength-meter" data-strength-meter aria-hidden="true"><span></span><span></span><span></span><span></span></div>
    <div class="field">
      <label for="confirm">Confirm password</label>
      <div class="input-wrap">
        <span class="input-icon">${icon('lock', 17)}</span>
        <input id="confirm" name="confirm" type="password" autocomplete="new-password" required minlength="8" placeholder="••••••••">
      </div>
    </div>
    <label class="checkbox-label"><input type="checkbox" name="terms" value="1" required> <span>I understand this is self-hosted software and I’m responsible for my own data.</span></label>
    <button class="btn btn-primary btn-block btn-large" type="submit">Create account ${icon('arrowUpRight', 18)}</button>
  </form>
  <p class="auth-switch">Already have an account? <a href="/login">Sign in</a></p>
  <p class="auth-legal">No marketing emails. No third-party trackers. No bank credentials.</p>`;
  return authLayout({ title: 'Create your account', content, csrf, mode: 'register', demoMode, error });
}
