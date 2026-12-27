import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  advanceSimulation, graceMs, optionsFor, questionPages, recordAnswer, recordTime, resumeSimulation, sectionBounds, startSimulation,
  submitSimulationSection, visitQuestion,
} from '../src/logic/simulation.js';
import { analyzeSimulation } from '../src/logic/simulationAnalysis.js';
import { examSession, focusPaperErrorKey } from '../src/logic/examSession.js';

const key = JSON.parse(readFileSync(new URL('../data/naec/simulation-2026-key.json', import.meta.url)));
const now = 1_000_000;
const minute = 60_000;

test('official deadlines open maths after 95 minutes and finish after another 95', () => {
  const run = startSimulation('official', [120, 135], now);
  assert.equal(run.firstEnds, now + 95 * minute);
  assert.equal(run.finalEnds, now + 190 * minute);
  recordAnswer(run, key[0]);
  advanceSimulation(run, run.firstEnds - 1);
  assert.equal(run.phase, 'verbal');
  advanceSimulation(run, run.firstEnds);
  assert.equal(run.phase, 'math');
  assert.equal(run.current, 41);
  assert.equal(run.answers[1], key[0]);
  advanceSimulation(run, run.finalEnds);
  assert.equal(run.phase, 'done');
  advanceSimulation(run, run.firstEnds);
  assert.equal(run.phase, 'done');
});

test('early verbal submission opens maths immediately with its full time in both modes', () => {
  for (const [mode, mathMinutes] of [['official', 95], ['personal', 115]]) {
    const run = startSimulation(mode, [105, 115], now);
    recordAnswer(run, key[0]);
    const submittedAt = now + 5 * minute;
    submitSimulationSection(run, submittedAt);
    assert.equal(run.phase, 'math');
    assert.equal(run.current, 41);
    assert.equal(run.firstEnds, submittedAt);
    assert.equal(run.finalEnds, submittedAt + mathMinutes * minute);
    assert.equal(run.answers[1], key[0]);
    submitSimulationSection(run, submittedAt + minute);
    assert.equal(run.phase, 'done');
  }
});

test('saved waiting attempts start maths on return unless their grace has expired', () => {
  const run = startSimulation('personal', [105, 115], now);
  run.phase = 'waiting';
  recordAnswer(run, key[0]);
  const resumedAt = now + 10 * minute;
  run.awayUntil = resumedAt + graceMs;
  const expired = JSON.parse(JSON.stringify(run));
  advanceSimulation(run, resumedAt);
  assert.equal(run.phase, 'math');
  assert.equal(run.finalEnds, resumedAt + 115 * minute);
  assert.equal(run.answers[1], key[0]);
  advanceSimulation(expired, expired.awayUntil);
  assert.equal(expired.phase, 'done');
});

test('a restored attempt grades the last saved answers when its grace expires', () => {
  const run = startSimulation('official', [], now);
  recordAnswer(run, key[0]);
  run.awayUntil = now + graceMs;
  const restored = JSON.parse(JSON.stringify(run));
  advanceSimulation(restored, restored.awayUntil - 1);
  assert.equal(restored.phase, 'verbal');
  advanceSimulation(restored, restored.awayUntil);
  assert.equal(restored.phase, 'done');
  assert.equal(analyzeSimulation(restored, key).score, 1);
});

test('a page which disappeared without a lifecycle event uses its last foreground save', () => {
  const run = startSimulation('official', [], now);
  recordAnswer(run, key[0]);
  const restored = JSON.parse(JSON.stringify(run));
  resumeSimulation(restored, now + graceMs - 1);
  assert.equal(restored.phase, 'verbal');
  resumeSimulation(restored, now + graceMs);
  assert.equal(restored.phase, 'done');
  assert.equal(restored.answers[1], key[0]);
});

