import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {createHash} from 'node:crypto';
import {legacyRedirectTarget,legacyRedirectScript} from '../scripts/legacy-redirect.mjs';
test('old IPS links retain deep routes, query and hash',()=>{
  assert.equal(legacyRedirectTarget('https://jalilovi.github.io/IormughanloPS/#/practice/naec/exams'),'https://ips.sezarlabs.com/IormughanloPS/#/practice/naec/exams');
  assert.equal(legacyRedirectTarget('https://jalilovi.github.io/IormughanloPS/programs/?lang=ka#top'),'https://ips.sezarlabs.com/IormughanloPS/programs/?lang=ka#top');
  assert.equal(legacyRedirectTarget('https://jalilovi.github.io/IormughanloPS'),'https://ips.sezarlabs.com/IormughanloPS/');
});
test('new origin and other repositories never redirect',()=>{
  for(const url of ['https://ips.sezarlabs.com/IormughanloPS/#/','https://jalilovi.github.io/Quiz/','https://jalilovi.github.io/SezAc/','https://jalilovi.github.io/IormughanloPS-other/','https://example.com/IormughanloPS/']) assert.equal(legacyRedirectTarget(url),null);
});
test('OAuth codes, tokens and error callbacks stay on the old origin',()=>{
  for(const suffix of ['?code=abc','#access_token=abc&refresh_token=def','?%63ode=abc','#/account?token_hash=abc','#error=access_denied','?state=abc']) assert.equal(legacyRedirectTarget('https://jalilovi.github.io/IormughanloPS/'+suffix),null);
});
test('actual inline browser script redirects only the old host',()=>{
  let navigation=null;
  vm.runInNewContext(legacyRedirectScript,{URL,URLSearchParams,Set,location:{href:'https://jalilovi.github.io/IormughanloPS/#/subjects',replace:url=>navigation=url}});
  assert.equal(navigation,'https://ips.sezarlabs.com/IormughanloPS/#/subjects');
  navigation=null;
  vm.runInNewContext(legacyRedirectScript,{URL,URLSearchParams,Set,location:{href:'https://ips.sezarlabs.com/IormughanloPS/#/subjects',replace:url=>navigation=url}});
  assert.equal(navigation,null);
  assert.match(createHash('sha256').update(legacyRedirectScript).digest('base64'),/^[a-zA-Z0-9+/]{43}=$/);
});
