const {chromium}=require('playwright');
const serve=require('./static.cjs');
const {base,assert}=require('./browser.cjs');
(async()=>{
 const server=serve();
 const browser=await chromium.launch({channel:'chrome',chromiumSandbox:true});
 const errors=[];
 try{
 const page=await browser.newPage({locale:'az',viewport:{width:390,height:850}});
 page.setDefaultTimeout(15000);
 page.on('response',r=>{if(r.status()>=400)console.log(r.status(),new URL(r.url()).pathname)});
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text().slice(0,120))});
 for(const url of ['','programs/#/programs/archive','subjects/','account/','privacy/','admin/','practice/','test/?id=practice-mathematics-timed']){
  const r=await page.goto(base+url);
  console.log(url,r.status());assert.equal(r.status(),200);
  await page.waitForSelector('main h1');
 }
 await page.reload();
 await page.click('[data-quiz-start=short]');
 assert.equal(await page.locator('fieldset.practice-question').count(),10);
 await page.click('[data-quiz-finish]');
 await page.click('[data-quiz-start=full]');
 const n=await page.locator('fieldset.practice-question').count();
 assert.ok(n>10);
 console.log('PASS static file server, direct URLs, refresh, short/full',10,n);
 await page.clock.install();
 await page.goto(base+'#/practice/naec/simulation-exam/naec-2026-mathematics-ka-standard-i');
 await page.waitForSelector('[data-timed-start] button:enabled:not(.btn-quiet)',{timeout:32000});
 assert.equal(await page.locator('[data-timed-clock]:visible').count(),0);
 await page.click('[data-timed-start] button:not(.btn-quiet)');
 await page.waitForSelector('[data-paper-count]');
 await page.click('[data-paper-next]');
 await page.locator('select[data-row]').first().selectOption({index:1});
 await page.clock.fastForward(181*60000);
 await page.waitForSelector('[data-timed-result]');
 assert.ok(await page.locator('select[data-row]').first().isDisabled());
 assert.deepEqual(errors,[]);
 console.log('PASS unfaked local Edge + NAEC, timed math sheet, navigation, answer, expiry');
 }catch(e){console.error(errors.slice(0,5),browser.contexts()[0].pages()[0].url(),(await browser.contexts()[0].pages()[0].locator('body').innerText()).slice(0,160));throw e}
 finally{await browser.close();server.close()}
})();
