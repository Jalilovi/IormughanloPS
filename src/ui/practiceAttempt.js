import { read, studyKeys, write } from '../services/storageService.js';
import { t } from '../i18n/i18n.js';
import { esc } from './dom.js';
import { actions, assetLink, externalLink, labelFor, questionContent, subjectName, tx, pathFor } from './practiceDom.js';
import { mountPaper, paperDocuments, paperPanel } from './paperReader.js';
import { sourceUrl } from './sourcePractice.js';
import { audioPlayer, mountQuizMaterial, quizMaterial } from './quizMaterial.js';
import { mountTimedSheet } from './timedSheet.js';
import { normalizeSheetChoice } from '../logic/sheetChoice.js';
import { officialNativePaperUrl } from '../logic/officialPaper.js';
import { nativePracticeClockMarkup, mountNativePracticeClock } from './nativePracticeClock.js';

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

export function quizQuestions(quiz, data) {
  if (!quiz.usable_question_ids) {
    const originals = [...new Set(quiz.question_ids)].map((id) => data.questions.get(id)).filter(Boolean);
    const sourced = new Map();
    for (const row of data.sourcePacks?.get(quiz.id)?.items ?? []) {
      const paper = sourceUrl(row.question, data);
      const audio = sourceUrl(row.audio, data);
      const needsAudio = quiz.id.startsWith('practice-foreign-') && row.item.startsWith('1.');
      if (!row.choices || !row.answer || !row.choices.includes(row.answer) || !paper || (needsAudio && !audio)) continue;
      const id = `source:${row.group}~${row.item}`;
      sourced.set(id, {
        id, language: row.language, score_points: 1, correct_option_id: row.answer,
        options: [...row.choices].map((choice) => ({ id: choice, text: choice })),
        documents: { paper, audio, context: sourceUrl(row.context, data) },
        sourceNumber: row.item,
      });
    }
    return [...originals, ...sourced.values()];
  }
  const ids = new Set([...quiz.usable_question_ids, ...(quiz.full_credit_question_ids ?? [])]);
  return [...ids].map((id) => data.references.get(id)).filter((q) => q && (q.correct_option_position != null || isFullCredit(q)));
}

// Match the question format already used by IPS's official answer sheets.
// Leave other, unverified numeric formats unrestricted.
export function practiceChoiceCount(q) {
  if (q.choice_labels?.length) return q.choice_labels.length;
  if (q.question_type !== 'single_choice' || !q.source?.exam_id) return null;
  if (/^naec-20(?:24|25|26)-mathematics-ka-/.test(q.source.exam_id)) return 4;
  if (/^naec-20(?:25|26)-general-skills-az-/.test(q.source.exam_id)) {
    const n = q.question_number;
    const four = (n >= 6 && n <= 15) || (n >= 26 && n <= 35) || (n >= 41 && n <= 46) || (n >= 61 && n <= 65);
    return four ? 4 : 5;
  }
  return null;
}

export function normalizePracticeAnswer(q, value) {
  if (typeof value !== 'string' || !value || isFullCredit(q)) return '';
  if (q.options) return q.options.some(o => o.id === value) ? value : '';
  if (q.choice_labels) return q.choice_labels.some((_, i) => String(i + 1) === value) ? value : '';
  const position = Number(value);
  const limit = practiceChoiceCount(q);
  return Number.isSafeInteger(position) && position > 0 && (!limit || position <= limit) ? String(position) : '';
}

