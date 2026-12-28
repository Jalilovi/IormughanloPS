// Test-only isolated browser verification. Do not store or upload the
// official source document: fetch verified TLS bytes into memory once.
const {start,base,assert}=require('./browser.cjs');
const {createHash}=require('node:crypto');
const source="https://www.naec.ge/uploads/postData/2026/%E1%83%90%E1%83%91%E1%83%98%E1%83%A2%E1%83%A3%E1%83%A0%E1%83%98%E1%83%94%E1%83%9C%E1%83%A2%E1%83%94%E1%83%91%E1%83%98%20-%20%E1%83%92%E1%83%90%E1%83%9B%E1%83%9D%E1%83%A7%E1%83%94%E1%83%9C%E1%83%94%E1%83%91%E1%83%A3%E1%83%9A%E1%83%98%20%E1%83%A2%E1%83%94%E1%83%A1%E1%83%A2%E1%83%94%E1%83%91%E1%83%98/%E1%83%96%E1%83%9D%E1%83%92%E1%83%90%E1%83%93%E1%83%98%20%E1%83%A3%E1%83%9C%E1%83%90%E1%83%A0%E1%83%94%E1%83%91%E1%83%98/2026-%E1%83%96.%E1%83%A3%E1%83%9C%E1%83%90%E1%83%A0%E1%83%94%E1%83%91%E1%83%98-%E1%83%90%E1%83%96%E1%83%94%E1%83%A0%E1%83%91%E1%83%90%E1%83%98%E1%83%AF_%E1%83%9B%E1%83%97%E1%83%9A%E1%83%98%E1%83%90%E1%83%9C%E1%83%98%20%285%29.pdf";
const sha='7f62e5a195918e0608fbe689fff1191b23c442722b5429457f3eb762f5f723be';
const size=2121246;
(async()=>{
 let response;
 try {response=await fetch(source,{redirect:'error',signal:AbortSignal.timeout(30000)});}
 catch(error){
  if(process.env.IPS_SKIP_UNAVAILABLE_SOURCE==='yes'){
   console.warn('SKIP actual browser test: official NAEC TLS/network request unavailable: '+error.message);
   return;
  }
  throw error;
 }
 assert.equal(response.status,200);
 assert.match(response.headers.get('content-type')||'',/^application\/pdf\b/i);
 const chunks=[];let count=0;
 for await(const part of response.body){count+=part.length;assert(count<=size);chunks.push(Buffer.from(part));}
 const pdf=Buffer.concat(chunks);
 assert.equal(count,size);
 assert.equal(createHash('sha256').update(pdf).digest('hex'),sha);
 const {browser,page,errors}=await start();
 try{
  await page.setViewportSize({width:390,height:844});
  page.setDefaultTimeout(20000);
  await page.bringToFront();
  const route=base+'#/practice/naec/simulation/general-skills';
  await page.goto(route);
  const key='iph:simulation:2026:general-skills:az';
  const picker=page.locator('[data-verified-paper-file]');
  const button=page.locator('[data-sim-setup] button.btn').first();
  await picker.waitFor({state:'visible'});
  assert.equal(await button.isDisabled(),true);
  const tampered=Buffer.from(pdf);tampered[tampered.length-1]^=1;
  await picker.setInputFiles({name:'tampered.pdf',mimeType:'application/pdf',buffer:tampered});
  await page.waitForFunction(()=>document.querySelector('[data-exam-preflight]').dataset.state==='error'&&!document.querySelector('[data-verified-paper-file]').disabled);
  assert.equal(await button.isDisabled(),true);
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),key),null);
  await picker.setInputFiles({name:'official.pdf',mimeType:'application/pdf',buffer:pdf});
  await page.waitForFunction(()=>!document.querySelector('[data-sim-setup] button.btn').disabled);
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),key),null);
  await button.click();
  await page.locator('.practice-paper[data-ready="true"]').waitFor();
  const before=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
  assert.equal(before.phase,'verbal');
  assert.equal(before.session.phase,'InProgress');
  assert(before.finalEnds>before.firstEnds);
  await page.reload();
  await page.bringToFront();
  await page.locator('.practice-paper[data-ready="true"]').waitFor();
  const after=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
  assert.equal(after.phase,'verbal');
  assert.equal(after.session.id,before.session.id);
  assert.equal(after.firstEnds,before.firstEnds);
  assert.equal(after.finalEnds,before.finalEnds);
  assert.equal(await page.locator('[data-paper-frame]').count(),0);
  console.log('PASS verified local wrong file, correct official PDF parse, clock start and reload without deadline change (390px)');
  assert.deepEqual(errors,[]);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
