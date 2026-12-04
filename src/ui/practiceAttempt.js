import { read, write } from '../services/storageService.js';
import { t } from '../i18n/i18n.js';
import { esc } from './dom.js';
import { actions, assetLink, labelFor, questionContent, subjectName, tx } from './practiceDom.js';
import { mountPaper, paperDocuments, paperPanel } from './paperReader.js';

function attemptStorage(track, kind, id) {
  const key = `practice:${track}:${kind}:${id}`;
  return {
    load: () => read(key),
    save: (value) => write(key, value),
  };
}

function shuffle(values, enabled) {
  const result = [...values];
  if (enabled) {
    for (let i = result.length - 1; i > 0; --i) {
      const j = Math.floor(Math.random() * (i + 1));
      [result[i], result[j]] = [result[j], result[i]];
    }
  }
  return result;
}

const isFullCredit = (question) => question.scoring_rule === 'full_credit_for_all_candidates';

function quizQuestions(quiz, data) {
  if (!quiz.usable_question_ids) return quiz.question_ids.map((id) => data.questions.get(id)).filter(Boolean);
  const ids = new Set([...quiz.usable_question_ids, ...(quiz.full_credit_question_ids ?? [])]);
  return [...ids].map((id) => data.references.get(id)).filter((q) => q && (q.correct_option_position != null || isFullCredit(q)));
}

function quizQuestion(q, index, attempt, lang) {
  const options = q.options ? attempt.options[q.id].map((id) => q.options.find((opt) => opt.id === id)) : [];
  const answer = attempt.answers[q.id];
  return `<fieldset class="practice-question" lang="${esc(q.language)}">
    <legend><span lang="${lang}">${tx('question', lang, { n: q.question_number ?? index + 1 })}</span>
      ${q.prompt ? `<span class="practice-prompt">${esc(q.prompt)}</span>` : ''}
    </legend>
    ${q.supportHint ? `<p class="meta" lang="${lang}">${tx('readTarget', lang)}</p>` : ''}
    ${options.length ? options.map((opt) => `<label class="practice-option">
      <input type="radio" name="${esc(q.id)}" value="${esc(opt.id)}" data-answer="${esc(q.id)}"${answer === opt.id ? ' checked' : ''}>
      <span>${esc(opt.text)}</span>
    </label>`).join('') : isFullCredit(q) ? `<p lang="${lang}">${tx('fullCredit', lang)}</p>` :
      q.choice_labels ? `<label class="field practice-position" lang="${lang}"><span>${tx('yourAnswer', lang)}</span>
        <select data-answer="${esc(q.id)}"><option value="">${tx('noAnswer', lang)}</option>${q.choice_labels.map((letter, i) =>
          `<option value="${i + 1}"${answer === String(i + 1) ? ' selected' : ''}>${esc(letter)}</option>`).join('')}</select></label>`
      : `<label class="field practice-position" lang="${lang}"><span>${tx('yourAnswer', lang)}</span>
      <input type="number" min="1" step="1" inputmode="numeric" data-answer="${esc(q.id)}" value="${esc(answer)}"></label>`}
  </fieldset>`;
}

function calculateScore(ordered, attempt) {
  return ordered.reduce((total, q) => {
    const correct = q.options ? q.correct_option_id : q.correct_option_position;
    return total + (isFullCredit(q) || attempt.answers[q.id] === String(correct) ? (q.score_points ?? 0) : 0);
  }, 0);
}

function quizResults(ordered, attempt, maximum, lang) {
  const score = calculateScore(ordered, attempt);
  const review = ordered.map((q, index) => {
    const answer = attempt.answers[q.id];
    const correct = q.options?.find((o) => o.id === q.correct_option_id)?.text
      ?? q.choice_labels?.[q.correct_option_position - 1] ?? q.correct_option_position;
    const picked = q.options?.find((o) => o.id === answer)?.text ?? q.choice_labels?.[Number(answer) - 1] ?? answer;
    return `<li class="card">
      <h3>${tx('question', lang, { n: q.question_number ?? index + 1 })}</h3>
      ${q.prompt ? `<p lang="${esc(q.language)}">${esc(q.prompt)}</p>` : ''}
      ${isFullCredit(q) ? `<p>${tx('fullCredit', lang)}</p>` : `<dl class="practice-facts">
        <div><dt>${tx('yourAnswer', lang)}</dt><dd>${picked ? esc(picked) : tx('noAnswer', lang)}</dd></div>
        <div><dt>${tx('correctAnswer', lang)}</dt><dd>${esc(correct)}</dd></div></dl>`}
      ${q.explanation && !isFullCredit(q) ? `<p lang="${esc(q.explanationLanguage)}">${esc(q.explanation)}</p>` : ''}
    </li>`;
  }).join('');
  return `<h2 id="quiz-result" tabindex="-1">${tx('score', lang, { score, total: maximum })}</h2>
    <p><button class="btn btn-quiet" type="button" data-quiz-retry>${tx('quizRetry', lang)}</button></p>
    <ol class="practice-list">${review}</ol>`;
}

