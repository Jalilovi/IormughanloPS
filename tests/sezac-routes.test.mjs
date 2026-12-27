import assert from 'node:assert/strict';
import test from 'node:test';
import {sezacDestination, SEZAC_UNIVERSITIES} from '../src/logic/sezacRoutes.js';
test('matched catalog routes target the fixed production SezAc origin',()=>{
 assert.equal(sezacDestination('programs'),SEZAC_UNIVERSITIES);
 assert.equal(sezacDestination('programs/universities'),SEZAC_UNIVERSITIES);
 assert.equal(sezacDestination('programs/u_001'),SEZAC_UNIVERSITIES+'/u_001');
 assert.equal(sezacDestination('programs/u_001/p_0010101'),SEZAC_UNIVERSITIES+'/p-0010101');
});
test('unsupported records, archive, exam/account routes do not leave IPS',()=>{
 for(const route of ['programs/u_181','programs/u_003/p_0030140','programs/u_003/p_0010101','programs/archive','programs/u_001/p_0010101/foo','programs/https%3A','practice/naec/simulation','practice/naec/exam/x','subjects','account']) assert.equal(sezacDestination(route),null,route);
});
