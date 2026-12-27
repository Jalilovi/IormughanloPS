import { t, pick } from '../i18n/i18n.js';
import { getPrograms, getUniversities, getSubjects, getCategories, getProgramNames } from '../services/dataService.js';
import { buildIndex, searchPrograms } from '../logic/searchFilter.js';
import { esc } from './dom.js';
import { actions, externalLink, languageName } from './practiceDom.js';
import { SEZAC_UNIVERSITIES } from '../logic/sezacRoutes.js';
import { savedButton } from './savedItems.js';

const PAGE_SIZE = 24;
// Georgian and foreign language are required almost everywhere.
const SKIP_FILTER = new Set(['georgian', 'foreign_language']);
let ctx = null;

function filterField(id, label, all, choices) {
  const options = choices.map(([value, name]) => `<option value="${esc(value)}">${esc(name)}</option>`).join('');
  return `<label class="field" for="${id}"><span>${esc(label)}</span>
    <select id="${id}"><option value="">${esc(all)}</option>${options}</select></label>`;
}

const badge = (value) => `<span class="badge catalog-badge">${esc(value)}</span>`;
const cityName = (city, lang) => t(`city.${city}`, lang);
const HANDBOOK = 'https://edu.aris.ge/news/wp-content/uploads/2026/04/%E1%83%AA%E1%83%9C%E1%83%9D%E1%83%91%E1%83%90%E1%83%A0%E1%83%98_2026_8.pdf';

function catalogTabs(lang, universityPage) {
  return `<nav class="practice-nav" aria-label="${esc(t('catalog.universities', lang))}">
    <a href="#/programs/archive"${universityPage ? '' : ' aria-current="page"'}>${esc(t('nav.programs', lang))}</a>
    <a href="#/programs/archive/universities"${universityPage ? ' aria-current="page"' : ''}>${esc(t('catalog.universities', lang))}</a>
  </nav>`;
}

