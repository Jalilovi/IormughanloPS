import { MENU_LANGS, t } from '../i18n/i18n.js';
import { getContentVersions, isContentAdmin, saveContentVersion } from '../services/accountService.js';
import { editableContent, fetchContent, loadContent } from '../services/contentService.js';
import { esc } from './dom.js';
import { labelFor } from './practiceDom.js';

const requiredArrays = {
  programs: ['items'], universities: ['items'], 'program-names': ['items'], subjects: ['items'], topics: ['items'],
  sources: ['items'], curriculum: ['topics', 'subjects', 'sources'], archive: ['exams', 'assets'],
  bank: ['original_practice', 'official_exam_references'], quizzes: ['quizzes', 'official_pdf_practice'],
  resources: ['resources', 'statistics'], 'teacher-catalog': ['exams', 'indexes'],
};
const arrays = new Set(['teacher-statistics', 'az-resources', 'verified-keys']);
const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

function validate(key, document) {
  if (arrays.has(key)) return Array.isArray(document) && document.every(isObject);
  if (!isObject(document)) return false;
  if (key.startsWith('locale-')) return Object.values(document).every((value) => typeof value === 'string');
  return (requiredArrays[key] ?? []).every((field) => Array.isArray(document[field]) && document[field].every(isObject));
}

export async function renderAdmin(lang) {
  const label = (key, vars) => t(`admin.${key}`, lang, vars);
  const text = (key, vars) => esc(label(key, vars));
  const wrap = (body) => `<div class="container page admin-page"><h1>${text('title')}</h1>${body}</div>`;
  if (!await isContentAdmin()) {
    return wrap(`<p class="notice">${text('denied')}</p><a href="#/account">${esc(t('nav.account', lang))}</a>`);
  }
  const html = wrap(`<section class="card">
    <label class="field"><span>${text('dataset')}</span><select data-admin-dataset>${Object.keys(editableContent).map((key) =>
      `<option value="${key}">${text(key.startsWith('locale-') ? 'translations' : key)}${key.startsWith('locale-') ? ' · ' + key.slice(-2).toUpperCase() : ''}</option>`).join('')}</select></label>
    <p class="meta" data-admin-state></p>
    <label class="field"><span>${text('document')}</span><textarea rows="18" spellcheck="false" data-admin-source disabled></textarea></label>
    <div class="tile-actions"><button class="btn btn-quiet" type="button" data-admin-save="draft">${text('save')}</button>
      <button class="btn" type="button" data-admin-save="published">${text('publish')}</button></div>
    <p role="status" data-admin-status></p></section>
    <details class="card practice-detail"><summary>${text('audit')}</summary><div data-admin-audit></div></details>`);
  return {
    html,
    mount(root) {
      const dataset = root.querySelector('[data-admin-dataset]');
      const source = root.querySelector('[data-admin-source]');
      const state = root.querySelector('[data-admin-state]');
      const status = root.querySelector('[data-admin-status]');
      const buttons = [...root.querySelectorAll('[data-admin-save]')];
      let request = 0;
      let live = true;
      let baseline;
      function setBusy(busy) {
        source.disabled = busy;
        buttons.forEach((button) => { button.disabled = busy; });
      }
      async function load() {
        const id = ++request;
        const key = dataset.value;
        setBusy(true);
        source.value = '';
        state.textContent = '';
        status.textContent = label('loading');
        try {
          const versions = await getContentVersions(key);
          const document = versions.draft?.document ?? versions.published?.document ?? await fetchContent(editableContent[key]);
          if (!live || request !== id) return;
          state.textContent = [versions.draft && label('draft'), label(versions.published ? 'published' : 'bundled')].filter(Boolean).join(' · ');
          source.value = JSON.stringify(document, null, 2);
          baseline = source.value;
          status.textContent = '';
          setBusy(false);
        } catch { if (live && request === id) status.textContent = label('failed'); }
      }
      let previousKey = dataset.value;
      dataset.addEventListener('change', () => {
        if (!source.disabled && baseline !== source.value && !confirm(label('discard'))) {
          dataset.value = previousKey;
          return;
        }
        previousKey = dataset.value;
        load();
      });
      for (const button of buttons) button.addEventListener('click', async () => {
        let document;
        try { document = JSON.parse(source.value); } catch { status.textContent = label('invalid'); return; }
        const key = dataset.value;
        if (!validate(key, document)) { status.textContent = label('invalid'); return; }
        const version = button.dataset.adminSave;
        if (version === 'published' && !confirm(label('confirm'))) return;
        setBusy(true);
        dataset.disabled = true;
        try {
          if (version === 'published') await saveContentVersion(key, 'draft', document);
          await saveContentVersion(key, version, document);
          if (live) { await load(); status.textContent = label('saved'); }
        } catch {
          if (live) { status.textContent = label('failed'); setBusy(false); }
        } finally { if (live) dataset.disabled = false; }
      });
      const audit = root.querySelector('[data-admin-audit]');
      audit.parentElement.addEventListener('toggle', async () => {
        if (!audit.parentElement.open || audit.innerHTML) return;
        audit.innerHTML = `<p>${text('loading')}</p>`;
        try {
          const [quizzes, bank, translations, ...locales] = await Promise.all(
            ['quizzes', 'bank', 'question-translations', ...MENU_LANGS.map((language) => `locale-${language}`)]
              .map((key) => loadContent(editableContent[key])),
          );
          if (!live) return;
          const keys = new Set(locales.flatMap((locale) => Object.keys(locale)));
          const questionById = new Map(bank.original_practice.map((question) => [question.id, question]));
          audit.innerHTML = `<ul>${MENU_LANGS.map((language, index) =>
            `<li>${language.toUpperCase()} · ${text('missing', { n: [...keys].filter((key) => !locales[index][key]).length })}</li>`).join('')}</ul>
            <ul>${quizzes.quizzes.map((quiz) => `<li>${esc(labelFor(quiz, lang))} · ${new Set(quiz.question_ids.filter((id) => questionById.has(id))).size}
              · KA ${text('missingQuestions', { n: quiz.question_ids.filter((id) => questionById.get(id)?.language !== 'ka' && !translations[id]?.ka?.prompt).length })}</li>`).join('')}</ul>`;
        } catch { if (live) audit.innerHTML = ''; }
      });
      load();
      return () => { live = false; };
    },
  };
}
