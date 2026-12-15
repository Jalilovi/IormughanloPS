import { MENU_LANGS, pick, t } from '../i18n/i18n.js';
import { curriculumIdFor, isSubjectTopicStudied } from '../logic/topicProgress.js';
import { saveProfile } from '../services/accountService.js';
import { getProgramNames, getPrograms, getSubjects, getTopics, getUniversities } from '../services/dataService.js';
import { getPracticeData, practiceCatalog } from '../services/practiceData.js';
import { read } from '../services/storageService.js';
import { esc } from './dom.js';
import { languageName, pathFor } from './practiceDom.js';
import { savedButton, savedItems } from './savedItems.js';

const avatars = ['navy', 'teal', 'plum', 'orange'];
const grades = ['9', '10', '11', '12', 'graduate'];
const weekdays = [1, 2, 3, 4, 5, 6, 0];
const hrefForProgram = (program) => `#/programs/${encodeURIComponent(program.universityId)}/${encodeURIComponent(program.id)}`;
const asArray = (value) => Array.isArray(value) ? value : [];
const shortText = (value) => typeof value === 'string' ? value.trim().slice(0, 60) : '';
const fromList = (value, choices, fallback = '') => choices.includes(value) ? value : fallback;
const weekdayName = (day, lang) => t(`weekday.${day}`, lang);

function selectField(name, label, options, value, blank = '') {
  return `<label class="field"><span>${esc(label)}</span><select name="${name}">${blank ? `<option value="">${esc(blank)}</option>` : ''}${options.map(([id, title]) => `<option value="${esc(id)}"${id === value ? ' selected' : ''}>${esc(title)}</option>`).join('')}</select></label>`;
}

function checks(name, choices, checked) {
  return `<div class="profile-checks">${choices.map(([id, title]) => `<label><input type="checkbox" name="${name}" value="${esc(id)}"${checked.includes(id) ? ' checked' : ''}> ${esc(title)}</label>`).join('')}</div>`;
}

