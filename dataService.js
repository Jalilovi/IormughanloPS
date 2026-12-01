// The only place that fetches educational content. UI code calls these functions.
const cache = new Map();

async function loadItems(name) {
  if (cache.has(name)) return cache.get(name);
  try {
    const res = await fetch(`data/${name}.json`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const items = (await res.json()).items ?? [];
    cache.set(name, items);
    return items;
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
