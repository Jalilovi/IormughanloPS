import { accountEnabled, accountState, emailUsesCode, googleEnabled, sendEmailCode, signInGoogle, signOut, verifyEmailCode } from '../services/accountService.js';
import { read, studyKeys } from '../services/storageService.js';
import { t } from '../i18n/i18n.js';
import { esc } from './dom.js';

export function renderAccount(lang) {
  const label = (key, vars) => esc(t(`account.${key}`, lang, vars));
  const { user, state } = accountState();
  const current = `<p role="status">${label(state)}</p>`;
  const history = user ? studyKeys('quiz-history:').map((key) => read(key))
    .filter((row) => row && ['track', 'quiz', 'title', 'at'].every((key) => typeof row[key] === 'string')
      && Number.isFinite(Date.parse(row.at)) && Number.isFinite(row.score) && Number.isFinite(row.total))
    .sort((a, b) => b.at.localeCompare(a.at)) : [];
  const panel = user ? `<div class="card">
    <p>${esc(user.email)}</p>${current}
    <button type="button" class="btn btn-quiet" data-sign-out>${label('signOut')}</button>
  </div><section class="practice-block"><h2>${label('history')}</h2>
    ${history.length ? `<ul class="practice-list">${history.map((row) => `<li class="card">
      <a href="#/practice/${encodeURIComponent(row.track)}/${row.quiz.startsWith('teacher-') ? 'teacher-quiz' : 'quiz'}/${encodeURIComponent(row.quiz)}">${esc(row.title)}</a>
      <p class="meta">${esc(new Intl.DateTimeFormat(lang, {dateStyle: 'medium'}).format(new Date(row.at)))} ·
        ${label('result', {score: row.score, total: row.total})}</p></li>`).join('')}</ul>` : `<p>${label('empty')}</p>`}
  </section>` : !accountEnabled || state === 'unavailable' || state === 'loading' ? `<div class="card"><p>${label(accountEnabled ? state : 'setup')}</p></div>`
    : `<div class="card account-panel">
    ${googleEnabled ? `<button type="button" class="btn" data-google>${label('google')}</button>` : ''}
    <form class="account-form" data-email-form>
      <label class="field"><span>${label('email')}</span><input name="email" type="email" autocomplete="email" required></label>
      <button class="btn${googleEnabled ? ' btn-quiet' : ''}" type="submit">${label(emailUsesCode ? 'send' : 'sendLink')}</button>
    </form>
    ${emailUsesCode ? `<form class="account-form" data-code-form hidden>
      <label class="field"><span>${label('code')}</span><input name="code" type="text" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6,10}" required></label>
      <button class="btn" type="submit">${label('verify')}</button>
    </form>` : ''}
  </div>`;
  const callbackError = !user && new URLSearchParams(location.search).has('error_code');
  return `<div class="container page account-page"><h1>${label('title')}</h1><p>${label('intro')}</p>
    ${panel}<p role="status" data-account-notice>${callbackError ? label('invalidLink') : ''}</p><p class="account-guest"><a href="#/practice">${label('continue')}</a></p></div>`;
}

export function mountAccount(root, lang) {
  const notice = root.querySelector('[data-account-notice]');
  const emailForm = root.querySelector('[data-email-form]');
  const codeForm = root.querySelector('[data-code-form]');
  let sentEmail;
  function run(action) {
    return async (event) => {
      event.preventDefault();
      const button = event.submitter ?? event.currentTarget;
      button.disabled = true;
      notice.textContent = '';
      try { await action(); } catch (error) {
        const code = error?.code;
        const key = code === 'over_email_send_rate_limit' ? 'emailRateLimit' : code === 'email_address_not_authorized'
          ? 'emailNotReady' : code === 'otp_expired' ? 'invalidLink' : 'error';
        notice.textContent = t(`account.${key}`, lang);
      }
      finally { button.disabled = false; }
    };
  }
  root.querySelector('[data-google]')?.addEventListener('click', run(signInGoogle));
  root.querySelector('[data-sign-out]')?.addEventListener('click', run(signOut));
  emailForm?.addEventListener('submit', run(async () => {
    const email = emailForm.elements.email.value.trim();
    await sendEmailCode(email);
    sentEmail = email;
    notice.textContent = t(emailUsesCode ? 'account.sent' : 'account.linkSent', lang);
    if (codeForm) {
      codeForm.hidden = false;
      codeForm.elements.code.focus();
    }
  }));
  codeForm?.addEventListener('submit', run(() => verifyEmailCode(sentEmail, codeForm.elements.code.value.trim())));
}
