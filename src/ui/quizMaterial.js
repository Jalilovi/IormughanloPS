import { esc } from './dom.js';
import { externalLink, safeExternalUrl, tx } from './practiceDom.js';
import { paperBytes, pdfApi, pdfOptions } from './paperReader.js';

export function audioPlayer(url, lang, fallback = true) {
  const audio = safeExternalUrl(url);
  if (!audio) return '';
  return `<div class="quiz-audio"><audio controls preload="none" src="${esc(audio.href)}" aria-label="${tx('audio', lang)}"></audio>
    ${fallback ? `<div>${externalLink(audio.href, tx('audio', lang))}</div>` : ''}</div>`;
}

export function quizMaterial(q, lang) {
  const { paper, context, audio } = q.documents;
  const page = (url, label) => `<div class="quiz-source-paper" data-quiz-paper="${esc(url)}">
    <p class="meta" role="status">${tx('paperLoading', lang)}</p>
    <canvas aria-label="${label}" hidden></canvas>
    <div data-quiz-paper-fallback hidden><button class="btn btn-quiet" type="button">${tx('focusPaperRetry', lang)}</button>
      ${externalLink(url, tx('sourceOpenQuestion', lang))}
      <button class="btn btn-quiet" type="button" data-quiz-source-confirm disabled>${tx('quizSourceConfirm', lang)}</button></div></div>`;
  const title = tx('sourceItem', lang, { n: q.sourceNumber });
  return `<div class="quiz-material">${audioPlayer(audio, lang)}
    ${context && context !== paper ? `<details><summary>${tx('sourceContext', lang)}</summary>
      ${page(context, tx('sourceContext', lang))}</details>` : ''}
    ${page(paper, title)}</div>`;
}

export function mountQuizMaterial(root, lang) {
  const controller = new AbortController();
  const { signal } = controller;
  const documents = new Map();
  const loads = new Set();
  const renders = new Set();

  // Only enable answers after the actual question page was rendered, or
  // after the learner explicitly confirms they read the official fallback.
  // A context passage, when present, is also part of the question.
  function setSourceReady(panel, ready) {
    panel.dataset.sourceReady = String(ready);
    const question = panel.closest('.practice-question');
    if (!question) return;
    const allReady = [...question.querySelectorAll('[data-quiz-paper]')]
      .every(part => part.dataset.sourceReady === 'true');
    question.querySelectorAll('[data-source-required]').forEach(input => {
      input.disabled = !allReady;
    });
  }

  function getDocument(url) {
    if (!documents.has(url.href)) {
      const pending = Promise.all([pdfApi(), paperBytes(url, signal)]).then(([api, bytes]) => {
        if (signal.aborted) throw signal.reason;
        const task = api.getDocument(pdfOptions(bytes));
        loads.add(task);
        return task.promise;
      }).catch((error) => { documents.delete(url.href); throw error; });
      documents.set(url.href, pending);
    }
    return documents.get(url.href);
  }

  async function render(panel) {
    const canvas = panel.querySelector('canvas');
    const status = panel.querySelector('[role="status"]');
    const fallback = panel.querySelector('[data-quiz-paper-fallback]');
    fallback.hidden = true;
    setSourceReady(panel, false);
    fallback.querySelector('[data-quiz-source-confirm]').disabled = true;
    status.textContent = tx('paperLoading', lang);
    status.hidden = false;
    try {
      const source = new URL(panel.dataset.quizPaper);
      const page = Number(new URLSearchParams(source.hash.slice(1)).get('page')) || 1;
      source.hash = '';
      const doc = await getDocument(source);
      if (signal.aborted) return;
      const original = await doc.getPage(page);
      if (signal.aborted) return;
      const width = Math.max(260, Math.min(panel.clientWidth, 900));
      const scale = Math.min(window.devicePixelRatio || 1, 2) * width / original.getViewport({ scale: 1 }).width;
      const viewport = original.getViewport({ scale });
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      const task = original.render({ canvas, viewport });
      renders.add(task);
      try { await task.promise; } finally { renders.delete(task); }
      if (signal.aborted) return;
      canvas.hidden = false;
      status.hidden = true;
      setSourceReady(panel, true);
    } catch {
      if (signal.aborted) return;
      status.textContent = tx('quizPaperError', lang);
      fallback.hidden = false;
    }
  }

  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting || signal.aborted) continue;
      observer.unobserve(entry.target);
      render(entry.target);
    }
  }, { rootMargin: '360px' });
  for (const panel of root.querySelectorAll('[data-quiz-paper]')) {
    observer.observe(panel);
    panel.querySelector('button').addEventListener('click', () => render(panel), { signal });
    const fallback = panel.querySelector('[data-quiz-paper-fallback]');
    const confirm = fallback.querySelector('[data-quiz-source-confirm]');
    fallback.querySelector('a')?.addEventListener('click', () => { confirm.disabled = false; }, { signal });
    confirm.addEventListener('click', () => {
      if (confirm.disabled || fallback.hidden) return;
      setSourceReady(panel, true);
      confirm.disabled = true;
    }, { signal });
  }
  return () => {
    controller.abort();
    observer.disconnect();
    for (const render of renders) render.cancel();
    for (const task of loads) task.destroy().catch(() => {});
  };
}
