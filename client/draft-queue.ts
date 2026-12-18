import type {Identity} from './sync';

import {LiveText} from '../shared/live-text';

export const bytes=(s:string)=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
export const encode=(b:Uint8Array)=>{let s='';for(const v of b)s+=String.fromCharCode(v);return btoa(s);};
export type RoomDraft={id:string;text:string;addTemplates:string[];epoch?:string;update?:string;base?:string;rev:number};
export type Rename={base:number;path:string};
export type Commit={epoch:string;update:string;addTemplates:string[];writer:string;order?:number;rename?:Rename};
export type SaveIntent={text:string;addTemplates:string[];rename?:Rename};
export type Queued={room:RoomDraft;commit?:Commit;intent?:SaveIntent};
export const writer=crypto.randomUUID();
// The writer lives for the whole page, including reopening the same file.
let previewOrder=0;
export const nextPreviewOrder=()=>++previewOrder;
// localStorage is shared, but each document owns its own pending writes. Web
// Locks disappear on process loss, unlike a persisted flag or a heartbeat.
const lockPrefix='spire:writer:';
if(typeof window!=='undefined'&&navigator.locks){
 void navigator.locks.request(lockPrefix+writer,()=>new Promise<void>(()=>{})).catch(()=>{});
}
export async function activeWriters(){
 const active=new Set<string>();
 if(navigator.locks){
  const {held,pending}=await navigator.locks.query();
  for(const {name} of [...held??[],...pending??[]])if(name?.startsWith(lockPrefix))active.add(name.slice(lockPrefix.length));
 }
 return active;
}
const ownerOf=(key:string)=>key.slice(key.lastIndexOf(':')+1);
const prefix=(identity:Identity)=>'spire:pending:v3:'+JSON.stringify([identity.server?.id,identity.owner])+':';
export const draftKey=(identity:Identity,id:string)=>prefix(identity)+id+':'+writer;
export function saveDraft(key:string,value:Queued){
 try{localStorage.setItem(key,JSON.stringify(value));return true;}catch{return false;}
}
export function removeDraft(key:string,expected?:string){
 try{
  if(expected!==undefined&&localStorage.getItem(key)!==expected)return false;
  localStorage.removeItem(key);return true;
 }catch{return false;}
}

export function drafts(identity:Identity,active:Set<string>,id=''){
 const entries:{key:string;raw:string;value:Queued}[]=[];
 try{
  for(const key of Object.keys(localStorage))if(key.startsWith(prefix(identity)+(id?id+':':''))){
   if(ownerOf(key)!==writer&&active.has(ownerOf(key)))continue;
   const raw=localStorage.getItem(key);if(!raw)continue;
   try{entries.push({key,raw,value:JSON.parse(raw)});}catch{/* Retain unreadable recovery records. */}
  }
 }catch{/* Editing still works when storage is disabled. */}
 return entries;
}
// Diff by UTF-16 positions (the units used by Y.Text and DOM selections), never split a surrogate pair.
export function span(a:string,b:string){
 let start=0,end=0;
 while(start<a.length&&start<b.length&&a[start]===b[start])start++;
 if(start&&/[\uD800-\uDBFF]/.test(a[start-1]))start--;
 while(end<a.length-start&&end<b.length-start&&a[a.length-1-end]===b[b.length-1-end])end++;
 if(end&&/[\uDC00-\uDFFF]/.test(a[a.length-end]))end--;
 return {start,from:a.length-end,to:b.length-end};
}
export function changeText(doc:LiveText,next:string){
 const {start,from,to}=span(doc.text.toString(),next);
 doc.edit(start,from-start,next.slice(start,to));
}
// Called after /me, never before authentication. Replay the original operation, not a
// new mutation based on today's revision. A changed epoch cannot consume an old draft.
type Current={state:string;rev:number;epoch:string;path?:string};
type Send=(url:string,body?:Commit)=>Promise<Current>;
type Entry=ReturnType<typeof drafts>[number];
// Both a reopened editor and a retry from Home can encounter a Save made
// before the first room read. Seed it exactly once, under the same Web Lock.
function materialize(entry:Entry,current:Current){
 const {key,raw,value:{room,intent}}=entry;
 if(!intent||current.rev!==room.rev||intent.rename&&current.path===undefined)return false;
 const doc=new LiveText(bytes(current.state));
 try{
  if(doc.text.toString()!==room.base)return false;
  changeText(doc,intent.text);
  const commit={epoch:current.epoch,writer:ownerOf(key),order:Number.MAX_SAFE_INTEGER,update:encode(doc.snapshot()),addTemplates:intent.addTemplates,rename:intent.rename};
  changeText(doc,room.text);
  const value={room:{...room,epoch:current.epoch,update:encode(doc.snapshot()),base:undefined},commit};
  if(localStorage.getItem(key)!==raw||!saveDraft(key,value))return false;
  entry.value=value;entry.raw=JSON.stringify(value);return true;
 }finally{doc.destroy();}
}
async function serialized<T>(run:()=>Promise<T>){
 return navigator.locks?navigator.locks.request('spire:replay',run):run();
}
export async function prepareRecovery(identity:Identity,active:Set<string>,id:string,current:Current){
 const waiting=()=>drafts(identity,active,id).filter(({key,value})=>ownerOf(key)!==writer&&value.intent&&!value.commit&&!value.room.epoch);
 if(waiting().length)await serialized(async()=>{for(const entry of waiting())materialize(entry,current);});
}
async function replay(identity:Identity,send:Send){
 let retry=false;
 const active=await activeWriters();
 for(const entry of drafts(identity,new Set())){
  try{
   const {room,intent}=entry.value;
   if(!room||ownerOf(entry.key)===writer)continue;
   // A replacement page can start before the old renderer has released its
   // lock. Recheck saved work after handoff; never replay an active writer.
   if(active.has(ownerOf(entry.key))){
    if(intent||entry.value.commit)retry=true;
    continue;
   }
   const url='/live/files/'+encodeURIComponent(room.id);
   if(intent&&!entry.value.commit&&!room.epoch&&!materialize(entry,await send(url)))continue;
   const {key,raw,value}=entry;
   if(!value.commit||localStorage.getItem(key)!==raw)continue;
   // Only the snapshot frozen by Save may be committed. Later typing stays local.
   const result=await send(url,value.commit);
   if(value.commit.rename&&result.path!==value.commit.rename.path)continue;
   if(value.room.update===value.commit.update&&JSON.stringify(value.room.addTemplates)===JSON.stringify(value.commit.addTemplates))removeDraft(key,raw);
   else if(localStorage.getItem(key)===raw)saveDraft(key,{room:value.room});
  }catch(error){
   // Never retry a rejected revision, denied request or invalid local record.
   const status=(error as {status?:number})?.status;
   if(error instanceof TypeError||error instanceof DOMException&&error.name==='TimeoutError'||status===408||status===429||status!==undefined&&status>=500)retry=true;
  }
 }
 return retry;
}
export async function replayDrafts(identity:Identity,send:Send){
 await resumeWithdrawals(identity);
 return serialized(()=>replay(identity,send));
}
export function retryDrafts(retry:()=>Promise<boolean>,signal:AbortSignal){
 const events=['online','pageshow','spire-resume'];
 let delay=1500,timer:number;
 const stop=()=>{
  clearTimeout(timer);
  for(const event of events)window.removeEventListener(event,wake);
 };
 const wake=async()=>{
  stop();
  if(signal.aborted)return;
  if(!navigator.onLine||await retry().catch(()=>true))schedule();
  else signal.removeEventListener('abort',stop);
 };
 const schedule=()=>{
  if(signal.aborted)return;
  for(const event of events)window.addEventListener(event,wake);
  timer=window.setTimeout(wake,delay);delay=Math.min(delay*2,30000);
 };
 signal.addEventListener('abort',stop,{once:true});schedule();
}

