const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const serve=require('./static.cjs');
const base='http://127.0.0.1:4173/IormughanloPS/';
const external='https://sezac.sezarlabs.com/public/#/';
(async()=>{
 const server=serve(); let browser;
 try {
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
 for(const width of [390,1440]){
 const context=await browser.newContext({viewport:{width,height:900},locale:'az',reducedMotion:'reduce'});
 // Intercept only the external destination, to check exact navigation without production side effects.
 await context.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.request().url().startsWith('https://sezac.sezarlabs.com/public/')?r.fulfill({contentType:'text/html',body:'SezAc destination captured'}):r.abort());
 const page=await context.newPage(); const errors=[];page.on('pageerror',e=>errors.push(e.message));
 async function go(path,selector){await page.goto(base+path);await page.waitForSelector(selector);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),page.url());}
 await go('','.hero');
 assert.equal(await page.locator('#site-nav a[data-route=programs]').count(),0);
 assert.equal(await page.locator('.hero-cards a[href="'+external+'lessons"]').count(),1);
 for(const lang of ['az','ka','tr','en']){
 await page.selectOption('#lang-select',lang);
 await page.waitForFunction(code=>document.documentElement.lang===code,lang);
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),lang);
 }
 await go('#/practice/naec/quizzes','#practice-items .card');
 await go('#/practice/naec/exams','#practice-items .card');
 await go('#/practice/naec/simulation/general-skills','[data-sim-setup]');
 await go('#/subjects','.tile');
 await go('#/practice/naec/curricula','.practice-detail');
 await go('#/programs/archive','#program-search');
 await go('#/programs/u_181','#program-search');
 await page.goto(base+'#/programs/u_001/p_0010101');
 await page.waitForURL(external+'universities/p-0010101');
 await page.goto(base+'programs/');
 await page.waitForURL(external+'universities');
 assert.deepEqual(errors,[]);
 await context.close();console.log('PASS',width,'four locale layout, exam catalog, quiz, simulation setup, syllabus, archive, exact redirect');
 }
 }finally{await browser?.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
