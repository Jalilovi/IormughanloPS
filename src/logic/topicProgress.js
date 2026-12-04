import { read } from '../services/storageService.js';

export const subjectTopicKey = (id) => `topic:legacy:${id}`;
const curriculumIds = {
  georgian: 'georgian-language-literature', general_skills: 'general-skills', foreign_language: 'foreign-languages',
  math: 'mathematics', art: 'visual-applied-arts', civics: 'civic-education',
};
export const curriculumIdFor = (id) => curriculumIds[id] ?? id;

export function isSubjectTopicStudied(topic) {
  const current = read(subjectTopicKey(topic.id));
  if (current != null) return current === true;
  if (topic.curriculumTopic && read(`topic:naec:${topic.curriculumTopic}`) === true) return true;

  const saved = read('done-topics-v2');
  if (Array.isArray(saved)) return saved.includes(topic.id);
  const legacy = read('done-topics', []);
  // Geography and Georgian originally shared the first four topic IDs.
  const predecessor = /^geog_0[1-4]$/.test(topic.id) ? topic.id.replace('geog_', 'geo_') : topic.id;
  return Array.isArray(legacy) && (legacy.includes(topic.id) || legacy.includes(predecessor));
}
