import { pick, t } from '../i18n/i18n.js';
import { esc } from './dom.js';

export const tx = (key, lang, vars) => esc(t(`practice.${key}`, lang, vars));
export const pathFor = (...parts) => `#/practice${parts.map((part) => `/${encodeURIComponent(part)}`).join('')}`;
export const labelFor = (record, lang) => pick(record?.labels, lang) || record?.id || '';
export const subjectName = (data, id, lang) => labelFor(data.subjects.get(id), lang) || id;

export function languageName(code, lang) {
  if (!code) return '';
  const key = `practice.languages.${code}`;
  const name = t(key, lang);
  if (name !== key) return name;
  try {
    return new Intl.DisplayNames([lang], { type: 'language' }).of(code);
  } catch {
    return code;
  }
}

export function safeExternalUrl(url) {
  if (!url) return null;
  let target;
  try {
    target = new URL(url);
  } catch {
    return null;
  }
  return ['https:', 'http:'].includes(target.protocol) ? target : null;
}

export function externalLink(url, label, page) {
  const target = safeExternalUrl(url);
  if (!target) return '';
  if (Number.isInteger(page) && page > 0) target.hash = `page=${page}`;
  return `<a href="${esc(target.href)}" target="_blank" rel="noopener noreferrer">${esc(label)}</a>`;
}

export function assetLink(asset, key, lang, page) {
  return externalLink(asset?.url, t(`practice.${key}`, lang), page);
}

export function detail(label, value) {
  if (value == null || value === '') return '';
  return `<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`;
}

export function actions(links) {
  const visible = links.filter(Boolean);
  return visible.length ? `<ul class="practice-actions">${visible.map((link) => `<li>${link}</li>`).join('')}</ul>` : '';
}

export function questionContent(question, data, requestedLanguage, uiLanguage) {
  const variants = data.translations[question.id];
  const translated = variants?.[requestedLanguage];
  const support = variants?.[uiLanguage];
  return {
    ...question,
    originalLanguage: question.language,
    language: translated?.prompt ? requestedLanguage : question.language,
    prompt: translated?.prompt ?? question.prompt,
    options: translated?.options ? question.options.map((o, i) => ({ ...o, text: translated.options[i] })) : question.options,
    explanation: (question.subject_id === 'foreign-languages' ? support?.explanation : translated?.explanation) ?? question.explanation,
    explanationLanguage: question.subject_id === 'foreign-languages' && support?.explanation
      ? uiLanguage : translated?.explanation ? requestedLanguage : question.language,
    supportHint: question.subject_id === 'foreign-languages' && Boolean(support?.explanation),
  };
}

export function optionField(key, choices, lang, label = key) {
  return `<label class="field"><span>${tx(label, lang)}</span><select data-filter="${esc(key)}">
    <option value="">${esc(t('filter.all', lang))}</option>${choices.map(([id, value]) =>
      `<option value="${esc(id)}">${esc(value)}</option>`).join('')}
    </select></label>`;
}

const PAGE_SIZE = 30;

export function filteredList({ controls, items, matches, render, lang, initial = {} }) {
  return {
    html: `<div class="practice-filters">${controls}</div><p class="meta" id="practice-count" role="status"></p>
      <ul class="practice-list" id="practice-items"></ul>
      <button type="button" class="btn btn-quiet" id="practice-more" hidden>${esc(t('programs.more', lang))}</button>`,
    mount(root) {
      const filters = [...root.querySelectorAll('[data-filter]')];
      const list = root.querySelector('#practice-items');
      const count = root.querySelector('#practice-count');
      const more = root.querySelector('#practice-more');
      let selected = [];
      let shown = 0;
      let options;
      function appendPage() {
        list.insertAdjacentHTML('beforeend', selected.slice(shown, shown + PAGE_SIZE).map((row) => render(row, options)).join(''));
        shown = Math.min(shown + PAGE_SIZE, selected.length);
        count.textContent = selected.length ? t('practice.results', lang, { shown, total: selected.length }) : t('practice.noResults', lang);
        more.hidden = shown >= selected.length;
      }
      function search() {
        options = Object.fromEntries(filters.map((field) => [field.dataset.filter, field.value]));
        const active = Object.entries(options).filter(([, value]) => value);
        filters.forEach((field) => {
          const key = field.dataset.filter;
          const peers = active.filter(([name]) => name !== key);
          const candidates = peers.length ? items.filter((row) => matches(row, Object.fromEntries(peers))) : items;
          for (const option of field.options) {
            option.disabled = Boolean(peers.length && option.value && option.value !== field.value
              && !candidates.some((row) => matches(row, { [key]: option.value })));
          }
        });
        selected = items.filter((row) => matches(row, options));
        shown = 0;
        list.replaceChildren();
        appendPage();
      }
      filters.forEach((field) => {
        if (Array.from(field.options).some((option) => option.value === initial[field.dataset.filter])) {
          field.value = initial[field.dataset.filter];
        }
        field.addEventListener('input', search);
      });
      more.addEventListener('click', () => {
        const firstNew = shown;
        appendPage();
        const next = list.children[firstNew];
        if (next) {
          next.tabIndex = -1;
          next.focus();
        }
      });
      search();
    },
  };
}
