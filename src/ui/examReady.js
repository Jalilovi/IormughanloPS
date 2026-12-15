import { examSession } from '../logic/examSession.js';
import { pdfApi, paperBytes, pdfOptions } from './paperReader.js';
import { t } from '../i18n/i18n.js';

// Validate the booklet and its first usable page before enabling the clock.
// Keep the parsed document alive for both sections. A retry gets a fresh task.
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
  let task, pdf;
  async function prepare(){
    machine.transition('retry');
    button.disabled=true;
    status.textContent=t('practice.paperLoading',lang);
    retry.hidden=true;
    try {
      const source=new URL(url);
      source.hash='';
      const [api,params]=await Promise.all([pdfApi(),paperBytes(source,controller.signal)]);
      if(controller.signal.aborted)return;
      task=api.getDocument(pdfOptions(params));
      pdf=await task.promise;
      if(pdf.numPages<last)throw Error('Incomplete paper');
      const first=await pdf.getPage(page);
      await first.getOperatorList();
      if(controller.signal.aborted)return;
      machine.transition('loaded');
      status.textContent=t('exam.ready',lang);
      button.disabled=false;
    }catch{
      if(controller.signal.aborted)return;
      task?.destroy().catch(()=>{});
      machine.transition('failed');
      status.textContent=t('practice.focusPaperError',lang);
      retry.hidden=false;
    }
  }
  retry.onclick=prepare;
  const panel=button.closest('details');
  if(panel&&!panel.open){
    button.disabled=true;
    panel.addEventListener('toggle',prepare,{once:true,signal:controller.signal});
  }else prepare();
  return {machine,get pdf(){return pdf},close(){controller.abort();status.remove();retry.remove();task?.destroy().catch(()=>{})}};
}
