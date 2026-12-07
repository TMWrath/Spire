import {describe,it} from 'node:test';
import assert from 'node:assert/strict';
import {classifyKeyTab} from '../shared/key-tab-scope';

describe('key tab scope classification',()=>{
 it('uses the real collection markers rather than folder names',()=>{
  assert.deepEqual(classifyKeyTab('Wiki/Page.md',''),{area:'general',section:'wiki'});
  assert.deepEqual(classifyKeyTab('Journal/Today.md',''),{area:'general',section:'journal'});
  assert.deepEqual(classifyKeyTab('Elsewhere/Shopping.md','<!-- spire:presentation list -->\n- item'),{area:'general',section:'lists'});
  assert.deepEqual(classifyKeyTab('Lists/plain.md','plain'),{area:'general',section:'files'});
  assert.deepEqual(classifyKeyTab('WikiArchive/Page.md',''),{area:'general',section:'files'});
 });
 it('separates project names and sections',()=>{
  assert.deepEqual(classifyKeyTab('Projects/One/Wiki/Page.md',''),{area:'project',project:'One',section:'wiki'});
  assert.deepEqual(classifyKeyTab('Projects/OneMore/Somewhere/List.md','<!-- spire:presentation list -->\n'),{area:'project',project:'OneMore',section:'lists'});
  assert.deepEqual(classifyKeyTab('Projects/One/Notes/Page.md',''),{area:'project',project:'One',section:'files'});
 });
});
