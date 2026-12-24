import test from 'node:test';
import assert from 'node:assert/strict';
import {download,official,limit} from '../supabase/functions/naec-paper/pdf.ts';
import {officialNativePaperUrl} from '../src/logic/officialPaper.js';
const url=new URL('https://www.naec.ge/uploads/postData/year/a.pdf');
test('allowed NAEC PDF path and no redirected fetch',async()=>{
 assert.ok(official(url));
 assert.equal(official(new URL('https://example.org/uploads/postData/year/a.pdf')),false);
 assert.equal(official(new URL('https://www.naec.ge/news/a.pdf')),false);
 const r=await download(url,async(_,opts)=>{
   assert.equal(opts.redirect,'error');assert.ok(opts.signal);
   return new Response(new Blob(['%PDF-1.4'],{type:'application/pdf'}));
 });
 assert.equal(r.status,200);assert.equal(await r.text(),'%PDF-1.4');
});
test('invalid PDF signature, type, size and redirect rejected',async()=>{
 for(const [value,type,length,status,want] of [['HTML','application/pdf',4,200,502],['%PDF-','text/html',5,200,502],
 ['%PDF-','application/pdf',limit+1,200,413],['%PDF-','application/pdf',5,301,502]]){
   const r=await download(url,async()=>new Response(value,{status,headers:{'content-type':type,'content-length':String(length)}}));
   assert.equal(r.status,want);
 }
});
test('active dictionaries have identical keys and no encoding loss',async()=>{
 const fs=await import('node:fs');
 let keys;
 for(const lang of ['az','tr','en','ka']){
  const d=JSON.parse(fs.readFileSync('locales/'+lang+'.json'));
  keys??=Object.keys(d).sort();assert.deepEqual(Object.keys(d).sort(),keys);
  assert.ok(Object.values(d).every(s=>typeof s==='string'&&s.trim()&&!s.includes('\uFFFD')));
 }
});

test('native viewer accepts only exact official public HTTPS PDF paths and never focus mode',()=>{
 const valid='https://naec.ge/uploads/postData/year/%E1%83%90.pdf#page=2';
 assert.equal(officialNativePaperUrl(valid),valid);
 assert.equal(officialNativePaperUrl('https://www.naec.ge/uploads/postData/a.pdf'),'https://www.naec.ge/uploads/postData/a.pdf');
 assert.equal(officialNativePaperUrl(valid,true),null);
 for(const bad of [null,'http://naec.ge/uploads/postData/a.pdf','https://naec.ge.evil.test/uploads/postData/a.pdf',
   'https://user:password@naec.ge/uploads/postData/a.pdf','https://naec.ge:444/uploads/postData/a.pdf',
   'https://naec.ge/uploads/postData/a.pdf?token=abc','https://naec.ge/uploads/postData/a.pdf#other=2',
   'https://naec.ge/uploads/postData/../postData/a.pdf','https://naec.ge/uploads/postData/%2e%2e/postData/a.pdf',
   'https://naec.ge/uploads/postData/%2fsecret.pdf','https://naec.ge/uploads/postData/%252e.pdf',
   'https://naec.ge/uploads/postData/%5csecret.pdf','https://naec.ge/uploads/else/a.pdf',
   'https://naec.ge/uploads/postData/a.html','https://evil.test/uploads/postData/a.pdf','javascript:alert(1)'])
   assert.equal(officialNativePaperUrl(bad),null,String(bad));
});
