// The clock is created only by start. Restoring an attempt never changes its deadline.
export function examSession(saved = null) {
  let current = saved ?? { phase: 'Loading' };
  function transition(event, now = Date.now(), duration) {
    if (current.phase === 'InProgress' && now >= current.deadline) {
      current = {...current,phase:'Expired'};
    } else if (event === 'retry' && current.phase === 'Error') current = {phase:'Loading'};
    else if (event === 'failed' && current.phase === 'Loading') current = {phase:'Error'};
    else if (event === 'loaded' && current.phase === 'Loading') current = {phase:'Ready'};
    else if (event === 'start' && current.phase === 'Ready' && Number.isSafeInteger(duration) && duration > 0) {
      current = {phase:'InProgress',id:crypto.randomUUID(),startedAt:now,deadline:now+duration};
    } else if (event === 'submit' && current.phase === 'InProgress') current = {...current,phase:'Completed'};
    return current;
  }
  return {transition,get state(){return current}};
}

// Keep paper-reader recovery copy aligned with the actual clock state.
export function focusPaperErrorKey(phase) {
  if (phase === 'InProgress') return 'focusPaperError';
  if (phase === 'Completed' || phase === 'Expired') return 'focusPaperReviewError';
  return 'focusPaperPreflightError';
}
