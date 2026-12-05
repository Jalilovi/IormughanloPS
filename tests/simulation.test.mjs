import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  advanceSimulation, graceMs, optionsFor, questionPages, recordAnswer, recordTime, sectionBounds, startSimulation,
  visitQuestion,
} from '../src/logic/simulation.js';
import { analyzeSimulation } from '../src/logic/simulationAnalysis.js';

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

test('early submission keeps maths locked until the chosen first window ends', () => {
  const run = startSimulation('personal', [105, 115], now);
  run.phase = 'waiting';
  assert.equal(run.firstEnds, now + 105 * minute);
  assert.equal(run.finalEnds, now + 220 * minute);
  advanceSimulation(run, run.firstEnds - 1);
  assert.equal(run.phase, 'waiting');
  advanceSimulation(run, run.firstEnds);
  assert.equal(run.phase, 'math');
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
