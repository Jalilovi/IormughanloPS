'use client';
import dynamic from 'next/dynamic';
import {useState,useEffect,useRef} from 'react';
import {createHost} from '../src/views.js';
import {asset,currentRoute} from '../src/router.js';
import {loadLocale,MENU_LANGS,t} from '../src/i18n/i18n.js';
import {accountState,initAccounts,needsSession,onAccountChange} from '../src/services/accountService.js';
import {read,write} from '../src/services/storageService.js';
import {cardIcon} from '../src/ui/icons.js';
import {SEZAC_LESSONS, SEZAC_UNIVERSITIES, sezacDestination} from '../src/logic/sezacRoutes.js';

const Assignment=dynamic(()=>import('./Assignment'));
const languages:Record<string,string>={en:'English',az:'Azərbaycanca',ka:'ქართული',tr:'Türkçe'};
const links=['home','subjects','practice'];
function detect(){
  const saved = read('lang',null);
  return [saved,navigator.language.slice(0,2),'az'].find(x=>MENU_LANGS.includes(x)) as string;
}
function Arrow({className}:{className?:string}){
 return <svg className={className} width="19" height="19" aria-hidden="true" viewBox="0 0 20 20" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" fill="none"><path d="M3 10h14m-6-6 6 6-6 6"/></svg>
}
function Home({lang}:{lang:string}){
  const cards = ['practice','subjects','teachers'];
  return <><section className="hero"><div className="container">
    <h1>{t('home.title',lang)}</h1><p>{t('home.lead',lang)}</p>
    <a className="btn" href="#/practice">{t('home.prepare',lang)}<Arrow/></a>
    <svg className="hero-drawing" aria-hidden="true" viewBox="0 0 300 200" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinejoin="round">
      <path d="M150 167Q105 131 31 143V44q74-10 119 28 45-38 119-28v99q-74-12-119 24Zm0 0V72"/>
      <path d="M31 58 18 60v97q75-10 132 20 57-30 132-20V60l-13-2M56 78q40 0 70 17M56 94q40 0 70 17M56 110q32 0 50 11" opacity=".65"/>
      <path stroke="#fff" d="m177 86 41-20 32 8-40 19-33-7Zm10 4v15l24 6 28-13V81m-29 12v18m40-37v28m-3 7 3-7 3 7"/>
      <path d="m150 17 2.8 10.2L163 30l-10.2 2.8L150 43l-2.8-10.2L137 30l10.2-2.8Z" fill="currentColor"/>
    </svg>
  </div></section><div className="container hero-cards"><ul className="card-grid card-grid--3">
    {cards.map(key=>{
      const teacher=key==='teachers';
      return <li key={key}><a className="card" href={teacher?'#/practice/naec/teachers':'#/'+key}>
        <span dangerouslySetInnerHTML={{__html:cardIcon(key)}}/>
        <Arrow className="card-arrow"/><h2>{t(teacher?'practice.teachers':'home.card.'+key+'.title',lang)}</h2>
        <p>{t(teacher?'practice.catalogTeachers':'home.card.'+key+'.text',lang)}</p>
      </a></li>;
    })}
  <li><a className="card" href="#/practice/naec/simulation">
      <span dangerouslySetInnerHTML={{__html:cardIcon('practice')}}/><Arrow className="card-arrow"/>
      <h2>{t('sim.title',lang)}</h2><p>{t('boundary.simulation',lang)}</p></a></li>
    <li><a className="card" href="#/practice/naec/exams">
      <span dangerouslySetInnerHTML={{__html:cardIcon('subjects')}}/><Arrow className="card-arrow"/>
      <h2>{t('practice.exams',lang)}</h2><p>{t('practice.catalogExams',lang)}</p></a></li>
    <li><a className="card" href={SEZAC_LESSONS}>
      <span dangerouslySetInnerHTML={{__html:cardIcon('programs')}}/><Arrow className="card-arrow"/>
      <h2>{t('boundary.learning',lang)}</h2><p>{t('boundary.learnDescription',lang)}</p></a></li>
  </ul><p className="meta"><a href={SEZAC_UNIVERSITIES}>{t('boundary.universities',lang)}</a> · <a href="#/programs/archive">{t('boundary.archive',lang)}</a></p></div></>;
}

