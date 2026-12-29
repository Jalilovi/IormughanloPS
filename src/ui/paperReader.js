import { pdfHeaders } from '../services/accountService.js';
import { authConfig } from '../auth-config.js';
import { esc } from './dom.js';
import { safeExternalUrl, tx } from './practiceDom.js';
import { officialNativePaperUrl } from '../logic/officialPaper.js';
import { focusPaperErrorKey } from '../logic/examSession.js';
import {readVerifiedPaper,readPinnedPaperResponse,verifiedPaperMeta,saveVerifiedPaper} from '../logic/verifiedPaper.js';

const pdfBuild = '/IormughanloPS/pdf/';
let library;

export async function pdfApi() {
  library ??= import(/* webpackIgnore: true */ `${pdfBuild}pdf.min.mjs`).catch((error) => { library = undefined; throw error; });
  const api = await library;
  api.GlobalWorkerOptions.workerSrc = `${pdfBuild}pdf.worker.min.mjs`;
  return api;
}

export const pdfOptions = params => ({
  ...params, isEvalSupported:false, useWasm:false, enableXfa:false,
  cMapUrl:pdfBuild+'cmaps/', cMapPacked:true, standardFontDataUrl:pdfBuild+'standard_fonts/'
});
export async function paperBytes(source, signal, useVerifiedLocal = false) {
  const meta = useVerifiedLocal ? verifiedPaperMeta(source) : null;
  if (useVerifiedLocal && !meta) throw Error('Unverified timed booklet');
  if (useVerifiedLocal) {
    // A fresh exam requires enough remaining cache validity for even the
    // longest allowed personal two-part session (eight hours). Resuming
    // an existing exam never extends this expiry or its exam deadline.
    const data = await readVerifiedPaper(source, undefined, undefined, Date.now(), useVerifiedLocal === 'preflight' ? 9*60*60*1000 : 0);
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    if (data) return {data};
  }
  const relay = new URL(authConfig.pdfReaderUrl);
  relay.searchParams.set('url', source.href);
  const requestSignal = AbortSignal.any([signal, AbortSignal.timeout(25000)]);
  const response = await fetch(relay, { headers: await pdfHeaders(), signal: requestSignal });
  if (useVerifiedLocal) {
    const data=await readPinnedPaperResponse(response,meta,requestSignal);
    // A successful automatic preflight can be recovered from the same
    // device-only, SHA-pinned cache as a learner's chosen file. Only a fresh
    // verified relay response before starting a new exam may populate it.
    // Storage-denied browsers keep the already validated in-memory paper.
    if(useVerifiedLocal==='preflight'&&!signal?.aborted){
      await saveVerifiedPaper(source,data).catch(()=>{});
    }
    if(signal?.aborted)throw new DOMException('Aborted','AbortError');
    return {data};
  }
  if (!response.ok || !/^application\/pdf\b/i.test(response.headers.get('content-type') || '')) throw new Error(`PDF request failed: ${response.status}`);
  const data = new Uint8Array(await response.arrayBuffer());
  if(data.length>33554432 || String.fromCharCode(...data.subarray(0,5))!=='%PDF-')throw Error('Invalid PDF');
  return {data};
}

export function paperDocuments(exam, data) {
  return [
    { key: 'examPaper', asset: data.assets.get(exam.paper_asset_id) },
    ...exam.scoring_asset_ids.map((id) => ({ key: 'scoringKey', asset: data.assets.get(id) })),
    ...exam.writing_rubric_asset_ids.map((id) => ({ key: 'rubric', asset: data.assets.get(id) })),
  ];
}

