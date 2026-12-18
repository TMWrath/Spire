import {LiveText} from '../shared/live-text';
import {activeWriters,bytes,changeText,draftKey,drafts,encode,nextPreviewOrder,prepareRecovery,removeDraft,saveDraft,withdrawPreview,writer,type Commit,type Rename,type RoomDraft,type SaveIntent} from './draft-queue';
import {engine,type Identity} from './sync';
import type {Note} from '../shared/model';

type Room={epoch:string;state:string;rev:number;preview?:string;path?:string};
type Options={id:string;csrf:string;token?:string;identity?:Identity;readOnly:boolean;initial:string;rev:number;
 render:(text:string,rev:number,local?:boolean)=>void;status:(message:string)=>void;dirty:(dirty:boolean)=>void;block:()=>void};

/** One serial reader/writer per mounted file. Network results merge into the current
 * Y.Doc, never replace edits that arrived while a request was outstanding. */
export class LiveSession{
 private doc?:LiveText;
 private projection?:LiveText;
 private commit?:Commit;
 private intent?:SaveIntent;
 private supportsRename=false;
 private saving=0;
 private published=0;
 private renew=0;
 private epoch='';
 private text:string;
 private rev:number;
 private version=0;
 private ack=0;
 private templates=new Set<string>();
 private lifetime=new AbortController();
 private timer?:number;
 private request?:Promise<void>;
 private requested=false;
 private composing=false;
 private compositionEnd?:number;
 private blocked=false;
 private key?:string;
 private recovered=new Map<string,string>();
 private inheritedPreviews=new Set<string>();
 private failures=0;
 private base?:Note;
 private localSave?:Promise<void>;
 private localView=false;
 private checkpoint=0;
 private get owner(){return !this.options.token&&!!this.options.identity&&this.options.identity===engine.cache.identity&&engine.durable;}
 private get offline(){return this.owner&&engine.localFile(this.options.id);}
 // A replica acknowledgement need not change the room epoch, or even the
 // optimistic revision number. Notify the mounted editor, not just the tree.
 private follow=()=>{
  if(this.stopped||!this.owner||this.composing||this.localSave||this.commit||this.intent)return;
  if(this.pending){
   const head=engine.serverNote(this.options.id);
   if(head?.deleted&&!this.offline){
    this.freeze('File moved to Trash. Copy your draft before reopening.');return;
   }
   // The online event often arrives before /me and the replica checkpoint.
   // Resume the room only once reauthenticated, keeping the dirty buffer.
   if(this.offline)this.localView=true;
   else if(this.localView){this.localView=false;this.schedule(0);}
   return;
  }
  const note=engine.cache.snapshot.notes.find(n=>n.id===this.options.id);
  if(!note||note.deleted)return;
  const local=this.offline;
  if(note.rev<this.rev&&!this.localView)return;
  if(local&&!this.localView&&note.rev===this.rev&&this.base?.content===note.content){
   // Retain the Yjs document while disconnected. It carries the IDs needed
   // to reconnect an unsaved draft to a concurrently edited room.
   this.localView=true;return;
  }
  if(note.rev>this.rev||this.localView!==local||this.base&&note.rev===this.rev&&this.base.content!==note.content){
   this.checkpoint++;this.resetDocument();this.base=note;this.rev=note.rev;this.text=note.content;
   this.options.render(this.text,this.rev);
   this.options.status(local?'Saved on device':'Checking server…');
   if(!local)this.schedule(0);
  }
  this.localView=local;
 };
 private resetDocument(){
  this.doc?.destroy();this.doc=undefined;this.projection?.destroy();this.projection=undefined;this.epoch='';
 }
 private async reopen(){
  const {identity,id}=this.options;
  if(identity&&this.offline){
   const active=await activeWriters();
   if(this.stopped||this.pending||!this.offline)return;
   const entries=drafts(identity,active,id).filter(entry=>entry.value.room);
   if(entries.length){
    const {room}=entries[0].value;
    this.options.render(room.text,room.rev);this.options.dirty(true);
    if(entries.length!==1||entries[0].value.commit||entries[0].value.intent||room.rev!==this.base?.rev||room.base!==undefined&&room.base!==this.base.content){
     this.freeze('Recovery copy — reconnect to check this draft.');return;
    }
    if(room.epoch&&room.update){this.doc=new LiveText(bytes(room.update));this.epoch=room.epoch;}
    this.recovered.set(entries[0].key,entries[0].raw);this.text=room.text;this.templates=new Set(room.addTemplates);this.version++;
    if(this.persist())this.clearRecovered(true);
    this.options.status('Unsaved changes · offline');
   }else this.options.status('Offline · on device');
  }else await this.tick();
 }
 constructor(private options:Options){
  const {identity,id,initial,rev,token}=options;
  this.text=initial;this.rev=rev;
  if(identity&&!token)this.key=draftKey(identity,id);
  const {signal}=this.lifetime;
  // Latch a hint synchronously: a timer set here can otherwise be replaced by
  // the idle timer in the outstanding read's finally handler.
  const wake=()=>{if(this.request)this.requested=true;else this.schedule(0);};
  if(!token)window.addEventListener('spire-workspace-change',wake,{signal});
  window.addEventListener('online',wake,{signal});window.addEventListener('pageshow',wake,{signal});
  window.addEventListener('spire-resume',wake,{signal});
  window.addEventListener('spire-discard-draft',()=>{
   if(this.key)this.withdraw(writer);
   if(this.key)removeDraft(this.key);
   if(this.owner)engine.pendingDraft(id,false);
   this.clearRecovered();
   this.dispose();
  },{signal});
  // Save is already persisted. Do not race a replacement tab's recovery by
  // retrying the same failed POST as this renderer is being torn down.
  const hide=()=>{if(this.pending&&!this.commit&&!this.intent)void this.tick();};
  const visibility=()=>{if(document.hidden)hide();else wake();};
  document.addEventListener('visibilitychange',visibility,{signal});
  window.addEventListener('pagehide',hide,{signal});
  document.addEventListener('compositionstart',e=>{
   if(e.target instanceof Element){clearTimeout(this.compositionEnd);this.composing=true;}
  },{signal,capture:true});
  document.addEventListener('compositionend',()=>{
   if(this.composing)this.compositionEnd=window.setTimeout(()=>{this.composing=false;wake();},32);
  },{signal,capture:true});
  if(this.owner){
   this.base=engine.cache.snapshot.notes.find(n=>n.id===id&&n.rev===rev);
   this.localView=this.offline;
   engine.listeners.add(this.follow);signal.addEventListener('abort',()=>engine.listeners.delete(this.follow));
  }
  void this.reopen();
 }
 private get pending(){return this.version!==this.ack;}
 private withdraw(author:string){
  if(this.options.identity)withdrawPreview(this.options.identity,this.options.id,author);
 }
 private releasePreviews(){
  for(const author of this.inheritedPreviews)this.withdraw(author);
  this.inheritedPreviews.clear();
 }
 private clearRecovered(keepPreview=false){
  // A reload creates a fresh writer. Retire the prior session's exact unchanged
  // records too, without deleting a newer edit made by another tab.
  for(const [key,raw] of this.recovered){
   if(key!==this.key&&removeDraft(key,raw))this.inheritedPreviews.add(key.slice(key.lastIndexOf(':')+1));
  }
  this.recovered.clear();
  if(!keepPreview)this.releasePreviews();
 }
 private get stopped(){return this.lifetime.signal.aborted||this.blocked;}
 private schedule(delay:number){
  if(this.stopped)return;
  clearTimeout(this.timer);
  this.timer=window.setTimeout(()=>void this.tick(),delay);
 }
 private persist(){
  if(!this.key)return false;
  const room:RoomDraft={id:this.options.id,text:this.text,rev:this.rev,addTemplates:[...this.templates],
   ...(this.doc?{epoch:this.epoch,update:encode(this.doc.snapshot())}:{base:this.base?.content??this.options.initial})};
  return saveDraft(this.key,{room,commit:this.commit,intent:this.intent});
 }
 edit=(fn:(value:string)=>string,ids:string[]=[])=>{
  if(this.stopped||this.options.readOnly||(!this.doc&&this.options.token))throw Error('Wait for the editor to finish connecting.');
  const next=fn(this.text);
  if(next===this.text&&!ids.length)return;
  ids.forEach(id=>this.templates.add(id));
  // A passive preview is replaceable (including Discard). Adopt its Yjs ids
  // only when the user actually edits the projected text.
  if(this.projection){this.doc?.destroy();this.doc=this.projection;this.projection=undefined;}
  if(this.doc)changeText(this.doc,next);
  this.version++;this.text=next;this.options.render(next,this.rev,true);this.options.dirty(true);
  const stored=this.persist();
  this.options.status(!stored&&this.key?'Device storage unavailable; keep this editor open.':this.doc?'Unsaved changes':'Unsaved changes · connecting');
  // Bound latency during continuous input instead of waiting indefinitely for idle.
  if(!this.pendingTimer){this.pendingTimer=window.setTimeout(()=>{this.pendingTimer=undefined;void this.tick();},100);}
 };
 private pendingTimer?:number;
 private freeze(reason:string){
  this.blocked=true;this.options.block();this.options.status(reason);
 }
 private receive(next:Room,sent:number,active:Set<string>){
  if(this.stopped||this.composing)return;
  if(next.rev<this.rev){this.requested=true;return;}
  if(this.doc&&this.epoch!==next.epoch){
   if(this.pending){this.freeze('File changed outside this session. Copy your draft before reopening.');return;}
   this.doc.destroy();this.doc=undefined;
  }
  const opening=!this.doc;
  if(!this.doc){
   const doc=new LiveText(bytes(next.state));
   this.supportsRename=next.path!==undefined;
   const pending:{room:RoomDraft;intent?:SaveIntent}[]=[];
   if(this.options.identity)for(const {key,raw,value} of drafts(this.options.identity,active,this.options.id)){
    if(!('room' in value)||this.pending&&(key===this.key||this.recovered.has(key)))continue;
    if(value.intent&&key!==this.key){
     doc.destroy();this.options.render(this.pending?this.text:value.room.text,value.room.rev);this.options.dirty(true);
     this.freeze('Recovery copy — cannot confirm the saved revision. Copy your draft before reopening.');return;
    }
    pending.push(value);this.recovered.set(key,raw);
    if(value.commit&&!this.commit)this.commit=value.commit;
   }
   if(this.pending)pending.push({room:{id:this.options.id,base:this.base?.content??this.options.initial,rev:this.rev,text:this.text,addTemplates:[...this.templates]},intent:this.intent});
   for(const {room:draft,intent} of pending){
    if(draft.epoch===next.epoch&&draft.update)doc.apply(bytes(draft.update));
    else if(!draft.epoch&&draft.rev===next.rev&&draft.base===doc.text.toString()){
     // Materialize the exact Save boundary in this Y.Doc before applying later
     // keystrokes. Independently seeding two docs would duplicate those edits.
     if(intent){
      if(this.commit||intent.rename&&!this.supportsRename){
       doc.destroy();this.freeze('Cannot confirm the pending save. Copy your draft before reopening.');return;
      }
      changeText(doc,intent.text);
      this.commit={epoch:next.epoch,update:encode(doc.snapshot()),addTemplates:intent.addTemplates,writer,order:nextPreviewOrder(),rename:intent.rename};
      this.intent=undefined;
     }
     changeText(doc,draft.text);
    }
    else{
     doc.destroy();this.options.render(this.pending?this.text:draft.text,draft.rev);this.options.dirty(true);
     this.freeze('Recovery copy — file changed outside this session. Copy this text before continuing.');return;
    }
    draft.addTemplates.forEach(id=>this.templates.add(id));
   }
   if(pending.length&&!this.pending){this.version++;this.options.dirty(true);}
   this.doc=doc;this.epoch=next.epoch;
  }else this.doc.apply(bytes(next.state));
  this.rev=next.rev;
  if(this.owner){
   const cached=engine.serverNote(this.options.id);
   if(cached?.rev===next.rev)this.base=cached;
   else if(this.base){
    const durable=new LiveText(bytes(next.state));
    this.base={...this.base,rev:next.rev,path:next.path??this.base.path,content:durable.text.toString()};durable.destroy();
   }
  }
  this.projection?.destroy();this.projection=undefined;
  const own=this.doc.text.toString();
  if(next.preview){
   this.projection=new LiveText(this.doc.snapshot());this.projection.apply(bytes(next.preview));
  }
  this.text=this.projection?.text.toString()??own;
  this.options.render(this.text,this.rev);
  if(sent){this.ack=sent;this.saving=0;this.commit=undefined;this.published=0;this.requested=true;}
  if(this.pending&&!this.commit&&!this.templates.size){
   const durable=new LiveText(bytes(next.state));
   if(own===durable.text.toString()){
    this.ack=this.version;
    if(this.published){this.withdraw(writer);this.published=0;}
   }
   durable.destroy();
  }
  if(this.pending){
   const stored=this.persist();
   // The reopened editor now owns this exact operation and the later draft.
   // Retire the old record before a Home retry can replay it independently.
   if(stored&&this.commit&&!this.saving&&this.recovered.size===1)this.clearRecovered();
   // Plain drafts also transfer ownership. Otherwise another tab can claim
   // the orphan despite the new writer's lock. Only retire exact copies after
   // persisting the merge, and keep the peer preview until its replacement.
   if(stored&&opening&&!this.commit&&this.recovered.size)this.clearRecovered(true);
   if(sent&&this.owner)engine.pendingDraft(this.options.id,false);
   this.options.status(!stored&&this.key?'Device storage unavailable; keep this editor open.':'Unsaved changes');
  }
  else{
   this.templates.clear();if(this.key)removeDraft(this.key);
   this.clearRecovered();this.options.dirty(false);this.options.status(this.text===own?'Synced':'Live draft');
   if(this.owner)engine.pendingDraft(this.options.id,false);
  }
 }
 private async exchange(){
  const checkpoint=this.checkpoint;
  const {id,token}=this.options;
  const csrf=this.options.identity?.csrf??this.options.csrf;
  const commit=this.doc&&this.commit;
  const publish=!token&&this.doc&&this.pending&&!commit&&(this.version!==this.published||Date.now()>=this.renew)?this.version:0;
  const headers=new Headers();if(token)headers.set('Authorization','Bearer '+token);
  else headers.set('X-Spire-Preview','1');
  const init:RequestInit={headers,cache:'no-store',signal:AbortSignal.any([this.lifetime.signal,AbortSignal.timeout(this.doc?12000:5000)])};
  if(commit||publish){
   headers.set('Content-Type','application/json');headers.set('X-CSRF-Token',csrf);
   init.method=commit?'POST':'PUT';init.body=JSON.stringify(commit||{epoch:this.epoch,update:encode(this.doc!.snapshot()),writer,order:nextPreviewOrder()});
  }
  try{
   const r=await fetch(token?'/api/collaborator/file':'/api/live/'+(publish?'previews/':'files/')+encodeURIComponent(id),init);
   if(this.stopped||checkpoint!==this.checkpoint)return;
   if(publish&&r.status===404){this.published=publish;this.renew=Date.now()+30000;this.options.status('Unsaved changes');return;}
   if(r.status===401||r.status===403){this.freeze('Access ended');if(token)this.options.render('',0);return;}
   if(r.status===409||r.status===404){this.freeze(this.pending?'File changed outside this session. Copy your draft before reopening.':'File unavailable');return;}
   if(r.status===400||r.status===413){this.freeze('Server rejected this edit. Copy your draft before reopening.');return;}
   if(!r.ok)throw Error('Server unavailable');
   const room=await r.json();
   if(!commit&&room.rev<this.rev){this.requested=true;return;}
   const recovery=this.options.identity&&(!this.doc||room.epoch!==this.epoch)?this.options.identity:undefined;
   const active=recovery?await activeWriters():new Set<string>();
   if(recovery&&!this.stopped)await prepareRecovery(recovery,active,id,room);
   if(this.stopped||checkpoint!==this.checkpoint||this.offline&&!commit)return;
   if(commit?.rename&&room.path!==commit.rename.path){this.freeze('Rename not confirmed. Copy your draft before reopening.');return;}
   if(publish){this.published=publish;this.renew=Date.now()+30000;this.releasePreviews();}
   if(commit&&!this.saving){this.commit=undefined;this.requested=true;}
   this.receive(room,commit?this.saving:0,active);this.failures=0;
  }catch{
   if(this.stopped)return;
   this.failures++;
   this.options.status(this.pending&&this.persist()?'Saved on device · retrying':'Connection delayed · retrying');
  }
 }
 private tick():Promise<void>{
  if(this.stopped||this.composing)return Promise.resolve();
  if(this.localSave||this.offline&&!this.commit&&!this.intent)return Promise.resolve();
  if(this.request){this.requested=true;return this.request;}
  clearTimeout(this.timer);this.requested=false;
  this.request=this.exchange().finally(()=>{
   this.request=undefined;
   if(this.stopped||this.composing)return;
   const send=this.commit||(!this.options.token&&this.pending&&this.published!==this.version);
   const delay=this.failures?Math.min(10000,500*2**Math.min(5,this.failures-1)):this.requested?0:send?60:this.options.token?750:30000;
   if(!document.hidden||this.pending)this.schedule(delay);
  });
  return this.request;
 }
 private async saveLocal(rename?:Rename){
  const base=this.base;
  if(!base||base.rev!==this.rev||rename&&rename.base!==base.rev)throw Error('Original revision unavailable. Draft retained.');
  const version=this.version;
  // Do not save a peer's volatile preview when renaming a clean document.
  const value={...base,path:rename?.path??base.path,content:this.pending?this.text:base.content,templateIds:[...new Set([...base.templateIds??[],...this.templates])]};
  this.checkpoint++;
  const saved=await engine.save(value,crypto.randomUUID(),base);
  if(this.stopped||!this.owner)return;
  this.resetDocument();this.base=saved;this.rev=saved.rev;this.localView=true;this.ack=version;
  if(this.published)this.withdraw(writer);this.published=0;
  if(this.pending){
   if(this.persist())this.clearRecovered();
   this.options.render(this.text,this.rev);this.options.status('Unsaved changes');return;
  }
  this.templates.clear();this.text=saved.content;if(this.key)removeDraft(this.key);this.clearRecovered();
  this.options.render(this.text,this.rev);this.options.dirty(false);this.options.status('Saved on device');
 }
 flush=async(rename?:Rename)=>{
  if(this.stopped||this.composing)throw Error('Cannot confirm this draft yet.');
  if(this.localSave)await this.localSave;
  const awaitsMedia=this.owner&&engine.cache.outbox.some(o=>o.kind==='upload'&&(this.text.includes(o.path)||this.text.includes(encodeURI(o.path))));
  if((this.offline||this.owner&&this.failures||awaitsMedia)&&!this.commit&&!this.intent){
   if(!this.pending&&!rename)return;
   this.localSave=this.saveLocal(rename);
   try{await this.localSave;}finally{this.localSave=undefined;this.follow();}
   return;
  }
  if(this.commit||this.intent){
   const target=this.version;
   await this.tick();
   if(this.commit||this.intent||this.ack<target||rename)throw Error('Previous save pending. Review your changes before saving again.');
   return;
  }
  if(rename){
   if(this.options.token||this.options.readOnly||this.doc&&!this.supportsRename)throw Error('This connection cannot rename files.');
   this.version++;this.options.dirty(true);
  }
  if(!this.pending)return;
  const version=this.version;
  this.saving=version;
  const addTemplates=[...this.templates];
  if(this.doc)this.commit={epoch:this.epoch,update:encode(this.doc.snapshot()),addTemplates,writer,order:nextPreviewOrder(),rename};
  else this.intent={text:this.text,addTemplates,rename};
  const stored=this.persist();
  if(this.owner&&!stored){this.commit=undefined;this.intent=undefined;this.saving=0;throw Error('Device storage full. Keep this editor open.');}
  if(this.owner)engine.pendingDraft(this.options.id,true);
  if(this.request||!this.doc)await (this.request??this.tick());
  if(!this.doc||this.stopped)throw Error('Waiting for the original file revision. Your draft is retained.');
  if(this.ack<version)await this.tick();
  if(this.ack<version)throw Error('Live save not confirmed. Keep this draft until reconnected.');
 };
 dispose(){
  if(this.lifetime.signal.aborted)return;
  this.releasePreviews();
  this.lifetime.abort();clearTimeout(this.timer);clearTimeout(this.pendingTimer);clearTimeout(this.compositionEnd);this.doc?.destroy();this.projection?.destroy();
 }
}
