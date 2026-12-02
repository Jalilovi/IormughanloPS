import { pick, t } from '../i18n/i18n.js';
import { esc } from './dom.js';

export const tx = (key, lang, vars) => esc(t(`practice.${key}`, lang, vars));
export const pathFor = (...parts) => `#/practice${parts.map((part) => `/${encodeURIComponent(part)}`).join('')}`;
export const labelFor = (record, lang) => pick(record?.labels, lang) || record?.id || '';
export const subjectName = (data, id, lang) => labelFor(data.subjects.get(id), lang) || id;

export function languageName(code, lang) {
  if (!code) return '';
  try {
    return new Intl.DisplayNames([lang], { type: 'language' }).of(code);
  } catch {
    return code;
  }
}

export function externalLink(url, label, page) {
  if (!url) return '';
  let target;
  try {
    target = new URL(url);
  } catch {
    return '';
  }
  if (!['https:', 'http:'].includes(target.protocol)) return '';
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

export function optionField(key, choices, lang) {
  return `<label class="field"><span>${tx(key, lang)}</span><select data-filter="${esc(key)}">
    <option value="">${esc(t('filter.all', lang))}</option>${choices.map(([id, value]) =>
      `<option value="${esc(id)}">${esc(value)}</option>`).join('')}
    </select></label>`;
}

const PAGE_SIZE = 30;

export function filteredList({ controls, items, matches, render, lang }) {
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
      function appendPage() {
        list.insertAdjacentHTML('beforeend', selected.slice(shown, shown + PAGE_SIZE).map(render).join(''));
        shown = Math.min(shown + PAGE_SIZE, selected.length);
        count.textContent = selected.length ? t('programs.count', lang, { shown, total: selected.length }) : t('practice.noResults', lang);
        more.hidden = shown >= selected.length;
      }
      function search() {
        const options = Object.fromEntries(filters.map((field) => [field.dataset.filter, field.value]));
        selected = items.filter((row) => matches(row, options));
        shown = 0;
        list.replaceChildren();
        appendPage();
      }
      filters.forEach((field) => field.addEventListener('input', search));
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
