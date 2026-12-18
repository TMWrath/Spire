import React,{useMemo,useState} from 'react';
import {mergeMarkdown,resolveMerge,type MergeChoice} from '../shared/markdown-sync';
import {RevisionDiff} from './RevisionHistory';
import type {Revision} from '../shared/model';
type Progress={choices:Record<number,MergeChoice>;preview?:string;page:number};
function read(key?:string):Progress|undefined{
 try{if(key)return JSON.parse(localStorage.getItem(key)??'null')??undefined;}catch{}
}
const version=(content:string):Revision=>({content,rev:0,path:'',time:'',deleted:false});
const Changes=React.memo(function Changes({before,after}:{before:string;after:string}){
 // The History viewer is shared. Don't send an adversarial whole-document
 // replacement through line diff or mount thousands of rows at once.
 if(before.length+after.length>40000||before.split('\n',401).length+after.split('\n',401).length>400)
  return <><p>Large replacement · compare the original texts</p><textarea readOnly value={after} aria-label="Replacement text"/></>;
 return <RevisionDiff previous={version(before)} current={version(after)}/>;
});
export function MergeSections({base,local,server,save,reviewKey,revision,disabled=false}:{base?:string|null;local:string;server:string;save:(content:string)=>Promise<void>;reviewKey?:string;revision:number;disabled?:boolean}){
 const result=useMemo(()=>base!=null?mergeMarkdown(base,local,server):{clean:false,content:null,parts:[{kind:'conflict' as const,base:'',local,server,start:0,end:0}]},[base,local,server]);
 const key=reviewKey&&reviewKey+':'+revision;
 const [prior]=useState(()=>{
  try{const previous=reviewKey&&localStorage.getItem(reviewKey);return previous&&previous!==String(revision)?read(reviewKey+':'+previous):undefined;}catch{}
 });
 const [progress,set]=useState<Progress>(()=>read(key)??{choices:{},page:0}),[error,report]=useState('');
 const update=(next:Progress)=>{
  set(next);if(!key||!reviewKey)return;
  try{localStorage.setItem(key,JSON.stringify(next));localStorage.setItem(reviewKey,String(revision));report('');}
  catch{report('Review storage full. Copy your changes before leaving.');}
 };
 const {choices,page}=progress;
 const conflicts=result.parts.filter(p=>p.kind==='conflict');
 const ready=conflicts.every((_,i)=>choices[i]);
 const preview=progress.preview??(ready?resolveMerge(result,choices):'');
 return <section className="merge-review" aria-label="Three-way section review">
  {prior&&<details><summary>Earlier review (not applied)</summary><textarea readOnly value={prior.preview??JSON.stringify(prior.choices)}/></details>}
  <p>{base==null?'Compare both files manually.':'Independent changes are included. Choose a version for each overlap.'}</p>
  {conflicts.slice(page,page+4).map((part,offset)=>{
   const i=page+offset,choice=choices[i];
   const choose=(value:MergeChoice)=>update({page,choices:{...choices,[i]:value}});
   return <fieldset key={i} disabled={disabled||progress.preview!==undefined}>
    <legend>Change {i+1} of {conflicts.length}{part.end>part.start?` · lines ${part.start+1}–${part.end}`:''}</legend>
    {base!=null&&<details><summary>Base</summary><pre>{part.base||'(empty)'}</pre></details>}
    <h4>My device</h4><Changes before={part.base} after={part.local}/>
    <h4>Server</h4><Changes before={part.base} after={part.server}/>
    <div className="conflict-actions">{(['local','server','both'] as const).map(value=><button type="button" key={value} aria-pressed={choice===value} onClick={()=>choose(value)}>{value==='local'?'Keep mine':value==='server'?'Keep server':'Keep both sections'}</button>)}
     <button type="button" aria-pressed={typeof choice==='object'} onClick={()=>{if(typeof choice!=='object')choose({text:part.local});}}>Edit section</button>
    </div>
    {typeof choice==='object'&&<textarea aria-label={'Merged section '+(i+1)} value={choice.text} onChange={e=>choose({text:e.target.value})}/>}
   </fieldset>;
  })}
  {page>0&&<button type="button" onClick={()=>update({...progress,page:page-4})}>Previous changes</button>}
  {page+4<conflicts.length&&<button type="button" onClick={()=>update({...progress,page:page+4})}>Next changes</button>}
  {ready&&<><label>Final preview<textarea aria-label="Final preview" disabled={disabled} value={preview} onChange={e=>update({...progress,preview:e.target.value})}/></label>
   {progress.preview!==undefined&&<button type="button" disabled={disabled} onClick={()=>update({choices,page})}>Reset preview to section choices</button>}
   {preview.length>1_000_000&&<p>Shorten the preview to save this file.</p>}
   <button type="button" className="primary" disabled={disabled||preview.length>1_000_000} onClick={()=>void save(preview)}>Save resolved sections</button></>}
  {error&&<p role="alert">{error}</p>}
 </section>;
}
