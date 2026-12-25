import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { normalizePracticeAnswer, practiceChoiceCount, quizQuestions } from '../src/ui/practiceAttempt.js';

const read = path => JSON.parse(readFileSync(new URL('../data/' + path, import.meta.url), 'utf8'));
const bank = read('naec/03_naec_soru_bankasi.json');
const additions = read('naec/additional-original-practice.json');
const quizData = read('naec/04_naec_quizler.json');
const source = read('naec/source-practice.json');
const translations = read('naec/question-translations.json');
const teacher = read('teacher-catalog.json');
const originals = [...bank.original_practice, ...additions];
const references = bank.official_exam_references.flatMap(row => row.items);
const data = {
  questions: new Map(originals.map(q => [q.id, q])),
  references: new Map(references.map(q => [q.id, q])),
  sourcePacks: new Map(source.packs.map(q => [q.id, q])),
  sourceDocuments: source.documents,
};

test('all bundled authored quiz questions have unique IDs and valid, distinct answer options', () => {
  assert.equal(data.questions.size, originals.length);
  for (const q of originals) {
    const ids = q.options.map(o => o.id);
    assert.equal(new Set(ids).size, ids.length, q.id);
    assert.ok(ids.includes(q.correct_option_id), q.id);
    const labels = q.options.map(o => o.text.trim());
    assert.ok(labels.every(Boolean), q.id);
    assert.equal(new Set(labels).size, labels.length, q.id);
  }
  for (const quiz of quizData.quizzes) {
    assert.equal(new Set(quiz.question_ids).size, quiz.question_ids.length, quiz.id);
    for (const id of quiz.question_ids) assert.ok(data.questions.has(id), id);
    const effective = quizQuestions(quiz, data);
    assert.equal(new Set(effective.map(q => q.id)).size, effective.length, quiz.id);
    for (const q of effective) assert.equal(normalizePracticeAnswer(q, q.correct_option_id), q.correct_option_id, q.id);
  }
});

test('translation option arrays are complete; teacher keys contain only listed choices', () => {
  for (const [id, variants] of Object.entries(translations)) {
    const q = data.questions.get(id);
    assert.ok(q, id);
    for (const variant of Object.values(variants)) {
      if (!variant.options) continue;
      assert.equal(variant.options.length, q.options.length, id);
      assert.ok(variant.options.every(o => o.trim()), id);
      assert.equal(new Set(variant.options).size, variant.options.length, id);
    }
  }
  for (const row of teacher.exams) {
    if (row.answers?.length) assert.ok(row.answers.every(a => row.choiceLabels.includes(a)), row.id);
  }
});

test('every existing scored PDF key fits its trusted option count; impossible saved answers are ignored', () => {
  for (const quiz of quizData.official_pdf_practice) {
    for (const q of quizQuestions(quiz, data)) {
      if (q.scoring_rule === 'full_credit_for_all_candidates') {
        assert.equal(normalizePracticeAnswer(q, '1'), '', q.id);
        continue;
      }
      const count = practiceChoiceCount(q);
      assert.ok(count === 4 || count === 5, q.id);
      assert.ok(q.correct_option_position <= count, q.id);
      assert.equal(normalizePracticeAnswer(q, String(q.correct_option_position)), String(q.correct_option_position), q.id);
      assert.equal(normalizePracticeAnswer(q, String(count + 1)), '', q.id);
      assert.equal(normalizePracticeAnswer(q, '999'), '', q.id);
    }
  }
});

test('unknown numeric formats remain unrestricted while explicit option formats reject impossible selections', () => {
  assert.equal(normalizePracticeAnswer({}, '12'), '12');
  assert.equal(normalizePracticeAnswer({}, '0'), '');
  assert.equal(normalizePracticeAnswer({}, '1.5'), '');
  assert.equal(normalizePracticeAnswer({options:[{id:'a'}]}, 'b'), '');
  assert.equal(normalizePracticeAnswer({choice_labels:['A','B']}, '3'), '');
});
