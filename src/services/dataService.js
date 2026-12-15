import { loadContent } from './contentService.js';

async function loadItems(name) {
  try {
    return (await loadContent(`data/${name}.json`)).items ?? [];
  } catch (err) {
    console.error(`Could not load ${name}.json`, err);
    return []; // safe fallback; not cached so a retry can work
  }
}

export const getPrograms = () => loadItems('programs');
export const getUniversities = () => loadItems('universities');
export const getSubjects = () => loadItems('subjects');
export const getTopics = () => loadItems('topics');
export const getCategories = () => loadItems('categories');
export const getProgramNames = () => loadItems('program-names');
export const getSources = () => loadItems('sources');