function quizQuestion(q, index, attempt, lang) {
  const options = q.documents ? q.options : q.options ? attempt.options[q.id].map((id) => q.options.find((opt) => opt.id === id)) : [];
  const answer = normalizePracticeAnswer(q, attempt.answers[q.id]);
  const choiceCount = practiceChoiceCount(q);
  return `<fieldset class="practice-question" lang="${esc(q.language)}">
    <legend><span lang="${lang}">${tx('question', lang, { n: q.question_number ?? index + 1 })}</span>
      ${q.prompt ? `<span class="practice-prompt">${esc(q.prompt)}</span>` : ''}
    </legend>
    ${q.documents ? quizMaterial(q, lang) : ''}
    ${q.supportHint ? `<p class="meta" lang="${lang}">${tx('readTarget', lang)}</p>` : ''}
    ${options.length ? options.map((opt) => `<label class="practice-option">
      <input type="radio" name="${esc(q.id)}" value="${esc(opt.id)}" data-answer="${esc(q.id)}"${q.documents ? ' disabled data-source-required' : ''}${answer === opt.id ? ' checked' : ''}>
      <span>${esc(opt.text)}</span>
    </label>`).join('') : isFullCredit(q) ? `<p lang="${lang}">${tx('fullCredit', lang)}</p>` :
      (q.choice_labels || choiceCount) ? `<label class="field practice-position" lang="${lang}"><span>${tx('yourAnswer', lang)}</span>
        <select data-answer="${esc(q.id)}"><option value="">${tx('noAnswer', lang)}</option>${(q.choice_labels ?? Array.from({ length: choiceCount }, (_, i) => String(i + 1))).map((letter, i) =>
          `<option value="${i + 1}"${answer === String(i + 1) ? ' selected' : ''}>${esc(letter)}</option>`).join('')}</select></label>`
      : `<label class="field practice-position" lang="${lang}"><span>${tx('yourAnswer', lang)}</span>
      <input type="number" min="1" step="1" inputmode="numeric" data-answer="${esc(q.id)}" value="${esc(answer)}"></label>`}
  </fieldset>`;
}

function calculateScore(ordered, attempt) {
  return ordered.reduce((total, q) => {
    const correct = q.options ? q.correct_option_id : q.correct_option_position;
    return total + (isFullCredit(q) || normalizePracticeAnswer(q, attempt.answers[q.id]) === String(correct) ? (q.score_points ?? 0) : 0);
  }, 0);
}

function correctCount(ordered, attempt) {
  return ordered.filter((q) => !isFullCredit(q) &&
    normalizePracticeAnswer(q, attempt.answers[q.id]) === String(q.options ? q.correct_option_id : q.correct_option_position)).length;
}