function Screen({route,lang,revision,saved}:{route:string;lang:string;revision:number;saved:boolean}){
  const root=useRef<HTMLDivElement>(null);
  const host=useRef<ReturnType<typeof createHost>|null>(null);
  useEffect(()=>{
    host.current=createHost(root.current!);
    return ()=>host.current?.clear();
  },[]);
  useEffect(()=>{void host.current?.show(route,lang,saved)},[route,lang,revision,saved]);
  return <div ref={root} className="view-host"/>;
}

export default function School(){
  const [lang,setLang]=useState('');
  const [route,setRoute]=useState('');
  const [restoring,setRestoring]=useState(false);
  const [offline,setOffline]=useState(false);
  const [open,setOpen]=useState(false);
  const [session,setSession]=useState({id:'',revision:0,saved:false});
  const menu=useRef<HTMLButtonElement>(null);
  const main=useRef<HTMLElement>(null);
  const previous=useRef('');
  const seq=useRef(0);
  const page=route.split('/')[0];
  const label=(key:string)=>t(key,lang);
  async function select(code:string,persist=false){
    if(!MENU_LANGS.includes(code))return;
    if(persist&&!accountState().user)write('lang',code);
    const run=++seq.current;
    await loadLocale(code);
    if(run===seq.current)setLang(code);
  }
  useEffect(()=>{
    function navigate(){
      const next=currentRoute();
      const destination=sezacDestination(next);
      if(destination){location.replace(destination);return;}
      setRoute(next);setOpen(false);
      if(needsSession(next)){
        if(accountState().state==='loading')setRestoring(true);
        void initAccounts();
      }
    }
    navigate();
    const network=()=>setOffline(!navigator.onLine);
    network();
    window.addEventListener('online',network);
    window.addEventListener('offline',network);
    void select(detect());
    let preference:string|undefined;
    let lastId='';
    const off=onAccountChange((reason?:string)=>{
      const {user,state}=accountState();
      const id=user?.id||'';
      if(state==='loading'||(state==='syncing' && lastId!==id))setRestoring(true);
      else if(state!=='syncing' && state!=='loading')setRestoring(false);
      const pref=user?.user_metadata?.ips_profile?.language;
      if(pref!==preference && MENU_LANGS.includes(pref))void select(pref);
      else if(!id&&lastId)void select(detect());
      preference=pref;
      lastId=id;
      setSession(s=>({id,revision:s.revision+1,saved:reason==='profile-saved'}));
    });
    const storage=(event:StorageEvent)=>{
      if(event.key?.endsWith('-auth-token')&&event.newValue)void initAccounts();
    };
    window.addEventListener('storage',storage);
    window.addEventListener('hashchange',navigate);
    return ()=>{off(); window.removeEventListener('storage',storage); window.removeEventListener('offline',network);window.removeEventListener('online',network); window.removeEventListener('hashchange',navigate)};
  },[]);
  useEffect(()=>{
    if(!lang||!route)return;
    document.documentElement.lang=lang;
    document.title=t(page==='assignment'?'practice.teachers':'nav.'+page,lang)+' | Iormughanlo Public School';
    if(previous.current && previous.current!==route){
      window.scrollTo(0,0);
      main.current?.focus({preventScroll:true});
    }
    previous.current=route;
  },[lang,route,page]);
  // Signal the decorative intro only after the localized home has committed,
  // the critical font/logo settle, and its finite entrance animations finish.
  // Never gate deep links, interactions, or reduced-motion startup.
  useEffect(()=>{
    if(!lang||page!=='home'||!document.documentElement.hasAttribute('data-ips-signature'))return;
    let cancelled=false;
    let frame=0;
    let paint=0;
    async function signalReady(){
      const logo=document.querySelector<HTMLImageElement>('.brand-logo');
      await Promise.allSettled([document.fonts?.ready,logo?.decode?.()]);
      if(cancelled)return;
      frame=requestAnimationFrame(()=>{
        const animations=main.current?.getAnimations?.({subtree:true})??[];
        // Only finite entrance animations are part of this first paint.
        const finite=animations.filter(animation=>Number.isFinite(animation.effect?.getComputedTiming().endTime));
        void Promise.allSettled(finite.map(animation=>animation.finished)).then(()=>{
          if(cancelled)return;
          paint=requestAnimationFrame(()=>{
            if(!cancelled)document.dispatchEvent(new Event('ips:home-ready'));
          });
        });
      });
    }
    void signalReady();
    return ()=>{cancelled=true;cancelAnimationFrame(frame);cancelAnimationFrame(paint)};
  },[lang,route,page]);
  if(!lang||!route)return <main className="container ips-startup-loading" aria-busy="true">
    <h1 lang="en">Iormughanlo Public School</h1>
    <p role="status">Səhifə yüklənir…</p>
    <a href="">Yenidən yüklə</a>
  </main>;
  const profile=['account','admin'].includes(page);
  return <>
    <a className="skip-link" href="#main" onClick={e=>{e.preventDefault();main.current?.focus()}}>{label('a11y.skip')}</a>
    <header className="site-header" onKeyDown={event=>{if(open&&event.key==='Escape'){setOpen(false);menu.current?.focus()}}}>
      <div className="container header-inner">
        <a className="brand" href="#/"><img className="brand-logo" src={asset('assets/ips-logo.png')} width="36" height="36" alt=""/>
          <span className="brand-name" lang="en">IORMUGHANLO<br/>PUBLIC SCHOOL</span><span className="brand-tag">{label('brand.tagline')}</span></a>
        <button type="button" ref={menu} className="btn btn-quiet nav-toggle" aria-expanded={open} aria-controls="site-nav" aria-label={label('nav.menu')}
          onClick={e=>{setOpen(!open);if(!open&&!e.detail)requestAnimationFrame(()=>document.querySelector<HTMLElement>('#site-nav a')?.focus())}}>
          <svg aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 6h16"/><path d="M4 12h16"/><path d="M4 18h16"/></svg>
        </button>
        <nav id="site-nav" className={'site-nav'+(open?' is-open':'')} aria-label={label('nav.menu')}>
          {links.map(k=><a key={k} href={k==='home'?'#/':'#/'+k} data-route={k} aria-current={page===k?'page':undefined}
            onClick={()=>{setOpen(false);if(k===route)main.current?.focus()}}>{label('nav.'+k)}</a>)}
          <a href={SEZAC_LESSONS}>{label('boundary.learning')}</a>
        </nav>
        <label className="lang-select"><span className="visually-hidden">{label('lang.label')}</span>
          <span className="lang-compact" aria-hidden="true">{lang.toUpperCase()} <svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="m2.5 4.5 3.5 3 3.5-3"/></svg></span>
          <select id="lang-select" value={lang} onChange={e=>void select(e.target.value,true)}>
            {MENU_LANGS.map(k=><option key={k} value={k}>{languages[k]}</option>)}
          </select></label>
        <a className="btn btn-quiet account-link" href="#/account" data-route="account" aria-current={page==='account'?'page':undefined}>
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"><circle cx="12" cy="8" r="3.5"/><path d="M4.5 20v-1.5a5 5 0 0 1 5-5h5a5 5 0 0 1 5 5V20"/></svg>
          <span className="account-link-text">{label(session.id?'nav.account':'account.signIn')}</span></a>
      </div>
    </header>
    {offline&&<p className="notice" role="status">{label('exam.offline')}</p>}
    <main id="main" tabIndex={-1} ref={main}>{page==='home'?<Home lang={lang}/>:
      restoring?<div className="container page loading" role="status">{label('account.loading')}</div>:
      page==='assignment'?<Assignment key={route+session.id} id={route.split('/')[1]} owner={session.id} lang={lang}/>:
      <Screen key={route+session.id} route={route} lang={lang} revision={profile?session.revision:0} saved={profile&&session.saved}/>}</main>
    <footer className="site-footer"><div className="container footer-inner">
      <span className="footer-name">Iormughanlo Public School<small lang="en">Sezar Labs</small></span>
      <a className="footer-privacy" href="#/privacy">{label('nav.privacy')}</a>
      <span className="footer-langs" role="group" aria-label={label('lang.label')}>
        {MENU_LANGS.map(k=><button type="button" key={k} data-lang={k} aria-pressed={k===lang} onClick={()=>void select(k,true)}>{k.toUpperCase()}</button>)}
      </span><span className="footer-note">{label('footer.note')}</span></div></footer>
  </>;
}