export function examAssetLinks(exam, data, lang) {
  return actions([
    assetLink(data.assets.get(exam.paper_asset_id), 'examPaper', lang),
    ...exam.scoring_asset_ids.map((id) => assetLink(data.assets.get(id), 'scoringKey', lang)),
    ...exam.listening_audio_asset_ids.map((id) => assetLink(data.assets.get(id), 'audio', lang)),
    ...exam.writing_rubric_asset_ids.map((id) => assetLink(data.assets.get(id), 'rubric', lang)),
  ]);
}

export function quizView(quiz, track, data, lang) {
  const pdf = Boolean(quiz.usable_question_ids);
  const questions = quizQuestions(quiz, data);
  const playable = questions.filter((q) => !isFullCredit(q));
  const maximum = questions.reduce((total, q) => total + (q.score_points ?? 0), 0);
  const duration = quiz.time_limit_seconds;
  const storage = attemptStorage(track.id, 'quiz', quiz.id);
  const hasGeorgian = !pdf && questions.some((q) => data.translations[q.id]?.ka?.prompt);
  const body = `${pdf ? `<p>${tx('pdfInstructions', lang)}</p>` : ''}
  <p class="meta">${tx('questionsCount', lang, { n: questions.length })} · ${tx('points', lang)} ${maximum}
    ${duration ? ` · ${tx('minutes', lang)} ${Math.ceil(duration / 60)}` : ''}</p>
  ${hasGeorgian ? `<label class="field practice-current-language"><span>${tx('displayLanguage', lang)}</span>
    <select data-quiz-language><option value="original">${tx('useOriginal', lang)}</option>
    <option value="ka"${lang === 'ka' ? ' selected' : ''}>${tx('translation', lang)}</option></select></label>` : ''}
  <p class="notice notice--error" data-save-error role="status" hidden>${tx('storageUnavailable', lang)}</p>
  <div data-quiz-content></div>`;
  const documents = [{ key: 'examPaper', asset: data.assets.get(quiz.paper_asset_id) }];
  const html = pdf ? `<div class="practice-workspace">${paperPanel(documents, lang)}
    <section>${body}</section></div>` : body;

  return {
    html,
    mount(root) {
      const content = root.querySelector('[data-quiz-content]');
      const language = root.querySelector('[data-quiz-language]');
      const unmountPaper = mountPaper(root, lang);
      const saveError = root.querySelector('[data-save-error]');
      const byId = new Map(questions.map((q) => [q.id, q]));
      let attempt = storage.load();
      let interval;
      // A newly published quiz definition starts a new attempt if its question or option IDs changed.
      if (attempt && (attempt.order?.length !== questions.length || !attempt.order.every((id) => {
        const q = byId.get(id);
        const options = attempt.options?.[id] ?? [];
        return q && options.length === (q.options?.length ?? 0) && options.every((option) => q.options.some((o) => o.id === option));
      }))) attempt = null;

      const save = () => { saveError.hidden = storage.save(attempt); };
      function shutdown() { clearInterval(interval); }
      function finish(focusResult) {
        if (attempt.completed) return;
        attempt.completed = true;
        attempt.id ??= crypto.randomUUID();
        const title = quiz.labels ? labelFor(quiz, lang) : [subjectName(data, quiz.subject_id, lang), quiz.year].filter(Boolean).join(' · ');
        write(`quiz-history:${attempt.id}`, {
          track: track.id, quiz: quiz.id, title, at: new Date().toISOString(),
          score: calculateScore(questions, attempt), total: maximum,
        });
        save();
        draw();
        if (focusResult) content.querySelector('#quiz-result')?.focus();
      }
      function start() {
        attempt = {
          id: crypto.randomUUID(),
          order: shuffle(questions.map((q) => q.id), quiz.shuffle_questions),
          options: Object.fromEntries(questions.map((q) => [q.id, shuffle((q.options ?? []).map((o) => o.id), quiz.shuffle_options)])),
          answers: {},
          deadline: duration ? Date.now() + duration * 1000 : null,
          completed: false,
        };
        save();
        draw();
        content.querySelector('input, select, [data-quiz-finish]')?.focus();
      }
      function remaining() { return Math.max(0, Math.ceil((attempt.deadline - Date.now()) / 1000)); }
      function answered() { return playable.filter((q) => attempt.answers[q.id]).length; }
      function draw() {
        shutdown();
        if (!attempt) {
          content.innerHTML = `<button class="btn" type="button" data-quiz-start>${tx('quizStart', lang)}</button>`;
          content.querySelector('button').addEventListener('click', start);
          return;
        }
        if (!attempt.completed && attempt.deadline && remaining() === 0) {
          finish(false);
          return;
        }
        const ordered = attempt.order.map((id) => questionContent(byId.get(id), data, language?.value, lang));
        if (attempt.completed) {
          content.innerHTML = quizResults(ordered, attempt, maximum, lang)
            + (pdf ? actions([assetLink(data.assets.get(quiz.scoring_asset_id), 'scoringKey', lang)]) : '');
          content.querySelector('[data-quiz-retry]').addEventListener('click', start);
          return;
        }

        content.innerHTML = `<form novalidate>
          <div class="practice-quiz-status">
            <span data-answered role="status"></span>
            ${attempt.deadline ? `<span>${tx('timer', lang)} <strong data-clock role="timer"></strong></span>` : ''}
          </div>
          ${ordered.map((q, index) => quizQuestion(q, index, attempt, lang)).join('')}
          <button class="btn" type="submit" data-quiz-finish>${tx('quizFinish', lang)}</button>
        </form>`;
        const form = content.querySelector('form');
        const count = content.querySelector('[data-answered]');
        function updateCount() { count.textContent = t('practice.answered', lang, { n: answered(), total: playable.length }); }
        form.addEventListener('input', (event) => {
          const id = event.target.dataset.answer;
          if (!id) return;
          const answer = event.target.value;
          if (answer && (event.target.type !== 'number' || (Number.isInteger(Number(answer)) && Number(answer) > 0))) {
            attempt.answers[id] = event.target.type === 'number' ? String(Number(answer)) : answer;
          } else {
            delete attempt.answers[id];
          }
          save();
          updateCount();
        });
        form.addEventListener('submit', (event) => {
          event.preventDefault();
          finish(true);
        });
        updateCount();
        if (attempt.deadline) {
          const clock = content.querySelector('[data-clock]');
          const updateClock = () => {
            const seconds = remaining();
            clock.textContent = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
            if (seconds === 0) finish(true);
          };
          interval = setInterval(updateClock, 500);
          updateClock();
        }
      }

      language?.addEventListener('change', draw);
      draw();
      return () => { shutdown(); unmountPaper?.(); };
    },
  };
}

