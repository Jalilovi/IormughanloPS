import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { allowedExamLanguages, timedExamFor } from '../src/logic/programExams.js';
import { normalizeSheetChoice } from '../src/logic/sheetChoice.js';
import { sheetView } from '../src/ui/practiceAttempt.js';

const read = (path) => JSON.parse(readFileSync(new URL(`../data/${path}`, import.meta.url), 'utf8'));
const { items: programs } = read('programs.json');
const { items: subjects } = read('subjects.json');
const archive = read('naec/02_naec_gecmis_sinavlar_2024-2026.json');
const admissions = read('naec/admission-languages-2026.json');
const data = {
  exams: new Map(archive.exams.map((exam) => [exam.id, exam])),
  assets: new Map(archive.assets.map((asset) => [asset.id, asset])),
};

test('all degree requirements map to timed NAEC forms or an institution-run creative exam', () => {
  assert.equal(programs.length, admissions.programCount);
  const offered = new Set();
  for (const program of programs) {
    assert.ok(program.verified);
    for (const requirement of program.exams) {
      const subject = subjects.find((item) => item.id === requirement.subjectId);
      assert.ok(subject, program.code);
      assert.notEqual(subject.id, 'general_skills');
      if (subject.id === 'creative_tour') continue;
      for (const language of subject.id === 'foreign_language' ? allowedExamLanguages(admissions, program.code) : ['ka']) {
        const match = timedExamFor(data, subject, language);
        assert.ok(match, `${program.code}: ${subject.id} ${language}`);
        assert.equal(match.exam.year, 2026);
        assert.equal(match.exam.session, 'standard');
        assert.equal(match.exam.exam_language, language);
        assert.ok(match.exam.scoring_asset_ids.length);
        assert.ok(match.durationMin >= 150);
        assert.equal(new Set(match.rows.map(({ label }) => label)).size, match.rows.length);
        offered.add(match.exam.id);
      }
    }
  }
  assert.equal(offered.size, 14);
});

test('all foreign forms keep the original task numbers, choices, listening and essay', () => {
  const language = subjects.find((item) => item.id === 'foreign_language');
  for (const code of admissions.defaultLanguages) {
    const timed = timedExamFor(data, language, code);
    assert.ok(timed.exam.listening_audio_asset_ids.length);
    assert.equal(timed.rows.length, 55);
    assert.equal(timed.rows[0].label, '1.1');
    assert.equal(timed.rows[0].type.length, 4);
    assert.deepEqual(timed.rows.at(-1), { label: '7', type: 'written' });
  }
  const restricted = Object.entries(admissions.foreignLanguageOverrides).find(([, languages]) => languages.join() === 'en');
  assert.deepEqual(allowedExamLanguages(admissions, restricted[0]), ['en']);
  assert.equal(timedExamFor(data, language, 'az'), null);
});

test('foreign timed answers survive restoration with every original choice label', () => {
  const language = subjects.find((item) => item.id === 'foreign_language');
  for (const code of admissions.defaultLanguages) {
    const timed = timedExamFor(data, language, code);
    for (const { type } of timed.rows.filter(({ type }) => Array.isArray(type))) {
      for (const [index, choice] of type.entries()) {
        assert.equal(normalizeSheetChoice(choice, type), choice);
        assert.equal(normalizeSheetChoice(choice.toLowerCase(), type), choice);
        assert.equal(normalizeSheetChoice(String(index + 1), type), choice);
      }
    }
  }
  assert.equal(normalizeSheetChoice('  ', ['A', 'B']), '');
  assert.equal(normalizeSheetChoice('Z', ['A', 'B']), null);
  assert.equal(normalizeSheetChoice('3', ['A', 'B']), null);
  assert.equal(normalizeSheetChoice('Ç', ['a', 'b', 'c', 'ç']), 'ç');
  assert.equal(normalizeSheetChoice('ბ', ['ა', 'ბ', 'გ']), 'ბ');
});

test('actual timed foreign sheet restores uppercase answers as selected options, not saved notes', () => {
  const language = subjects.find((item) => item.id === 'foreign_language');
  const previousStorage = globalThis.localStorage;
  try {
    for (const code of admissions.defaultLanguages) {
      const timed = timedExamFor(data, language, code);
      const choices = timed.rows[0].type;
      const saved = { answers: [choices[0], choices[1]], notes: {}, formats: {},
        timedState: { phase: 'InProgress', done: false } };
      globalThis.localStorage = { getItem: () => JSON.stringify(saved) };
      const rendered = sheetView(timed.exam, { id: 'naec' }, { ...data, references: new Map() }, 'az', timed).html;
      assert.ok(rendered.includes(`value="${choices[0]}" selected`), code);
      assert.ok(rendered.includes(`value="${choices[1]}" selected`), code);
      assert.ok(!rendered.includes('practice.savedWritten'), code);
    }
  } finally {
    if (previousStorage === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = previousStorage;
  }
});


test('personal practice keeps exact foreign answer formats and duration without official state', () => {
  const language = subjects.find((item) => item.id === 'foreign_language');
  const previousStorage = globalThis.localStorage;
  try {
    const blueprint=timedExamFor(data,language,'en');
    const saved={answers:['a','Z'],notes:{},formats:{}};
    globalThis.localStorage={getItem:()=>JSON.stringify(saved)};
    const rendered=sheetView(blueprint.exam,{id:'naec'},{...data,references:new Map()},'az',undefined,blueprint).html;
    assert.equal((rendered.match(/data-row="/g)||[]).length,55);
    assert.ok(rendered.includes('value="A" selected'));
    assert.ok(rendered.includes('<p>Z</p>'));
    assert.ok(rendered.includes('data-native-practice'));
    assert.ok(rendered.includes('value="150" required'));
    assert.ok(!rendered.includes('data-timed-start'));
    assert.ok(!rendered.includes('data-timed-workspace'));
  }finally{
    if(previousStorage===undefined)delete globalThis.localStorage;
    else globalThis.localStorage=previousStorage;
  }
});
