const {start,base,assert}=require('./browser.cjs');
(async()=>{const {browser,page}=await start();try{
 await page.setViewportSize({width:390,height:850});await page.emulateMedia({reducedMotion:'no-preference'});let blocked=0;
 await page.route('**/_next/static/**/*.js',route=>{if(route.request().url().startsWith(base)){blocked++;return route.abort()}return route.fallback()});
 await page.goto(base);await page.locator('.ips-signature').waitFor({state:'visible',timeout:3000});assert.ok(await page.evaluate(()=>document.documentElement.hasAttribute('data-ips-signature')));const start=Date.now();await page.waitForFunction(()=>!document.documentElement.hasAttribute('data-ips-signature'),{},{timeout:9000});const elapsed=Date.now()-start;assert.ok(blocked>0);assert.ok(await page.locator('.ips-startup-loading a').isVisible());assert.equal(await page.locator('.ips-startup-loading [role=status]').innerText(),'Səhifə yüklənir…');console.log('PASS blocked bundle:',blocked,'scripts; explicit bounded recovery',elapsed,'ms; reload action visible');
 }finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
