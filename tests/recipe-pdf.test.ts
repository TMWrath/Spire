import {test} from 'node:test';
import assert from 'node:assert/strict';
import {makeFilePdf,makeRecipePdf} from '../client/recipe-pdf';
for(const type of ['note','list','wiki','manuscript','calendar','diagram','tasks','audio'])test(`exports ${type} content`,()=>{const out=makeFilePdf('Document',`<!-- spire:presentation ${type} -->\n# Heading\n\nVisible file content`).output();assert.match(out,/Visible file content/);assert.doesNotMatch(out,/spire:presentation/);});
test('exports all steps across page breaks',()=>{const doc=makeRecipePdf('Dinner','## Ingredients\n\n- [ ] Onion\n\n## Instructions\n\n'+Array.from({length:90},(_,i)=>`${i+1}. Cooking step ${i+1}`).join('\n'));assert.ok(doc.getNumberOfPages()>1);assert.match(doc.output(),/Cooking step 90/);assert.match(doc.output(),/Onion/);});
