import { t, pick } from '../i18n/i18n.js';
import { getSubjects, getTopics } from '../services/dataService.js';
import { esc } from './dom.js';

export async function renderSubjects(lang) {
  const [subjects, topics] = await Promise.all([getSubjects(), getTopics()]);
  if (subjects.length === 0) {
    return `<p class="notice notice--error" role="alert">${esc(t('error.load', lang))}</p>`;
  }
  const bySubject = new Map();
  topics.forEach((tp) => {
    if (!bySubject.has(tp.subjectId)) bySubject.set(tp.subjectId, []);
    bySubject.get(tp.subjectId).push(tp);
  });
  // subjects that already have a syllabus come first
  const sorted = [...subjects].sort((a, b) => Number(bySubject.has(b.id)) - Number(bySubject.has(a.id)));

  const cards = sorted.map((s) => {
    const list = (bySubject.get(s.id) ?? []).sort((a, b) => a.order - b.order);
    const body = list.length
      ? `<ol class="topic-list">${list.map((tp) => `<li>${esc(pick(tp.title, lang))}${
          tp.itemCount ? ` <span class="exam-meta">${esc(t('subjects.items', lang, { n: tp.itemCount }))}</span>` : ''}</li>`).join('')}</ol>`
      : `<p class="card-label">${esc(t('subjects.none', lang))}</p>`;
    return `<li class="card"><h2>${esc(pick(s.title, lang))}</h2>${body}</li>`;
  }).join('');

  return `
    <h1>${esc(t('subjects.title', lang))}</h1>
    <p>${esc(t('subjects.lead', lang))}</p>
    <p class="notice">${esc(t('subjects.notice', lang))}</p>
    <ul class="card-grid card-grid--2">${cards}</ul>`;
}
