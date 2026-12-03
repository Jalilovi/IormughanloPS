import { t, pick } from '../i18n/i18n.js';
import { getSubjects, getTopics } from '../services/dataService.js';
import { getPracticeData, practiceCatalog } from '../services/practiceData.js';
import { read, studyKeys, write } from '../services/storageService.js';
import { summarize } from '../logic/progressEngine.js';
import { subjectBadge } from './icons.js';
import { esc } from './dom.js';
import { labelFor, languageName, pathFor, tx } from './practiceDom.js';

const DONE_KEY = 'done-topics-v2';
const CURRICULUM_IDS = {
  georgian: 'georgian-language-literature', general_skills: 'general-skills', foreign_language: 'foreign-languages',
  math: 'mathematics', art: 'visual-applied-arts', civics: 'civic-education',
};
const SHARED_TOPIC_IDS = new Set(['geo_01', 'geo_02', 'geo_03', 'geo_04']);
let groups = []; // [{ id, topicIds }] for the page currently shown

function readDoneTopics() {
  const saved = read(DONE_KEY);
  const legacy = read('done-topics', []);
  // Each shared mark was displayed in both subjects before their IDs diverged.
  const done = new Set(saved ?? [...legacy, ...legacy.filter((id) => SHARED_TOPIC_IDS.has(id)).map((id) => id.replace('geo_', 'geog_'))]);
  for (const key of studyKeys('topic:legacy:')) {
    const id = key.slice('topic:legacy:'.length);
    if (read(key) === true) done.add(id);
    if (read(key) === false) done.delete(id);
  }
  return done;
}

function duration(mins, lang) {
  const h = Math.floor(mins / 60), m = mins % 60;
  return `${h} ${t('unit.h', lang)}${m ? ` ${m} ${t('unit.min', lang)}` : ''}`;
}

function progressHtml(id, topicIds, done, lang) {
  const s = summarize(topicIds, done);
  return `<span class="bar" style="--c:var(--s-${esc(id)});--w:${s.percent}%"><i></i></span>
    <span class="meta">${esc(t('subjects.progress', lang, { done: s.done, total: s.total }))}</span>`;
}

export async function renderSubjects(lang) {
  const naec = practiceCatalog.find((entry) => entry.id === 'naec');
  const [subjects, topics, curriculum] = await Promise.all([
    getSubjects(), getTopics(), getPracticeData(naec, ['curriculum', 'archive']).catch(() => null),
  ]);
  if (subjects.length === 0) {
    return `<div class="container page"><p class="notice notice--error" role="alert">${esc(t('error.load', lang))}</p></div>`;
  }
  const done = readDoneTopics();
  const bySubject = new Map();
  topics.forEach((tp) => {
    if (!bySubject.has(tp.subjectId)) bySubject.set(tp.subjectId, []);
    bySubject.get(tp.subjectId).push(tp);
  });
  const shown = subjects.filter((s) => s.id !== 'creative_tour')
    .sort((a, b) => Number(bySubject.has(b.id)) - Number(bySubject.has(a.id)));
  groups = [];
  const commonB1 = [...(curriculum?.topics.values() ?? [])].filter((topic) => topic.parent_topic_id === 'foreign-languages.core');

  const tiles = shown.map((s) => {
    const list = (bySubject.get(s.id) ?? []).sort((a, b) => a.order - b.order);
    const ids = list.map((x) => x.id);
    groups.push({ id: s.id, topicIds: ids });
    const meta = [s.maxScore ? `${s.maxScore} ${t('subjects.points', lang)}` : '', s.durationMin ? duration(s.durationMin, lang) : '']
      .filter(Boolean).map((x) => `<span>${esc(x)}</span>`).join('');
    const currentId = CURRICULUM_IDS[s.id] ?? s.id;
    const body = list.length
      ? list.map((tp) => `<div class="topic${done.has(tp.id) ? ' is-done' : ''}">
          <input type="checkbox" id="t-${esc(tp.id)}" data-topic="${esc(tp.id)}" data-subject="${esc(s.id)}"${done.has(tp.id) ? ' checked' : ''}>
          <label for="t-${esc(tp.id)}">${esc(pick(tp.title, lang))}${tp.itemCount ? ` <span class="exam-meta">${esc(t('subjects.items', lang, { n: tp.itemCount }))}</span>` : ''}</label></div>`).join('')
      : s.id === 'foreign_language' ? `<p><strong>${tx('commonB1', lang)}</strong></p>
        <p class="card-label">${['en', 'de', 'fr', 'ru'].map((code) => esc(languageName(code, lang))).join(' · ')}</p>
        <ul class="practice-topics">${commonB1.map((topic) => `<li><a href="${pathFor('naec', 'curricula', currentId, topic.id)}">${esc(labelFor(topic, lang))}</a></li>`).join('')}</ul>`
        : `<p class="card-label">${esc(t('subjects.none', lang))}</p>`;
    return `<li><details class="tile">
      <summary>${subjectBadge(s.id, true)}
        <span class="tile-title">${esc(pick(s.title, lang))}</span>
        <span class="tile-meta">${meta}</span>
        <span class="tile-progress" data-progress="${esc(s.id)}">${list.length ? progressHtml(s.id, ids, done, lang) : ''}</span>
      </summary><div class="tile-body">${body}
        <div class="practice-exam-intro">
          <a href="${pathFor('naec', 'curricula', currentId)}">${tx('openSyllabus', lang)}</a>
          ${[...(curriculum?.exams.values() ?? [])].some((exam) => exam.subject_id === currentId)
            ? `<a class="btn btn-quiet" href="${pathFor('naec', 'exams', currentId)}">${tx('openExam', lang)}</a>`
            : `<button class="btn btn-quiet" type="button" disabled>${tx('examUnavailable', lang)}</button>`}
        </div>
      </div></details></li>`;
  }).join('');

  return `<div class="container page">
    <h1>${esc(t('subjects.title', lang))}</h1>
    <p>${esc(t('subjects.lead', lang))}</p>
    <p class="notice">${esc(t('subjects.notice', lang))} ${esc(t('subjects.hint', lang))}</p>
    <p><a href="#/practice/naec/curricula">${esc(t('practice.curricula', lang))}</a></p>
    <ul class="card-grid card-grid--2 card-grid--programs">${tiles}</ul>
  </div>`;
}

export function mountSubjects(container, lang) {
  const root = container.querySelector('ul.card-grid'); // replaced on every render, so no duplicate listeners
  if (!root) return;
  root.addEventListener('change', (ev) => {
    const box = ev.target.closest('input[data-topic]'); if (!box) return;
    const done = readDoneTopics();
    if (box.checked) done.add(box.dataset.topic); else done.delete(box.dataset.topic);
    write(`topic:legacy:${box.dataset.topic}`, box.checked);
    box.closest('.topic').classList.toggle('is-done', box.checked);
    const g = groups.find((x) => x.id === box.dataset.subject);
    if (g) container.querySelector(`[data-progress="${g.id}"]`).innerHTML = progressHtml(g.id, g.topicIds, done, lang);
  });
}
