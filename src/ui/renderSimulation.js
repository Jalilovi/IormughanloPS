import { prepareExam } from './examReady.js';
import { accountState } from '../services/accountService.js';
import { asset } from '../router.js';
import { pick, t } from '../i18n/i18n.js';
import { getProgramNames, getPrograms, getSubjects, getUniversities } from '../services/dataService.js';
import { getPracticeData } from '../services/practiceData.js';
import { advanceSimulation, graceMs, officialMinutes, optionsFor, questionPages, recordAnswer, recordTime, resumeSimulation, sectionBounds, startSimulation, submitSimulationSection, visitQuestion } from '../logic/simulation.js';
import { analyzeSimulation } from '../logic/simulationAnalysis.js';
import { allowedExamLanguages, naecTimes, programHandbook, timedExamFor } from '../logic/programExams.js';
import { esc } from './dom.js';
import { mountPaper, paperPanel } from './paperReader.js';
import { actions, externalLink, labelFor, languageName, pathFor } from './practiceDom.js';

const guestAttempt = 'iph:simulation:2026:general-skills:az';
const rules = 'https://www.naec.ge/uploads/postData/20-25/აბიტურიენტები-კრებულები/ზოგადი უნარები.pdf#page=102';

const frame = (title, body) => `<div class="container page simulation-page"><h1>${title}</h1>${body}</div>`;
let previousMount = Promise.resolve();
const loadRun = (attemptKey) => {
  try { return JSON.parse(localStorage.getItem(attemptKey)); } catch { return null; }
};

