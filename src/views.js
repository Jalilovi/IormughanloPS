import { mountSavedButtons } from './ui/savedItems.js';
import { t } from './i18n/i18n.js';
import { accountState } from './services/accountService.js';

async function viewFor(page, lang, segments) {
  switch (page) {
    case 'programs': {
      const {renderPrograms,mountPrograms}=await import('./ui/renderPrograms.js');
      const result=await renderPrograms(lang,segments[0]==='archive'?segments.slice(1):segments);
      return typeof result === 'string' ? {html:result,mount:root=>mountPrograms(root,lang)} : result;
    }
    case 'subjects': return (await import('./ui/renderSubjects.js')).renderSubjects(lang);
    case 'practice': return (await import('./ui/renderPractice.js')).renderPractice(lang,segments);
    case 'account': {
      const {renderAccount,mountAccount}=await import('./ui/renderAccount.js');
      return {html:await renderAccount(lang),mount:root=>mountAccount(root,lang)};
    }
    case 'admin': return (await import('./ui/renderAdmin.js')).renderAdmin(lang);
    case 'privacy': return (await import('./ui/renderPrivacy.js')).renderPrivacy(lang);
  }
}

// A single DOM island per migrated view. Dispose timers/readers before replacing its children.
export function createHost(root) {
  let cleanup, revision=0, language;
  mountSavedButtons(root,()=>language);
  function clear(){
    ++revision;
    cleanup?.();
    cleanup=undefined;
    root.replaceChildren();
  }
  async function show(route,lang,saved){
    const run=++revision;
    language=lang;
    const [page,...segments]=route.split('/');
    if(['account','admin'].includes(page) && ['loading','syncing'].includes(accountState().state)){
      clear();
      root.textContent=t('account.loading',lang);
      return;
    }
    root.setAttribute('aria-busy','true');
    try{
      const view=await viewFor(page,lang,segments);
      if(run!==revision)return;
      const profile=page==='account' ? await import('./ui/renderProfile.js') : null;
      if(run!==revision)return;
      const settings=profile?.captureProfileSettings(root);
      cleanup?.();
      cleanup=undefined;
      root.innerHTML=typeof view==='string'?view:view.html;
      const dispose=view.mount?.(root);
      if(typeof dispose==='function')cleanup=dispose;
      profile?.restoreProfileSettings(root,lang,settings,saved);
    }catch{
      if(run===revision)root.textContent=t('error.load',lang);
    }finally{
      if(run===revision)root.removeAttribute('aria-busy');
    }
  }
  return {show,clear};
}
