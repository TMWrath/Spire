import {mutationSchema,type Conflict,type Revision,type Note,type SavedTemplate} from '../shared/model';
import {type Operation,paths} from '../shared/replica';
import {Replica,AccessEnded,scopeOf,signedOut,lockLocal} from './replica';
import {mediaPath,setAttachmentResolver} from './attachment-urls';
import {rememberRecent} from './recent-files';
import {watchWorkspace} from './workspace-events';
import {drafts,replayDrafts,retryDrafts,writer} from './draft-queue';

export type Identity={owner:string;username:string;csrf:string;browser?:boolean;server?:{id:string;name:string};device?:{id:string;name:string}};
export type Snapshot={visualGroups?:Record<string,import('../shared/visual-groups').VisualGroup[]>;quickActions?:import('../shared/quick-actions').QuickAction[];recentFiles?:string[];sources?:import('../shared/sources').Source[];templates?:SavedTemplate[];seq:number;notes:Note[];folders:string[];styles:Record<string,string>;conflicts:Conflict[];attachments:{path:string;size:number;contentHash?:string}[];trashedFiles?:{id:string;path:string;kind:'attachment'|'style';time:string;size:number}[]};
type Cache={identity?:Identity;snapshot:Snapshot;outbox:Operation[]};
const blank=():Cache=>({snapshot:{seq:0,notes:[],folders:[],styles:{},conflicts:[],attachments:[]},outbox:[]});
const listeners=new Set<()=>void>();

export class ApiError extends Error{constructor(public status:number,message:string,public details?:Conflict){super(message);}}

