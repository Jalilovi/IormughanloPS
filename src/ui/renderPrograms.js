import { t, pick } from '../i18n/i18n.js';
import { getPrograms, getUniversities, getSubjects } from '../services/dataService.js';
import { filterPrograms } from '../logic/searchFilter.js';
import { esc } from './dom.js';

const PAGE_SIZE = 30;
let ctx = null; // data of the page currently shown

export async function renderPrograms(lang) {
  const [programs, universities, subjects] = await Promise.all([getPrograms(), getUniversities(), getSubjects()]);
  if (programs.length === 0) {
    return `<p class="notice notice--error" role="alert">${esc(t('error.load', lang))}</p>`;
  }
  ctx = {
    programs,
    uniById: new Map(universities.map((u) => [u.id, u])),
    subjById: new Map(subjects.map((s) => [s.id, s])),
  };
  const options = subjects
    .map((s) => `<option value="${esc(s.id)}">${esc(pick(s.title, lang))}</option>`)
    .join('');
  return `
    <h1>${esc(t('programs.title', lang))}</h1>
    <p>${esc(t('programs.lead', lang))}</p>
    <p class="notice">${esc(t('programs.notice', lang))}</p>
    <div class="toolbar">
      <label class="field"><span>${esc(t('programs.search', lang))}</span>
        <input id="program-search" type="search" autocomplete="off"></label>
      <label class="field"><span>${esc(t('programs.subject', lang))}</span>
        <select id="program-subject"><option value="">${esc(t('programs.all', lang))}</option>${options}</select></label>
    </div>
    <p id="program-count" class="meta" aria-live="polite"></p>
    <ul id="program-list" class="card-grid card-grid--2"></ul>
    <p><button id="program-more" class="btn btn-quiet" type="button">${esc(t('programs.more', lang))}</button></p>`;
}

function examItem(e, lang) {
  const subject = ctx.subjById.get(e.subjectId);
  const min = e.minPercent != null ? `, ${t('program.min', lang)} >${e.minPercent}%` : '';
  return `<li><span>${esc(pick(subject?.title, lang) || e.subjectId)}</span>
    <span class="exam-meta">${esc(t('program.coef', lang))} ${e.coef}${esc(min)}</span></li>`;
}

function programCard(p, lang) {
  const fixed = p.exams.filter((e) => e.group === 'fixed');
  const oneOf = p.exams.filter((e) => e.group === 'oneOf');
  const uni = ctx.uniById.get(p.universityId);
  const badges = [
    p.teachingLang ? t(`taught.${p.teachingLang}`, lang) : '',
    p.places != null ? `${t('program.places', lang)}: ${p.places}` : '',
  ].filter(Boolean).map((b) => `<span class="badge badge--soon">${esc(b)}</span>`).join('');

  let exams = '';
  if (fixed.length) exams += `<ul class="exam-list">${fixed.map((e) => examItem(e, lang)).join('')}</ul>`;
  if (oneOf.length) {
    exams += `<p class="card-label">${esc(t('program.oneof', lang))}</p>
      <ul class="exam-list">${oneOf.map((e) => examItem(e, lang)).join('')}</ul>`;
  }
  if (p.exams.length === 0) exams = `<p class="card-label">${esc(t('program.check', lang))}</p>`;
  const creative = p.creativeTour ? `<p class="card-label">${esc(t('program.creative', lang))}</p>` : '';

  return `<li class="card">
    <h2>${esc(pick(p.name, lang))}</h2>
    <p class="card-label">${esc(pick(uni?.name, lang))}</p>
    <div class="badges">${badges}</div>${exams}${creative}</li>`;
}

// Called by app.js after the HTML above is on the page.
export function mountPrograms(container, lang) {
  if (!ctx) return;
  const search = container.querySelector('#program-search');
  const select = container.querySelector('#program-subject');
  const list = container.querySelector('#program-list');
  const count = container.querySelector('#program-count');
  const more = container.querySelector('#program-more');
  let limit = PAGE_SIZE;

  function update() {
    const found = filterPrograms(ctx.programs, ctx.uniById, { query: search.value, subjectId: select.value });
    const shown = found.slice(0, limit);
    list.innerHTML = shown.length
      ? shown.map((p) => programCard(p, lang)).join('')
      : `<li><p class="notice">${esc(t('programs.empty', lang))}</p></li>`;
    count.textContent = t('programs.count', lang, { shown: shown.length, total: found.length });
    more.hidden = shown.length >= found.length;
  }

  search.addEventListener('input', () => { limit = PAGE_SIZE; update(); });
  select.addEventListener('change', () => { limit = PAGE_SIZE; update(); });
  more.addEventListener('click', () => { limit += PAGE_SIZE; update(); });
  update();
}
