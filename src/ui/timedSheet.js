import { prepareExam } from './examReady.js';
import { t } from '../i18n/i18n.js';
import { graceMs } from '../logic/simulation.js';

export function mountTimedSheet(root, lang, minutes, read, save, openPaper, clearAnswers, practiceHref) {
  const controls = new AbortController();
  const { signal } = controls;
  const intro = root.querySelector('[data-timed-start]');
  const workspace = root.querySelector('[data-timed-workspace]');
  const clock = root.querySelector('[data-timed-clock]');
  const finish = root.querySelector('[data-timed-finish]');
  const result = root.querySelector('[data-timed-result]');
  const warning = root.querySelector('[data-timed-away]');
  const documentVisible = () => !document.hidden && document.hasFocus();
  let state = read();
  let ready;
  function prepare(){
    ready?.close();
    ready=prepareExam(intro.querySelector('button'),workspace.querySelector('[data-paper-document]')?.value,lang,1,1,practiceHref);
  }
  if(!state)prepare();
  let stopPaper;
  let nextCheckpoint = 0;

  function finishAttempt() {
    if (!state || state.done) return;
    state.done = true;
    state.phase=Date.now()>=state.deadline?'Expired':'Completed';
    save(state);
    draw();
    result.querySelector('h2').focus();
  }

  function tick() {
    if (!state || state.done) return;
    const now = Date.now();
    const foreground = documentVisible();
    const previousAway = state.awayUntil;
    if (!foreground) state.awayUntil ??= now + graceMs;
    if (now >= state.deadline || (state.awayUntil && now >= state.awayUntil)) {
      finishAttempt();
      return;
    }
    if (foreground) {
      state.awayUntil = null;
      state.lastSeenAt = now;
    }
    const remaining = Math.ceil((state.deadline - now) / 1000);
    clock.textContent = `${Math.floor(remaining / 60)}:${String(remaining % 60).padStart(2, '0')}`;
    warning.hidden = !state.awayUntil;
    if (state.awayUntil) warning.textContent = t('sim.return', lang, { n: Math.ceil((state.awayUntil - now) / 1000) });
    workspace.querySelector('[data-sheet-fields]').disabled = Boolean(state.awayUntil);
    if (previousAway !== state.awayUntil || now >= nextCheckpoint) {
      save(state);
      nextCheckpoint = now + 2_000;
    }
  }

  function draw() {
    intro.hidden = Boolean(state);
    document.body.classList.toggle('simulation-active', Boolean(state && !state.done));
    workspace.hidden = !state;
    result.hidden = !state?.done;
    clock.hidden = finish.hidden = !state || state.done;
    warning.hidden = !state?.awayUntil || state.done;
    workspace.querySelector('[data-sheet-fields]').disabled = Boolean(state?.done || state?.awayUntil);
    if (state && !stopPaper) stopPaper = openPaper(ready?.pdf);
    workspace.querySelector('.practice-paper')?.dispatchEvent(new Event('ips-paper-timer-state'));
  }

  function park() {
    if (!state || state.done) return;
    state.awayUntil ??= Date.now() + graceMs;
    save(state);
  }

  intro.querySelector('button').addEventListener('click', () => {
    if (state || ready?.machine.state.phase!=='Ready') return;
    const now = Date.now();
    state = { ...ready.machine.transition('start',now,minutes*60_000), lastSeenAt: now, awayUntil: null, done: false };
    nextCheckpoint = 0;
    draw();
    tick();
  }, { signal });
  finish.addEventListener('click', () => {
    if (confirm(t('sim.confirmExit', lang))) finishAttempt();
  }, { signal });
  result.querySelector('[data-timed-retry]').addEventListener('click', () => {
    state = null;
    save(state);
    clearAnswers();
    prepare();
    stopPaper?.();
    stopPaper = undefined;
    draw();
    intro.querySelector('button').focus();
  }, { signal });

  if (state && !state.done && !state.awayUntil && Date.now() >= state.lastSeenAt + graceMs) {
    state.awayUntil = state.lastSeenAt + graceMs;
  }
  draw();
  tick();
  const interval = setInterval(tick, 500);
  document.addEventListener('visibilitychange', tick, { signal });
  addEventListener('blur', tick, { signal });
  addEventListener('focus', tick, { signal });
  addEventListener('pageshow', tick, { signal });
  addEventListener('pagehide', park, { signal });
  return () => {
    park();
    controls.abort();
    ready?.close();
    clearInterval(interval);
    stopPaper?.();
    document.body.classList.remove('simulation-active');
  };
}
