import { t, pick } from '../i18n/i18n.js';
import { getPrograms, getUniversities, getSubjects, getCategories, getProgramNames } from '../services/dataService.js';
import { buildIndex, searchPrograms } from '../logic/searchFilter.js';
import { subjectBadge } from './icons.js';
import { esc } from './dom.js';

const PAGE_SIZE = 24;
// Georgian language and the foreign language are required almost everywhere, so they are not filters.
const SKIP_FILTER = new Set(['georgian', 'foreign_language']);
let ctx = null; // data of the page currently shown

export async function renderPrograms(lang) {
  const [programs, universities, subjects, categories, names] = await Promise.all([
    getPrograms(), getUniversities(), getSubjects(), getCategories(), getProgramNames(),
  ]);
  if (programs.length === 0) {
    return `<div class="container page"><p class="notice notice--error" role="alert">${esc(t('error.load', lang))}</p></div>`;
  }
  ctx = {
    programs,
    uniById: new Map(universities.map((u) => [u.id, u])),
    subjById: new Map(subjects.map((s) => [s.id, s])),
    catById: new Map(categories.map((c) => [c.id, c])),
    namesById: new Map(names.map((n) => [n.id, n.title])),
  };
  ctx.index = buildIndex(programs, ctx);

  const usedCats = new Set(programs.flatMap((p) => p.categoryIds));
  const catChips = categories.filter((c) => usedCats.has(c.id))
    .map((c) => `<button type="button" class="chip" data-cat="${esc(c.id)}" aria-pressed="false">${esc(pick(c.label, lang))}</button>`).join('');
  const usedSubj = new Set(programs.flatMap((p) => p.exams.map((e) => e.subjectId)));
  const subjChips = subjects.filter((s) => usedSubj.has(s.id) && !SKIP_FILTER.has(s.id))
    .map((s) => `<button type="button" class="chip" data-subj="${esc(s.id)}" aria-pressed="false">${subjectBadge(s.id)}${esc(pick(s.title, lang))}</button>`).join('');

  return `<div class="container page">
    <h1>${esc(t('programs.title', lang))}</h1>
    <p>${esc(t('programs.lead', lang))}</p>
    <p class="notice">${esc(t('programs.notice', lang))}</p>
    <div class="toolbar">
      <label class="field"><span>${esc(t('programs.search', lang))}</span>
        <input id="program-search" type="search" autocomplete="off" spellcheck="false"></label>
    </div>
    <p class="card-label">${esc(t('filter.fields', lang))}</p>
    <div class="chip-row" id="cat-row"><button type="button" class="chip" data-cat="" aria-pressed="true">${esc(t('filter.all', lang))}</button>${catChips}</div>
    <p class="card-label">${esc(t('filter.exams', lang))}</p>
    <div class="chip-row" id="subj-row"><button type="button" class="chip" data-subj="" aria-pressed="true">${esc(t('filter.all', lang))}</button>${subjChips}</div>
    <p id="program-count" class="meta" aria-live="polite"></p>
    <ul id="program-list" class="card-grid card-grid--2 card-grid--programs no-anim"></ul>
    <p><button id="program-more" class="btn btn-quiet" type="button">${esc(t('programs.more', lang))}</button></p>
  </div>`;
}

// Translated name if we have one, otherwise the official Georgian name (marked as untranslated).
function titleOf(p, lang) {
  if (lang === 'ka') return { text: p.name.ka, translated: true };
  const tr = p.title?.[lang] || ctx.namesById.get(p.core)?.[lang];
  return tr ? { text: tr, translated: true } : { text: p.name.ka, translated: false };
}

function examItem(e, maxCoef, lang) {
  const s = ctx.subjById.get(e.subjectId);
  const name = pick(s?.title, lang) || e.subjectId;
  const w = e.coef ? Math.round((100 * e.coef) / maxCoef) : 0;
  const tip = [e.coef != null ? `${t('program.coef', lang)} ${e.coef}` : '', e.minPercent != null ? `${t('program.min', lang)} >${e.minPercent}%` : ''].filter(Boolean).join(', ');
  return `<li class="exam" title="${esc(tip)}">${subjectBadge(e.subjectId)}
    <span class="exam-name">${esc(name)}${e.coef ? ` <span class="meta">×${e.coef}</span>` : ''}</span>
    ${e.coef ? `<span class="bar" style="--c:var(--s-${esc(e.subjectId)});--w:${w}%"><i></i></span>` : ''}</li>`;
}

