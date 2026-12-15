// Isolated local GoTrue + Mailpit. Never send to a public mail provider.
const {chromium}=require('playwright');
const {base,assert}=require('./browser.cjs');
const serve=require('./static.cjs');
const mail='http://127.0.0.1:56324/api/v1/';
const api='http://127.0.0.1:56321';
const email=crypto.randomUUID()+'@example.test';
async function readMail(path){
  const r=await fetch(mail+path,{redirect:'error'});
  assert.ok(r.ok);
  return r.json();
}
(async()=>{
 const server=serve();
 const browser=await chromium.launch({channel:'chrome',chromiumSandbox:true});
 try{
   const page=await browser.newPage({locale:'az'});
   page.setDefaultTimeout(12000);
   await page.route('**/*',r=>{
     const u=new URL(r.request().url());
     return [api,new URL(base).origin].includes(u.origin)?r.continue():r.abort();
   });
   await page.goto(base+'account/');
   await page.fill('[data-email-form] input',email);
   const sent=page.waitForResponse(r=>r.url().startsWith(api+'/auth/v1/otp')&&r.request().method()==='POST');
   await page.click('[data-email-form] button[type=submit]');
   assert.equal((await sent).status(),200);
   let msg;
   for(let i=0;i<20&&!msg;i++){
     await page.waitForTimeout(250);
     msg=(await readMail('messages')).messages.find(m=>m.To.some(a=>a.Address===email));
   }
   assert.ok(msg,'No Mailpit delivery');
   const body=await readMail('message/'+encodeURIComponent(msg.ID));
   const link=body.HTML.match(/href="([^"]+\/auth\/v1\/verify\?[^"]+)"/)?.[1].replaceAll('&amp;','&');
   assert.ok(link && new URL(link).origin===api,'Unexpected local callback');
   await page.goto(link);
   assert.ok(page.url().startsWith(base),'Callback outside project path');
   await page.waitForSelector('[data-sign-out]');
   await page.click('[data-sign-out]');
   await page.waitForSelector('[data-email-form]');
   console.log('PASS local Mailpit delivery, PKCE return, account, sign out');
 }catch(e){console.error(e.name,e.message.split('\n')[0].split('http')[0]);process.exitCode=1}
 finally{await browser.close();server.close()}
})();
