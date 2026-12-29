import { examSession, focusPaperErrorKey } from '../logic/examSession.js';
import { pdfApi, paperBytes, pdfOptions } from './paperReader.js';
import { t } from '../i18n/i18n.js';
import {verifiedPaperMeta, verifyPaperFile, saveVerifiedPaper} from '../logic/verifiedPaper.js';

// Validate the booklet and its first usable page before enabling the clock.
// A learner who already has the official PDF can choose it immediately, even
// when the automatic relay is slow. Superseded async attempts cannot unlock it.
export function prepareExam(button, url, lang, page=1, last=page, practiceHref) {
  const machine = examSession();
  const controller=new AbortController();
  const card=document.createElement('div');
  card.className='exam-paper-preflight';
  card.setAttribute('data-exam-preflight','');
  const status=document.createElement('p');
  status.className='exam-paper-status';
  status.setAttribute('role','status');
  const retry=document.createElement('button');
  retry.type='button';
  retry.className='btn btn-quiet';
  retry.textContent=t('practice.focusPaperRetry',lang);
  retry.hidden=true;
  card.append(status,retry);
  button.after(card);
  button.disabled=true;

  let active, pdf, source;
  try{source=new URL(url);source.hash='';}catch{/* fail closed */}
  // Only the exact pinned booklet has the device-file fallback.
  const meta=verifiedPaperMeta(source);
  const local=document.createElement('div');
  local.className='exam-paper-local';
  local.hidden=true;
  const title=document.createElement('p');
  title.className='exam-paper-local-title';
  title.textContent=t('practice.focusPaperLocalTitle',lang);
  const help=document.createElement('p');
  help.className='meta';
  help.textContent=t('practice.focusPaperLocalHint',lang);
  const link=document.createElement('a');
  link.className='btn btn-quiet';
  link.textContent=t('practice.focusPaperOfficialOpen',lang);
  link.target='_blank';link.rel='noopener noreferrer';link.referrerPolicy='no-referrer';
  if(meta)link.href=meta.url;
  const label=document.createElement('label');
  label.className='field practice-file';
  const caption=document.createElement('span');
  caption.textContent='2. '+t('practice.localPaper',lang);
  const file=document.createElement('input');
  file.type='file';file.accept='application/pdf,.pdf';
  file.setAttribute('data-verified-paper-file','');
  label.append(caption,file);local.append(title,help,link,label);
  if(meta)card.append(local);

  // Separate practice never unlocks the verified simulation or changes its clock.
  let alternative;
  if(meta && typeof practiceHref==='string' && /^#\/practice\/naec\/sheet\/[a-zA-Z0-9-]+$/.test(practiceHref)){
    alternative=document.createElement('div');
    alternative.className='exam-paper-practice';
    alternative.setAttribute('data-exam-practice-fallback','');
    const description=document.createElement('p');
    description.className='meta';
    description.textContent=t('practice.nativePracticeOffer',lang);
    const practice=document.createElement('a');
    practice.className='btn';
    practice.href=practiceHref;
    practice.setAttribute('data-exam-practice-link','');
    practice.textContent=t('practice.nativePracticeOpen',lang);
    alternative.append(description,practice);card.insertBefore(alternative,local);
  }

  const show=(phase,key)=>{
    card.dataset.state=phase;
    status.textContent=t(key,lang);
    if(alternative)alternative.hidden=phase==='ready';
  };
  function stop(){
    if(!active)return;
    const previous=active;
    active=undefined;
    previous.request.abort();
    previous.task?.destroy().catch(()=>{});
  }
  async function prepare(selectedFile){
    if(controller.signal.aborted||machine.state.phase==='Ready')return;
    if(active&&(!selectedFile||active.local))return;
    stop();
    const attempt={request:new AbortController(),local:Boolean(selectedFile),task:undefined};
    active=attempt;
    const current=()=>active===attempt&&!controller.signal.aborted&&!attempt.request.signal.aborted;
    machine.transition('retry');
    button.disabled=true;
    show('loading',selectedFile?'practice.focusPaperFileChecking':'practice.focusPaperPreflightLoading');
    retry.hidden=true;
    local.hidden=!meta;
    file.disabled=Boolean(selectedFile);
    let chosen, failure='practice.focusPaperLocalRejected';
    try {
      if(!source)throw Error('Paper missing');
      if(selectedFile){
        chosen=await verifyPaperFile(source,selectedFile);
        if(!current())return;
        failure='practice.focusPaperLocalUnreadable';
      }
      const [api,params]=await Promise.all([pdfApi(),chosen?{data:chosen.slice()}:paperBytes(source,attempt.request.signal,'preflight')]);
      if(!current())return;
      attempt.task=api.getDocument(pdfOptions(params));
      const loaded=await attempt.task.promise;
      if(!current())return;
      if(loaded.numPages<last)throw Error('Incomplete paper');
      const first=await loaded.getPage(page);
      await first.getOperatorList();
      if(!current())return;
      // Require readable device-only cache before local-file start so a short
      // legitimate reload can recover the exact bytes without resetting time.
      if(chosen){
        failure='practice.focusPaperLocalStorageError';
        await saveVerifiedPaper(source,chosen);
      }
      if(!current())return;
      pdf=loaded;
      machine.transition('loaded');
      show('ready','exam.ready');
      button.disabled=false;
      local.hidden=true;
    }catch{
      if(!current())return;
      stop();pdf=undefined;
      machine.transition('failed');
      show('error',selectedFile?failure:`practice.${focusPaperErrorKey(machine.state.phase)}`);
      retry.hidden=false;local.hidden=!meta;
    }finally{
      if(!active || active===attempt)file.disabled=false;
    }
  }

  retry.onclick=()=>prepare();
  file.addEventListener('change',()=>{
    const selected=file.files[0];
    file.value='';
    if(meta&&!local.hidden&&selected)void prepare(selected);
  },{signal:controller.signal});
  show('loading','practice.focusPaperPreflightLoading');
  const panel=button.closest('details');
  if(panel&&!panel.open){
    function opened(){
      if(!panel.open)return;
      panel.removeEventListener('toggle',opened);
      void prepare();
    }
    panel.addEventListener('toggle',opened,{signal:controller.signal});
  }else void prepare();
  return {machine,get pdf(){return pdf},close(){controller.abort();stop();card.remove()}};
}
