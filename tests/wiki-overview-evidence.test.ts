import {test} from 'node:test';
import * as assert from 'node:assert/strict';
import {overviewEvidence,interleaveOverviewSections,selectAcrossOverviewSections} from '../server/wiki-overview-extractive.ts';

test('long sections cannot crowd out a shorter section when model favors early evidence',async()=>{
 const groups=[Array.from({length:80},(_,i)=>`Routine recipe entry number ${i}.`),['She loves foxes.','She gardens jasmine.']];
 const result=await selectAcrossOverviewSections(groups,async values=>values.slice(0,3));
 assert.ok(result.some(s=>s.includes('foxes')));
 assert.ok(result.length<=3);
 assert.ok(result.every(s=>groups.flat().includes(s)));
});

test('selection batches remain bounded for multibyte text',async()=>{
 const groups=[[...Array.from({length:8},(_,i)=>`${i}: ${'🌞'.repeat(100)}.`)]];
 const batches:string[][]=[];
 await selectAcrossOverviewSections(groups,async values=>{batches.push(values);return values.slice(0,1)});
 assert.ok(batches.length>1);
 assert.ok(batches.every(batch=>Buffer.byteLength(batch.map((v,i)=>`${i+1}. ${v}`).join('\n'),'utf8')<=1500));
});

test('interleaves distinct sections without losing or rewriting their evidence',()=>{
 const result=interleaveOverviewSections([['first note','second note','third note'],['late interest','another interest']]);
 assert.deepEqual(result,['first note','late interest','second note','another interest','third note']);
});

test('extracts readable list and attribute evidence while retaining context and excluding incidental medical data',()=>{
 const page=`## Overview\nMira is a baker.\n## Interests\n<!-- spire-wiki:list -->\n\n- She collects blue glass.\n- She loves foxes.\n\n<!-- /spire-wiki:list -->\n## At a glance\n<!-- spire-wiki:attributes -->\n\n### Favorite animals\n\n- Foxes\n- Elephants\n\n### Medical history\n\n- Wrist injury\n\n<!-- /spire-wiki:attributes -->\n`;
 const {overview,sentences}=overviewEvidence(page);
 assert.equal(overview,'Mira is a baker.');
 assert.ok(sentences.includes('She collects blue glass.'));
 assert.ok(sentences.includes('She loves foxes.'));
 assert.ok(sentences.includes('Favorite animals: Foxes'));
 assert.ok(sentences.includes('Favorite animals: Elephants'));
 assert.ok(!sentences.some(s=>/wrist|medical/i.test(s)));
});

test('standalone list titles retain their section context instead of becoming stray fragments',()=>{
 const {sentences}=overviewEvidence('## Overview\nMira is a baker.\n## Favorite films\n- Country Strong\n## Interests\n- She loves sunflowers.');
 assert.ok(sentences.includes('Favorite films: Country Strong'));
 assert.ok(!sentences.includes('Country Strong'));
 assert.ok(sentences.includes('She loves sunflowers.'));
});

test('infobox values remain associated with their authored labels and are not mistaken for prose',()=>{
 const page=`## At a glance\n<!-- spire-wiki:infobox -->\n\n| Label | Value |\n| --- | --- |\n| Favorite&#32;color | Blue |\n| Surgery | Wrist&#32;operation |\n`;
 const {sentences}=overviewEvidence(page);
 assert.ok(sentences.includes('Favorite color: Blue'));
 assert.ok(!sentences.some(s=>/surgery|operation/i.test(s)));
 assert.ok(!sentences.some(s=>/\|/.test(s)));
});
