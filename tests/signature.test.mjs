import test from 'node:test';
import assert from 'node:assert/strict';
import {eligibleSignature} from '../scripts/signature.mjs';

const root='https://ips.sezarlabs.com/IormughanloPS/';
test('signature is eligible only on the clean homepage',()=>{
  for(const suffix of ['', '#/', '#/home'])assert.equal(eligibleSignature(root+suffix),true,suffix);
  assert.equal(eligibleSignature(root.slice(0,-1)),true);
  for(const suffix of ['#/practice','#/practice/naec/simulation','#/account','#/subjects','#/home?code=abc','?code=abc','?continuity=1','?token_hash=abc','#access_token=abc','?error_code=1','test/','account/','privacy/'])assert.equal(eligibleSignature(root+suffix),false,suffix);
});
