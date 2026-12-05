import { pick, t } from '../i18n/i18n.js';
import { getProgramNames, getPrograms, getSubjects, getUniversities } from '../services/dataService.js';
import { getPracticeData } from '../services/practiceData.js';
import { advanceSimulation, graceMs, officialMinutes, optionsFor, questionPages, recordAnswer, recordTime, sectionBounds, startSimulation, visitQuestion } from '../logic/simulation.js';
import { analyzeSimulation } from '../logic/simulationAnalysis.js';
import { esc } from './dom.js';
import { mountPaper, paperPanel } from './paperReader.js';
import { actions, externalLink, labelFor, pathFor } from './practiceDom.js';

const attemptKey = 'iph:simulation:2026:general-skills:az';
const naec = 'https://www.naec.ge';
const timing = naec + '/uploads/postData/2026/შეფასების კრიტერიუმები და მაქსიმალური ქულები/ერთიანი ეროვნული გამოცდები -  მაქსიმალური ქულები და დრო.pdf';
const rules = naec + '/uploads/postData/20-25/აბიტურიენტები-კრებულები/ზოგადი უნარები.pdf#page=102';
const handbook = 'https://edu.aris.ge/news/wp-content/uploads/2026/04/ცნობარი_2026_8.pdf';
const frame = (title, body) => `<div class="container page simulation-page"><h1>${title}</h1>${body}</div>`;
let previousMount = Promise.resolve();
const loadRun = () => {
  try { return JSON.parse(localStorage.getItem(attemptKey)); } catch { return null; }
};

