// Offline candidate browser regression: the real official bytes are fetched
// through validated HTTPS into transient memory once, then supplied by a local
// Playwright route. No official PDF is saved, republished or sent to production.
const {start,base,assert}=require('./browser.cjs');
const {createHash}=require('node:crypto');
const fs=require('node:fs');
const path=require('node:path');
const evidence=process.env.IPS_RELAY_EVIDENCE;
if(evidence)fs.mkdirSync(evidence,{recursive:true});
const az=require('../locales/az.json');
(async()=>{
 const {verifiedPaperEntries}=await import('../src/logic/verifiedPaper.js');
 const meta=verifiedPaperEntries.find(e=>e.id==='naec-2026-asset-102');
 let response;
 try{response=await fetch(meta.url,{redirect:'error',signal:AbortSignal.timeout(30000)})}
 catch(error){
  if(process.env.IPS_SKIP_UNAVAILABLE_SOURCE==='yes'){
   console.warn('SKIP timed relay browser test: official NAEC TLS/network request unavailable: '+error.message);
   return;
  }
  throw error;
 }
 assert.equal(response.status,200);assert.match(response.headers.get('content-type')||'',/^application\/pdf\b/i);
 let size=0;const chunks=[];
 for await(const chunk of response.body){size+=chunk.length;assert(size<=meta.bytes);chunks.push(Buffer.from(chunk))}
 const pdf=Buffer.concat(chunks);
 assert.equal(pdf.length,meta.bytes);assert.equal(createHash('sha256').update(pdf).digest('hex'),meta.sha256);
 const tampered=Buffer.from(pdf);tampered[tampered.length-1]^=1;
 const bodies={tampered,truncated:pdf.subarray(0,pdf.length-1),oversize:Buffer.concat([pdf,Buffer.from([0])]),valid:pdf};
 const {browser,page,errors}=await start();
 const origin=new URL(base).origin;
 const relayPath='/functions/v1/naec-paper';
 const isRelay=url=>new URL(url).pathname.endsWith(relayPath);
 let mode='tampered',reads=0;
 try{
  await page.setViewportSize({width:390,height:844});page.setDefaultTimeout(30000);
  await page.route(url=>isRelay(url.href),route=>{
   const headers={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'apikey, authorization','Access-Control-Allow-Methods':'GET, OPTIONS','Content-Type':'application/pdf'};
   if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});
   assert.equal(route.request().method(),'GET');
   reads++;
   return route.fulfill({status:200,headers,body:bodies[mode]});
  });
  await page.bringToFront();
  const key='iph:simulation:2026:general-skills:az';
  const read=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
  const clickRetry=async selector=>{
   const before=reads;
   await Promise.all([page.waitForResponse(r=>isRelay(r.url())&&r.request().method()==='GET'),page.locator(selector).click()]);
   assert.equal(reads,before+1);
  };
  const errorText=az['practice.focusPaperPreflightError'];
  const waitText=(selector,text)=>page.waitForFunction(({selector,text})=>document.querySelector(selector)?.textContent===text,{selector,text});
  await page.goto(base+'#/practice/naec/simulation/general-skills');
  const status='[data-sim-setup] p[role="status"]';
  const button=page.locator('[data-sim-setup] button.btn').first();
  await waitText(status,errorText);
  if(evidence){
   await page.locator('[data-sim-setup]').scrollIntoViewIfNeeded();
   await page.screenshot({path:path.join(evidence,'timed-preflight-failed-390.png')});
  }
  for(const bad of ['tampered','truncated','oversize']){
   if(bad!=='tampered'){mode=bad;await clickRetry('[data-sim-setup] button.btn-quiet');await waitText(status,errorText)}
   assert.equal(await button.isDisabled(),true,bad);
   assert.equal(await read(),null,bad);
   assert.equal(await page.locator('[data-sim-clock]').count(),0,bad);
  }
  // The device-only relay cache is optional. A valid in-memory preflight
  // must still work if storage is denied; retrying a fresh load can cache it.
  await page.evaluate(()=>{
   window.__ipsRelayCachePut=Cache.prototype.put;
   Cache.prototype.put=async()=>{throw Error('simulated storage denial')};
  });
  mode='valid';
  await clickRetry('[data-sim-setup] button.btn-quiet');
  await page.waitForFunction(()=>document.querySelector('[data-sim-setup] button.btn')?.disabled===false);
  assert.equal(await read(),null);
  assert.equal(await page.evaluate(async()=>(await (await caches.open('ips-verified-paper-v1')).keys()).length),0);
  await page.evaluate(()=>{Cache.prototype.put=window.__ipsRelayCachePut;delete window.__ipsRelayCachePut});
  await page.reload();await page.bringToFront();
  await page.waitForFunction(()=>document.querySelector('[data-sim-setup] button.btn')?.disabled===false);
  assert.equal(await read(),null);
  assert.equal(await page.evaluate(async()=>(await (await caches.open('ips-verified-paper-v1')).keys()).length),1);
  console.log('PASS cache storage denial leaves exact in-memory relay preflight usable; fresh preflight saves it');
  await button.click();
  await page.locator('.practice-paper[data-ready="true"]').waitFor();
  const before=await read();
  assert.equal(before.session.phase,'InProgress');
  assert(before.finalEnds>before.firstEnds);
  // Exact relay bytes should survive a later relay outage in the device-only
  // verified cache, without a second network request or any added exam time.
  const expiry=()=>page.evaluate(async()=>{
    const cache=await caches.open('ips-verified-paper-v1');
    const [key]=await cache.keys();
    return key ? Number((await cache.match(key)).headers.get('X-IPS-Expires')) : null;
  });
  const cachedExpiry=await expiry(),relayReads=reads;
  mode='tampered';
  await page.reload();await page.bringToFront();
  await page.locator('.practice-paper[data-ready="true"]').waitFor({timeout:7000});
  const cached=await read();
  assert.equal(cached.session.id,before.session.id);
  assert.equal(cached.firstEnds,before.firstEnds);assert.equal(cached.finalEnds,before.finalEnds);
  assert.ok(cachedExpiry> Date.now());assert.equal(await expiry(),cachedExpiry);
  assert.equal(reads,relayReads,'verified cache avoids downloading the booklet again');
  console.log('PASS exact relay preflight cache survives later relay failure; immutable deadline and cache expiry');
  // If device storage is cleared, the relay must be pinned again. Bad bytes
  // still fail closed and never reset or extend an already-running exam.
  await page.evaluate(()=>caches.delete('ips-verified-paper-v1'));
  await page.reload();await page.bringToFront();
  await waitText('[data-paper-status]',az['practice.focusPaperError']);
  const failed=await read();
  assert.equal(failed.session.id,before.session.id);
  assert.equal(failed.firstEnds,before.firstEnds);assert.equal(failed.finalEnds,before.finalEnds);
  assert.equal(await page.locator('[data-paper-frame]').count(),0);
  assert.equal(await page.locator('.practice-paper[data-ready="true"]').count(),0);
  if(evidence){
   await page.locator('[data-sim-clock]').scrollIntoViewIfNeeded();
   await page.screenshot({path:path.join(evidence,'timed-running-recovery-390.png')});
  }
  mode='valid';
  await clickRetry('[data-paper-retry]');
  await page.locator('.practice-paper[data-ready="true"]').waitFor();
  const after=await read();
  assert.equal(after.session.id,before.session.id);
  assert.equal(after.firstEnds,before.firstEnds);assert.equal(after.finalEnds,before.finalEnds);
  assert.deepEqual(errors,[]);
  console.log('PASS timed relay tampered/truncated/oversize before clock, exact real PDF starts, restored bad bytes fail closed without extending deadlines, valid retry restores same session (390px)');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