export class Engine{
 cache:Cache=blank();status='Opening server workspace';listeners=listeners;authRequired=false;connected=true;
 private replica?:Replica;
 private failures=0;
 private timer?:number;
 private readonly savingDrafts=new Set<string>();
 private recoveredSaves=0;
 private countRecovery(){
  const identity=this.cache.identity;
  this.recoveredSaves=identity&&this.replica?drafts(identity,new Set()).filter(({key,value})=>
   (value.commit||value.intent)&&(!key.endsWith(':'+writer)||!this.savingDrafts.has(value.room.id))).length:0;
 }
 get cacheKey(){return this.replica?.scope??'server';}
 get durable(){return !!this.replica?.remote;}
 get pending(){return this.cache.outbox.length+this.savingDrafts.size+this.recoveredSaves+this.cache.snapshot.conflicts.length;}
 pendingDraft(id:string,value:boolean){
  if(value===this.savingDrafts.has(id)&&!this.recoveredSaves)return;
  const before=this.pending;
  if(value)this.savingDrafts.add(id);else this.savingDrafts.delete(id);
  this.countRecovery();if(before!==this.pending)this.emit();
 }
 serverNote(id:string){return (this.replica?.remote??this.cache.snapshot).notes.find(n=>n.id===id);}
 localFile(id:string){
  const note=this.cache.snapshot.notes.find(n=>n.id===id);
  return this.durable&&(!this.connected||!navigator.onLine||this.cache.outbox.some(o=>o.id===id||o.kind==='folder'&&paths(o).some(p=>note?.path.startsWith(p+'/')))||this.cache.snapshot.conflicts.some(c=>c.mutation.id===id));
 }
 readonly remote=false;readonly manualLocal=false;
 emit(){for(const listener of this.listeners)listener();}
 async raw(url:string,options:RequestInit={}){return fetch('/api'+url,{...options,signal:options.signal??AbortSignal.timeout(25000)});}
 async request(url:string,options:RequestInit={},csrf?:string){
  if(import.meta.env.VITE_SPIRE_DEMO==='true'&&!['GET','HEAD'].includes((options.method??'GET').toUpperCase()))throw new ApiError(403,'This action is unavailable in the public demo.');
  const r=this.replica;
  if(r?.remote&&['POST','DELETE'].includes(options.method??'')){
   if(['/folders','/folders/move','/folders/rename'].includes(url)){
    const result=await r.folder(url,JSON.parse(String(options.body)));this.queued(r);return result;
   }
   if(url.startsWith('/attachments?')&&options.body instanceof Blob){
    const result=await r.upload(new URLSearchParams(url.split('?')[1]).get('path')??'',options.body);
    this.queued(r);
    // Keep the capture selection guard across the initial online upload.
    // Offline the bytes are already durable and the referencing save queues
    // behind them. Never insert a known rejected upload into a live room.
    if(this.connected&&navigator.onLine)await this.sync();
    if(r!==this.replica||!r.valid)throw new AccessEnded();
    const pending=r.queue.find(o=>o.kind==='upload'&&o.path===result.path);
    if(pending?.problem)throw Error(pending.problem);
    return result;
   }
  }
  const headers=new Headers(options.headers);if(!(options.body instanceof Blob)&&!headers.has('Content-Type'))headers.set('Content-Type','application/json');if(csrf)headers.set('X-CSRF-Token',csrf);
  const response=await this.raw(url,{...options,headers});if(!response.ok){const body=await response.json().catch(()=>({error:response.statusText}));throw new ApiError(response.status,body.error,body.details);}return response.json();
 }
 private publish(r:Replica){
  if(r!==this.replica||!r.remote)return;
  this.cache.snapshot=r.view!;this.cache.outbox=r.queue;
  const issue=r.queue.find(o=>o.problem);
  this.status=issue?issue.path+': '+issue.problem:!this.connected?'Offline · saved on device':this.pending?'Saved on device':'Saved on server';this.emit();
 }
 private queued(r:Replica){
  if(this.replica!==r)throw Error('Session changed during save');
  this.publish(r);this.schedule(20);
 }
 private schedule(delay:number){
  if(!this.replica||!navigator.onLine)return;
  clearTimeout(this.timer);this.timer=window.setTimeout(()=>void this.sync().catch(()=>{}),delay);
 }
 private disconnect(){
  this.watch?.abort();clearTimeout(this.timer);this.replica?.close();this.replica=undefined;this.savingDrafts.clear();this.recoveredSaves=0;
  this.failures=0;
  setAttachmentResolver(mediaPath);
  this.generation++;this.refreshing=undefined;this.cache=blank();this.again=false;
 }
 private observe(){
  const r=this.replica!;
  const watch=this.watch=watchWorkspace(()=>this.cache.snapshot.seq,()=>this.sync(),()=>this.expire());
  const options={signal:watch.signal};
  const wake=()=>{if(this.replica!==r)return;if(!r.valid)this.expire();else this.schedule(0);};
  for(const event of ['online','spire-resume','pageshow'])window.addEventListener(event,wake,options);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)wake();},options);
  window.addEventListener('offline',()=>{this.connected=false;this.publish(r);},options);
  window.addEventListener('storage',e=>{
   if(e.key===signedOut&&e.newValue)this.expire();
   else if(e.key?.startsWith('spire:pending:v3:')){const before=this.pending;this.countRecovery();if(this.pending!==before)this.emit();}
  },options);
  const clock=window.setInterval(()=>{if(!r.valid)this.expire();},15000);
  watch.signal.addEventListener('abort',()=>clearInterval(clock));
  r.listen(wake);setAttachmentResolver(path=>this.attachmentURL(path),path=>{
   const key=this.cache.snapshot.attachments.find(a=>a.path===path)?.contentHash;
   return key?r.media(key):undefined;
  });
 }
 private watch?:AbortController;
 private startup?:AbortController;
 private generation=0;
 private writes=0;
 private refreshing?:Promise<void>;
 private again=false;
 private expire(){
  if(typeof document!=='undefined'&&(!this.replica||this.replica.valid))lockLocal();
  this.disconnect();
  this.authRequired=true;this.status='Session expired';this.emit();
 }
 async init(){
  this.startup?.abort();
  const startup=this.startup=new AbortController();
  try{
   const identity=await this.request('/me',{signal:AbortSignal.any([startup.signal,AbortSignal.timeout(Replica.startupTimeout(12000))])});
   if(startup.signal.aborted)return;
   if(typeof window!=='undefined'&&localStorage.getItem(signedOut)){
    if(identity.server&&scopeOf(identity)===localStorage.getItem(signedOut))await this.request('/logout',{method:'POST'},identity.csrf);
    localStorage.removeItem(signedOut);this.expire();return;
   }
   await this.login(identity);
  }
  catch(error){
   if(this.startup!==startup)return;
   if(error instanceof ApiError&&[401,403].includes(error.status)){this.expire();this.status='Sign in required';this.emit();return;}
   // Navigation can finish before the failed /me settles, and WebView can
   // report online before the network is usable. Only a bound, unexpired
   // owner lease can open a complete local checkpoint, never a rejected login.
   if(typeof window!=='undefined'&&(error instanceof TypeError||error instanceof DOMException&&error.name==='TimeoutError'||error instanceof ApiError&&error.status>=500)){
    if(import.meta.env.VITE_SPIRE_DEMO!=='true'){
     const replica=await Replica.open(this).catch(()=>undefined);
     if(startup.signal.aborted){replica?.close();return;}
     if(replica){
      this.disconnect();this.replica=replica;this.cache.identity=replica.identity;
      this.connected=false;this.authRequired=false;this.countRecovery();this.observe();this.publish(replica);this.schedule(1500);return;
     }
    }
    this.cache=blank();this.connected=false;this.authRequired=true;
    this.status='Offline · waiting for connection';this.emit();
    const retry=()=>{if(this.startup===startup)void this.init().catch(()=>{});};
    for(const event of ['online','spire-resume','pageshow'])window.addEventListener(event,retry,{signal:startup.signal});
    const timer=window.setTimeout(retry,navigator.onLine?1500:10000);
    startup.signal.addEventListener('abort',()=>clearTimeout(timer),{once:true});return;
   }
   throw error;
  }
 }
 async login(identity:Identity){
  this.startup?.abort();this.startup=undefined;
  this.disconnect();const generation=this.generation;
  if(typeof window!=='undefined'&&identity.browser&&identity.server&&import.meta.env.VITE_SPIRE_DEMO!=='true'){
   localStorage.removeItem(signedOut);
   try{
    const r=await Replica.open(this,identity);
    if(generation!==this.generation){r.close();return;}
    this.replica=r;
   }catch(error){
    if(generation!==this.generation)return;
    if(error instanceof TypeError||error instanceof DOMException&&error.name==='TimeoutError'||error instanceof ApiError&&error.status>=500){
     // A disconnect between /me and the lease handshake must not destroy
     // a valid binding, or let the previous owner's checkpoint open.
     const cached=await Replica.open(this).catch(()=>undefined);
     if(generation!==this.generation){cached?.close();return;}
     if(cached&&cached.scope===scopeOf(identity)){
      this.replica=cached;this.cache.identity=cached.identity;this.connected=false;this.authRequired=false;
      this.countRecovery();this.observe();this.publish(cached);this.schedule(1500);return;
     }
     cached?.close();this.authRequired=true;this.connected=false;this.status='Waiting for connection';this.emit();
     window.setTimeout(()=>{if(generation===this.generation)void this.init().catch(()=>{});},1500);return;
    }
    if(!(error instanceof ApiError&&error.status===404)){this.expire();throw error;}
   }
  }
  this.cache={...blank(),identity};this.authRequired=false;
  const replay=()=>this.replay(identity,generation);
  if(this.replica?.remote&&this.replica.valid){
   // Authenticated checkpoint first; remote refresh must not gate rendering.
   this.connected=true;this.countRecovery();this.observe();this.publish(this.replica);
   void replay().then(retry=>{
    if(generation!==this.generation)return;
    if(retry&&this.watch)retryDrafts(replay,this.watch.signal);
    return this.sync();
   }).catch(()=>{if(generation===this.generation)this.schedule(1500);});
   return;
  }
  const retry=typeof window!=='undefined'&&import.meta.env.VITE_SPIRE_DEMO!=='true'&&await replay();
  if(generation!==this.generation)return;
  try{await this.sync();}catch(error){
   if(generation!==this.generation)return;
   // /me succeeded but no authoritative snapshot arrived. Reauthenticate
   // before displaying a workspace or retrying any queued save.
   this.cache=blank();this.authRequired=true;this.emit();
   if(typeof window==='undefined'||error instanceof ApiError&&error.status<500)throw error;
   window.setTimeout(()=>{if(generation===this.generation)void this.init().catch(()=>{});},1500);
   return;
  }
  if(typeof window!=='undefined'&&generation===this.generation){
   if(this.replica)this.observe();else this.watch=watchWorkspace(()=>this.cache.snapshot.seq,()=>this.sync(),()=>this.expire());
   if(retry&&this.watch)retryDrafts(replay,this.watch.signal);
  }
 }
 private async replay(identity:Identity,generation:number){
  const retry=await replayDrafts(identity,(url,body)=>{
   if(generation!==this.generation||this.replica&&!this.replica.valid)throw new AccessEnded();
   return body?this.request(url,{method:'POST',body:JSON.stringify(body)},identity.csrf):this.request(url,{headers:{'X-Spire-Preview':'1'},cache:'no-store'});
  });
  if(generation===this.generation){const before=this.pending;this.countRecovery();if(this.pending!==before)this.emit();}
  return retry;
 }
 async sync(){
  if(!this.cache.identity)return;
  if(this.refreshing){this.again=true;return this.refreshing;}
  const generation=this.generation;
  const refresh=async()=>{
   do{
    this.again=false;
    const r=this.replica;
    if(r){
     if(!r.valid)throw new AccessEnded();
     if(!navigator.onLine&&r.remote){this.connected=false;this.publish(r);return;}
     const identity=this.cache.identity!;
     if(!this.connected||!identity.csrf){
      const current:Identity=await this.request('/me',{cache:'no-store'});
      if(generation!==this.generation)return;
      if(!current.server||!current.browser||scopeOf(current)!==r.scope||!r.valid)throw new AccessEnded();
      const cold=!identity.csrf;
      Object.assign(identity,current);
      if(cold){
       const replay=()=>this.replay(identity,generation);
       if(await replay()&&generation===this.generation&&this.watch)retryDrafts(replay,this.watch.signal);
      }
     }
     const delay=await r.sync(this,identity.csrf);
     if(generation!==this.generation)return;
     this.failures=0;this.connected=true;this.publish(r);
     if(delay!==undefined)this.schedule(delay);
     continue;
    }
    const writes=this.writes,next:Snapshot=await this.request('/snapshot');
    if(generation!==this.generation)return;
    if(next.seq<this.cache.snapshot.seq)continue;
    const loaded=new Map(this.cache.snapshot.notes.filter(n=>n.contentLoaded!==false).map(n=>[n.id,n]));
    for(let i=0;i<next.notes.length;i++){
     const n=next.notes[i],cached=loaded.get(n.id);
     if(n.contentLoaded!==false||!cached||n.deleted)continue;
     next.notes[i]=cached.rev===n.rev&&cached.path===n.path&&!cached.deleted?cached:await this.request('/workspace/files/'+encodeURIComponent(n.id)+'/content');
    }
    if(generation!==this.generation)return;
    if(writes!==this.writes){this.again=true;continue;}
    this.cache.snapshot=next;this.connected=true;this.status='Saved on server';this.emit();
   }while(this.again);
  };
  this.refreshing=refresh().catch(error=>{
   if(generation===this.generation){
    if(error instanceof AccessEnded||error instanceof ApiError&&[401,403].includes(error.status))this.expire();
    else if(this.replica?.remote){
     this.connected=false;this.publish(this.replica);this.schedule(Math.min(30000,750*2**Math.min(this.failures++,6)));
     if(error instanceof DOMException&&error.name==='QuotaExceededError'){this.status='Device storage full · sync paused';this.emit();throw error;}
     return;
    }
    else{this.connected=false;this.status='Server unavailable';this.emit();}
   }
   throw error;
  }).finally(()=>{if(generation===this.generation)this.refreshing=undefined;});
  return this.refreshing;
 }
 async openFile(note:Note):Promise<Note>{
  const generation=this.generation;
  const current=this.cache.snapshot.notes.find(item=>item.id===note.id)??note;
  if(current.contentLoaded!==false)return current;
  const loaded:Note=await this.request('/workspace/files/'+encodeURIComponent(note.id)+'/content');
  if(generation!==this.generation)throw Error('Session changed while opening file.');
  const index=this.cache.snapshot.notes.findIndex(n=>n.id===loaded.id),latest=this.cache.snapshot.notes[index];
  if(!latest||latest.deleted)throw Error('File unavailable');
  if(latest.rev>loaded.rev)return this.openFile(latest);
  this.writes++;this.cache.snapshot.notes[index]=loaded;
  return loaded;
 }

 async loadHistory(note:Note):Promise<Note['history']>{if(this.durable)return note.history;const history=await this.request('/workspace/files/'+encodeURIComponent(note.id)+'/history');if(!Array.isArray(history))throw Error('Invalid revision response');return history;}
 async loadMergeParents(note:Note){return this.serverNote(note.id)?.mergeParents??[];}
 attachmentURL(target:string){
  if(this.connected&&navigator.onLine&&!this.cache.outbox.length)return mediaPath(target);
  const hash=this.cache.snapshot.attachments.find(a=>a.path===target)?.contentHash;
  return this.replica?.url(hash)||mediaPath(target);
 }
 async save(note:Note,op:string=crypto.randomUUID(),ancestor?:Revision){
  if(!this.cache.identity)throw Error('Sign in first');
  if(note.contentLoaded===false)throw Error('Load the file before writing.');
  const r=this.replica;
  if(r?.remote){const saved=await r.file(note,op,ancestor);this.queued(r);return saved;}
  const generation=this.generation;
  const mutation=mutationSchema.parse({op,id:note.id,base:note.rev,path:note.path,content:note.content,deleted:note.deleted,templateIds:note.templateIds});
  this.status='Saving…';this.emit();
  try{
   const saved:Note=await this.request('/mutate',{method:'POST',body:JSON.stringify(mutation)},this.cache.identity.csrf);
   if(generation!==this.generation)throw Error('Session changed during save.');
   this.writes++;
   const current=this.cache.snapshot.notes.find(item=>item.id===saved.id);
   if(!current||current.rev<=saved.rev)this.cache.snapshot.notes=[...this.cache.snapshot.notes.filter(item=>item.id!==saved.id),saved];
   this.status='Saved on server';this.emit();return saved;
  }catch(error){
   if(generation===this.generation){
    this.status=error instanceof Error?error.message:'Save failed';this.emit();
    if(error instanceof ApiError&&error.status===409)await this.sync().catch(()=>{});
   }
   throw error;
  }
 }
 async rememberRecent(id:string){if(!this.cache.identity||this.localFile(id))return;for(let attempt=0;attempt<2;attempt++){const expected=this.cache.snapshot.recentFiles??[];if(expected[0]===id)return;const changes=rememberRecent(expected,id);try{await this.request('/workspace/fields',{method:'POST',body:JSON.stringify({expected:{recentFiles:expected},changes:{recentFiles:changes}})},this.cache.identity.csrf);this.cache.snapshot.recentFiles=changes;this.emit();return;}catch(error){if(!(error instanceof ApiError)||error.status!==409||attempt)return await Promise.reject(error);await this.sync();}}}
 async persist(){this.emit();}
 async logout(){
  const identity=this.cache.identity;if(!identity)return;
  if(this.replica){localStorage.setItem(signedOut,this.replica.scope);lockLocal();}
  this.startup?.abort();this.disconnect();this.authRequired=true;this.status='Signed out';this.emit();
  const generation=this.generation;
  if(identity.csrf)try{
   await this.request('/logout',{method:'POST'},identity.csrf);
   if(generation===this.generation&&typeof window!=='undefined')localStorage.removeItem(signedOut);
   return;
  }catch{/* The sign-out tombstone must survive a network interruption. */}
  if(generation!==this.generation||typeof window==='undefined'||!localStorage.getItem(signedOut))return;
  this.status='Signed out locally · server sign-out pending';this.emit();
  // Reuse startup's authenticated, scope-checked logout, even if the user
  // leaves this screen open for the whole outage. A new login cancels it.
  const startup=this.startup=new AbortController();
  const retry=()=>{if(generation===this.generation&&this.startup===startup&&localStorage.getItem(signedOut))void this.init().catch(()=>{});};
  for(const event of ['online','spire-resume','pageshow'])window.addEventListener(event,retry,{signal:startup.signal});
  if(navigator.onLine){const timer=window.setTimeout(retry,1500);startup.signal.addEventListener('abort',()=>clearTimeout(timer));}
 }
 async resolveConflict(id:string,choice:{action:'keep-server'|'keep-device'|'keep-both'|'merge';expectedServerRevision:number;path?:string;content?:string}){
  if(!this.connected||!this.cache.identity?.csrf)throw Error('Reconnect to apply. Review retained.');
  try{await this.request('/conflicts/'+id+'/resolve',{method:'POST',body:JSON.stringify(choice)},this.cache.identity.csrf);}
  catch(error){if(error instanceof ApiError&&[404,409].includes(error.status))await this.sync();throw error;}
  await this.sync();
 }
}

export const engine=new Engine();
/** Server-only workspace facade retained only for existing editor call sites during the cutover. */
export const localEngine=engine;
export class DeviceWorkspaceEngine extends Engine{}
export const mounted={
 supported:false,busy:false,remote:undefined as undefined,deviceEngines:[] as DeviceWorkspaceEngine[],publicationReviews:[] as Array<{id:string}>,engines:[engine],visibleEngines:[engine],
 async restore(){},async refreshDevices(){},async reconcileDeviceWorkspace(){},async refreshSharing(){},async disconnect(){await engine.logout();},
 select(_target:Engine){},async move(..._args:unknown[]){throw Error('Cross-workspace transfer was removed from server-only Spire.');},
 async resolvePublication(){throw Error('Client publication was removed from server-only Spire.');}
};
export async function api(url:string,options:RequestInit={},csrf?:string){return engine.request(url,options,csrf);}
