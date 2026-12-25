export const graceMs = 20_000;
export const questionsPerSection = 40;
export const officialMinutes = 95;
export const sectionBounds = [[2, 54], [55, 99]];
export const questionPages = [
  4, 5, 6, 7, 8, 10, 11, 12, 13, 17, 18, 19, 20, 21, 22, 24, 25, 26, 27, 28,
  30, 31, 32, 33, 34, 36, 37, 38, 39, 43, 44, 45, 46, 47, 48, 50, 51, 52, 53, 54,
  58, 59, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 72, 73, 74, 75, 76, 77, 78, 79,
  80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99,
];
export const optionsFor = (n) => [...'abcçd'].slice(0,
  (n >= 6 && n <= 15) || (n >= 26 && n <= 35) || (n >= 41 && n <= 46) || (n >= 61 && n <= 65) ? 4 : 5);

export function startSimulation(mode, minutes, now) {
  const durations = (mode === 'personal' ? minutes : [officialMinutes, officialMinutes]).map((m) => m * 60_000);
  return { mode, durations, phase: 'verbal', firstEnds: now + durations[0], finalEnds: now + durations[0] + durations[1],
    current: 1, answers: {}, metrics: { 1: { active: 0, visits: 1, changes: 0 } }, awayUntil: null, lastSeenAt: now };
}

export function advanceSimulation(run, now) {
  if (run.phase === 'done') return;
  if ((run.awayUntil && now >= run.awayUntil) || now >= run.finalEnds) {
    run.phase = 'done';
  } else if (run.phase === 'waiting' || (run.phase === 'verbal' && now >= run.firstEnds)) {
    startMath(run, Math.min(now, run.firstEnds));
  }
}

function startMath(run, now) {
  run.phase = 'math';
  run.firstEnds = now;
  run.finalEnds = now + run.durations[1];
  visitQuestion(run, questionsPerSection + 1);
}

export function submitSimulationSection(run, now) {
  const phase = run.phase;
  // A submit at the deadline must not restart the next section's clock or
  // submit the just-opened section. Resolve the elapsed deadline first.
  advanceSimulation(run, now);
  if (run.phase !== phase || run.awayUntil) return;
  if (phase === 'verbal') startMath(run, now);
  else if (phase === 'math') run.phase = 'done';
}

export function resumeSimulation(run, now) {
  // A tab can be discarded without firing pagehide. Its last foreground save still gives it a deadline.
  if (!run.awayUntil && Number.isFinite(run.lastSeenAt) && now >= run.lastSeenAt + graceMs) {
    run.awayUntil = run.lastSeenAt + graceMs;
  }
  advanceSimulation(run, now);
}

function metric(run, n) {
  return run.metrics[n] ??= { active: 0, visits: 0, changes: 0 };
}

export function visitQuestion(run, n) {
  run.current = n;
  metric(run, n).visits += 1;
}

export function recordTime(run, elapsed) {
  if (run.phase === 'verbal' || run.phase === 'math') metric(run, run.current).active += Math.max(0, elapsed);
}

export function recordAnswer(run, choice) {
  const old = run.answers[run.current];
  if (old && old !== choice) metric(run, run.current).changes += 1;
  if (choice) run.answers[run.current] = choice;
  else delete run.answers[run.current];
}