export async function renderSimulation(lang, track, showGeneral = false) {
  const label = (key, vars) => t(`sim.${key}`, lang, vars);
  const tx = (key, vars) => esc(label(key, vars));
  let data, admissions, programs, universities, names, subjects;
  try {
    [data, programs, universities, names, subjects, admissions] = await Promise.all([
      getPracticeData(track, ['archive', 'curriculum']), getPrograms(), getUniversities(), getProgramNames(), getSubjects(),
      fetch(asset('data/naec/admission-languages-2026.json')).then((response) => {
        if (!response.ok) throw new Error('Missing admissions data');
        return response.json();
      }),
    ]);
  } catch {
    return frame(tx('title'), `<p class="notice" role="alert">${esc(t('error.load', lang))}</p>`);
  }
  const paper = data.assets.get('naec-2026-asset-102');
  const marking = data.assets.get('naec-2026-asset-103');
  if (!paper || !marking) return frame(tx('title'), `<p role="alert">${tx('notReady')}</p>`);
  const namesById = new Map(names.map((row) => [row.id, row.title]));
  const subjectsById = new Map(subjects.map((row) => [row.id, row]));
  const officialDocs = () => actions([
    externalLink(paper.url, label('booklet')), externalLink(naecTimes, label('timing')), externalLink(rules, label('rules')),
  ]);
  const options = (rows, titleOf) => rows.map((row) => `<option value="${esc(row.id)}">${esc(titleOf(row))}</option>`).join('');
  const empty = '<option value="">—</option>';
  const picker = `<section class="card practice-block"><h2>${tx('admission')}</h2>
    <div class="practice-filters">
      <label class="field"><span>${tx('university')}</span><select data-sim-uni>${empty}${options(universities, (u) => pick(u.name, lang))}</select></label>
      <label class="field" data-sim-faculty-field hidden><span>${tx('faculty')}</span><select data-sim-faculty></select></label>
      <label class="field"><span>${tx('program')}</span><select data-sim-program disabled>${empty}</select></label>
    </div><div data-sim-requirements aria-live="polite"></div></section>`;
  const intro = `${picker}<details class="card sim-panel"><summary>${tx('generalTrack')}</summary>
    <p>${tx('archiveDeliberate')}</p><p>${tx('local')}</p><p>${tx('rulesLocal')}</p>
    <p>${tx('format')}</p>${officialDocs()}
    <form data-sim-setup class="card"><label class="field"><span>${tx('timeMode')}</span>
      <select name="mode"><option value="official">${tx('official')}</option><option value="personal">${tx('personal')}</option></select></label>
      <div data-sim-personal class="practice-filters" hidden>
        ${['verbal', 'math'].map((section) => `<label class="field"><span>${tx(section)} · ${esc(t('practice.minutes', lang))}</span>
          <input name="${section}" type="number" min="95" max="240" value="95" required disabled></label>`).join('')}
      </div><button class="btn">${tx('start')}</button></form></details>`;
  return { html: frame(tx('title'), '<div data-simulation></div>'), mount(root) {
    const content = root.querySelector('[data-simulation]');
    const owner=accountState().user?.id;
    const selectedProgramKey='iph:simulation:program'+(owner?':'+owner:'');
    const attemptKey=owner ? guestAttempt+':'+owner : guestAttempt;
    let ready;
    const controller = new AbortController();
    const { signal } = controller;
    let run;
    let owns = false;
    let releaseLock;
    let tickId;
    let previousTick = Date.now();
    let stopPaper;
    const active = () => run && ['verbal', 'math', 'waiting'].includes(run.phase);
    const present = () => !document.hidden && document.hasFocus();
    const persist = () => {
      try { localStorage.setItem(attemptKey, JSON.stringify(run)); return true; }
      catch {
        const notice = content.querySelector('[data-sim-storage]');
        if (notice) notice.hidden = false;
        return false;
      }
    };

    function accountTime(now) {
      if (active() && !run.awayUntil && present()) {
        const until = run.phase === 'math' ? run.finalEnds : run.firstEnds;
        recordTime(run, Math.min(now, until) - previousTick);
      }
      previousTick = now;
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
      const foreground = present();
      if (!foreground) run.awayUntil ??= now + graceMs;
      accountTime(now);
      advanceSimulation(run, now);
      if (active() && foreground) {
        run.awayUntil = null;
        run.lastSeenAt = now;
      }
      persist();
      if (before !== run.phase) draw();
      else updateClock();
    }

    function park() {
      if (!active() || !owns) return;
      const now = Date.now();
      accountTime(now);
      run.awayUntil ??= now + graceMs;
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
      function listFaculties() {
        const faculties = [...new Set(selected().map(facultyName).filter(Boolean))];
        faculty.parentElement.hidden = !faculties.length;
        faculty.innerHTML = empty + options(faculties.map((name) => ({ id: name })), (row) => row.id);
        listPrograms();
      }
      uni.addEventListener('change', listFaculties);
      faculty.addEventListener('change', listPrograms);
      function showProgram() {
        const choice = selected().find((p) => p.id === program.value);
        if (!choice) { status.replaceChildren(); return; }
        try { sessionStorage.setItem(selectedProgramKey, choice.id); } catch { /* optional */ }
        const institution = universities.find((u) => u.id === choice.universityId);
        const website = institution?.website && (/^https?:\/\//i.test(institution.website) ? institution.website : `https://${institution.website}`);
        function examCard(requirement) {
          const subject = subjectsById.get(requirement.subjectId);
          const foreign = requirement.subjectId === 'foreign_language';
          const available = subject ? (foreign ? allowedExamLanguages(admissions, choice.code) : ['ka']).map((locale) => {
            const entry = timedExamFor(data, subject, locale);
            if (!entry) return '';
            const title = foreign ? languageName(locale, lang) : label('openTimed');
            return `<a class="btn btn-quiet" href="${pathFor(track.id, 'simulation-exam', entry.exam.id)}">${esc(title)}</a>`;
          }).filter(Boolean).join('') : '';
          return `<li class="card sim-exam-card">
            <h4>${esc(pick(subject?.title, lang) || requirement.subjectId)}</h4>
            <p class="meta">${[
              Number.isFinite(requirement.minPercent) ? tx('threshold', { n: requirement.minPercent }) : '',
              subject?.durationMin ? `${subject.durationMin} ${esc(t('practice.minutes', lang))}` : '',
            ].filter(Boolean).join(' · ')}</p>
            ${available ? `<div class="sim-controls">${available}</div>`
              : `<p>${tx(requirement.subjectId === 'creative_tour' ? 'creativeExam' : 'notReady')}</p>${requirement.subjectId === 'creative_tour' ? externalLink(website, label('universitySite')) : ''}`}
          </li>`;
        }
        const groups = [['fixed', 'required'], ['oneOf', 'alternatives']].map(([group, key]) => {
          const requirements = choice.exams.filter((exam) => exam.group === group);
          return requirements.length ? `<section class="sim-exam-group"><h3>${tx(key)}</h3>
            ${group === 'oneOf' ? `<p class="meta">${tx('oneRequired')}</p>` : ''}
            <ul class="sim-exam-grid">${requirements.map(examCard).join('')}</ul></section>` : '';
        }).join('');
        status.innerHTML = `<p class="meta">${tx('programStatus', { code: choice.code })}</p>${groups}
          ${actions([externalLink(programHandbook, label('handbook'), choice.handbookPage), externalLink(naecTimes, label('timing'))])}`;
      }
      program.addEventListener('change', showProgram);
      let saved;
      try { saved = sessionStorage.getItem(selectedProgramKey); } catch { /* optional */ }
      const last = programs.find((p) => p.id === saved && p.verified);
      if (last) { uni.value = last.universityId; listFaculties(); program.value = last.id; showProgram(); }
    }

    function setup(openGeneral = false) {
      content.innerHTML = intro;
      mountPicker();
      const form = content.querySelector('[data-sim-setup]');
      form.closest('details').open = openGeneral;
      ready?.close();
      const practiceExam=[...data.exams.values()].find(exam=>exam.paper_asset_id==='naec-2026-asset-102');
      const practiceHref=practiceExam?pathFor(track.id,'sheet',practiceExam.id):undefined;
      ready=prepareExam(form.querySelector('button'),paper.url,lang,questionPages[0],99,practiceHref);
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
        if(ready.machine.state.phase!=='Ready')return;
        const now=Date.now();
        run = startSimulation(mode, minutes, now);
        run.session=ready.machine.transition('start',now,run.finalEnds-now);
        previousTick = Date.now();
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
      if(run.session?.phase==='InProgress'){
        run.session.phase=Date.now()>=run.finalEnds?'Expired':'Completed';
        persist();
      }
      content.innerHTML = `<p role="status">${tx('loading')}</p>`;
      fetch(asset('data/naec/simulation-2026-key.json')).then((response) => {
        if (!response.ok) throw new Error('Missing key');
        return response.json();
      }).then((key) => {
        if (signal.aborted || run !== completed) return;
        if (key.length !== 80 || key.some((answer, i) => !optionsFor(i + 1).includes(answer))) throw new Error('Invalid key');
        const review = analyzeSimulation(completed, key);
        const totals = { correct: review.score, wrong: 0, blank: 0 };
        for (const item of review.questions) if (item.outcome !== 'correct') totals[item.outcome]++;
        const activity = (row, returns) => tx('activity', {
          seconds: Math.round(row.active / 1000), returns, changes: row.changes,
        });
        const topicRows = (rows) => rows.map((row) => {
          const id = 'general-skills.' + row.topic;
          return `<li><a href="${pathFor(track.id, 'curricula', 'general-skills', id)}">${esc(labelFor(data.topics.get(id), lang) || id)}</a>
            <p class="meta">${tx('topicStats', row)}</p><p class="meta">${activity(row, row.returns)}</p></li>`;
        }).join('');
        const reviewRows = (rows) => rows.map((row) => `<li>
          <div class="sim-result-row"><strong>${tx('question', { n: row.n })}</strong>
            <span class="sim-outcome sim-outcome--${row.outcome}">${tx(row.outcome)}</span></div>
          <dl class="sim-answer-pair"><div><dt>${esc(t('practice.yourAnswer', lang))}</dt><dd>${esc(row.answer || '–')}</dd></div>
            <div><dt>${esc(t('practice.correctAnswer', lang))}</dt><dd>${esc(row.correct)}</dd></div></dl>
          <p class="meta">${activity(row, Math.max(0, row.visits - 1))}</p>
          </li>`).join('');
        content.innerHTML = `<section class="card sim-result-header" aria-labelledby="sim-result-title">
            <div><h2 id="sim-result-title" tabindex="-1">${tx('score', { n: review.score })}</h2><p>${tx(completed.mode)}</p></div>
            <dl class="sim-result-counts">${Object.entries(totals).map(([key, count]) =>
              `<div class="sim-outcome sim-outcome--${key}"><dt>${tx(key)}</dt><dd>${count}</dd></div>`).join('')}</dl>
          </section>
          <div class="sim-result-columns">
            <section class="card sim-panel"><h3>${tx('topics')}</h3>
              <ul class="sim-result-list">${topicRows(review.topics.slice(0, 3))}</ul>
              <details><summary>${tx('moreTopics')}</summary><ul class="sim-result-list">${topicRows(review.topics.slice(3))}</ul></details>
            </section>
            ${review.longest.length ? `<section class="card sim-panel"><h3>${tx('longest')}</h3><ul class="sim-result-list">
              ${review.longest.map((row) => `<li class="sim-result-row"><span>${tx('question', { n: row.n })}</span>
                <span class="meta">${tx('seconds', { n: Math.round(row.active / 1000) || '<1' })}</span></li>`).join('')}
            </ul></section>` : ''}
          </div>
          <details class="card sim-panel"><summary>${tx('review')}</summary><div class="sim-result-columns">
            <section><h3>${tx('verbal')}</h3><ol class="sim-result-list">${reviewRows(review.questions.slice(0, 40))}</ol></section>
            <section><h3>${tx('math')}</h3><ol class="sim-result-list">${reviewRows(review.questions.slice(40))}</ol></section>
          </div></details>
          <div class="sim-controls"><button class="btn" data-sim-new>${tx('new')}</button>
            <button class="btn btn-quiet" data-sim-catalog>${tx('admission')}</button>${externalLink(marking.url, label('key'))}</div>`;
        content.querySelector('[data-sim-new]').addEventListener('click', () => setup(true));
        content.querySelector('[data-sim-catalog]').addEventListener('click', () => setup());
        content.querySelector('#sim-result-title').focus();
      }).catch(() => {
        if (!signal.aborted) content.innerHTML = `<p role="alert">${tx('notReady')}</p>`;
      });
    }

    function draw() {
      stopPaper?.();
      stopPaper = undefined;
      document.body.classList.toggle('simulation-active', Boolean(active()));
      if (!run) { setup(showGeneral); return; }
      if (!active()) { results(); return; }
      const section = run.phase === 'math' ? 1 : 0;
      content.innerHTML = `<div class="tile-actions"><h2>${tx(run.phase)}</h2>
        <strong data-sim-clock role="timer"></strong></div>
        <p data-sim-storage role="alert" hidden>${esc(t('practice.storageUnavailable', lang))}</p>
        <p data-sim-away class="notice" role="status" hidden></p>
        <div class="tile-actions"><button class="btn" data-sim-edit data-sim-submit>${tx('submit')}</button>
        <button class="btn btn-quiet" data-sim-exit>${tx('exit')}</button></div>
        <div class="practice-workspace">${paperPanel([{ key: 'examPaper', asset: paper }], lang, true)}
        <section class="card" data-sim-current></section></div>`;
      stopPaper = mountPaper(content, lang, { prepared:ready?.pdf, first: sectionBounds[section][0], last: sectionBounds[section][1], page: questionPages[run.current - 1] });
      drawQuestions();
    }

    content.addEventListener('click', (event) => {
      if (!active() || !owns) return;
      const button = event.target.closest('button');
      if (!button) return;
      tick();
      if (!button.isConnected || !active()) return;
      if (button.hasAttribute('data-sim-exit') && confirm(label('confirmExit'))) {
        run.phase = 'done';
      } else if (run.awayUntil) return;
      else if (button.hasAttribute('data-sim-submit')) {
        const phase = run.phase;
        if (!confirm(label(phase === 'verbal' ? 'confirmVerbal' : 'confirmSection'))) return;
        tick();
        if (run.phase !== phase || run.awayUntil) return;
        const now = Date.now();
        submitSimulationSection(run, now);
        if(run.session)run.session.deadline=run.finalEnds;
        previousTick = now;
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
    document.addEventListener('visibilitychange', tick, { signal });
    addEventListener('blur', tick, { signal });
    addEventListener('focus', tick, { signal });
    addEventListener('pagehide', park, { signal });
    addEventListener('pageshow', tick, { signal });

    function begin() {
      if (signal.aborted) return;
      owns = true;
      run = loadRun(attemptKey);
      if (active()) {
        const now = Date.now();
        const foreground = present();
        resumeSimulation(run, now);
        if (!foreground) run.awayUntil ??= now + graceMs;
        if (active() && foreground) {
          run.awayUntil = null;
          run.lastSeenAt = now;
        }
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
      ready?.close();
      controller.abort();
      clearInterval(tickId);
      stopPaper?.();
      releaseLock?.();
      document.body.classList.remove('simulation-active');
    };
  } };
}
