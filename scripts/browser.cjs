const { chromium } = require('playwright');
const path = require('node:path');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const root = path.resolve(process.argv[2] || 'out');
const v1 = !fs.existsSync(path.join(root,'_next'));
const prefix = '/IormughanloPS/';
const base = 'http://127.0.0.1:4173'+prefix;
async function start(){
 const browser = await chromium.launch(process.env.IPS_CHROMIUM_PATH
   ? {executablePath:process.env.IPS_CHROMIUM_PATH,chromiumSandbox:true}
   : {channel:'chrome',chromiumSandbox:true});
 const page = await browser.newPage({locale:'az',reducedMotion:'reduce'});
 const errors=[];
 page.on('pageerror',err=>{console.log(err.message);errors.push(err.message)});
 page.on('console',msg=>{if(msg.text().includes('Content Security Policy'))errors.push(msg.text().slice(0,160))});
 page.setDefaultTimeout(7000);
 await page.route('**/*',route=>{
   const url = new URL(route.request().url());
   if(url.href.startsWith(base)){
     let file = path.resolve(root,decodeURIComponent(url.pathname.slice(prefix.length))+(url.pathname.endsWith('/')?'index.html':''));
     if(file.startsWith(root+path.sep)&&fs.existsSync(file)) return route.fulfill({path:file});
     console.log('404',url.pathname);
     return route.fulfill({status:404,body:''});
   }
   if(url.hostname==='127.0.0.1'&&url.port==='56321')return route.fetch({maxRedirects:0,timeout:6000}).then(response=>route.fulfill({response})).catch(()=>route.abort());
   if(url.pathname.endsWith('ips_content_overrides'))return route.fulfill({json:[],headers:{'Access-Control-Allow-Origin':'*'}});
   return route.abort();
 });
 return {browser,page,errors};
}
module.exports={start,base,v1,assert};
if(require.main===module)(async()=>{
 const {browser,page,errors}=await start();
 try{
 await page.addInitScript(()=>{
   window.metrics={lcp:0,cls:0};
   new PerformanceObserver(list=>{for(const e of list.getEntries())window.metrics.lcp=e.startTime}).observe({type:'largest-contentful-paint',buffered:true});
   new PerformanceObserver(list=>{for(const e of list.getEntries())if(!e.hadRecentInput)window.metrics.cls+=e.value}).observe({type:'layout-shift',buffered:true});
 });
 const dir=process.env.IPS_EVIDENCE || '../ips-evidence';
 fs.mkdirSync(dir,{recursive:true});
 for(const width of [320,390,768,1440]){
  await page.setViewportSize({width,height:900});
  await page.goto(base);
  await page.waitForSelector('main .hero h1');
  await page.evaluate(()=>document.fonts.ready);
  await page.waitForTimeout(400);
  console.log(width,await page.evaluate(()=>({...window.metrics,width:document.documentElement.scrollWidth,bytes:performance.getEntriesByType('resource').reduce((n,r)=>n+r.decodedBodySize,0)})));
  await page.screenshot({path:path.join(dir,(v1?'v1':'v2')+'-'+width+'.png'),fullPage:true});
 }
 assert.deepEqual(errors,[]);
 }finally{await browser.close()}
})();
