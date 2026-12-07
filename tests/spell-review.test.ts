import {test} from 'node:test';
import assert from 'node:assert/strict';
import {applySpellingSuggestion} from '../client/spell-review';

test('replaces only the selected occurrence and preserves surrounding text',()=>{
 const text='🌞 teh first, then teh second';
 const start=text.lastIndexOf('teh');
 assert.equal(applySpellingSuggestion(text,{start,end:start+3,word:'teh'},'the'),'🌞 teh first, then the second');
});

test('rejects a stale finding instead of changing the wrong text',()=>{
 assert.equal(applySpellingSuggestion('new text',{start:0,end:3,word:'old'},'the'),null);
});
