import { t } from '../i18n/i18n.js';
import { esc } from './dom.js';

const controller = 'Iormughanlo Public School';
const email = 'iormughanlops@gmail.com';

export function renderPrivacy(lang) {
  const text = (key, vars) => esc(t(`privacy.${key}`, lang, vars));
  return `<article class="container page">
    <h1>${esc(t('nav.privacy', lang))}</h1>
    <p>${text('responsible', { controller })}</p>
    <section class="practice-block"><h2>${text('accountTitle')}</h2><p>${text('accountBody')}</p></section>
    <section class="practice-block"><h2>${text('guestTitle')}</h2><p>${text('guestBody')}</p></section>
    <section class="practice-block"><h2>${text('servicesTitle')}</h2><p>${text('servicesBody')}</p></section>
    <section class="practice-block"><h2>${text('retentionTitle')}</h2><p>${text('retentionBody')}</p></section>
    <section class="practice-block"><h2>${text('requestsTitle')}</h2>
      <p>${text('requestsBody')}</p><p><a href="mailto:${email}">${email}</a></p>
    </section>
  </article>`;
}
