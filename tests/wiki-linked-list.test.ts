import test from 'node:test';
import assert from 'node:assert/strict';
import {buildGraph} from '../client/mind-map-model';
import {refactor,type Note} from '../shared/model';
const note=(id:string,path:string,content:string):Note=>({id,path,content,rev:1,deleted:false,time:'',history:[]});
test('a portable list reference creates one original-to-wiki backlink, survives target move and vanishes when inaccessible',()=>{
 const wiki=note('page','Wiki/Walk.md','<!-- spire-wiki:list-reference -->\n\n[Open original list](../Lists/Weekend%20plans.md)\n\n');
 const list=note('original','Lists/Weekend plans.md','<!-- spire:presentation list -->\n- Boots');
 const twin={...list,id:'other',path:'Archive/Weekend plans.md'};
 const files=[wiki,list,twin],expected=[{source:list.id,target:wiki.id}];
 assert.deepEqual(buildGraph(files).edges,expected);
 const path='Moved/Trip.md',content=refactor(wiki,files,list.id,path);
 assert.match(content,/\.\.\/Moved\/Trip\.md/);
 assert.deepEqual(buildGraph([{...wiki,content},{...list,path},twin]).edges,expected);
 assert.deepEqual(buildGraph([wiki,twin]).edges,[]);
 assert.deepEqual(buildGraph([wiki,{...list,deleted:true},twin]).edges,[]);
});
