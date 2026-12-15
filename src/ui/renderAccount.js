import { canImportGuest,importGuest,accountEnabled, accountState, emailUsesCode, googleEnabled, isContentAdmin, sendEmailCode, signInGoogle, signOut, verifyEmailCode } from '../services/accountService.js';
import { read, studyKeys } from '../services/storageService.js';
import { t } from '../i18n/i18n.js';
import { esc } from './dom.js';
import { mountProfile, renderProfile } from './renderProfile.js';

const codeLength = 6;
const resendDelay = 60000;
let pendingCode;
let lastDelivery;

function signInPanel(label, notice, privacyNotice) {
  return `<div class="card account-panel">
    ${privacyNotice}
    <form class="account-form" data-email-form>
      <label class="field"><span>${label('email')}</span>
        <input name="email" type="email" autocomplete="email" autocapitalize="none" spellcheck="false" required>
      </label>
      ${emailUsesCode ? '' : `<p class="meta account-hint">${label('linkTeamOnly')}</p>`}
      <button class="btn" type="submit">${label(emailUsesCode ? 'send' : 'sendLink')}</button>
    </form>
    ${emailUsesCode ? `<form class="account-form" data-code-form hidden>
      <p class="meta account-hint" data-account-recipient></p>
      <label class="field"><span>${label('code')}</span>
        <input class="account-code" name="code" type="text" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{${codeLength}}" required>
      </label>
      <button class="btn" type="submit">${label('verify')}</button>
      <div class="account-form-actions">
        <button class="account-text-button" type="button" data-account-edit>${label('editEmail')}</button>
        <button class="account-text-button" type="button" data-account-resend>${label('resendCode')}</button>
      </div>
    </form>` : ''}
    ${notice}
    <div class="account-providers">
      <button type="button" class="account-google" data-google${googleEnabled ? '' : ' disabled aria-describedby="account-google-note"'}>
        <img src="/IormughanloPS/assets/google-g.png" width="20" height="20" alt="">${label('google')}
      </button>
      ${googleEnabled ? '' : `<p id="account-google-note" class="meta account-hint">${label('googlePending')}</p>`}
    </div>
  </div>`;
}

export async function renderAccount(lang) {
  const label = (key, vars) => esc(t(`account.${key}`, lang, vars));
  const privacyNotice = `<p class="meta"><span>${esc(t('privacy.signInNotice', lang))}</span> <a href="#/privacy" data-account-privacy>${esc(t('nav.privacy', lang))}</a></p>`;
  const { user, state } = accountState();
  const current = `<p role="status">${label(state)}</p>`;
  const callbackError = !user && new URLSearchParams(location.search).has('error_code');
  const notice = `<p class="account-notice" role="status" data-account-notice>${callbackError ? label('invalidLink') : ''}</p>`;
  if (user) pendingCode = undefined;
  const history = user ? studyKeys('quiz-history:').map((key) => read(key))
    .filter((row) => row && ['track', 'quiz', 'title', 'at'].every((key) => typeof row[key] === 'string')
      && Number.isFinite(Date.parse(row.at)) && Number.isFinite(row.score) && Number.isFinite(row.total))
    .sort((a, b) => b.at.localeCompare(a.at)) : [];
  const drafts = user ? studyKeys('practice:').map((key) => ({ parts: key.split(':'), row: read(key) }))
    .filter(({ parts, row }) => parts.length === 4 && parts[2] === 'quiz' && row?.order?.length &&
      !row.completed && (!row.deadline || row.deadline > Date.now()))
    .sort((a, b) => (b.row.updatedAt ?? '').localeCompare(a.row.updatedAt ?? '')) : [];
  const resume = drafts[0];
  const canManage = user && await isContentAdmin();
  const testHref = (track, quiz) => `#/practice/${encodeURIComponent(track)}/${quiz.startsWith('teacher-') ? 'teacher-quiz' : 'quiz'}/${encodeURIComponent(quiz)}`;
  const panel = user ? `${await renderProfile(user, lang, history)}<section class="practice-block" id="profile-history"><h2>${label('history')}</h2>
    ${resume ? `<p><a class="btn" href="${testHref(resume.parts[1], resume.parts[3])}">${label('resume')}${resume.row.title ? ' · ' + esc(resume.row.title) : ''}</a></p>` : ''}
    ${history.length ? `<ul class="practice-list">${history.map((row) => `<li class="card">
      <a href="${testHref(row.track, row.quiz)}">${esc(row.title)}</a>
      <p class="meta">${esc(t('exam.personal',lang))} · ${esc(new Intl.DateTimeFormat(lang, {dateStyle: 'medium'}).format(new Date(row.at)))} ·
        ${label('result', {score: row.score, total: row.total})}</p></li>`).join('')}</ul>` : `<p>${label('empty')}</p>`}
  </section><section class="card profile-session"><h2>${label('title')}</h2>
    ${user.identities?.some(({ provider }) => provider === 'google') || user.app_metadata?.provider === 'google' ? `<p class="meta">${esc(t('profile.googleLinked', lang))}</p>` : ''}
    ${current}${canImportGuest() ? `<button class="btn btn-quiet" type="button" data-import-guest>${esc(t('exam.import',lang))}</button>` : ''}<div class="tile-actions"><button type="button" class="btn btn-quiet" data-sign-out>${label('signOut')}</button>
    ${canManage ? `<a class="btn" href="#/admin">${esc(t('admin.title', lang))}</a>` : ''}</div>${notice}</section>` : !accountEnabled || state === 'unavailable' || state === 'loading' ? `<div class="card"><p>${label(accountEnabled ? state : 'setup')}</p></div>`
    : signInPanel(label, notice, privacyNotice);
  return `<div class="container page account-page${user ? ' profile-page' : ''}"><h1>${user ? esc(t('profile.title', lang)) : label('title')}</h1>${user ? '' : `<p>${label('intro')}</p>`}${panel}</div>`;
}

