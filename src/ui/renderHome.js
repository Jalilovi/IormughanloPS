import { t } from '../i18n/i18n.js';
import { cardIcon } from './icons.js';
import { esc } from './dom.js';

function card(href, icon, titleKey, textKey, lang) {
  const inner = `${cardIcon(icon)}<h2>${esc(t(titleKey, lang))}</h2><p>${esc(t(textKey, lang))}</p>`;
  return `<li><a class="card" href="${href}">${inner}</a></li>`;
}

// Views return an HTML string; app.js decides when to put it on the page.
export function renderHome(lang) {
  return `
    <section class="hero">
      <div class="container">
        <h1>${esc(t('home.title', lang))}</h1>
        <p>${esc(t('home.lead', lang))}</p>
        <a class="btn" href="#/practice">${esc(t('home.prepare', lang))}</a>
      </div>
    </section>
    <div class="container hero-cards">
      <ul class="card-grid card-grid--3">
        ${card('#/programs', 'programs', 'home.card.programs.title', 'home.card.programs.text', lang)}
        ${card('#/subjects', 'subjects', 'home.card.subjects.title', 'home.card.subjects.text', lang)}
        ${card('#/practice', 'practice', 'home.card.practice.title', 'home.card.practice.text', lang)}
        ${card('#/practice/naec/teachers', 'practice', 'practice.teachers', 'practice.catalogTeachers', lang)}
      </ul>
    </div>`;
}
