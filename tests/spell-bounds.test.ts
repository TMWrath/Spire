import {test} from 'node:test';
import * as assert from 'node:assert/strict';
import {checkSpelling} from '../server/spell-check';
test('long unbroken words do not cause expensive suggestion generation',async()=>{
 const start=Date.now();const findings=await checkSpelling('x'.repeat(24000)+' teh',[]);
 assert.ok(Date.now()-start<2000,'scan must be bounded');
 assert.ok(findings.some(f=>f.word==='teh'));
 assert.ok(findings.every(f=>f.word.length<=64));
});