export async function renderProfile(user, lang, history) {
  const label = (key, vars) => t(`profile.${key}`, lang, vars);
  const text = (key, vars) => esc(label(key, vars));
  const track = practiceCatalog.find(({ id }) => id === 'naec');
  const [universities, programs, names, subjects, topics, curriculum] = await Promise.all([
    getUniversities(), getPrograms(), getProgramNames(), getSubjects(), getTopics(), getPracticeData(track, ['curriculum']).catch(() => null),
  ]);
  const profile = user.user_metadata?.ips_profile ?? {};
  const displayName = shortText(profile.displayName) || shortText(user.user_metadata?.full_name) || shortText(user.email?.split('@')[0]) || label('title');
  const initials = displayName.split(/\s+/u).slice(0, 2).map((word) => [...word][0]).join('').toLocaleUpperCase(lang);
  const avatar = fromList(profile.avatar, avatars, avatars[0]);
  const year = new Date().getFullYear();
  const years = Array.from({ length: 6 }, (_, i) => String(year - 1 + i));
  if (/^20\d{2}$/.test(profile.examYear ?? '') && !years.includes(profile.examYear)) years.unshift(profile.examYear);
  const goal = Number.isInteger(profile.weeklyTests) && profile.weeklyTests > 0 && profile.weeklyTests <= 50 ? profile.weeklyTests : 0;
  const days = weekdays.filter((day) => asArray(profile.days).includes(String(day)));
  const university = universities.find(({ id }) => id === profile.university);
  const program = programs.find(({ id, universityId }) => id === profile.program && universityId === university?.id);
  const programNames = new Map(names.map(({ id, title }) => [id, title]));
  const nameOfProgram = (p) => p.title?.[lang] || (p.core === p.name.ka ? programNames.get(p.core)?.[lang] : '') || p.name.ka;
  const universityIds = new Set(programs.map(({ universityId }) => universityId));
  const universityOptions = universities.filter(({ id }) => universityIds.has(id)).map(({ id, name }) => [id, pick(name, lang)])
    .sort((a, b) => a[1].localeCompare(b[1], lang));
  const subjectMap = new Map(subjects.map((subject) => [subject.id, subject]));
  const availableSubjects = subjects.filter(({ id }) => curriculum?.subjects.has(curriculumIdFor(id)) || topics.some((topic) => topic.subjectId === id));
  const subjectOptions = availableSubjects.map(({ id, title }) => [id, pick(title, lang)]);
  const selectedSubjects = asArray(profile.subjects);
  const progress = new Map();
  function addProgress(subject, done) {
    const current = progress.get(subject) ?? { done: 0, total: 0 };
    current.total += 1;
    current.done += Number(done);
    progress.set(subject, current);
  }
  for (const topic of topics) addProgress(topic.subjectId, isSubjectTopicStudied(topic));
  for (const topic of curriculum?.topics.values() ?? []) {
    if (topic.parent_topic_id === 'foreign-languages.core') addProgress('foreign_language', read(`topic:naec:${topic.id}`) === true);
  }
  const done = [...progress.values()].reduce((count, item) => count + item.done, 0);
  const fixed = program?.exams.filter(({ group }) => group === 'fixed').map(({ subjectId }) => subjectId) ?? [];
  const electives = program?.exams.filter(({ group }) => group === 'oneOf').map(({ subjectId }) => subjectId) ?? [];
  const studying = subjectOptions.map(([id]) => id).filter((id) => selectedSubjects.includes(id) && !fixed.includes(id) && !electives.includes(id));
  const next = [...fixed, ...electives.filter((id) => selectedSubjects.includes(id)), ...studying].find((id) => {
    const item = progress.get(id);
    return item && item.done < item.total;
  });

  const monday = new Date();
  monday.setHours(0, 0, 0, 0);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  const thisWeek = history.filter(({ at }) => Date.parse(at) >= monday.getTime()).length;
  const latest = history[0];
  const scored = history.filter((row) => Number.isInteger(row.questionCount) && row.questionCount > 0 &&
    Number.isInteger(row.correct) && row.correct >= 0 && row.correct <= row.questionCount);
  const answeredCount = scored.reduce((sum, row) => sum + row.questionCount, 0);
  const correctRatio = answeredCount ? new Intl.NumberFormat(lang, { style: 'percent', maximumFractionDigits: 1 })
    .format(scored.reduce((sum, row) => sum + row.correct, 0) / answeredCount) : '–';
  const saved = savedItems();
  function subjectRows(ids, title) {
    if (!ids.length) return '';
    return `<div class="profile-subject-group"><h3>${esc(title)}</h3><ul>${[...new Set(ids)].map((id) => {
      const name = pick(subjectMap.get(id)?.title, lang) || id;
      const item = progress.get(id);
      const link = pathFor(track.id, 'curricula', curriculumIdFor(id));
      return `<li>${item ? `<a href="${link}">${esc(name)}</a><span class="meta">${esc(t('subjects.progress', lang, item))}</span>` : `<span>${esc(name)}</span>`}</li>`;
    }).join('')}</ul></div>`;
  }

  return `<div class="card profile-hero">
    <span aria-hidden="true" class="profile-avatar avatar-${avatar}">${esc(initials)}</span>
    <div><h2>${esc(displayName)}</h2><p>${esc(user.email)}</p></div>
    <button type="button" class="btn btn-quiet" data-open-profile>${text('edit')}</button>
  </div>
  <dl class="profile-metrics">
    <div><dt>${text('studied')}</dt><dd>${done}</dd></div><div><dt>${text('tests')}</dt><dd>${history.length}</dd></div>
    <div><dt>${text('latest')}</dt><dd>${latest ? `${latest.score} / ${latest.total}` : '–'}</dd></div>
    <div><dt>${text('accuracy')}</dt><dd>${esc(correctRatio)}</dd></div>
  </dl>
  <div class="profile-grid">
    <details class="card profile-panel profile-target" open>
      <summary><span>${text('target')}</span>${program ? `<span class="profile-target-caption meta">${esc(nameOfProgram(program))}</span>` : ''}</summary>
      ${profile.examYear && years.includes(profile.examYear) ? `<p class="meta">${text('examYear')} · ${esc(profile.examYear)}</p>` : ''}
      ${university ? `<p>${esc(pick(university.name, lang))}</p>` : ''}
      ${program ? `<p><a href="${hrefForProgram(program)}">${esc(nameOfProgram(program))}</a></p>` : `<p class="meta">${text('noTarget')}</p>`}
      ${subjectRows(fixed, t('program.required', lang))}${subjectRows(electives, t('program.oneOf', lang))}${subjectRows(studying, label('subjects'))}
      ${next ? `<a class="btn btn-quiet" href="${pathFor(track.id, 'curricula', curriculumIdFor(next))}">${text('next', { subject: pick(subjectMap.get(next).title, lang) })}</a>` : ''}
    </details>
    <section class="card profile-panel"><h2>${text('weekly')}</h2>
      ${goal ? `<p>${text('weeklyStatus', { done: thisWeek, goal })}</p><progress max="${goal}" value="${Math.min(thisWeek, goal)}" aria-label="${text('weekly')}"></progress>` : `<p class="meta">${text('noGoal')}</p>`}
      ${days.length ? `<p class="meta">${esc(days.map((day) => weekdayName(day, lang)).join(' · '))}</p>` : ''}
    </section>
  </div>
  <details class="card profile-settings" id="profile-settings">
    <summary>${text('settings')}</summary>
    <form class="profile-form" data-profile-form>
      <fieldset><legend>${text('personal')}</legend><div class="profile-fields">
        <label class="field"><span>${text('name')}</span><input name="displayName" value="${esc(displayName)}" maxlength="60" autocomplete="nickname"></label>
        ${selectField('avatar', label('avatar'), avatars.map((id) => [id, label(id)]), avatar)}
        ${selectField('grade', label('grade'), grades.map((id) => [id, id === 'graduate' ? label(id) : id]), profile.grade, label('choose'))}
        ${selectField('language', t('lang.label', lang), MENU_LANGS.map((id) => [id, languageName(id, lang)]), fromList(profile.language, MENU_LANGS, lang))}
      </div></fieldset>
      <fieldset><legend>${text('target')}</legend><div class="profile-fields">
        ${selectField('examYear', label('examYear'), years.map((id) => [id, id]), profile.examYear, label('choose'))}
        ${selectField('university', label('university'), universityOptions, university?.id, label('choose'))}
        ${selectField('program', label('program'), [], '', label('choose'))}
        <template data-profile-programs>${programs.map((p) => `<option value="${esc(p.id)}" data-university="${esc(p.universityId)}">${esc(nameOfProgram(p))}${p.code ? ` · ${esc(p.code)}` : ''}</option>`).join('')}</template>
        <input type="hidden" name="currentProgram" value="${esc(program?.id)}">
      </div><p class="meta">${text('subjects')}</p>${checks('subjects', subjectOptions, selectedSubjects)}</fieldset>
      <fieldset><legend>${text('weekly')}</legend>
        <label class="field"><span>${text('weeklyTests')}</span><input name="weeklyTests" type="number" min="0" max="50" step="1" value="${goal || ''}"></label>
        <p class="meta">${text('days')}</p>${checks('days', weekdays.map((day) => [String(day), weekdayName(day, lang)]), days.map(String))}
      </fieldset>
      <button class="btn" type="submit">${text('save')}</button><p class="account-notice" role="status" data-profile-notice></p>
    </form>
  </details>
  <section class="card profile-saved"><h2 id="profile-saved-title" tabindex="-1">${text('saved')}</h2>
    <p class="meta" id="profile-saved-empty"${saved.length ? ' hidden' : ''}>${text('noSaved')}</p>
    <ul>${saved.map(([href, title]) => `<li data-saved-row><a href="${href}">${esc(title)}</a>${savedButton(href, title, lang, true)}</li>`).join('')}</ul>
  </section>`;
}

