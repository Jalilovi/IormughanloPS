const {start,base,assert}=require('./browser.cjs');
const fs=require('node:fs');
const path=require('node:path');
(async()=>{
 const {browser,page,errors}=await start();
 try{
 const dir=process.env.IPS_PAPERS||'../work/ips-official-qa';
 const files=fs.readdirSync(dir);
 const catalog=require('../data/naec/02_naec_gecmis_sinavlar_2024-2026.json');
 const papers=new Map(catalog.assets.map(a=>[a.url,a.id+'.pdf']));
 for(const row of require('../data/teacher-catalog.json').exams)papers.set(row.paper,row.id+'.pdf');
 let failures=1;
 await page.route('**/functions/v1/naec-paper?*',r=>{
   const file=papers.get(new URL(r.request().url()).searchParams.get('url'));
   const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'apikey,authorization'};
   if(r.request().method()==='OPTIONS')return r.fulfill({headers,status:204});
   if(failures-->0||!files.includes(file))return r.fulfill({headers,status:503,body:''});
   return r.fulfill({path:path.join(dir,file),headers,contentType:'application/pdf'});
 });
 page.on('dialog',d=>d.accept());
 const go=async(route,target)=>{await page.goto(base+route);await page.waitForSelector(target)};
 const width=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),page.url());
 for(const w of [390,1440]){
   await page.setViewportSize({width:w,height:890});
   await go('programs/#/programs/archive','#program-search');
   await page.fill('#program-search','GTU');await width();
   await go('subjects/','.tile summary');
   await page.locator('.tile summary').first().click();
   await page.locator('[data-topic]').first().check();
   await width();
   await go('#/practice/naec/resources/students','#student-statistics details');
   await page.locator('#student-statistics summary').first().click();await width();
   await go('#/practice/naec/resources/teachers','[data-teacher-stat-rows] tr');
   await page.selectOption('#teacher-statistics [data-filter=year]','2026');
   assert.ok(await page.locator('[data-teacher-stat-rows] tr').count()>0);
   await width();
   console.log('PASS',w,'student reports, teacher statistics filters');
   await go('practice/#/practice/naec/simulation/general-skills','[data-sim-setup]');
   const startButton=page.locator('[data-sim-setup] button').first();
   if(w===390){
     await page.waitForSelector('[data-sim-setup] .btn-quiet');
     assert.ok(await startButton.isDisabled());
     assert.equal(await page.locator('[data-sim-clock]').count(),0);
     await page.click('[data-sim-setup] .btn-quiet');
   }
   if(w===1440)await page.selectOption('[name=mode]','personal');
   await startButton.click({timeout:20000});
   await page.waitForSelector('[data-paper-count]');
   await page.click('[data-paper-next]');await width();
   await page.selectOption('[data-sim-answer]','b');
   await page.reload();await page.waitForSelector('[data-sim-answer]');
   assert.equal(await page.inputValue('[data-sim-answer]'),'b');
   await page.click('[data-sim-submit]');await page.waitForSelector('[data-sim-number="41"]');
   assert.equal(await page.locator('[data-sim-number="1"]').count(),0);
   await page.click('[data-sim-submit]');await page.waitForSelector('#sim-result-title');
   await width();
   await page.evaluate(()=>localStorage.removeItem('iph:simulation:2026:general-skills:az'));
   console.log('PASS',w,'programs, subjects, PDF, timer, refresh, locked section, results');
   await go('test/?id=teacher-2024-standard-32','[data-quiz-start]');
   await page.reload();await page.waitForSelector('[data-paper-count]');
   await page.click('[data-paper-next]');
   await page.click('[data-quiz-start]');
   await page.locator('[data-answer]').first().selectOption({index:1});
   await page.click('[data-quiz-finish]');await page.waitForSelector('#quiz-result');await width();
   console.log('PASS',w,'teacher PDF, direct refresh, answer, submit');
   await page.evaluate(()=>localStorage.clear());
 }
 assert.deepEqual(errors,[]);
 }catch(e){console.log(page.url(),(await page.locator('body').innerText()).slice(-520),errors.slice(0,2));throw e}
 finally{await browser.close()}
})();