export function paperPanel(documents, lang, focus = false) {
  const sources = documents.map(({ key, asset }) => ({ key, url: safeExternalUrl(asset?.url)?.href }))
    .filter(({ url }) => url && new URL(url).pathname.toLowerCase().endsWith('.pdf'));
  const distinct = [...new Map(sources.map((source) => [source.url, source])).values()];
  const counts = new Map();
  return `<aside class="practice-paper card">
    <h2>${tx('paperDocuments', lang)}</h2>
    ${distinct.length ? `<label class="field paper-document"${focus ? ' hidden' : ''}><span>${tx('paperDocument', lang)}</span>
      <select data-paper-document>${distinct.map(({ key, url }) => {
        const index = (counts.get(key) ?? 0) + 1;
        counts.set(key, index);
        return `<option value="${esc(url)}">${tx(key, lang)}${index > 1 ? ` · ${index}` : ''}</option>`;
      }).join('')}</select></label>
      ${focus ? '' : `<a class="btn paper-open" data-paper-open href="${esc(distinct[0].url)}" target="_blank" rel="noopener noreferrer">${tx('paperOpenFull', lang)}</a>
      <p class="meta paper-mobile-hint">${tx('paperMobileHint', lang)}</p>`}` : `<p>${tx('missingPaper', lang)}</p>`}
    <p class="meta paper-status" data-paper-status role="status" hidden></p>
    ${focus ? `<button type="button" class="btn btn-quiet" data-paper-retry hidden>${tx('focusPaperRetry', lang)}</button>` : ''}
    <div class="paper-canvas-view" data-paper-view hidden>
      <div class="paper-toolbar" role="group" aria-label="${tx('paperPage', lang)}">
        <button type="button" class="btn btn-quiet" data-paper-back>${tx('paperPrev', lang)}</button>
        <span data-paper-count aria-live="polite"></span>
        <button type="button" class="btn btn-quiet" data-paper-next>${tx('paperNext', lang)}</button>
      </div>
      <canvas data-paper-canvas aria-label="${tx('paperPage', lang)}"></canvas>
    </div>
    <label class="field practice-file"${focus ? ' hidden' : ''}><span>${tx('localPaper', lang)}</span>
      <input type="file" data-paper-file accept="application/pdf,.pdf"></label>
    ${focus ? '' : `<iframe data-paper-frame hidden title="${tx('paperDocument', lang)}" referrerpolicy="no-referrer"></iframe>`}
  </aside>`;
}

