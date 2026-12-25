import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {inlineSource,inlineHash} from '../scripts/csp-inline.mjs';

test('inline CSP hashes exactly the source the HTML parser executes on Windows and Linux',()=>{
  const lf='let x=1;\nlet y=2;\nconsole.log(x+y);';
  const crlf=lf.replaceAll('\n','\r\n'), cr=lf.replaceAll('\n','\r');
  assert.equal(inlineSource(crlf),lf);
  assert.equal(inlineSource(cr),lf);
  const expected="'sha256-"+createHash('sha256').update(lf).digest('base64')+"'";
  assert.equal(inlineHash(crlf),expected);
  assert.equal(inlineHash(cr),expected);
  assert.equal(inlineHash(lf),expected);
});
