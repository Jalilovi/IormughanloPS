import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { loadLocale } from '../src/i18n/i18n.js';
import {quizAttemptSummary} from '../src/ui/practiceAttempt.js';
const questions=Array.from({length:57},()=>({score_points:1}));
test.before(async context => {
  context.mock.method(globalThis, 'fetch', async resource => resource instanceof URL ? Response.json([]) : Response.json(JSON.parse(await readFile(resource, 'utf8'))));
  await loadLocale('az');
  await loadLocale('en');
});
test('short practice reports selected size and maximum without a timer',()=>{
  assert.equal(quizAttemptSummary(questions.slice(0,10),null,'az'),'10 sual · Bal 10');
  assert.equal(quizAttemptSummary(questions.slice(0,10),null,'en'),'10 questions · Points 10');
});
test('full, weighted and timed quiz summaries preserve actual metrics',()=>{
  assert.equal(quizAttemptSummary(questions,5400,'az'),'57 sual · Bal 57 · Dəqiqə 90');
  assert.equal(quizAttemptSummary([{score_points:3},{score_points:2},{score_points:0}],null,'az'),'3 sual · Bal 5');
});
