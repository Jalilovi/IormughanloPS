'use client';
import {useEffect,useRef,useState} from 'react';
import {examRequest} from '../src/services/accountService.js';
import {enqueue,acknowledge,pending} from '../src/services/answerQueue.js';
import {t} from '../src/i18n/i18n.js';

type Answers=Record<number,number>;
type Snapshot={phase:'Ready'|'InProgress'|'Completed'|'Expired';student:boolean;title:string;
  revision:number;remaining:number;seconds:number;total:number;score:number|null;
  answers?:Answers;questions?:{prompt:string;options:string[]}[]};
type Item={owner:string;session:string;token:string;expected:number;response:Answers};

export default function Assignment({id,owner,lang}:{id:string;owner:string;lang:string}){
  const [data,setData]=useState<Snapshot>();
  const [answers,setAnswers]=useState<Answers>({});
  const [remaining,setRemaining]=useState(0);
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const [unsent,setUnsent]=useState(false);
  const [refresh,setRefresh]=useState(0);
  const session='assigned:'+id;
  const generation=useRef(0);
  const action=useRef<(act:string,next?:Answers)=>Promise<void>>(async()=>{});
  const label=(key:string)=>t(key,lang);
  useEffect(()=>{
    if(!owner)return;
    const run=++generation.current;
    let state:Snapshot|undefined, item:Item|undefined, until=0, sending=false, expired=false;
    const active=()=>generation.current===run;
    async function request(act:string,next?:Answers){
      if(sending||!active())return;
      sending=true;
      setBusy(true);
      setError('');
      try{
        if(next && state){
          if(performance.now()>=until){act='read'}
          else{
            item={owner,session,token:crypto.randomUUID(),expected:state.revision,response:next};
            setAnswers(next);
            setUnsent(true);
            await enqueue(item);
          }
        }
        if(act==='read'){
          const queued=await pending(owner) as Item[];
          item=queued.find(row=>row.session===session);
        }
        if (!active())return;
        const send=async(kind:string,entry?:Item)=>{
          const start=performance.now();
          const result:Snapshot=await examRequest(owner,id,kind,entry);
          if(!active())return;
          state=result;
          until=start+result.remaining*1000;
          setRemaining(result.remaining);
          setData(result);
          setAnswers(result.answers||{});
        };
        if(act==='read'||act==='start')await send(act);
        if(!active())return;
        if(item && state?.phase==='InProgress'){
          const edit=item;
          if(edit.expected===state.revision)await send('save',edit);
          if(!active())return;
          if(state.phase==='InProgress'&&state.revision===edit.expected+1&&
             Object.keys(edit.response).every(k=>state?.answers?.[Number(k)]===edit.response[Number(k)])){
            await acknowledge(edit);
            item=undefined;
          }
        }
        if(!active())return;
        if(act==='submit'&&!item)await send('submit');
        setUnsent(Boolean(item));
        if(item&&state?.phase==='InProgress')setAnswers(item.response);
      }catch{if(active())setError('error.load')}
      finally{sending=false;if(active())setBusy(false)}
    }
    action.current=request;
    const update=()=>{
      if(state?.phase!=='InProgress'||!state.student)return;
      const seconds=Math.max(0,Math.ceil((until-performance.now())/1000));
      setRemaining(seconds);
      if(seconds>0)expired=false;
      if(!seconds&&!sending&&!expired){expired=true;void request('read')}
    };
    const reconnect=()=>{expired=false;void request('read')};
    const timer=setInterval(update,500);
    window.addEventListener('online',reconnect);
    document.addEventListener('visibilitychange',update);
    void request('read');
    return ()=>{generation.current++;clearInterval(timer);window.removeEventListener('online',reconnect);document.removeEventListener('visibilitychange',update)};
  },[owner,id,session,refresh]);
  if (!owner)return <div className="page container"><a href="#/account" className="btn">{label('account.signIn')}</a></div>;
  return <section className="page container assignment">
    <h1>{data?.title||label('practice.teachers')}</h1>
    {error&&<p className="notice" role="alert">{label(error)} <button className="btn btn-quiet" onClick={()=>setRefresh(r=>r+1)}>{label('practice.focusPaperRetry')}</button></p>}
    {unsent&&<p className="notice" role="status">{label('exam.unsent')}</p>}
    {!data&&!error&&<p role="status">{label('account.loading')}</p>}
    {data?.phase==='Ready'&&<p>{data.total} · {Math.ceil(data.seconds/60)} {label('practice.minutes')}</p>}
    {data?.student&&data.phase==='Ready'&&<button className="btn" disabled={busy} onClick={()=>void action.current('start')}>{label('sim.start')}</button>}
    {data&&!data.student&&data.score===null&&<p>{label('exam.wait')}</p>}
    {data?.phase==='InProgress'&&data.student&&<>
      <strong role="timer">{Math.floor(remaining/60)}:{String(remaining%60).padStart(2,'0')}</strong>
      {data.questions?.map((q,i)=><fieldset key={i} disabled={!remaining||busy} className="card practice-question">
        <legend>{i+1}. {q.prompt}</legend>
        {q.options.map((opt,j)=><label className="practice-option" key={j}>
          <input type="radio" name={'q'+i} checked={answers[i]===j} onChange={()=>void action.current('save',{...answers,[i]:j})}/>{opt}
        </label>)}
      </fieldset>)}
      <button className="btn" disabled={busy||!remaining||unsent} onClick={()=>void action.current('submit')}>{label('sim.submit')}</button>
    </>}
    {data&&data.score!==null&&<p role="status">{data.phase==='Expired'&&label('exam.expired')} {data.score} / {data.total}</p>}
  </section>;
}
