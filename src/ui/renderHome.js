import { t } from '../i18n/i18n.js';
import { esc } from './dom.js';

function linkCard(href, titleKey, textKey, lang, primary) {
  return `
    <li>
      <a class="card${primary ? ' card--primary' : ''}" href="${href}">
        <h2>${esc(t(titleKey, lang))}</h2>
        <p>${esc(t(textKey, lang))}</p>
      </a>
    </li>`;
}

// Views return an HTML string; app.js decides when to put it on the page.
export function renderHome(lang) {
  return `
    <section class="hero">
      <h1>${esc(t('home.title', lang))}</h1>
      <p>${esc(t('home.lead', lang))}</p>
    </section>
    <ul class="card-grid card-grid--3">
      ${linkCard('#/programs', 'home.card.programs.title', 'home.card.programs.text', lang, true)}
      ${linkCard('#/subjects', 'home.card.subjects.title', 'home.card.subjects.text', lang, false)}
      <li>
        <div class="card card--soon">
          <h2>${esc(t('home.card.practice.title', lang))}</h2>
          <p>${esc(t('home.card.practice.text', lang))}</p>
          <span class="badge badge--soon">${esc(t('common.soon', lang))}</span>
        </div>
      </li>
    </ul>`;
}