function profileNotice(form, lang, key) {
  const notice = form.querySelector('[data-profile-notice]');
  notice.dataset.result = key;
  notice.classList.toggle('is-error', key === 'error');
  notice.textContent = t(`profile.${key}`, lang);
}

export function captureProfileSettings(root) {
  const settings = root.querySelector('#profile-settings');
  const form = settings?.querySelector('[data-profile-form]');
  if (!form) return;
  const active = document.activeElement;
  const control = [...form.elements].indexOf(active);
  return {
    open: settings.open,
    summaryFocused: active === settings.querySelector('summary'),
    control,
    selection: control >= 0 && Number.isInteger(active.selectionStart)
      ? [active.selectionStart, active.selectionEnd, active.selectionDirection] : null,
    result: form.querySelector('[data-profile-notice]').dataset.result,
  };
}

export function restoreProfileSettings(root, lang, previous, saved) {
  const settings = root.querySelector('#profile-settings');
  const form = settings?.querySelector('[data-profile-form]');
  if (!form) return;
  if (previous) {
    settings.open = previous.open;
    const control = previous.summaryFocused ? settings.querySelector('summary') : form.elements[previous.control];
    control?.focus({ preventScroll: true });
    if (previous.selection && control?.setSelectionRange) control.setSelectionRange(...previous.selection);
  }
  const result = saved ? 'success' : previous?.result;
  if (result && result !== 'saving') {
    const notice = form.querySelector('[data-profile-notice]');
    notice.dataset.result = result;
    // Let the new live region mount before announcing the result.
    requestAnimationFrame(() => {
      if (form.isConnected && notice.dataset.result === result) profileNotice(form, lang, result);
    });
  }
}

export function mountProfile(root, lang) {
  const form = root.querySelector('[data-profile-form]');
  if (!form) return;
  const [university, program] = ['university', 'program'].map((name) => form.elements[name]);
  const choices = [...form.querySelector('[data-profile-programs]').content.querySelectorAll('option')];
  const syncPrograms = (selected = '') => {
    const options = choices.filter((option) => option.dataset.university === university.value);
    program.replaceChildren(program.options[0], ...options.map((option) => option.cloneNode(true)));
    program.value = options.some((option) => option.value === selected) ? selected : '';
    program.disabled = !options.length;
  };
  syncPrograms(form.elements.currentProgram.value);
  university.addEventListener('change', () => syncPrograms());
  root.querySelector('[data-open-profile]').addEventListener('click', () => {
    form.closest('details').open = true;
    form.elements.displayName.focus();
  });
  let saving = false;
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (saving) return;
    const button = form.querySelector('[type="submit"]');
    const fields = new FormData(form);
    saving = true;
    // Keep the submit button focused while blocking repeat submissions.
    button.setAttribute('aria-disabled', 'true');
    profileNotice(form, lang, 'saving');
    try {
      await saveProfile({
        displayName: shortText(fields.get('displayName')), avatar: fields.get('avatar'), grade: fields.get('grade'),
        language: fields.get('language'), examYear: fields.get('examYear'), university: university.value, program: program.value,
        subjects: fields.getAll('subjects'), weeklyTests: Number(fields.get('weeklyTests')), days: fields.getAll('days'),
      });
    } catch {
      if (form.isConnected) profileNotice(form, lang, 'error');
    } finally {
      saving = false;
      button.removeAttribute('aria-disabled');
    }
  });
}
