import { examSession, focusPaperErrorKey } from '../logic/examSession.js';
import { pdfApi, paperBytes, pdfOptions } from './paperReader.js';
import { t } from '../i18n/i18n.js';
import {verifiedPaperMeta, verifyPaperFile, saveVerifiedPaper} from '../logic/verifiedPaper.js';

// Validate the booklet and its first usable page before enabling the clock.
export function prepareExam(button, url, lang, page=1, last=page) {
  const machine = examSession();
  const status=document.createElement('p');
  const retry=document.createElement('button');
  retry.type='button';
  retry.className='btn btn-quiet';
  retry.textContent=t('practice.focusPaperRetry',lang);
  status.setAttribute('role','status');
  button.after(status,retry);
  const controller=new AbortController();
  let task, pdf, source, busy=false;
  try{source=new URL(url);source.hash='';}catch{/* fail closed */}
  // Only the exact pinned booklet has the device-file fallback.
  const meta=verifiedPaperMeta(source);
  const local=document.createElement('div');
  local.hidden=true;
  const help=document.createElement('p');
  help.className='meta';
  help.textContent=t('practice.focusPaperLocalHint',lang);
  const link=document.createElement('a');
  link.className='btn btn-quiet';
  link.textContent=t('practice.paperOpenFull',lang);
  link.target='_blank';link.rel='noopener noreferrer';link.referrerPolicy='no-referrer';
  if(meta)link.href=meta.url;
  const label=document.createElement('label');
  label.className='field practice-file';
  const caption=document.createElement('span');
  caption.textContent=t('practice.localPaper',lang);
  const file=document.createElement('input');
  file.type='file';file.accept='application/pdf,.pdf';
  file.setAttribute('data-verified-paper-file','');
  label.append(caption,file);local.append(help,link,label);
  if(meta)retry.after(local);
  async function prepare(selectedFile){
    if(busy||controller.signal.aborted||machine.state.phase==='Ready')return;
    busy=true;
    machine.transition('retry');
    button.disabled=true;
    status.textContent=t('practice.paperLoading',lang);
    retry.hidden=true;local.hidden=true;
    let chosen;
    try {
      if(!source)throw Error('Paper missing');
      if(selectedFile)chosen=await verifyPaperFile(source,selectedFile);
      const [api,params]=await Promise.all([pdfApi(),chosen?{data:chosen.slice()}:paperBytes(source,controller.signal,'preflight')]);
      if(controller.signal.aborted)return;
      task=api.getDocument(pdfOptions(params));
      pdf=await task.promise;
      if(pdf.numPages<last)throw Error('Incomplete paper');
      const first=await pdf.getPage(page);
      await first.getOperatorList();
      if(controller.signal.aborted)return;
      // Require readable device-only cache before local-file start so a short
      // legitimate reload can recover the exact bytes without resetting time.
      if(chosen)await saveVerifiedPaper(source,chosen);
      if(controller.signal.aborted)return;
      machine.transition('loaded');
      status.textContent=t('exam.ready',lang);
      button.disabled=false;
    }catch{
      if(controller.signal.aborted)return;
      task?.destroy().catch(()=>{});task=pdf=undefined;
      machine.transition('failed');
      status.textContent=t(selectedFile?'practice.focusPaperLocalRejected':`practice.${focusPaperErrorKey(machine.state.phase)}`,lang);
      retry.hidden=false;local.hidden=!meta;
    }finally{busy=false;file.value='';}
  }
  retry.onclick=()=>prepare();
  file.addEventListener('change',()=>{
    const selected=file.files[0];
    if(meta&&!local.hidden&&selected)void prepare(selected);
  },{signal:controller.signal});
  const panel=button.closest('details');
  if(panel&&!panel.open){
    button.disabled=true;
    panel.addEventListener('toggle',()=>prepare(),{once:true,signal:controller.signal});
  }else prepare();
  return {machine,get pdf(){return pdf},close(){controller.abort();status.remove();retry.remove();local.remove();task?.destroy().catch(()=>{})}};
}
