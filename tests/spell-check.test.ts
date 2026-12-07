import {test} from 'node:test';
import * as assert from 'node:assert/strict';
import {checkSpelling} from '../server/spell-check';

test('finds misspellings separately with UTF-16 offsets and suggestions',async()=>{
 const text='🌞 teh word and teh word';
 const found=await checkSpelling(text,[]);
 const matches=found.filter(item=>item.word==='teh');
 assert.equal(matches.length,2);
 assert.deepEqual(matches.map(item=>item.start),[3,16]);
 assert.ok(matches[0].suggestions.includes('the'));
});

test('respects user dictionary without changing text',async()=>{
 const found=await checkSpelling('Aphelion writes', ['Aphelion']);
 assert.ok(!found.some(item=>item.word==='Aphelion'));
});