export function sheetView(exam, track, data, lang) {
  const storage = attemptStorage(track.id, 'sheet', exam.id);
  const recorded = storage.load();
  const alphabet = exam.exam_language === 'ka' ? [...'აბგდევზთ'] : exam.exam_language === 'az' ? [...'abcçdefğ'] : [...'abcdefgh'];
  const generalSkillsFour = (n) => (n >= 6 && n <= 15) || (n >= 26 && n <= 35) || (n >= 41 && n <= 46) || (n >= 61 && n <= 65);
  const questions = new Map([...data.references.values()].filter((q) => q.source.exam_id === exam.id)
    .map((q) => [q.question_number, q.question_type === 'open_response' ? 'written'
      : q.question_type === 'single_choice' ? q.choice_labels ?? alphabet.slice(0, exam.subject_id === 'general-skills' ? 5 : 4) : undefined]));
  if (exam.exam_language === 'az' && exam.subject_id === 'general-skills') {
    for (const n of questions.keys()) if (generalSkillsFour(n)) questions.set(n, alphabet.slice(0, 4));
  }
  // NAEC's scoring schemes use the same structure for these Georgian forms.
  const georgianSchemes = ['naec-2024-asset-57', 'naec-2025-asset-55', 'naec-2026-asset-55', 'naec-2026-asset-56', 'naec-2026-asset-57', 'naec-2026-asset-58'];
  if (exam.subject_id === 'georgian-language-literature' && exam.scoring_asset_ids.some((id) => georgianSchemes.includes(id))) {
    questions.set(1, 'written');
    for (let number = 2; number <= 11; ++number) questions.set(number, alphabet.slice(0, 4));
    questions.set(12, 'written');
  }
  const known = questions.size > 0;
  const answers = Array.isArray(recorded) ? [...recorded] : [...(recorded?.answers ?? [])];
  const formats = { ...recorded?.formats };
  const notes = { ...recorded?.notes };
  const count = Math.max(known ? Math.max(...questions.keys()) : 5, answers.length);
  for (let i = 0; i < count; ++i) {
    const type = questions.get(i + 1);
    const previous = String(answers[i] ?? '');
    if (type === 'written' || (!type && formats[i] === 'written')) { answers[i] = previous; continue; }
    const choices = type ?? alphabet;
    const normalized = previous.trim().toLowerCase();
    const letter = /^[1-8]$/.test(normalized) ? choices[Number(normalized) - 1] : normalized;
    if (choices.includes(letter) || !previous.trim()) answers[i] = letter ?? '';
    else if (!type) { formats[i] = 'written'; answers[i] = previous; }
    else { notes[i] = previous; answers[i] = ''; }
  }
  const row = (i) => {
    const type = questions.get(i + 1);
    const written = type === 'written' || (!type && formats[i] === 'written');
    return `<li><label class="field"><span>${tx('question', lang, { n: i + 1 })}</span>
      ${written ? `<textarea rows="2" data-row="${i}">${esc(answers[i])}</textarea>`
        : `<select class="sheet-choice" data-row="${i}"><option value="">${tx('noAnswer', lang)}</option>${(type ?? alphabet).map((letter) =>
          `<option value="${esc(letter)}"${answers[i] === letter ? ' selected' : ''}>${esc(letter)}</option>`).join('')}</select>`}</label>
      ${type ? '' : `<button class="sheet-mode" type="button" data-sheet-mode="${i}">${tx(written ? 'useChoice' : 'useWritten', lang)}</button>`}
      ${notes[i] ? `<details class="practice-detail"><summary>${tx('savedWritten', lang)}</summary><p>${esc(notes[i])}</p></details>` : ''}</li>`;
  };
  return {
    html: `<div class="practice-workspace">${paperPanel(paperDocuments(exam, data), lang)}
      <section class="card sheet-card"><h2>${tx('sheetTitle', lang)}</h2><p>${tx('sheetInstructions', lang)}</p>
      ${exam.listening_audio_asset_ids.length ? actions(exam.listening_audio_asset_ids.map((id) => assetLink(data.assets.get(id), 'audio', lang))) : ''}
      <p class="notice" data-save-error role="status" hidden>${tx('storageUnavailable', lang)}</p>
      <ol class="practice-list practice-sheet" data-sheet>${Array.from({ length: count }, (_, i) => row(i)).join('')}</ol>
      ${known ? '' : `<button class="btn btn-quiet" type="button" data-add-rows>${tx('addAnswers', lang)}</button>`}</section></div>`,
    mount(root) {
      const sheet = root.querySelector('[data-sheet]');
      const error = root.querySelector('[data-save-error]');
      const save = () => { error.hidden = storage.save({ answers, formats, notes }); };
      sheet.addEventListener('input', (e) => {
        if (e.target.dataset.row == null) return;
        answers[Number(e.target.dataset.row)] = e.target.value;
        save();
      });
      sheet.addEventListener('click', (event) => {
        const control = event.target.closest('[data-sheet-mode]');
        if (!control) return;
        const i = Number(control.dataset.sheetMode);
        if (formats[i] === 'written') {
          if (answers[i]) notes[i] = answers[i];
          answers[i] = '';
          delete formats[i];
        } else {
          formats[i] = 'written';
          answers[i] = notes[i] ?? answers[i];
          delete notes[i];
        }
        control.closest('li').outerHTML = row(i);
        sheet.querySelector(`[data-row="${i}"]`).focus();
        save();
      });
      root.querySelector('[data-add-rows]')?.addEventListener('click', () => {
        const start = answers.length;
        for (let i = start; i < start + 5; ++i) {
          answers.push('');
          sheet.insertAdjacentHTML('beforeend', row(i));
        }
        save();
        sheet.querySelector(`[data-row="${start}"]`)?.focus();
      });
      return mountPaper(root, lang);
    },
  };
}
