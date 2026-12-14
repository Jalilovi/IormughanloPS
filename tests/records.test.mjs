import {test} from 'node:test';
import assert from 'node:assert/strict';
import {validRecord,validProfile,mergeGuest} from '../src/logic/records.js';
import {routeFrom} from '../src/router.js';
import {examSession} from '../src/logic/examSession.js';
import {pick} from '../src/i18n/i18n.js';
test('Loading, retry, ready, single start and restored expiry',()=>{
 const x=examSession();
 assert.equal(x.transition('start',1,10).phase,'Loading');
 assert.equal(x.transition('failed').phase,'Error');
 x.transition('retry');x.transition('loaded');
 const first=x.transition('start',10,20);
 assert.equal(x.transition('start',15,100).id,first.id);
 assert.equal(examSession(first).transition('submit',30).phase,'Expired');
 assert.equal(x.transition('submit',29).phase,'Completed');
 assert.equal(x.transition('start',90,20).phase,'Completed');
});
test('guest import preserves server edits, removals, history identity and union',()=>{
 const server=new Map([['practice:saved:a',false],['topic:m',false],['done-topics',['one']]]);
 const guest=new Map([['practice:saved:a','a'],['topic:m',true],['done-topics',['one','two']],['practice:saved:b','b'],['role','admin']]);
 const {merged,conflicts}=mergeGuest(server,guest);
 assert.equal(merged.get('topic:m'),false);
 assert.equal(merged.get('practice:saved:a'),false);
 assert.equal(merged.has('role'),false);
 assert.equal(merged.get('practice:saved:b'),'b');
 assert.equal(conflicts.length,2);
 assert.deepEqual(merged.get('done-topics'),['one','two']);
 assert.deepEqual(mergeGuest(merged,guest).merged,merged);
});
test('bounded records and profile',()=>{
 assert.equal(validRecord('topic:m',{}),false);
 assert.equal(validRecord('practice:saved:a','x'.repeat(520000)),false);
 assert.equal(validRecord('quiz-history:a',{total:1,score:2}),false);
 const p={displayName:'Əli',grade:'11',avatar:'navy',language:'az',university:'',program:'',days:['1'],subjects:['math'],weeklyTests:2,examYear:'2027'};
 assert.ok(validProfile(p));
 assert.ok(!validProfile({...p,days:['7']}));
 assert.ok(!validProfile({...p,weeklyTests:51}));
});
test('static query, legacy URLs and translation fallback',()=>{
 const route=path=>routeFrom(new URL('https://ips.test/IormughanloPS/'+path));
 assert.equal(route('test/?id=teacher-2024-standard-32'),'practice/naec/teacher-quiz/teacher-2024-standard-32');
 assert.equal(route('subjects/#/practice/naec/exams'),'practice/naec/exams');
 assert.equal(route('test/?id=%3Cscript%3E'),'practice/naec/quizzes');
 assert.equal(pick({az:'Ə',en:'E'},'ka'),'E');
});