export function mountAccount(root, lang) {
  mountProfile(root, lang);
  const notice = root.querySelector('[data-account-notice]');
  root.querySelector('[data-import-guest]')?.addEventListener('click',e=>{
    if(importGuest()){e.currentTarget.hidden=true;notice.textContent=t('exam.merged',lang);}
  });
  const emailForm = root.querySelector('[data-email-form]');
  const codeForm = root.querySelector('[data-code-form]');
  const emailInput = emailForm?.elements.email;
  const codeInput = codeForm?.elements.code;
  const send = emailForm?.querySelector('[type="submit"]');
  const verify = codeForm?.querySelector('[type="submit"]');
  const edit = root.querySelector('[data-account-edit]');
  const resend = root.querySelector('[data-account-resend]');
  const google = root.querySelector('[data-google]');
  const signOutButton = root.querySelector('[data-sign-out]');
  const label = (key, vars) => t(`account.${key}`, lang, vars);
  let timer;
  let busy = false;
  let disposed = false;
  let lastAutoCode = '';

  function feedback(key, error = false) {
    notice.textContent = key ? label(key) : '';
    notice.classList.toggle('is-error', error);
  }

  function refresh() {
    if (disposed) return;
    clearTimeout(timer);
    const email = pendingCode?.email ?? emailInput?.value.trim();
    const seconds = lastDelivery?.email === email && email ? Math.max(0, Math.ceil((lastDelivery.retryAt - Date.now()) / 1000)) : 0;
    if (send) send.disabled = busy || seconds > 0;
    if (verify) verify.disabled = busy;
    if (edit) edit.disabled = busy;
    if (resend) {
      resend.disabled = busy || seconds > 0;
      resend.textContent = seconds ? label('resendWait', { seconds }) : label('resendCode');
    }
    if (google) google.disabled = busy || !googleEnabled;
    if (signOutButton) signOutButton.disabled = busy;
    if (seconds > 0) timer = setTimeout(refresh, 1000);
  }

  function showCode(focus) {
    if (!codeForm || !pendingCode) return;
    emailInput.value = pendingCode.email;
    emailForm.hidden = true;
    codeForm.hidden = false;
    codeForm.querySelector('[data-account-recipient]').textContent = label('sentTo', { email: pendingCode.email });
    codeInput.value = '';
    lastAutoCode = '';
    if (focus) codeInput.focus();
  }

  async function run(action, errorKey = 'error') {
    if (busy) return;
    busy = true;
    refresh();
    feedback('');
    try {
      await action();
    } catch (error) {
      const keys = {
        over_email_send_rate_limit: emailUsesCode ? 'emailRateLimit' : 'projectEmailLimit',
        over_request_rate_limit: 'emailRateLimit',
        email_address_not_authorized: emailUsesCode ? 'emailNotReady' : 'teamEmailOnly',
        otp_expired: 'invalidCode',
      };
      if (!disposed) feedback(keys[error?.code] ?? errorKey, true);
    } finally {
      busy = false;
      refresh();
    }
  }

  function deliver(email) {
    if (!email || (lastDelivery?.email === email && lastDelivery.retryAt > Date.now())) return;
    run(async () => {
      await sendEmailCode(email);
      lastDelivery = { email, retryAt: Date.now() + resendDelay };
      if (emailUsesCode) {
        pendingCode = { email, expiresAt: Date.now() + 3600000 };
        if (!disposed) showCode(true);
      } else if (!disposed) feedback('linkSent');
    });
  }

  function verifyCode() {
    if (!pendingCode || codeInput.value.length !== codeLength) return;
    run(async () => {
      await verifyEmailCode(pendingCode.email, codeInput.value);
      if (!disposed) feedback('loading');
    }, 'invalidCode');
  }

  google?.addEventListener('click', () => run(signInGoogle));
  signOutButton?.addEventListener('click', () => run(signOut));
  emailInput?.addEventListener('input', refresh);
  emailForm?.addEventListener('submit', (event) => {
    event.preventDefault();
    deliver(emailInput.value.trim());
  });
  codeForm?.addEventListener('submit', (event) => { event.preventDefault(); verifyCode(); });
  codeInput?.addEventListener('input', () => {
    codeInput.value = codeInput.value.replace(/[^0-9]/g, '').slice(0, codeLength);
    if (!busy && codeInput.value.length === codeLength && codeInput.value !== lastAutoCode) {
      lastAutoCode = codeInput.value;
      verifyCode();
    }
  });
  edit?.addEventListener('click', () => {
    pendingCode = undefined;
    codeForm.hidden = true;
    emailForm.hidden = false;
    feedback('');
    refresh();
    emailInput.focus();
  });
  resend?.addEventListener('click', () => deliver(pendingCode?.email));
  if (pendingCode?.expiresAt <= Date.now()) pendingCode = undefined;
  showCode(false);
  refresh();
  return () => { disposed = true; clearTimeout(timer); };
}
