import {openDB,type DBSchema} from 'idb';
import {safePath,type Note,type Revision} from '../shared/model';
import {contentFingerprint as hash} from '../shared/workspace-index';
import {eligible,fileOperation,folderOperation,project,treeDigest,type Operation} from '../shared/replica';
import type {Identity,Snapshot} from './sync';

export const scopeOf=(i:Identity)=>i.server!.id+':'+i.owner;
export const signedOut='spire:logout-pending:v1';
const marker=()=>document.cookie.split('; ').find(c=>c.startsWith('spire_replica='))?.slice('spire_replica='.length);
export function lockLocal(){document.cookie='spire_replica=; Max-Age=0; Path=/; SameSite=Strict';}
type Lease={owner:string;username:string;server:NonNullable<Identity['server']>;expires:number;binding:string};
type State={queue:Operation[];seq:number};
interface Database extends DBSchema{
 grants:{key:string;value:Lease};
 snapshots:{key:string;value:Snapshot};
 journals:{key:string;value:State};
 media:{key:[string,string];value:Blob};
}
const storage=()=>openDB<Database>('spire-replica-v1',1,{upgrade(db){for(const name of ['grants','snapshots','journals','media'] as const)db.createObjectStore(name);}});
type DB=Awaited<ReturnType<typeof storage>>;
type Transport={request:(url:string,options?:RequestInit,csrf?:string)=>Promise<any>;raw:(url:string,options?:RequestInit)=>Promise<Response>};
const strict={durability:'strict'} as const;
async function fingerprint(blob:Blob){
 const base64=await new Promise<string>((resolve,reject)=>{
  const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.onerror=()=>reject(reader.error);reader.readAsDataURL(blob);
 });
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(base64));
 return Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
}
export class AccessEnded extends Error{}
export class Replica{
 private urls=new Map<string,string>();
 private closed=false;
 private state:State={queue:[],seq:-1};
 private snapshot?:Snapshot;
 private channel?:BroadcastChannel;
 private constructor(private db:DB,private grant:Lease,readonly scope:string){}
 get remote(){return this.snapshot;}
 get queue(){return this.state.queue;}
 get view(){return this.snapshot&&project(this.snapshot,this.queue);}
 get valid(){const cookie=marker();return !this.closed&&!!cookie&&this.grant.expires>Date.now()&&this.grant.binding===hash(cookie)&&!localStorage.getItem(signedOut);}
 get identity():Identity{return {owner:this.grant.owner,server:this.grant.server,username:this.grant.username,csrf:'',browser:true};}
 private check(){if(!this.valid)throw new AccessEnded('Sign in required');}
 private get headers(){return {'X-Spire-Scope':this.scope};}
 // The marker only selects a timeout. Opening still requires the full
 // grant, session proof, scope and complete durable checkpoint below.
 static startupTimeout(fallback:number){
  return typeof document!=='undefined'&&marker()&&!localStorage.getItem(signedOut)?1200:fallback;
 }
 static async open(api:Transport,identity?:Identity){
  const db=await storage();
  try{
   let lease:Lease|undefined;
   if(identity?.server){
    const response=await api.request('/replica/session',{cache:'no-store',signal:AbortSignal.timeout(Replica.startupTimeout(25000)),headers:{'X-Spire-Scope':scopeOf(identity)}});
    lease={owner:identity.owner,server:identity.server,username:identity.username,expires:response.expires,binding:response.binding};
   }else{
    const cookie=marker();if(!cookie||localStorage.getItem(signedOut))throw new AccessEnded();
    if(/; wv\)/.test(navigator.userAgent)){
     const proof=await fetch('/__spire/offline-binding',{cache:'no-store'});
     if(!proof.ok||await proof.text()!=='bound')throw new AccessEnded();
    }
    lease=await db.get('grants',hash(cookie));
   }
   if(!lease?.server?.id||!lease.owner||!Number.isFinite(lease.expires))throw new AccessEnded();
   const r=new Replica(db,lease,lease.server.id+':'+lease.owner);r.check();
   await r.reload();
   if(!identity&&!r.snapshot)throw new AccessEnded();
   return r;
  }catch(error){db.close();throw error;}
 }
 listen(onChange:()=>void){
  if(typeof BroadcastChannel!=='undefined'){
   this.channel=new BroadcastChannel('spire:'+this.scope);this.channel.onmessage=onChange;
  }
 }
 close(){this.closed=true;this.channel?.close();this.db.close();for(const url of this.urls.values())URL.revokeObjectURL(url);this.urls.clear();}
 private async reload(){
  const tx=this.db.transaction(['snapshots','journals']);
  const state=await tx.objectStore('journals').get(this.scope);
  if(!state)return;
  if(this.state.seq!==state.seq)this.snapshot=await tx.objectStore('snapshots').get(this.scope);
  if(!this.snapshot||this.snapshot.seq!==state.seq)throw Error('Incomplete device checkpoint. Reconnect to recover.');
  this.state=state;
  await this.loadUrls();
 }
 private async loadUrls(){
  const view=this.view;if(!view)return;
  const wanted=new Set(view.attachments.map(a=>a.contentHash));
  for(const [key,url] of this.urls)if(!wanted.has(key)){URL.revokeObjectURL(url);this.urls.delete(key);}
  for(const key of wanted)if(key&&!this.urls.has(key)){
   const blob=await this.db.get('media',[this.scope,key]);this.check();
   if(!blob)throw Error('Attachment missing from device storage.');
   this.urls.set(key,URL.createObjectURL(blob));
  }
 }
 url(key?:string){return this.valid&&key&&this.urls.get(key);}
 async media(key:string){
  this.check();const bytes=await this.db.get('media',[this.scope,key]);this.check();
  if(!bytes)throw Error('Attachment missing from device storage.');
  return bytes;
 }
 // One strict transaction is the save boundary. Never hold an IDB transaction
 // across a network await. Re-read the journal to preserve concurrent appends.
 async append(operation:Operation,blob?:Blob){
  this.check();const tx=this.db.transaction(['journals','media'],'readwrite',strict);
  const journal=tx.objectStore('journals'),state=await journal.get(this.scope);
  if(!state||state.seq!==this.state.seq||state.queue.map(o=>o.op).join()!==this.queue.map(o=>o.op).join()){
   await tx.done;await this.reload();throw Error('Workspace changed during save. Your draft is retained.');
  }
  if(!state.queue.some(o=>o.op===operation.op)){
   state.queue.push({...operation,time:new Date().toISOString()});
   if(operation.kind==='upload'&&blob)await tx.objectStore('media').put(blob,[this.scope,operation.contentHash]);
   await journal.put(state,this.scope);
  }
  await tx.done;this.check();this.state=state;await this.loadUrls();this.channel?.postMessage('pending');
 }
 async file(note:Note,op:string,ancestor?:Revision){
  const view=this.view!,before=view.notes.find(n=>n.id===note.id);
  if(before&&before.content===note.content&&before.path===note.path&&before.deleted===note.deleted&&JSON.stringify(before.templateIds??[])===JSON.stringify(note.templateIds??[]))return before;
  const operation=fileOperation(view,note,op,ancestor);
  await this.append(operation);return this.view!.notes.find(n=>n.id===note.id)!;
 }
 async folder(url:string,body:Parameters<typeof folderOperation>[2]&{expected?:string}){
  if(body.expected&&body.expected!==treeDigest(this.view!,body.path))throw Error(body.mode==='empty'?'Folder is no longer empty or has changed. Refresh before deleting.':'Folder contents changed. Refresh before deleting.');
  await this.append(folderOperation(this.view!,url,body));return {path:body.path};
 }
 async upload(path:string,blob:Blob){
  safePath.parse(path);if(blob.size>10_000_000||/\.md$/i.test(path))throw Error('Invalid attachment or larger than 10 MB');
  if(this.view!.attachments.some(a=>a.path.toLowerCase()===path.toLowerCase()))throw Error('Attachment already exists');
  const contentHash=await fingerprint(blob);
  const safe=/^(image\/(png|jpeg|webp|gif)|audio\/[\w.+-]+|video\/[\w.+-]+|application\/pdf)$/.test(blob.type)?blob:blob.slice(0,blob.size,'application/octet-stream');
  await this.append({kind:'upload',op:crypto.randomUUID(),id:'upload:'+path,path,size:blob.size,contentHash},safe);return {path};
 }
 private async pull(api:Transport,force:boolean){
  const next=await api.request('/replica/snapshot'+(!force&&this.snapshot?'?after='+this.snapshot.seq:''),{headers:this.headers,cache:'no-store'});
  if(next.unchanged&&this.snapshot)return this.snapshot;
  if(!Array.isArray(next.notes)||!Array.isArray(next.attachments)||!Number.isSafeInteger(next.seq)||next.seq<this.state.seq)throw Error('Stale or incomplete replica snapshot');
  // Stage by immutable content hash; never advance the checkpoint until all
  // referenced bytes are durable. A failed download can resume at the next blob.
  for(const asset of next.attachments){
   this.check();const key:[string,string]=[this.scope,asset.contentHash];
   if(await this.db.getKey('media',key))continue;
   const result=await api.raw('/replica/attachment?path='+encodeURIComponent(asset.path),{headers:this.headers,cache:'no-store'});
   if(result.status===401||result.status===403)throw new AccessEnded();
   if(!result.ok)throw Error('Attachment download interrupted');
   const bytes=await result.blob();
   if(bytes.size!==asset.size||await fingerprint(bytes)!==asset.contentHash)throw Error('Attachment changed during download');
   const tx=this.db.transaction('media','readwrite',strict);await tx.store.put(bytes,key);await tx.done;
  }
  return next as Snapshot;
 }
 private async checkpoint(next:Snapshot,done:Set<string>,failed:Map<string,string>,retry:Map<string,NonNullable<Operation['retry']>>){
  this.check();const tx=this.db.transaction(['snapshots','journals','grants'],'readwrite',strict);
  const journals=tx.objectStore('journals'),state=await journals.get(this.scope)??{queue:[],seq:-1};
  if(state.seq>next.seq){await tx.done;await this.reload();return;}
  const changed=state.seq!==next.seq||done.size||failed.size||retry.size;
  if(state.seq!==next.seq)await tx.objectStore('snapshots').put(next,this.scope);
  state.seq=next.seq;
  state.queue=state.queue.filter(o=>!done.has(o.op)).map(o=>{
   if(failed.has(o.op))return {...o,problem:failed.get(o.op),retry:undefined};
   return retry.has(o.op)?{...o,retry:retry.get(o.op)}:o;
  });
  if(changed)await journals.put(state,this.scope);
  await tx.objectStore('grants').put(this.grant,this.grant.binding);
  await tx.done;this.check();this.snapshot=next;this.state=state;await this.loadUrls();
  if(changed)this.channel?.postMessage('checkpoint');
 }
 async sync(api:Transport,csrf:string){
  const drain=async()=>{
   this.check();await this.reload();
   const sent=new Set<string>(),failed=new Map<string,string>(),retry=new Map<string,NonNullable<Operation['retry']>>();
   // Use independent lanes: blocked parent paths cannot starve other files.
   const batch=this.snapshot?eligible(this.snapshot,this.queue,16):[];
   // Eligible operations are independent. Send small edits before potentially
   // slow binary transfers; a failed transfer still fences all its consumers.
   batch.sort((a,b)=>Number(a.kind==='upload')-Number(b.kind==='upload'));
   for(const o of batch){
    this.check();let url='/replica/'+o.kind,body:Blob|string=JSON.stringify(o);
    const headers=new Headers(this.headers);
    if(o.kind==='upload'){
     url+='?path='+encodeURIComponent(o.path)+'&op='+o.op;headers.set('Content-Type','application/octet-stream');
     const blob=await this.db.get('media',[this.scope,o.contentHash]);if(!blob){failed.set(o.op,'Local attachment missing');continue;}body=blob;
    }
    try{await api.request(url,{headers,method:'POST',body},csrf);sent.add(o.op);}
    catch(error){
     const e=error as {status?:number;message:string;details?:{mutation?:{id:string}}};
     if(e.status===409&&e.details?.mutation?.id===o.id)sent.add(o.op);
     else if(e.status&&[400,404,409,410,413,422].includes(e.status))failed.set(o.op,e.message);
     else if(e.status===408||e.status===429||e.status&&e.status>=500||error instanceof TypeError||error instanceof DOMException&&error.name==='TimeoutError'){
      const attempt=Math.min(7,(o.retry?.attempt??0)+1);
      retry.set(o.op,{attempt,at:Date.now()+Math.min(30000,750*2**(attempt-1))});
      if(!navigator.onLine)throw error;
     }else throw error;
    }
   }
   const next=await this.pull(api,!!batch.length);
   await this.checkpoint(next,sent,failed,retry);
   const now=Date.now();
   if(eligible(next,this.queue,1,now).length)return 60;
   let delay:number|undefined;
   for(const o of this.queue)if(o.retry&&o.retry.at>now)delay=Math.min(delay??30000,o.retry.at-now);
   return delay;
  };
  return navigator.locks?navigator.locks.request('spire-sync:'+this.scope,drain):drain();
 }
}
