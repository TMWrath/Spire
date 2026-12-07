import {test} from 'node:test';
import assert from 'node:assert/strict';
import {checkSpelling} from '../server/spell-check.ts';

test('adversarial repeated long words have bounded suggestion work and remain findings',async()=>{
 const text=Array.from({length:200},(_,i)=>'zzq'+String.fromCharCode(97+i%26).repeat(58)).join(' ');
 const start=Date.now();
 const findings=await checkSpelling(text,[]);
 assert.equal(findings.length,200);
 assert.ok(Date.now()-start<4000,'spell checking must not block the server on a large batch');
});
