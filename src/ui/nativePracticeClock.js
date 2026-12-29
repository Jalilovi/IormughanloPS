import { t } from '../i18n/i18n.js';
import { esc } from './dom.js';

export function nativePracticeClockMarkup(lang, minutes) {
  const tx=key=>esc(t('practice.'+key,lang));
  return `<section class="card practice-block" data-native-practice>
    <h2>${tx('nativePracticeTitle')}</h2>
    <p>${tx('nativePracticeNotice')}</p>
    <div class="practice-filters">
      <label class="field"><span>${tx('nativePracticeMinutes')}</span>
        <input data-practice-minutes type="number" min="1" max="480" value="${Number.isInteger(minutes)?minutes:60}" required></label>
    </div>
    <label class="practice-option"><input type="checkbox" data-practice-confirm><span>${tx('nativePracticeConfirm')}</span></label>
    <div class="sim-controls">
      <button class="btn btn-quiet" type="button" data-practice-start disabled>${tx('nativePracticeStart')}</button>
      <button class="btn btn-quiet" type="button" data-practice-reset hidden>${tx('nativePracticeReset')}</button>
      <strong role="timer" aria-label="${tx('nativePracticeTitle')}" data-practice-clock hidden>00:00</strong>
    </div>
    <p class="meta" data-practice-clock-status role="status"></p>
  </section>`;
}

// Personal countdown: no verified session, answer locks, or official attempt writes.
export function mountNativePracticeClock(root,lang) {
  const panel=root.querySelector('[data-native-practice]');
  if(!panel)return;
  const controller=new AbortController(), signal=controller.signal;
  const pick=name=>panel.querySelector('[data-practice-'+name+']');
  const minutes=pick('minutes'),confirmed=pick('confirm'),start=pick('start'),reset=pick('reset'),
    clock=pick('clock'),status=pick('clock-status');
  let deadline=null,interval;
  const valid=()=>confirmed.checked&&Number.isInteger(minutes.valueAsNumber)&&minutes.valueAsNumber>=1&&minutes.valueAsNumber<=480;
  const update=()=>{start.disabled=!valid();};
  function stop(){clearInterval(interval);interval=undefined;}
  function tick(){
    if(deadline===null)return;
    const seconds=Math.max(0,Math.ceil((deadline-Date.now())/1000));
    clock.textContent=`${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,'0')}`;
    if(seconds===0){stop();status.textContent=t('practice.nativePracticeFinished',lang);}
  }
  function clear(){
    stop();deadline=null;
    clock.hidden=true;reset.hidden=true;start.hidden=false;
    minutes.disabled=false;confirmed.disabled=false;confirmed.checked=false;
    status.textContent='';update();
  }
  confirmed.addEventListener('change',update,{signal});
  minutes.addEventListener('input',update,{signal});
  start.addEventListener('click',()=>{
    if(deadline!==null||!valid())return;
    deadline=Date.now()+minutes.valueAsNumber*60_000;
    minutes.disabled=true;confirmed.disabled=true;start.hidden=true;reset.hidden=false;clock.hidden=false;
    status.textContent=t('practice.nativePracticeRunning',lang);
    tick();interval=setInterval(tick,250);
  },{signal});
  reset.addEventListener('click',clear,{signal});
  return ()=>{controller.abort();stop();};
}
