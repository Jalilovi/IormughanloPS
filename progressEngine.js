// Pure progress math. Saving to the browser happens in the UI layer via storageService.
export function summarize(topicIds, doneSet) {
  const total = topicIds.length;
  const done = topicIds.filter((id) => doneSet.has(id)).length;
  return { done, total, percent: total ? Math.round((100 * done) / total) : 0 };
}
