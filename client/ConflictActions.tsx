import React,{useState} from 'react';
import {MergeSections} from './MergeSections';
export type ConflictAction='keep-server'|'keep-device'|'keep-both'|'merge';
export function ConflictActions({base,server,device,resolve,reviewKey,revision=0}:{base?:string|null;server:string;device:string;reviewKey?:string;revision?:number;resolve:(action:ConflictAction,content?:string)=>Promise<void>}){
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[deferred,defer]=useState(false);
 const [seen,acknowledge]=useState(()=>{
  try{return Number(reviewKey&&localStorage.getItem(reviewKey))||revision;}catch{return revision;}
 });
 const stale=seen!==revision;
 const run=async(action:ConflictAction,content?:string)=>{
  if(stale||busy)return;
  setBusy(true);setError('');
  try{
   await resolve(action,content);
   if(reviewKey)try{localStorage.removeItem(reviewKey+':'+revision);localStorage.removeItem(reviewKey);}catch{}
  }catch(e){setError(e instanceof Error?e.message:String(e));}finally{setBusy(false);}
 };
 if(deferred)return <button type="button" onClick={()=>defer(false)}>Resume review</button>;
 return <>
  {stale&&<div role="status">Server changed to revision {revision}. Check the new changes before applying.
   <button type="button" onClick={()=>{acknowledge(revision);setError('');}}>Review revision {revision}</button></div>}
  <MergeSections key={revision} revision={revision} reviewKey={reviewKey} base={base} local={device} server={server} disabled={busy||stale} save={content=>run('merge',content)}/>
  <details><summary>Choose an entire version</summary><div className="conflict-actions">
   <button type="button" disabled={busy||stale} onClick={()=>void run('keep-device')}>Keep mine</button>
   <button type="button" disabled={busy||stale} onClick={()=>void run('keep-server')}>Keep Server</button>
   <button type="button" disabled={busy||stale} onClick={()=>void run('keep-both')}>Keep both</button>
  </div></details>
  <button type="button" disabled={busy} onClick={()=>defer(true)}>Review later</button>
  {busy&&<p role="status">Resolving conflict…</p>}{error&&<p role="alert">{error}</p>}
 </>;
}