function quizResults(ordered, attempt, maximum, lang) {
  const score = calculateScore(ordered, attempt);
  const review = ordered.map((q, index) => {
    const answer = normalizePracticeAnswer(q, attempt.answers[q.id]);
    const correct = q.options?.find((o) => o.id === q.correct_option_id)?.text
      ?? q.choice_labels?.[q.correct_option_position - 1] ?? q.correct_option_position;
    const picked = q.options?.find((o) => o.id === answer)?.text ?? q.choice_labels?.[Number(answer) - 1] ?? answer;
    return `<li class="card">
      <h3>${tx('question', lang, { n: q.question_number ?? index + 1 })}</h3>
      ${q.prompt ? `<p lang="${esc(q.language)}">${esc(q.prompt)}</p>` : ''}
      ${q.documents ? quizMaterial(q, lang) : ''}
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

export function quizAttemptSummary(questions, duration, lang) {
  const points = questions.reduce((sum, question) => sum + (question.score_points ?? 0), 0);
  return `${t('practice.questionsCount', lang, { n: questions.length })} · ${t('practice.points', lang)} ${points}${duration ? ` · ${t('practice.minutes', lang)} ${Math.ceil(duration / 60)}` : ''}`;
}

export function quizView(quiz, track, data, lang) {
  const pdf = Boolean(quiz.usable_question_ids);
  const questions = quizQuestions(quiz, data);
  const duration = quiz.time_limit_seconds;
  const storage = attemptStorage(track.id, 'quiz', quiz.id);
  const title = quiz.labels ? labelFor(quiz, lang) : [subjectName(data, quiz.subject_id, lang), quiz.year].filter(Boolean).join(' · ');
  const seenPrefix = `practice:${track.id}:seen:`;
  const seenKey = seenPrefix + quiz.id;
  const languages = pdf ? [] : ['az', 'ka', 'tr', 'en'].filter((code) => questions.some((q) => data.translations[q.id]?.[code]?.prompt));
  const modeButtons = pdf || (questions.length <= 10 && !duration) ? `<button class="btn" type="button" data-quiz-start="full">${tx('quizStart', lang)}</button>` :
    `<div class="tile-actions"><button class="btn" type="button" data-quiz-start="short">${tx('shortQuiz', lang, { n: Math.min(10, questions.length) })}</button>
    <button class="btn btn-quiet" type="button" data-quiz-start="full">${tx('fullQuiz', lang, { n: questions.length })}</button></div>`;
  const body = `${pdf ? `<p>${tx('pdfInstructions', lang)}</p>` : ''}
  <p class="meta" data-quiz-summary>${esc(quizAttemptSummary(questions, duration, lang))}</p>
  ${languages.length ? `<label class="field practice-current-language"><span>${tx('displayLanguage', lang)}</span>
    <select data-quiz-language><option value="original">${tx('useOriginal', lang)}</option>
    ${languages.map((code) => `<option value="${code}"${lang === code ? ' selected' : ''}>${tx(`languages.${code}`, lang)}</option>`).join('')}</select></label>` : ''}
  <p class="notice notice--error" data-save-error role="status" hidden>${tx('storageUnavailable', lang)}</p>
  <div data-quiz-content></div>`;
  const documents = [{ key: 'examPaper', asset: data.assets.get(quiz.paper_asset_id) }];
  const html = pdf ? `<div class="practice-workspace">${paperPanel(documents, lang)}
    <section>${body}</section></div>` : body;

  return {
    html,
    mount(root) {
      const content = root.querySelector('[data-quiz-content]');
      const summary = root.querySelector('[data-quiz-summary]');
      const language = root.querySelector('[data-quiz-language]');
      const unmountPaper = mountPaper(root, lang);
      const panel = root.querySelector('.practice-paper');
      function enableStart(){
        if(pdf)content.querySelectorAll('[data-quiz-start],[data-quiz-retry]').forEach(b=>{b.disabled=panel?.dataset.ready!=='true'});
      }
      panel?.addEventListener('ips-ready',enableStart);
      panel?.addEventListener('ips-loading',enableStart);
      const saveError = root.querySelector('[data-save-error]');
      const byId = new Map(questions.map((q) => [q.id, q]));
      let attempt = storage.load();
      let interval;
      let unmountMaterial;
      // Older attempts keep their original size when the question bank grows.
      if (!pdf && attempt && !attempt.mode && Array.isArray(attempt.order)) {
        for (const id of attempt.order) {
          if (!byId.has(id) && data.questions.has(id)) byId.set(id, data.questions.get(id));
        }
      }
      if (attempt && (!Array.isArray(attempt.order) || !attempt.order.length || new Set(attempt.order).size !== attempt.order.length || !attempt.order.every((id) => {
        const q = byId.get(id);
        const options = attempt.options?.[id] ?? [];
        return q && options.length === (q.options?.length ?? 0) && options.every((option) => q.options.some((o) => o.id === option));
      }))) attempt = null;

      const save = () => {
        attempt.updatedAt = new Date().toISOString();
        attempt.title = title;
        saveError.hidden = storage.save(attempt);
      };
      const selectedQuestions = () => attempt.order.map((id) => byId.get(id));
      function shutdown() { clearInterval(interval); }
      function finish(focusResult) {
        if (attempt.completed) return;
        attempt.completed = true;
        attempt.id ??= crypto.randomUUID();
        const selected = selectedQuestions();
        write(`quiz-history:${attempt.id}`, {
          verified: false, track: track.id, quiz: quiz.id, title, at: new Date().toISOString(),
          score: calculateScore(selected, attempt), total: selected.reduce((n, q) => n + (q.score_points ?? 0), 0),
          correct: correctCount(selected, attempt), questionCount: selected.filter((q) => !isFullCredit(q)).length,
        });
        save();
        draw();
        if (focusResult) content.querySelector('#quiz-result')?.focus();
      }
      function start(mode) {
        if ((pdf && panel?.dataset.ready!=='true') || (attempt&&!attempt.completed)) return;
        const ids = shuffle(questions.map((q) => q.id), quiz.shuffle_questions);
        const seen = new Set(mode === 'short' ? studyKeys(seenPrefix).flatMap((key) => {
          const row = read(key, []);
          return Array.isArray(row) ? row : [];
        }) : []);
        const order = mode === 'short' ? [...ids.filter((id) => !seen.has(id)), ...ids.filter((id) => seen.has(id))].slice(0, 10) : ids;
        attempt = {
          id: crypto.randomUUID(),
          mode,
          order,
          options: Object.fromEntries(order.map((id) => [id, shuffle((byId.get(id).options ?? []).map((o) => o.id), quiz.shuffle_options)])),
          answers: {},
          deadline: duration && mode === 'full' ? Date.now() + duration * 1000 : null,
          completed: false,
        };
        if (!pdf) {
          const previous = read(seenKey, []);
          write(seenKey, [...new Set([...(Array.isArray(previous) ? previous : []), ...order])]);
        }
        save();
        draw();
        const firstQuestion = content.querySelector('.practice-question');
        if (firstQuestion) {
          firstQuestion.tabIndex = -1;
          firstQuestion.focus();
        }
      }
      function remaining() { return Math.max(0, Math.ceil((attempt.deadline - Date.now()) / 1000)); }
      function mountModes() {
        content.querySelectorAll('[data-quiz-start]').forEach((button) => {
          button.addEventListener('click', () => start(button.dataset.quizStart));
        });
      }
      function draw() {
        shutdown();
        unmountMaterial?.();
        unmountMaterial = undefined;
        if (summary) summary.textContent = quizAttemptSummary(attempt ? selectedQuestions() : questions, attempt ? (attempt.deadline ? duration : null) : duration, lang);
        if (!attempt) {
          content.innerHTML = modeButtons;
          mountModes();
          enableStart();
          return;
        }
        if (!attempt.completed && attempt.deadline && remaining() === 0) {
          finish(false);
          return;
        }
        const ordered = selectedQuestions().map((q) => questionContent(q, data, language?.value, lang));
        if (attempt.completed) {
          content.innerHTML = quizResults(ordered, attempt, ordered.reduce((n, q) => n + (q.score_points ?? 0), 0), lang)
            + (pdf ? actions([assetLink(data.assets.get(quiz.scoring_asset_id), 'scoringKey', lang)]) : modeButtons);
          const retry = content.querySelector('[data-quiz-retry]');
          enableStart();
          if (pdf) retry.addEventListener('click', () => start('full'));
          else { retry.parentElement.remove(); mountModes(); }
          unmountMaterial = mountQuizMaterial(content, lang);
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
        unmountMaterial = mountQuizMaterial(content, lang);
        const count = content.querySelector('[data-answered]');
        const playable = ordered.filter((q) => !isFullCredit(q));
        function updateCount() {
          count.textContent = t('practice.answered', lang, { n: playable.filter((q) => normalizePracticeAnswer(q, attempt.answers[q.id])).length, total: playable.length });
        }
        form.addEventListener('input', (event) => {
          if(attempt.deadline && !remaining()){finish(true);return;}
          const id = event.target.dataset.answer;
          if (!id || event.target.disabled) return;
          const q = byId.get(id);
          if (!q) return;
          const answer = normalizePracticeAnswer(q, event.target.value);
          if (answer) attempt.answers[id] = answer;
          else delete attempt.answers[id];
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
      return () => { shutdown(); unmountMaterial?.(); unmountPaper?.(); };
    },
  };
}

export function sheetView(exam, track, data, lang, timed, practiceBlueprint) {
  const blueprint=timed??(practiceBlueprint?.exam?.id===exam.id?practiceBlueprint:undefined);
  const timedKey = `simulation:${track.id}:${exam.id}`;
  const storage = timed ? { load: () => read(timedKey), save: (value) => write(timedKey, value) }
    : attemptStorage(track.id, 'sheet', exam.id);
  const recorded = storage.load();
  const alphabet = exam.exam_language === 'ka' ? [...'აბგდევზთ'] : exam.exam_language === 'az' ? [...'abcçdefğ'] : [...'abcdefgh'];
  const generalSkillsFour = (n) => (n >= 6 && n <= 15) || (n >= 26 && n <= 35) || (n >= 41 && n <= 46) || (n >= 61 && n <= 65);
  const questions = new Map([...data.references.values()].filter((q) => q.source.exam_id === exam.id)
    .map((q) => [q.question_number, q.question_type === 'open_response' ? 'written'
      : q.question_type === 'single_choice' ? q.choice_labels ?? alphabet.slice(0, exam.subject_id === 'general-skills' ? 5 : 4) : undefined]));
  if (exam.exam_language === 'az' && exam.subject_id === 'general-skills') {
    for (const n of questions.keys()) if (generalSkillsFour(n)) questions.set(n, alphabet.slice(0, 4));
  }
  for (const [index] of (exam.verifiedAnswers ?? []).entries()) questions.set(index + 1, exam.choiceLabels);
  // NAEC's scoring schemes use the same structure for these Georgian forms.
  const georgianSchemes = ['naec-2024-asset-57', 'naec-2025-asset-55', 'naec-2026-asset-55', 'naec-2026-asset-56', 'naec-2026-asset-57', 'naec-2026-asset-58'];
  if (exam.subject_id === 'georgian-language-literature' && exam.scoring_asset_ids.some((id) => georgianSchemes.includes(id))) {
    questions.set(1, 'written');
    for (let number = 2; number <= 11; ++number) questions.set(number, alphabet.slice(0, 4));
    questions.set(12, 'written');
  }
  if (blueprint) {
    questions.clear();
    blueprint.rows.forEach((question, index) => questions.set(index + 1, question.type));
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
    const letter = normalizeSheetChoice(previous, choices);
    if (letter !== null) answers[i] = letter;
    else if (!type) { formats[i] = 'written'; answers[i] = previous; }
    else { notes[i] = previous; answers[i] = ''; }
  }
  const row = (i) => {
    const type = questions.get(i + 1);
    const written = type === 'written' || (!type && formats[i] === 'written');
    return `<li><label class="field"><span>${tx('question', lang, { n: blueprint?.rows[i]?.label ?? i + 1 })}</span>
      ${written ? `<textarea maxlength="10000" rows="2" data-row="${i}">${esc(answers[i])}</textarea>`
        : `<select class="sheet-choice" data-row="${i}"><option value="">${tx('noAnswer', lang)}</option>${(type ?? alphabet).map((letter) =>
          `<option value="${esc(letter)}"${answers[i] === letter ? ' selected' : ''}>${esc(letter)}</option>`).join('')}</select>`}</label>
      ${type ? '' : `<button class="sheet-mode" type="button" data-sheet-mode="${i}">${tx(written ? 'useChoice' : 'useWritten', lang)}</button>`}
      ${notes[i] ? `<details class="practice-detail"><summary>${tx('savedWritten', lang)}</summary><p>${esc(notes[i])}</p></details>` : ''}</li>`;
  };
  const sim = (key) => esc(t(`sim.${key}`, lang));
  const documents = paperDocuments(exam, data);
  const nativePractice = !timed && Boolean(officialNativePaperUrl(documents[0]?.asset?.url));
  const audio = timed ? exam.listening_audio_asset_ids.map((id) => audioPlayer(data.assets.get(id)?.url, lang, false)).join('')
    : actions(exam.listening_audio_asset_ids.map((id) => assetLink(data.assets.get(id), 'audio', lang)));
  const workspace = `<nav class="sheet-jump" aria-label="${tx('officialDocuments', lang)}">
      <button type="button" class="btn btn-quiet" data-sheet-jump=".practice-paper">${tx('examPaper', lang)}</button>
      <button type="button" class="btn btn-quiet" data-sheet-jump=".sheet-card">${tx('sheetTitle', lang)}</button></nav>
      <div class="practice-workspace">${paperPanel(timed ? documents.slice(0, 1) : documents, lang, Boolean(timed))}
      <section class="card sheet-card"><h2>${tx('sheetTitle', lang)}</h2><p>${tx('sheetInstructions', lang)}</p>
      ${exam.officialLinks ?? ''}
      ${exam.verifiedAnswers?.length ? `<div class="tile-actions"><button class="btn" type="button" data-sheet-grade>${tx('gradeChoices', lang)}</button>
        <span data-sheet-score role="status"></span></div>` : ''}
      ${audio}
      <p class="notice" data-save-error role="status" hidden>${tx('storageUnavailable', lang)}</p>
      ${timed ? '<fieldset class="timed-sheet-fields" data-sheet-fields>' : ''}
      <ol class="practice-list practice-sheet" data-sheet>${Array.from({ length: count }, (_, i) => row(i)).join('')}</ol>
      ${timed ? '</fieldset>' : ''}
      ${known && !exam.allowMore ? '' : `<button class="btn btn-quiet" type="button" data-add-rows>${tx('addAnswers', lang)}</button>`}</section></div>`;
  return {
    html: timed ? `<section class="card sim-panel" data-timed-start>
        <p>${timed.durationMin} ${tx('minutes', lang)} · ${sim('official')}</p>
        <p>${sim('writtenInstructions')}</p><p>${sim('rulesLocal')}</p>
        <button type="button" class="btn">${sim('start')}</button></section>
      <div class="sim-controls timed-sheet-bar"><strong data-timed-clock role="timer" hidden></strong>
        <button type="button" class="btn" data-timed-finish hidden>${sim('submit')}</button></div>
      <p class="notice" data-timed-away role="status" hidden></p>
      <section class="card sim-panel" data-timed-result hidden><h2 tabindex="-1">${sim('timedSubmitted')}</h2>
        <p>${sim('timedReview')}</p>
        ${actions(documents.slice(1).map(({ key, asset }) => assetLink(asset, key, lang)))}
        <button type="button" class="btn btn-quiet" data-timed-retry>${sim('new')}</button></section>
      <div data-timed-workspace hidden>${workspace}</div>` : (nativePractice?nativePracticeClockMarkup(lang,exam.subject_id==='general-skills'?190:(blueprint?.durationMin??60)):'')+workspace,
    mount(root) {
      const sheet = root.querySelector('[data-sheet]');
      const error = root.querySelector('[data-save-error]');
      const score = root.querySelector('[data-sheet-score]');
      let timedState = recorded?.timedState ?? null;
      const save = () => { error.hidden = storage.save({ answers, formats, notes, ...(timed ? { timedState } : {}) }); };
      root.querySelectorAll('[data-sheet-jump]').forEach((button) => {
        button.addEventListener('click', () => {
          const heading = root.querySelector(`${button.dataset.sheetJump} h2`);
          heading.tabIndex = -1;
          heading.focus();
          heading.scrollIntoView({ block: 'start' });
        });
      });
      root.querySelector('[data-sheet-grade]')?.addEventListener('click', () => {
        const total = exam.verifiedAnswers.length;
        const points = exam.verifiedAnswers.filter((answer, index) => answers[index] === answer).length;
        score.textContent = t('practice.score', lang, { score: points, total });
      });
      sheet.addEventListener('input', (e) => {
        if (e.target.dataset.row == null) return;
        if(timed && (!timedState || timedState.done || timedState.awayUntil || Date.now()>=timedState.deadline))return;
        answers[Number(e.target.dataset.row)] = e.target.value;
        if (score) score.textContent = '';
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
      if (!timed) {
        const stopPaper=mountPaper(root,lang,undefined,nativePractice);
        const stopPractice=nativePractice?mountNativePracticeClock(root,lang):undefined;
        return ()=>{stopPractice?.();stopPaper?.();};
      }
      return mountTimedSheet(root, lang, timed.durationMin, () => timedState, (next) => {
        timedState = next;
        save();
      }, (prepared) => mountPaper(root, lang, {prepared, examPhase: () => timedState?.done ? (timedState.phase === 'Expired' ? 'Expired' : 'Completed') : (timedState?.phase ?? 'InProgress')}), () => {
        answers.fill('');
        sheet.innerHTML = Array.from({ length: count }, (_, i) => row(i)).join('');
        save();
      }, pathFor(track.id,'sheet',exam.id));
    },
  };
}
