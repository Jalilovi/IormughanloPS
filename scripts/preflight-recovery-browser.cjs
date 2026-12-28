// Local-only browser regression: fetch validated official bytes into transient
// memory, never rehost them. Intercept the isolated relay to exercise race and
// failure conditions without production traffic or private account data.
const {start,base,assert}=require('./browser.cjs');
const {createHash}=require('node:crypto');
const fs=require('node:fs');
const path=require('node:path');
const az=require('../locales/az.json');
const evidence=process.env.IPS_PREFLIGHT_EVIDENCE;
const key='iph:simulation:2026:general-skills:az';
const route=base+'#/practice/naec/simulation/general-skills';
const selector='[data-exam-preflight]';
const picker='[data-verified-paper-file]';
const startButton='[data-sim-setup] button.btn';
(async()=>{
  const {verifiedPaperEntries}=await import('../src/logic/verifiedPaper.js');
  const meta=verifiedPaperEntries.find(row=>row.id==='naec-2026-asset-102');
  let response;
  try{response=await fetch(meta.url,{redirect:'error',signal:AbortSignal.timeout(30000)})}
  catch(error){
    if(process.env.IPS_SKIP_UNAVAILABLE_SOURCE==='yes'){
      console.warn('SKIP official-byte browser test: '+error.message);return;
    }throw error;
  }
  assert.equal(response.status,200);
  assert.match(response.headers.get('content-type')||'',/^application\/pdf\b/i);
  let size=0; const chunks=[];
  for await(const chunk of response.body){size+=chunk.length;assert(size<=meta.bytes);chunks.push(Buffer.from(chunk))}
  const pdf=Buffer.concat(chunks);
  assert.equal(pdf.length,meta.bytes);
  assert.equal(createHash('sha256').update(pdf).digest('hex'),meta.sha256);
  const {browser,page,errors}=await start();
  let release;
  try{
    page.setDefaultTimeout(30000);
    const urlMatch=url=>url.pathname.endsWith('/functions/v1/naec-paper');
    let mode='pending',reads=0,finished,started;
    const pending=new Promise(resolve=>{release=resolve});
    const late=new Promise(resolve=>{finished=resolve});
    const relayStarted=new Promise(resolve=>{started=resolve});
    await page.route(urlMatch,async request=>{
      reads++;
      if(mode==='pending'){
        started();
        await pending;
        try{await request.fulfill({status:200,headers:{'Content-Type':'application/pdf','Access-Control-Allow-Origin':'*'},body:pdf})}catch{/* superseded request was canceled */}
        finished();
      }else await request.fulfill({status:502,headers:{'Access-Control-Allow-Origin':'*'},body:''});
    });
    const waitState=(state,key)=>page.waitForFunction(({state,key})=>{
      const card=document.querySelector('[data-exam-preflight]');
      return card?.dataset.state===state && card.querySelector('[role=status]').textContent===key;
    },{state,key:az[key]});
    const read=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
    const noAttempt=async()=>{
      assert.equal(await page.locator(startButton).first().isDisabled(),true);
      assert.equal(await read(),null);
      assert.equal(await page.locator('[data-sim-clock]').count(),0);
    };
    if(evidence)fs.mkdirSync(evidence,{recursive:true});
    await page.setViewportSize({width:320,height:850});
    await page.goto(route);
    await waitState('loading','practice.focusPaperPreflightLoading');
    await page.locator(picker).waitFor({state:'visible'});
    await relayStarted;
    assert.equal(await page.locator(picker).isEnabled(),true);
    assert.equal(await page.locator('.exam-paper-local a').getAttribute('href'),meta.url);
    assert.equal(await page.locator('.exam-paper-local a').getAttribute('rel'),'noopener noreferrer');
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),320);
    await noAttempt();
    if(evidence)await page.locator('[data-sim-setup]').screenshot({path:path.join(evidence,'ips-preflight-pending-320.png')});
    // Choose while relay remains pending. The old request must not become ready
    // even when a valid response arrives after the new wrong-file rejection.
    assert.equal(await page.getByLabel('2. '+az['practice.localPaper']).count(),1);
    await page.locator(picker).focus();
    assert.ok(await page.locator('.exam-paper-local .practice-file').evaluate(el=>getComputedStyle(el).outlineStyle!=='none'));
    const [chooser]=await Promise.all([page.waitForEvent('filechooser'),page.locator(picker).click()]);
    await chooser.setFiles({name:'wrong.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-wrong')});
    await waitState('error','practice.focusPaperLocalRejected');
    assert.equal(await page.locator(picker).isEnabled(),true);
    await noAttempt();
    release();
    await late;
    assert.equal(await page.locator(selector).getAttribute('data-state'),'error');
    await noAttempt();
    console.log('PASS pending relay permits immediate local selection; late valid response cannot overwrite wrong-file rejection');
    mode='failed';
    const prior=reads;
    await page.locator(selector+' button').click();
    await waitState('error','practice.focusPaperPreflightError');
    assert.equal(reads,prior+1);
    await noAttempt();
    await page.setViewportSize({width:390,height:850});
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),390);
    if(evidence)await page.locator('[data-sim-setup]').screenshot({path:path.join(evidence,'ips-preflight-failed-390.png')});
    await page.evaluate(fs.readFileSync(require.resolve('axe-core/axe.min.js'),'utf8'));
    const violations=await page.evaluate(async()=> (await axe.run('[data-exam-preflight]',{runOnly:['wcag2a','wcag2aa','wcag21aa','wcag22aa']})).violations.map(v=>v.id));
    assert.deepEqual(violations,[]);
    console.log('PASS preflight panel WCAG A/AA scoped automated accessibility scan: 0 violations');
    // Exact official file + blocked Cache API must not start the timer, and
    // should explain the storage failure rather than blame the source PDF.
    await page.evaluate(()=>{
      window.__ipsCachePut=Cache.prototype.put;
      Cache.prototype.put=async()=>{throw new Error('simulated local storage denial')};
    });
    await page.locator(picker).setInputFiles({name:'official.pdf',mimeType:'application/pdf',buffer:pdf});
    await waitState('error','practice.focusPaperLocalStorageError');
    await noAttempt();
    assert.equal(await page.locator(picker).isEnabled(),true);
    console.log('PASS exact file + local storage denial is distinct, no attempt created');
    await page.evaluate(()=>{Cache.prototype.put=window.__ipsCachePut;delete window.__ipsCachePut});
    await page.locator(picker).setInputFiles({name:'official.pdf',mimeType:'application/pdf',buffer:pdf});
    await waitState('ready','exam.ready');
    assert.equal(await page.locator(startButton).first().isEnabled(),true);
    assert.equal(await page.locator(picker).isVisible(),false);
    assert.equal(await read(),null);
    await page.setViewportSize({width:1366,height:850});
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),1366);
    if(evidence)await page.locator('[data-sim-setup]').screenshot({path:path.join(evidence,'ips-preflight-ready-1366.png')});
    await page.bringToFront();
    await page.locator(startButton).first().click();
    await page.locator('.practice-paper[data-ready="true"]').waitFor();
    const before=await read();
    await page.reload();
    await page.bringToFront();
    await page.locator('.practice-paper[data-ready="true"]').waitFor();
    const after=await read();
    assert.equal(after.session.id,before.session.id);
    assert.equal(after.firstEnds,before.firstEnds);
    assert.equal(after.finalEnds,before.finalEnds);
    assert.equal(await page.locator('[data-paper-frame]').count(),0);
    assert.deepEqual(errors,[]);
    console.log('PASS exact local recovery, explicit start, reload retains immutable deadlines; 320/390/1366 no overflow');
  }finally{release?.();await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