test('the official answers and PDF pages cover all 80 questions and all result topics', () => {
  assert.equal(key.length, 80);
  assert.equal(questionPages.length, 80);
  for (const [i, correct] of key.entries()) {
    assert.ok(optionsFor(i + 1).includes(correct));
    const [first, last] = sectionBounds[Math.floor(i / 40)];
    assert.ok(questionPages[i] >= first && questionPages[i] <= last);
  }
  const run = startSimulation('official', [], now);
  recordTime(run, 2000);
  recordAnswer(run, key[0]);
  visitQuestion(run, 2);
  recordAnswer(run, optionsFor(2).find((choice) => choice !== key[1]));
  visitQuestion(run, 1);
  recordAnswer(run, optionsFor(1).find((choice) => choice !== key[0]));
  recordAnswer(run, key[0]);
  const review = analyzeSimulation(run, key);
  assert.equal(review.score, 1);
  assert.equal(review.topics.length, 9);
  assert.equal(review.topics.reduce((sum, row) => sum + row.total, 0), 80);
  assert.equal(review.questions.filter((q) => q.outcome === 'wrong').length, 1);
  assert.equal(review.questions.filter((q) => q.outcome === 'blank').length, 78);
  assert.deepEqual(review.longest.map(({ n, active, visits, changes }) => ({ n, active, visits, changes })),
    [{ n: 1, active: 2000, visits: 2, changes: 2 }]);
});

test('late section submission respects the original deadlines and cannot submit the newly opened maths section', () => {
  const run = startSimulation('official', [], now);
  recordAnswer(run, key[0]);
  const originalFinal = run.finalEnds;
  submitSimulationSection(run, run.firstEnds + 1000);
  assert.equal(run.phase, 'math');
  assert.equal(run.current, 41);
  assert.equal(run.finalEnds, originalFinal);
  assert.equal(run.answers[1], key[0]);
  submitSimulationSection(run, originalFinal);
  assert.equal(run.phase, 'done');
  assert.equal(run.finalEnds, originalFinal);
});

test('submission after the whole exam or while on an away deadline cannot reopen it', () => {
  const run = startSimulation('personal', [95, 120], now);
  submitSimulationSection(run, run.finalEnds + 1);
  assert.equal(run.phase, 'done');
  const away = startSimulation('official', [], now);
  away.awayUntil = now + graceMs;
  submitSimulationSection(away, now + 1);
  assert.equal(away.phase, 'verbal');
  submitSimulationSection(away, away.awayUntil);
  assert.equal(away.phase, 'done');
});


test('paper-recovery status distinguishes failed preflight, active attempt, and completed or expired review', () => {
  const machine = examSession();
  assert.equal(focusPaperErrorKey(machine.state.phase), 'focusPaperPreflightError');
  machine.transition('failed');
  assert.equal(focusPaperErrorKey(machine.state.phase), 'focusPaperPreflightError');
  machine.transition('start', now, minute);
  assert.equal(machine.state.phase, 'Error');
  machine.transition('retry');
  machine.transition('loaded');
  assert.equal(focusPaperErrorKey(machine.state.phase), 'focusPaperPreflightError');
  machine.transition('start', now, minute);
  assert.equal(focusPaperErrorKey(machine.state.phase), 'focusPaperError');
  assert.equal(machine.state.deadline, now + minute);
  machine.transition('submit', now + 1);
  assert.equal(focusPaperErrorKey(machine.state.phase), 'focusPaperReviewError');
  assert.equal(machine.state.deadline, now + minute);
  const expired = examSession({phase:'InProgress', deadline:now});
  expired.transition('submit', now);
  assert.equal(expired.state.phase, 'Expired');
  assert.equal(focusPaperErrorKey(expired.state.phase), 'focusPaperReviewError');
  for (const lang of ['az', 'en', 'ka', 'tr', 'ru']) {
    const dictionary = JSON.parse(readFileSync(new URL('../locales/' + lang + '.json', import.meta.url)));
    const messages = ['focusPaperPreflightError', 'focusPaperError', 'focusPaperReviewError'].map(k => dictionary['practice.' + k]);
    assert.ok(messages.every(Boolean), lang);
    assert.equal(new Set(messages).size, 3, lang);
  }
});