function universityCatalog(universities, programs, lang) {
  const cards = universities.flatMap((u) => {
    const entries = programs.filter((p) => p.universityId === u.id);
    if (!entries.length) return [];
    const cities = (u.cities ?? []).map((city) => cityName(city, lang));
    const langs = [...new Set(entries.map((p) => p.teachingLang).filter(Boolean))].map((code) => languageName(code, lang));
    const levels = [...new Set(entries.map((p) => p.degree).filter(Boolean))].map((level) => t(`degree.${level}`, lang));
    const website = u.website ? externalLink(/^https?:\/\//i.test(u.website) ? u.website : `https://${u.website}`, t('catalog.website', lang)) : '';
    return [`<li class="card university">
      <div class="catalog-card-heading"><h2 lang="ka">${esc(u.name.ka)}</h2>${savedButton(`#/programs/${encodeURIComponent(u.id)}`, pick(u.name, lang), lang, true)}</div>
      <p class="university-counts meta">${esc(t('catalog.programCount', lang, { n: entries.length }))}</p>
      <div class="badges">${[...cities, ...langs, ...levels].map(badge).join('')}</div>
      ${actions([`<a href="#/programs/archive/${encodeURIComponent(u.id)}">${esc(t('catalog.openPrograms', lang))}</a>`,
        website, externalLink(HANDBOOK, t('catalog.handbook', lang), u.handbookPage)])}
    </li>`];
  });
  return `<div class="container page">${catalogTabs(lang, true)}<h1>${esc(t('catalog.universities', lang))}</h1><p class="notice">${esc(t('boundary.archiveNotice', lang))} <a href="${SEZAC_UNIVERSITIES}">${esc(t('boundary.universities', lang))}</a></p>
    <ul class="card-grid card-grid--2">${cards.join('')}</ul></div>`;
}

export async function renderPrograms(lang, [universityId, programId] = []) {
  const [programs, universities, subjects, categories, names] = await Promise.all([
    getPrograms(), getUniversities(), getSubjects(), getCategories(), getProgramNames(),
  ]);
  if (!programs.length) {
    return `<div class="container page"><p class="notice notice--error" role="alert">${esc(t('error.load', lang))}</p></div>`;
  }
  if (universityId === 'universities') return universityCatalog(universities, programs, lang);
  const chosen = universities.find((u) => u.id === universityId);
  const visiblePrograms = programs.filter((p) => (!chosen || p.universityId === chosen.id) && (!programId || p.id === programId));
  ctx = {
    uniById: new Map(universities.map((u) => [u.id, u])),
    subjById: new Map(subjects.map((s) => [s.id, s])),
    catById: new Map(categories.map((c) => [c.id, c])),
    namesById: new Map(names.map((n) => [n.id, n.title])),
  };
  ctx.index = buildIndex(visiblePrograms, ctx);

  const usedCats = new Set(visiblePrograms.flatMap((p) => p.categoryIds));
  const catOptions = categories.filter((c) => usedCats.has(c.id))
    .map((c) => [c.id, pick(c.label, lang)]);
  const usedSubj = new Set(visiblePrograms.flatMap((p) => p.exams.map((e) => e.subjectId)));
  const subjOptions = subjects.filter((s) => usedSubj.has(s.id) && !SKIP_FILTER.has(s.id))
    .map((s) => [s.id, pick(s.title, lang)]);
  const all = t('filter.all', lang);

  return `<div class="container page">
    ${catalogTabs(lang, false)}
    <h1${chosen ? ' lang="ka"' : ''}>${esc(chosen?.name.ka ?? t('programs.title', lang))}</h1>
    <p class="notice">${esc(t('boundary.archiveNotice', lang))} <a href="${SEZAC_UNIVERSITIES}">${esc(t('boundary.universities', lang))}</a></p><p>${esc(t('programs.lead', lang))}</p>
    <p class="notice">${esc(t('programs.notice', lang))}</p>
    <div class="program-toolbar">
      <label class="field"><span>${esc(t('programs.search', lang))}</span>
        <input id="program-search" type="search" autocomplete="off" spellcheck="false"></label>
      <button id="filter-toggle" class="btn btn-quiet filter-toggle" type="button"
        aria-expanded="false" aria-controls="program-filters">${esc(t('filter.toggle', lang))}</button>
      <div id="program-filters" class="filter-fields">
        ${filterField('program-category', t('filter.fields', lang), all, catOptions)}
        ${filterField('program-subject', t('filter.exams', lang), all, subjOptions)}
      </div>
    </div>
    <div id="active-filters" class="active-filters" hidden></div>
    <p id="program-count" class="meta" role="status"></p>
    <ul id="program-list" class="card-grid card-grid--2 card-grid--programs no-anim"></ul>
    <p class="program-pagination"><button id="program-more" class="btn btn-quiet" type="button">${esc(t('programs.more', lang))}</button></p>
  </div>`;
}

function titleOf(p, lang) {
  if (lang === 'ka') return p.name.ka;
  return p.title?.[lang] || (p.core === p.name.ka ? ctx.namesById.get(p.core)?.[lang] : '') || p.name.ka;
}

function examName(exam, lang) {
  return pick(ctx.subjById.get(exam.subjectId)?.title, lang) || exam.subjectId;
}

function examSummary(exams, key, separator, lang) {
  if (!exams.length) return '';
  const names = exams.map((e) => examName(e, lang)).join(separator);
  return `<div><dt>${esc(t(key, lang))}</dt><dd>${esc(names)}</dd></div>`;
}

function examDetails(exams, lang) {
  if (!exams.length) return '';
  const lines = exams.map((e) => {
    const fields = [
      e.coef != null && [t('program.coef', lang), esc(e.coef)],
      e.minPercent != null && [t('program.min', lang), `&gt;${esc(e.minPercent)}%`],
      e.priority != null && [t('program.priority', lang), esc(e.priority)],
      e.places != null && [t('program.examPlaces', lang), esc(e.places)],
      e.variant && [t('program.variant', lang), `<span lang="ka">${esc(e.variant)}</span>`],
    ].filter(Boolean);
    if (!fields.length) return '';
    const values = fields.map(([label, value]) => `<div><dt>${esc(label)}</dt><dd>${value}</dd></div>`).join('');
    return `<li><strong>${esc(examName(e, lang))}</strong><dl class="exam-values">${values}</dl></li>`;
  }).join('');
  return lines ? `<ul class="exam-details">${lines}</ul>` : '';
}

function programCard(p, lang) {
  const fixed = p.exams.filter((e) => e.group === 'fixed');
  const oneOf = p.exams.filter((e) => e.group === 'oneOf');
  const title = titleOf(p, lang);
  const officialAsTitle = title === p.name.ka;
  const university = ctx.uniById.get(p.universityId);
  const uni = pick(university?.name, lang);
  const fee = p.fee?.type === 'paid' && p.fee.amount != null ? t('fee.paid', lang, { n: p.fee.amount })
    : ['state', 'church'].includes(p.fee?.type) ? t(`fee.${p.fee.type}`, lang) : '';
  const badges = [
    p.teachingLang ? languageName(p.teachingLang, lang) : '',
    p.city ? cityName(p.city, lang) : '',
    !p.city && university?.cities?.length === 1 ? t('catalog.institutionLocation', lang, { city: cityName(university.cities[0], lang) }) : '',
    p.degree ? t(`degree.${p.degree}`, lang) : '',
    fee,
    p.places != null ? `${t('program.places', lang)}: ${p.places}` : '',
  ].filter(Boolean).map(badge).join('');
  const location = !p.city && university?.cities?.length > 1
    ? `<p class="meta">${esc(t('catalog.institutionLocation', lang, { city: university.cities.map((city) => cityName(city, lang)).join(' / ') }))}</p>` : '';
  const exams = fixed.length || oneOf.length ? `<dl class="exam-summary">
    ${examSummary(fixed, 'program.required', ', ', lang)}
    ${examSummary(oneOf, 'program.oneOf', ` ${t('program.or', lang)} `, lang)}
  </dl>` : `<p class="card-label">${esc(t('program.check', lang))}</p>`;

  return `<li class="card program">
    <div class="catalog-card-heading"><h2${officialAsTitle ? ' lang="ka"' : ''}>${esc(title)}</h2>${savedButton(`#/programs/${encodeURIComponent(p.universityId)}/${encodeURIComponent(p.id)}`, title, lang, true)}</div>
    ${uni ? `<p class="card-label" lang="ka">${esc(uni)}</p>` : ''}
    ${badges ? `<div class="badges">${badges}</div>` : ''}
    ${location}
    ${p.teachingLanguageNeedsReview ? `<p class="card-label">${esc(t('program.languageCheck', lang))}</p>` : ''}
    ${exams}
    <details class="more">
      <summary>${esc(t('program.details', lang))}</summary>
      <dl class="facts">
        ${officialAsTitle ? '' : `<div><dt>${esc(t('program.official', lang))}</dt><dd lang="ka">${esc(p.name.ka)}</dd></div>`}
        ${p.code ? `<div><dt>${esc(t('program.code', lang))}</dt><dd>${esc(p.code)}</dd></div>` : ''}
        ${p.qualificationKa ? `<div><dt>${esc(t('catalog.qualification', lang))}</dt><dd lang="ka">${esc(p.qualificationKa)}</dd></div>` : ''}
      </dl>
      ${examDetails(p.exams, lang)}
      ${actions([externalLink(HANDBOOK, t('catalog.handbook', lang), p.handbookPage)])}
    </details>
  </li>`;
}

export function mountPrograms(container, lang) {
  const query = container.querySelector('#program-search');
  if (!query) return;
  const category = container.querySelector('#program-category');
  const subject = container.querySelector('#program-subject');
  const filters = [category, subject];
  const toggle = container.querySelector('#filter-toggle');
  const active = container.querySelector('#active-filters');
  const list = container.querySelector('#program-list');
  const count = container.querySelector('#program-count');
  const more = container.querySelector('#program-more');
  let matches = [];
  let shown = 0;

  function showNextPage() {
    const next = matches.slice(shown, shown + PAGE_SIZE);
    list.insertAdjacentHTML('beforeend', next.map((p) => programCard(p, lang)).join(''));
    shown += next.length;
    count.textContent = t('programs.count', lang, { shown, total: matches.length });
    more.hidden = shown >= matches.length;
  }

  function update() {
    matches = searchPrograms(ctx.index, { query: query.value, categoryId: category.value, subjectId: subject.value });
    shown = 0;
    list.innerHTML = matches.length ? '' : `<li><p class="notice">${esc(t('programs.empty', lang))}</p></li>`;
    showNextPage();

    active.replaceChildren();
    filters.filter((select) => select.value).forEach((select) => {
      const label = select.selectedOptions[0].textContent;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'chip';
      button.setAttribute('aria-label', t('filter.remove', lang, { label }));
      button.textContent = `${label} ×`;
      button.addEventListener('click', () => {
        select.value = '';
        update();
        const destination = active.firstElementChild || (select.getClientRects().length ? select : toggle);
        destination.focus();
      });
      active.append(button);
    });
    active.hidden = !active.childElementCount;
  }

  toggle.addEventListener('click', () => {
    toggle.setAttribute('aria-expanded', String(toggle.getAttribute('aria-expanded') === 'false'));
  });
  filters.forEach((select) => select.addEventListener('change', update));
  query.addEventListener('input', update);
  more.addEventListener('click', () => {
    const firstNew = shown;
    showNextPage();
    list.children[firstNew]?.querySelector('summary').focus();
  });
  update();
}