// A discarded preview may still be visible when connectivity drops. Retain
// only its withdrawal (no content or authentication material) until the lease
// expires. The same order is used on every retry, even after a restart.
const withdrawalPrefix=(identity:Identity)=>'spire:withdraw:v1:'+JSON.stringify([identity.server?.id,identity.owner])+':';
type Withdrawal={id:string;writer:string;order:number;until:number};
async function sendWithdrawal(identity:Identity,key:string,raw:string,op:Withdrawal){
 const stop=new AbortController();
 const finish=()=>{stop.abort();removeDraft(key,raw);};
 const remaining=op.until-Date.now();
 if(!(remaining>0&&remaining<=90000)){finish();return;}
 const expiry=window.setTimeout(finish,remaining);
 stop.signal.addEventListener('abort',()=>clearTimeout(expiry),{once:true});
 const send=async()=>{
  try{
   const result=await fetch('/api/live/previews/'+encodeURIComponent(op.id),{
    method:'DELETE',headers:{'X-CSRF-Token':identity.csrf,'Content-Type':'application/json'},
    body:JSON.stringify({writer:op.writer,order:op.order}),keepalive:true,signal:AbortSignal.timeout(5000)
   });
   if(result.status===408||result.status===429||result.status>=500)return true;
   finish();return false;
  }catch{return true;}
 };
 if(!navigator.onLine||await send())retryDrafts(send,stop.signal);
}
export function withdrawPreview(identity:Identity,id:string,author:string){
 const op={id,writer:author,order:author===writer?nextPreviewOrder():Number.MAX_SAFE_INTEGER,until:Date.now()+90000};
 const key=withdrawalPrefix(identity)+id+':'+author,raw=JSON.stringify(op);
 try{localStorage.setItem(key,raw);}catch{/* Retry in this page when storage is unavailable. */}
 void sendWithdrawal(identity,key,raw,op);
}
async function resumeWithdrawals(identity:Identity){
 const prefix=withdrawalPrefix(identity);
 try{
  await Promise.all(Object.keys(localStorage).filter(key=>key.startsWith(prefix)).map(async key=>{
   const raw=localStorage.getItem(key);if(!raw)return;
   const op:Withdrawal=JSON.parse(raw);
   if(key===prefix+op.id+':'+op.writer)await sendWithdrawal(identity,key,raw,op);
  }));
 }catch{/* Never block draft recovery on unavailable storage. */}
}
