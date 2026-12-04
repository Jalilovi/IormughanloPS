import { t, pick } from '../i18n/i18n.js';
import { getSubjects, getTopics } from '../services/dataService.js';
import { getPracticeData, practiceCatalog } from '../services/practiceData.js';
import { read, write } from '../services/storageService.js';
import { summarize } from '../logic/progressEngine.js';
import { isSubjectTopicStudied, subjectTopicKey } from '../logic/topicProgress.js';
import { subjectBadge } from './icons.js';
import { esc } from './dom.js';
import { labelFor, languageName, pathFor, tx } from './practiceDom.js';

const CURRICULUM_IDS = {
  georgian: 'georgian-language-literature', general_skills: 'general-skills', foreign_language: 'foreign-languages',
  math: 'mathematics', art: 'visual-applied-arts', civics: 'civic-education',
};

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
  const done = new Set(topics.filter(isSubjectTopicStudied).map((topic) => topic.id));
  const bySubject = new Map();
  topics.forEach((tp) => {
    if (!bySubject.has(tp.subjectId)) bySubject.set(tp.subjectId, []);
    bySubject.get(tp.subjectId).push(tp);
  });
  const shown = subjects.filter((s) => s.id !== 'creative_tour')
    .sort((a, b) => Number(bySubject.has(b.id)) - Number(bySubject.has(a.id)));
  const groups = new Map();
  const commonB1 = [...(curriculum?.topics.values() ?? [])].filter((topic) => topic.parent_topic_id === 'foreign-languages.core');
  for (const topic of commonB1) if (read(`topic:naec:${topic.id}`) === true) done.add(topic.id);
  const examSubjects = new Set([...(curriculum?.exams.values() ?? [])].map((exam) => exam.subject_id));

  const tiles = shown.map((s) => {
    const list = (bySubject.get(s.id) ?? []).sort((a, b) => a.order - b.order);
    const foreign = s.id === 'foreign_language';
    const currentId = CURRICULUM_IDS[s.id] ?? s.id;
    const subjectTopics = foreign ? commonB1.map((topic) => ({ id: topic.id, title: labelFor(topic, lang), link: pathFor('naec', 'curricula', topic.subject_id, topic.id) }))
      : list.map((topic) => ({ ...topic, title: pick(topic.title, lang), link: pathFor('naec', 'curricula', currentId, ...(topic.curriculumTopic ? [topic.curriculumTopic] : [])) }));
    const ids = subjectTopics.map((x) => x.id);
    groups.set(s.id, ids);
    const meta = [s.maxScore ? `${s.maxScore} ${t('subjects.points', lang)}` : '', s.durationMin ? duration(s.durationMin, lang) : '']
      .filter(Boolean).map((x) => `<span>${esc(x)}</span>`).join('');
    const body = subjectTopics.length
      ? subjectTopics.map((tp) => `<div class="topic${done.has(tp.id) ? ' is-done' : ''}">
          <input type="checkbox" id="t-${esc(tp.id)}" data-topic="${esc(tp.id)}" data-subject="${esc(s.id)}"${done.has(tp.id) ? ' checked' : ''}>
          <label for="t-${esc(tp.id)}" class="visually-hidden">${esc(tp.title)}</label>
          <span><a href="${tp.link}">${esc(tp.title)}</a>${tp.itemCount && !tp.title.includes(String(tp.itemCount)) ? ` <span class="exam-meta">${esc(t('subjects.items', lang, { n: tp.itemCount }))}</span>` : ''}</span></div>`).join('') : `<p class="card-label">${esc(t('subjects.none', lang))}</p>`;
    return `<li><details class="tile">
      <summary>${subjectBadge(s.id, true)}
        <span class="tile-title">${esc(pick(s.title, lang))}</span>
        <span class="tile-meta">${meta}</span>
        <span class="tile-progress" data-progress="${esc(s.id)}">${ids.length ? progressHtml(s.id, ids, done, lang) : ''}</span>
        <svg class="tile-chevron" aria-hidden="true" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6"><path d="m4 6 4 4 4-4"/></svg>
      </summary><div class="tile-body">
        ${foreign ? `<p class="card-label">${tx('commonB1', lang)} · ${['en', 'de', 'fr', 'ru'].map((code) => esc(languageName(code, lang))).join(' · ')}</p>` : ''}${body}
        <div class="tile-actions">
          ${examSubjects.has(currentId)
            ? `<a class="btn" href="${pathFor('naec', 'exams', currentId)}">${tx('openExam', lang)}</a>`
            : `<span class="tile-unavailable">${tx('examUnavailable', lang)}</span>`}
          <a class="tile-syllabus" href="${pathFor('naec', 'curricula', currentId)}">${tx('syllabusShort', lang)}</a>
        </div>
      </div></details></li>`;
  }).join('');

  const html = `<div class="container page">
    <h1>${esc(t('subjects.title', lang))}</h1>
    <p>${esc(t('subjects.lead', lang))}</p>
    <p class="notice">${esc(t('subjects.notice', lang))} ${esc(t('subjects.hint', lang))}</p>
    <p><a href="#/practice/naec/curricula">${esc(t('practice.curricula', lang))}</a></p>
    <ul class="card-grid card-grid--2 card-grid--programs subject-grid">${tiles}</ul>
  </div>`;
  return { html, mount(root) {
    root.querySelector('.subject-grid').addEventListener('change', (event) => {
      const box = event.target.closest('input[data-topic]');
      if (!box) return;
      const { topic, subject } = box.dataset;
      if (box.checked) done.add(topic); else done.delete(topic);
      write(subject === 'foreign_language' ? `topic:naec:${topic}` : subjectTopicKey(topic), box.checked);
      box.closest('.topic').classList.toggle('is-done', box.checked);
      root.querySelector(`[data-progress="${subject}"]`).innerHTML = progressHtml(subject, groups.get(subject), done, lang);
    });
  } };
}