export function mountPaper(root, lang, focus, nativeFirst = false) {
  const panel = root.querySelector('.practice-paper');
  if (!panel) return;
  const field = (name) => panel.querySelector(`[data-paper-${name}]`);
  const input = field('file');
  const doc = field('document');
  const view = field('view');
  const canvas = field('canvas');
  const native = focus ? null : field('frame');
  const [back, next, count, status, open, retry] = ['back', 'next', 'count', 'status', 'open', 'retry'].map(field);
  const mobile = matchMedia('(max-width: 63.99em), (pointer: coarse)');
  let loadingTask;
  let renderTask;
  let paperRequest;
  let nativeSource;
  let pdf;
  let page = 1;
  let revision = 0;
  let renderRevision = 0;
  let width = 0;
  const first = () => focus?.first ?? 1;
  const last = () => Math.min(pdf.numPages, focus?.last ?? pdf.numPages);

  let statusKey;

  function showStatus(key) {
    statusKey = key;
    const focusFailure = focus && key === 'paperError';
    const message = focusFailure ? focusPaperErrorKey(focus.examPhase?.() ?? 'InProgress') : key;
    const text = message ? tx(message, lang) : '';
    // Avoid repeating an identical aria-live announcement when clock state is unchanged.
    if (status.textContent !== text) status.textContent = text;
    if (status.hidden !== !key) status.hidden = !key;
    if (retry && retry.hidden !== !focusFailure) retry.hidden = !focusFailure;
  }

  // A failed reader can remain visible after a timed sheet is submitted or expires.
  // Refresh already-visible recovery copy without reloading the PDF or changing time.
  function refreshTimerStatus() {
    if (statusKey === 'paperError') showStatus(statusKey);
  }
  panel.addEventListener('ips-paper-timer-state', refreshTimerStatus);

  function reset() {
    panel.dataset.ready='false';
    panel.dispatchEvent(new Event('ips-loading'));
    ++revision;
    ++renderRevision;
    renderTask?.cancel();
    paperRequest?.abort();
    paperRequest = undefined;
    if (loadingTask) loadingTask.destroy().catch(() => {});
    loadingTask = renderTask = pdf = undefined;
    view.hidden = true;
    nativeSource = undefined;
    if (native) { native.hidden = true; native.removeAttribute('src'); }
    showStatus();
  }

  // The relay normally supplies PDF.js bytes. If its upstream TLS is unavailable,
  // ordinary practice may display the same official public PDF in the browser's
  // native viewer. Cross-origin navigation sends no IPS credentials or referrer.
  // This path never marks a timed exam ready or exposes its full booklet.
  function showPaperFailure() {
    const fallback = native && officialNativePaperUrl(nativeSource, focus);
    if (!fallback) { showStatus('paperError'); return; }
    view.hidden = true;
    native.src = fallback;
    native.hidden = false;
    showStatus('paperNativeFallback');
  }

  async function draw() {
    if (!pdf) return;
    const run = ++renderRevision;
    renderTask?.cancel();
    back.disabled = page <= first();
    next.disabled = page >= last();
    count.textContent = `${page} / ${last()}`;
    try {
      const pdfPage = await pdf.getPage(page);
      if (run !== renderRevision) return;
      const initial = pdfPage.getViewport({ scale: 1 });
      const scale = Math.min(window.devicePixelRatio || 1, 2) * Math.max(view.clientWidth, 250) / initial.width;
      const viewport = pdfPage.getViewport({ scale });
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      canvas.setAttribute('aria-label', `${tx('paperPage', lang)} ${page}`);
      renderTask = pdfPage.render({ canvas, viewport });
      await renderTask.promise;
      if (run === renderRevision) { showStatus(); panel.dataset.ready='true'; panel.dispatchEvent(new Event('ips-ready')); }
    } catch {
      if (run === renderRevision) showPaperFailure();
    }
  }

  async function load(parameters, firstPage = 1) {
    const run = revision;
    showStatus('paperLoading');
    try {
      const [api, options] = await Promise.all([pdfApi(), parameters]);
      if (run !== revision) return;
      let loaded=options.ready;
      if(!loaded){
        loadingTask=api.getDocument(pdfOptions(options));
        loaded=await loadingTask.promise;
      }
      if (run !== revision) return;
      pdf = loaded;
      page = Math.max(first(), Math.min(focus?.page ?? firstPage, last()));
      view.hidden = false;
      await draw();
    } catch {
      if (run !== revision) return;
      showPaperFailure();
    }
  }

  function showDocument() {
    reset();
    input.value = '';
    if (!doc?.value) return;
    if (open) open.href = doc.value;
    if (!focus) nativeSource = doc.value;
    if (focus?.prepared) { load({ready: focus.prepared}); return; }
    // A personal-practice sheet can open the exact official source immediately.
    // A cross-origin iframe is never treated as verified or ready for a timed exam.
    if (nativeFirst && !focus && native && officialNativePaperUrl(nativeSource)) {
      native.src = officialNativePaperUrl(nativeSource);
      native.hidden = false;
      showStatus('paperNativeFallback');
      return;
    }
    if (authConfig.pdfReaderUrl) {
      const source = new URL(doc.value);
      const firstPage = Number(new URLSearchParams(source.hash.slice(1)).get('page')) || 1;
      source.hash = '';
      paperRequest = new AbortController();
      load(paperBytes(source, paperRequest.signal, Boolean(focus)), Number.isInteger(firstPage) ? firstPage : 1);
    } else {
      showPaperFailure();
    }
  }

  doc?.addEventListener('change', showDocument);
  retry?.addEventListener('click', showDocument);
  input.addEventListener('change', () => {
    if (focus) return; // Timed mode accepts local bytes only through verified preflight.
    const file = input.files[0];
    if (!file) return;
    if (file.size>33554432) { showStatus('paperError'); return; }
    reset();
    load(file.arrayBuffer().then((buffer) => ({ data: new Uint8Array(buffer) })));
  });
  back.addEventListener('click', () => { if (pdf && page > first()) { --page; draw(); } });
  next.addEventListener('click', () => { if (pdf && page < last()) { ++page; draw(); } });
  panel.addEventListener('ips-paper-jump', (event) => {
    if (!focus || !Number.isInteger(event.detail)) return;
    focus.page = event.detail;
    if (pdf) { page = Math.max(first(), Math.min(focus.page, last())); draw(); }
  });
  const resize = new ResizeObserver(([entry]) => {
    if (entry.contentRect.width === width) return;
    width = entry.contentRect.width;
    if (pdf && !view.hidden) draw();
  });
  resize.observe(panel, { box: 'border-box' });
  const updateViewport = () => { if (!input.files.length && !authConfig.pdfReaderUrl) showDocument(); };
  mobile.addEventListener('change', updateViewport);
  showDocument();
  return () => { panel.removeEventListener('ips-paper-timer-state', refreshTimerStatus); mobile.removeEventListener('change', updateViewport); resize.disconnect(); reset(); };
}
