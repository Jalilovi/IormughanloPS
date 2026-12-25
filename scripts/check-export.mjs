import {globSync,readFileSync,existsSync} from 'node:fs';
import {inlineSource,inlineHash} from './csp-inline.mjs';
import assert from 'node:assert/strict';

const html=globSync('out/**/*.html');
for(const section of ['','account/','test/','practice/','programs/','admin/','privacy/','subjects/']){
  assert.ok(existsSync('out/'+section+'index.html'),section);
}
for(const path of ['.nojekyll','pdf/pdf.worker.min.mjs','pdf/pdf.min.mjs','assets/favicon.png','assets/ips-logo.png']){
  assert.ok(existsSync('out/'+path),path);
}
for(const file of html){
  const text=readFileSync(file,'utf8');
  const policy=text.match(/<head><meta http-equiv="Content-Security-Policy" content="([^"]+)">/)?.[1];
  assert.ok(policy,file);
  assert.doesNotMatch(policy,/frame-ancestors|report-uri|sandbox|unsafe-eval|script-src[^;]*unsafe-inline/);
  assert.match(policy,/worker-src 'self'/);
  assert.match(policy,/object-src 'none'/);
  assert.ok(policy.split('; ').includes('frame-src https://naec.ge/uploads/postData/ https://www.naec.ge/uploads/postData/'));
  const scripts=policy.split('; ').find(rule=>rule.startsWith('script-src '));
  for(const [,attrs,body] of text.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/gi)){
    if(body){
      assert.equal(body, inlineSource(body), file+' inline source uses CRLF/CR');
      assert.ok(scripts.includes(inlineHash(body)),file);
    }
    const src=attrs.match(/src="([^"]+)"/)?.[1];
    if(src){
      assert.ok(src.startsWith('/IormughanloPS/'),src);
      assert.ok(existsSync('out/'+decodeURIComponent(src.slice('/IormughanloPS/'.length))),src);
    }
  }
}
console.log('PASS export routes, static assets, meta CSP and inline hashes on',html.length,'HTML files');