export async function renderSimulation(lang, track) {
  const label = (key, vars) => t(`sim.${key}`, lang, vars);
  const tx = (key, vars) => esc(label(key, vars));
  let assets, topics, programs, universities, names, subjects;
  try {
    [{ assets, topics }, programs, universities, names, subjects] = await Promise.all([
      getPracticeData(track, ['archive', 'curriculum']), getPrograms(), getUniversities(), getProgramNames(), getSubjects(),
    ]);
  } catch {
    return frame(tx('title'), `<p class="notice" role="alert">${esc(t('error.load', lang))}</p>`);
  }
  const paper = assets.get('naec-2026-asset-102');
  const marking = assets.get('naec-2026-asset-103');
  if (!paper || !marking) return frame(tx('title'), `<p role="alert">${tx('notReady')}</p>`);
  const namesById = new Map(names.map((row) => [row.id, row.title]));
  const subjectsById = new Map(subjects.map((row) => [row.id, row.title]));
  const officialDocs = () => actions([
    externalLink(paper.url, label('booklet')), externalLink(timing, label('timing')), externalLink(rules, label('rules')),
  ]);
  const options = (rows, titleOf) => rows.map((row) => `<option value="${esc(row.id)}">${esc(titleOf(row))}</option>`).join('');
  const empty = '<option value="">—</option>';
  const picker = `<section class="card practice-block"><h2>${tx('admission')}</h2>
    <div class="practice-filters">
      <label class="field"><span>${tx('university')}</span><select data-sim-uni>${empty}${options(universities, (u) => pick(u.name, lang))}</select></label>
      <label class="field" data-sim-faculty-field hidden><span>${tx('faculty')}</span><select data-sim-faculty></select></label>
      <label class="field"><span>${tx('program')}</span><select data-sim-program disabled>${empty}</select></label>
    </div><p data-sim-requirements role="status"></p></section>`;
  const intro = `<p>${tx('local')}</p><p>${tx('rulesLocal')}</p>
    <p>${tx('format')}</p>${officialDocs()}
    <form data-sim-setup class="card"><label class="field"><span>${tx('timeMode')}</span>
      <select name="mode"><option value="official">${tx('official')}</option><option value="personal">${tx('personal')}</option></select></label>
      <div data-sim-personal class="practice-filters" hidden>
        ${['verbal', 'math'].map((section) => `<label class="field"><span>${tx(section)} · ${esc(t('practice.minutes', lang))}</span>
          <input name="${section}" type="number" min="95" max="240" value="95" required disabled></label>`).join('')}
      </div><button class="btn">${tx('start')}</button></form>${picker}`;
  return { html: frame(tx('title'), '<div data-simulation></div>'), mount(root) {
    const content = root.querySelector('[data-simulation]');
    const controller = new AbortController();
    const { signal } = controller;
    let run;
    let owns = false;
    let wantsFullscreen = document.fullscreenElement === root;
    let releaseLock;
    let tickId;
    let previousTick = Date.now();
    let stopPaper;
    const active = () => run && ['verbal', 'math', 'waiting'].includes(run.phase);
    const present = () => !document.hidden && (!wantsFullscreen || Boolean(document.fullscreenElement));
    const persist = () => {
      try { localStorage.setItem(attemptKey, JSON.stringify(run)); return true; }
      catch {
        const notice = content.querySelector('[data-sim-storage]');
        if (notice) notice.hidden = false;
        return false;
      }
    };

    function accountTime(now) {
      if (active() && !run.awayUntil && !document.hidden) {
        const until = run.phase === 'math' ? run.finalEnds : run.firstEnds;
        recordTime(run, Math.min(now, until) - previousTick);
      }
      previousTick = now;
    }

    function updatePresence() {
      if (!active() || !owns) return;
      const now = Date.now();
      const before = run.phase;
      // The last checkpoint was foreground time. Never credit time after a hidden tick.
      if (!present() && !run.awayUntil) {
        run.awayUntil = now + graceMs;
        previousTick = now;
      }
      advanceSimulation(run, now);
      if (active() && present() && run.awayUntil) {
        run.awayUntil = null;
        previousTick = now;
      }
      persist();
      if (before !== run.phase) draw();
      else updateClock();
    }

    function updateClock() {
      if (!active()) return;
      const duration = Math.max(0, Math.ceil(((run.phase === 'math' ? run.finalEnds : run.firstEnds) - Date.now()) / 1000));
      const timer = content.querySelector('[data-sim-clock]');
      if (timer) timer.textContent = `${Math.floor(duration / 60)}:${String(duration % 60).padStart(2, '0')}`;
      const warning = content.querySelector('[data-sim-away]');
      if (warning) {
        warning.hidden = !run.awayUntil;
        warning.textContent = run.awayUntil ? label('return', { n: Math.max(0, Math.ceil((run.awayUntil - Date.now()) / 1000)) }) : '';
      }
      content.querySelectorAll('button[data-sim-edit],select[data-sim-edit]').forEach((control) => { control.disabled = Boolean(run.awayUntil); });
    }

    function tick() {
      if (!active()) return;
      const now = Date.now();
      const before = run.phase;
      if (!present() && !run.awayUntil) run.awayUntil = now + graceMs;
      accountTime(now);
      advanceSimulation(run, now);
      persist();
      if (before !== run.phase) draw();
      else updateClock();
    }

    function park() {
      if (!active() || !owns) return;
      accountTime(Date.now());
      run.awayUntil ??= Date.now() + graceMs;
      persist();
    }

    function mountPicker() {
      const uni = content.querySelector('[data-sim-uni]');
      const faculty = content.querySelector('[data-sim-faculty]');
      const program = content.querySelector('[data-sim-program]');
      const status = content.querySelector('[data-sim-requirements]');
      const titleOf = (p) => p.title?.[lang] || namesById.get(p.core)?.[lang] || pick(p.name, lang);
      const facultyName = (p) => typeof p.faculty === 'string' ? p.faculty : pick(p.faculty, lang);
      const selected = () => programs.filter((p) => p.universityId === uni.value && p.code && p.verified);
      function listPrograms() {
        const available = selected().filter((p) => !faculty.value || facultyName(p) === faculty.value);
        program.innerHTML = empty + options(available, (p) => `${titleOf(p)} · ${p.code}`);
        program.disabled = !available.length;
        status.replaceChildren();
      }
      uni.addEventListener('change', () => {
        const faculties = [...new Set(selected().map(facultyName).filter(Boolean))];
        faculty.parentElement.hidden = !faculties.length;
        faculty.innerHTML = empty + options(faculties.map((name) => ({ id: name })), (row) => row.id);
        listPrograms();
      });
      faculty.addEventListener('change', listPrograms);
      program.addEventListener('change', () => {
        const choice = selected().find((p) => p.id === program.value);
        if (!choice) { status.replaceChildren(); return; }
        const subjects = (group) => choice.exams.filter((exam) => exam.group === group)
          .map((exam) => pick(subjectsById.get(exam.subjectId), lang)).filter(Boolean);
        const lists = [['fixed', 'required'], ['oneOf', 'alternatives']].map(([group,key]) =>
          subjects(group).length ? `<br>${tx(key)} · ${esc(subjects(group).join(', '))}` : '').join('');
        status.innerHTML = `${tx('programStatus', { code: choice.code })}${lists}<br>
          ${externalLink(handbook, label('handbook'), choice.handbookPage)} ·
          ${externalLink(naec + '/#/ge/post/3538', label('naecAnnouncement'))}`;
      });
    }

    function setup() {
      content.innerHTML = intro;
      mountPicker();
      const form = content.querySelector('[data-sim-setup]');
      const personal = content.querySelector('[data-sim-personal]');
      form.elements.mode.addEventListener('change', () => {
        personal.hidden = form.elements.mode.value !== 'personal';
        personal.querySelectorAll('input').forEach((input) => { input.disabled = personal.hidden; });
      });
      form.addEventListener('submit', (event) => {
        event.preventDefault();
        if (!owns) return;
        const mode = form.elements.mode.value;
        const minutes = ['verbal', 'math'].map((key) => form.elements[key].valueAsNumber);
        if (mode === 'personal' && minutes.some((m) => !Number.isInteger(m) || m < officialMinutes || m > 240)) return;
        run = startSimulation(mode, minutes, Date.now());
        previousTick = Date.now();
        if (root.requestFullscreen) root.requestFullscreen().then(() => { if (active()) wantsFullscreen = true; }).catch(() => {});
        draw();
        persist();
      });
    }

    function drawQuestions() {
      const question = content.querySelector('[data-sim-current]');
      const from = run.phase === 'math' ? 41 : 1;
      const range = Array.from({ length: 40 }, (_, i) => from + i);
      question.innerHTML = `<label class="field"><span>${tx('question', { n: run.current })}</span><select data-sim-edit data-sim-answer>
        <option value="">${tx('blank')}</option>${optionsFor(run.current).map((option) =>
          `<option value="${option}"${run.answers[run.current] === option ? ' selected' : ''}>${option}</option>`).join('')}</select></label>
        <nav class="simulation-questions" aria-label="${tx('questions')}">${range.map((n) =>
          `<button class="btn btn-quiet" type="button" data-sim-edit data-sim-number="${n}" aria-current="${n === run.current}">${n}${run.answers[n] ? ' ✓' : ''}</button>`).join('')}</nav>`;
      content.querySelector('.practice-paper')?.dispatchEvent(new CustomEvent('ips-paper-jump', { detail: questionPages[run.current - 1] }));
      updateClock();
    }

    function results() {
      const completed = run;
      content.innerHTML = `<p role="status">${tx('loading')}</p>`;
      fetch('data/naec/simulation-2026-key.json').then((response) => {
        if (!response.ok) throw new Error('Missing key');
        return response.json();
      }).then((key) => {
        if (signal.aborted || run !== completed) return;
        if (key.length !== 80 || key.some((answer, i) => !optionsFor(i + 1).includes(answer))) throw new Error('Invalid key');
        const review = analyzeSimulation(completed, key);
        const questionRows = (rows, showAnswers = false) => rows.map((row) => `<li>${tx('question', { n: row.n })} · ${tx(row.outcome)} ·
          ${tx('activity', { seconds: Math.round(row.active / 1000), returns: Math.max(0, row.visits - 1), changes: row.changes })}
          ${showAnswers ? `<br>${esc(t('practice.yourAnswer', lang))} · ${esc(row.answer || '–')} ·
            ${esc(t('practice.correctAnswer', lang))} · ${esc(row.correct)}` : ''}</li>`).join('');
        content.innerHTML = `<h2>${tx('score', { n: review.score })}</h2><p>${tx(completed.mode)}</p>
          <h3>${tx('topics')}</h3><ul>${review.topics.map((row) => {
            const id = 'general-skills.' + row.topic;
            return `<li><a href="${pathFor(track.id, 'curricula', 'general-skills', id)}">${esc(labelFor(topics.get(id), lang) || id)}</a> ·
              ${tx('topicStats', row)} · ${tx('activity', { ...row, seconds: Math.round(row.active / 1000) })}</li>`;
          }).join('')}</ul>
          ${review.longest.length ? `<h3>${tx('longest')}</h3><ol>${questionRows(review.longest)}</ol>` : ''}
          <details><summary>${tx('review')}</summary><ol>${questionRows(review.questions, true)}</ol></details>
          ${actions([externalLink(marking.url, label('key'))])}<button class="btn btn-quiet" data-sim-new>${tx('new')}</button>`;
        content.querySelector('[data-sim-new]').addEventListener('click', setup);
      }).catch(() => {
        if (!signal.aborted) content.innerHTML = `<p role="alert">${tx('notReady')}</p>`;
      });
    }

    function draw() {
      stopPaper?.();
      stopPaper = undefined;
      document.body.classList.toggle('simulation-active', Boolean(active()));
      if (!run) { setup(); return; }
      if (!active()) {
        if (wantsFullscreen && document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
        results();
        return;
      }
      const working = run.phase !== 'waiting';
      const section = run.phase === 'math' ? 1 : 0;
      content.innerHTML = `<div class="tile-actions"><h2>${tx(working ? run.phase : 'waiting')}</h2>
        <strong data-sim-clock role="timer"></strong></div>
        <p data-sim-storage role="alert" hidden>${esc(t('practice.storageUnavailable', lang))}</p>
        <p data-sim-away class="notice" role="status" hidden></p>
        <div class="tile-actions">${working ? `<button class="btn" data-sim-edit data-sim-submit>${tx('submit')}</button>` : ''}
        <button class="btn btn-quiet" data-sim-exit>${tx('exit')}</button>
        <button class="btn btn-quiet" data-sim-fullscreen${root.requestFullscreen ? '' : ' hidden'}>${tx('fullscreen')}</button></div>
        ${working ? `<div class="practice-workspace">${paperPanel([{ key: 'examPaper', asset: paper }], lang, true)}
        <section class="card" data-sim-current></section></div>` : ''}`;
      if (working) {
        stopPaper = mountPaper(content, lang, { first: sectionBounds[section][0], last: sectionBounds[section][1], page: questionPages[run.current - 1] });
        drawQuestions();
      }
      updateClock();
    }

    content.addEventListener('click', (event) => {
      if (!active() || !owns) return;
      const button = event.target.closest('button');
      if (!button) return;
      if (button.hasAttribute('data-sim-fullscreen')) {
        root.requestFullscreen?.().then(() => { wantsFullscreen = true; updatePresence(); }).catch(() => {});
        return;
      }
      tick();
      if (!button.isConnected || !active()) return;
      if (button.hasAttribute('data-sim-exit') && confirm(label('confirmExit'))) {
        run.phase = 'done';
      } else if (run.awayUntil) return;
      else if (button.hasAttribute('data-sim-submit') && confirm(label('confirmSection'))) {
        run.phase = run.phase === 'verbal' ? 'waiting' : 'done';
      } else if (button.dataset.simNumber) {
        const number = Number(button.dataset.simNumber);
        if (Math.floor((number - 1) / 40) !== Number(run.phase === 'math')) return;
        visitQuestion(run, number);
        persist();
        drawQuestions();
        content.querySelector('[data-sim-answer]').focus();
        return;
      } else return;
      persist();
      draw();
    }, { signal });
    content.addEventListener('change', (event) => {
      if (!event.target.matches('[data-sim-answer]') || !owns || !active()) return;
      const answer = event.target.value;
      tick();
      if (!event.target.isConnected || !active() || run.awayUntil) return;
      if (answer && !optionsFor(run.current).includes(answer)) return;
      recordAnswer(run, answer);
      persist();
      const button = content.querySelector(`[data-sim-number="${run.current}"]`);
      if (button) button.textContent = `${run.current}${answer ? ' ✓' : ''}`;
    }, { signal });
    document.addEventListener('visibilitychange', updatePresence, { signal });
    document.addEventListener('fullscreenchange', updatePresence, { signal });
    addEventListener('pagehide', park, { signal });
    addEventListener('pageshow', updatePresence, { signal });

    function begin() {
      if (signal.aborted) return;
      owns = true;
      run = loadRun();
      if (active()) {
        advanceSimulation(run, Date.now());
        if (active() && !document.hidden) run.awayUntil = null;
        persist();
      }
      previousTick = Date.now();
      draw();
      tickId = setInterval(tick, 500);
    }
    if (navigator.locks) {
      previousMount = previousMount.then(() => {
        if (signal.aborted) return;
        return navigator.locks.request(attemptKey, { ifAvailable: true }, async (lock) => {
          if (signal.aborted) return;
          if (!lock) { content.innerHTML = `<p class="notice" role="status">${tx('anotherTab')}</p>`; return; }
          begin();
          await new Promise((resolve) => { releaseLock = resolve; });
        });
      }).catch(() => { if (!signal.aborted) content.innerHTML = `<p role="alert">${tx('notReady')}</p>`; });
    } else begin();

    return () => {
      park();
      controller.abort();
      clearInterval(tickId);
      stopPaper?.();
      releaseLock?.();
      document.body.classList.remove('simulation-active');
    };
  } };
}