function programCard(p, lang) {
  const maxCoef = Math.max(1, ...p.exams.map((e) => e.coef || 0));
  const fixed = p.exams.filter((e) => e.group === 'fixed');
  const oneOf = p.exams.filter((e) => e.group === 'oneOf');
  const uni = pick(ctx.uniById.get(p.universityId)?.name, lang);
  const fee = p.fee?.type === 'paid' ? t('fee.paid', lang, { n: p.fee.amount })
    : p.fee ? t(`fee.${p.fee.type}`, lang) : '';
  const badges = [p.teachingLang ? t(`taught.${p.teachingLang}`, lang) : '', p.places != null ? `${t('program.places', lang)}: ${p.places}` : '', fee]
    .filter(Boolean).map((b) => `<span class="badge badge--soon">${esc(b)}</span>`).join('');

  let exams = '';
  if (fixed.length) exams += `<ul class="exam-list">${fixed.map((e) => examItem(e, maxCoef, lang)).join('')}</ul>`;
  if (oneOf.length) exams += `<ul class="exam-list exam-group">${oneOf.map((e) => examItem(e, maxCoef, lang)).join(`<li class="or" aria-hidden="true">${esc(t('program.or', lang))}</li>`)}</ul>`;
  if (!p.exams.length) exams = `<p class="card-label">${esc(t('program.check', lang))}</p>`;

  const lines = p.exams.map((e) => {
    const nm = pick(ctx.subjById.get(e.subjectId)?.title, lang);
    const bits = [e.coef != null ? `${t('program.coef', lang)} ${e.coef}` : '', e.minPercent != null ? `${t('program.min', lang)} >${e.minPercent}%` : '', e.priority ? `${t('program.priority', lang)} ${e.priority}` : ''].filter(Boolean).join(', ');
    return `${esc(nm)}${bits ? `: ${esc(bits)}` : ''}`;
  }).join('<br>');

  const ti = titleOf(p, lang);
  const official = lang !== 'ka' && ti.translated ? `<p class="official">${esc(p.name.ka)}</p>`
    : !ti.translated ? `<p class="official">${esc(t('program.notranslation', lang))}</p>` : '';
  return `<li class="card program">
    <h2>${esc(ti.text)}</h2>${official}
    <p class="card-label">${esc(uni)}</p>
    <div class="badges">${badges}</div>${exams}
    <details class="more"><summary>${esc(t('program.details', lang))}</summary>
      <dl class="facts">
        <dt>${esc(t('program.official', lang))}</dt><dd>${esc(p.name.ka)}</dd>
        <dt>${esc(t('program.university', lang))}</dt><dd>${esc(uni)}</dd>
        <dt>${esc(t('program.code', lang))}</dt><dd>${esc(p.code)}</dd>
        <dt>${esc(t('programs.exams', lang))}</dt><dd>${lines}</dd>
      </dl></details></li>`;
}

// Called by app.js after the HTML above is on the page.
export function mountPrograms(container, lang) {
  if (!ctx) return;
  const q = container.querySelector('#program-search');
  const list = container.querySelector('#program-list');
  const count = container.querySelector('#program-count');
  const more = container.querySelector('#program-more');
  const state = { cat: '', subj: '', limit: PAGE_SIZE };

  function update() {
    const found = searchPrograms(ctx.index, { query: q.value, categoryId: state.cat, subjectId: state.subj });
    const shown = found.slice(0, state.limit);
    list.innerHTML = shown.length ? shown.map((p) => programCard(p, lang)).join('')
      : `<li><p class="notice">${esc(t('programs.empty', lang))}</p></li>`;
    count.textContent = t('programs.count', lang, { shown: shown.length, total: found.length });
    more.hidden = shown.length >= found.length;
  }
  function pick1(rowId, attr, key) {
    container.querySelector(rowId).addEventListener('click', (ev) => {
      const btn = ev.target.closest('button'); if (!btn) return;
      state[key] = btn.dataset[attr]; state.limit = PAGE_SIZE;
      container.querySelectorAll(`${rowId} button`).forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
      update();
    });
  }
  pick1('#cat-row', 'cat', 'cat');
  pick1('#subj-row', 'subj', 'subj');
  q.addEventListener('input', () => { state.limit = PAGE_SIZE; update(); });
  more.addEventListener('click', () => { state.limit += PAGE_SIZE; update(); });
  update();
}
