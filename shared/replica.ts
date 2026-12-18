import {z} from 'zod';
import {mutationSchema,safePath,type Conflict,type Note,type Revision} from './model.ts';
import {contentFingerprint as hash} from './workspace-index.ts';

export type Tree={notes:Note[];folders:string[];attachments:{path:string;size:number;contentHash?:string}[];styles:Record<string,string>;conflicts:Conflict[]};
const uuid=z.string().uuid(),digest=z.string().regex(/^[0-9a-f]{64}$/);
export const folderSchema=z.object({kind:z.literal('folder'),op:uuid,id:z.string(),path:safePath,mode:z.enum(['create','rename','move','trash','empty','reassign']),destination:safePath.optional(),name:safePath.optional(),expected:digest});
export const fileSchema=mutationSchema.extend({kind:z.literal('file'),previous:safePath.optional(),expected:digest.optional(),parent:safePath.optional()});
export type FolderOp=z.infer<typeof folderSchema>;
export type FileOp=z.infer<typeof fileSchema>;
export type Upload={kind:'upload';path:string;id:string;op:string;size:number;contentHash:string};
export type Operation=(FolderOp|FileOp|Upload)&{problem?:string;time?:string;retry?:{at:number;attempt:number}};
const lower=(p:string)=>p.toLowerCase();
const inside=(p:string,root:string)=>lower(p)===lower(root)||lower(p).startsWith(lower(root)+'/');
const parent=(path:string)=>path.split('/').slice(0,-1).join('/');
export function revisionDigest(n:Revision){return hash(JSON.stringify([n.path,n.content,n.deleted,n.templateIds??[]]));}
// Include identities and revisions, not just paths or counts. A same-size edit,
// a replacement asset or an empty subfolder must invalidate a destructive plan.
export function treeDigest(s:Tree,path:string){
 const match=(p:string)=>inside(p,path);
 return hash(JSON.stringify([
  s.folders.filter(match).sort(),
  s.notes.filter(n=>!n.deleted&&match(n.path)).map(n=>[n.id,n.rev,revisionDigest(n)]).sort(),
  s.attachments.filter(a=>match(a.path)).map(a=>[a.path,a.contentHash,a.size]).sort(),
  Object.entries(s.styles).filter(([p])=>match(p)).map(([p,v])=>[p,hash(v)]).sort(),
  s.conflicts.filter(c=>match(c.mutation.path)).map(c=>c.id).sort()
 ]));
}
export function destination(op:FolderOp){
 if(op.mode==='create')return op.path;
 if(op.mode==='rename')return [parent(op.path),op.name].filter(Boolean).join('/');
 if(op.mode==='move')return op.destination+'/'+op.path.split('/').at(-1);
 return op.destination;
}
function exists(s:Tree,path:string){return s.folders.some(p=>inside(p,path))||s.notes.some(n=>!n.deleted&&inside(n.path,path))||s.attachments.some(a=>inside(a.path,path))||Object.keys(s.styles).some(p=>inside(p,path));}
function occupied(s:Tree,path:string,id?:string){
 return s.notes.some(n=>!n.deleted&&n.id!==id&&(inside(n.path,path)||inside(path,n.path)))||s.attachments.some(a=>inside(a.path,path)||inside(path,a.path))||Object.keys(s.styles).some(p=>inside(path,p)||inside(p,path))||s.folders.some(p=>inside(p,path));
}
export function folderOperation(s:Tree,url:string,body:{path:string;name?:string;mode?:string;destination?:string}):FolderOp{
 const mode=url==='/folders/rename'?'rename':url==='/folders/move'?'move':body.mode??'create';
 const op=folderSchema.parse({...body,mode,kind:'folder',id:'folder:'+body.path,op:crypto.randomUUID(),expected:treeDigest(s,body.path)});
 if(mode!=='create'&&!exists(s,op.path))throw Error('Folder unavailable');
 if(mode==='rename'&&(!op.name||op.name.includes('/')))throw Error('Use a folder name.');
 if((mode==='move'||mode==='reassign')&&!op.destination)throw Error('Choose a destination.');
 if(s.conflicts.some(c=>inside(c.mutation.path,op.path)||s.notes.some(n=>n.id===c.mutation.id&&inside(n.path,op.path))))throw Error('Review the conflicts in this folder first.');
 const target=destination(op);
 if(target){
  safePath.parse(target);
  if(mode!=='create'&&inside(target,op.path))throw Error('Choose a destination outside this folder.');
  if(mode!=='reassign'&&occupied(s,target))throw Error('Destination path is occupied');
  if(mode==='reassign')for(const p of [...s.notes.filter(n=>!n.deleted).map(n=>n.path),...s.attachments.map(a=>a.path),...Object.keys(s.styles)])if(inside(p,op.path)&&occupied(s,target+p.slice(op.path.length)))throw Error('Destination path is occupied');
 }
 if(mode==='empty'&&(s.notes.some(n=>!n.deleted&&inside(n.path,op.path))||s.attachments.some(a=>inside(a.path,op.path))||Object.keys(s.styles).some(p=>inside(p,op.path))))throw Error('Folder is not empty');
 return op;
}
export function fileOperation(s:Tree,n:Note,op:string,ancestor?:Revision):FileOp{
 const current=s.notes.find(v=>v.id===n.id),base=ancestor??(current?.rev===n.rev?current:current?.history.find(r=>r.rev===n.rev));
 if(n.rev&&(!base||base.rev!==n.rev))throw Error('Missing original revision. Draft retained.');
 if(!n.deleted&&occupied(s,n.path,n.id))throw Error('Destination path is occupied');
 const folder=parent(n.path);
 return fileSchema.parse({...n,kind:'file',base:n.rev,op,previous:base?.path,expected:base&&revisionDigest(base),parent:folder&&exists(s,folder)?folder:undefined});
}
export function paths(o:Operation){return [o.path,o.kind==='file'?o.previous:o.kind==='folder'?destination(o):undefined].filter((p):p is string=>!!p);}
export function depends(a:Operation,b:Operation){return a.id===b.id||paths(a).some(p=>paths(b).some(q=>inside(p,q)||inside(q,p)))||a.kind==='file'&&b.kind==='upload'&&(a.content.includes(b.path)||a.content.includes(encodeURI(b.path)));}
export function eligible(s:Tree,queue:Operation[],limit=Infinity,now=Date.now()){
 const waiting:Operation[]=[];
 const ready:Operation[]=[];
 for(const o of queue){
  const delayed=o.retry&&o.retry.at>now&&o.retry.at<=now+30000;
  const blocked=o.problem||delayed||waiting.some(p=>depends(o,p))||s.conflicts.some(c=>c.mutation.op!==o.op&&!c.retries?.includes(o.op)&&(c.mutation.id===o.id||paths(o).some(p=>inside(c.mutation.path,p))));
  waiting.push(o);
  if(!blocked){ready.push(o);if(ready.length>=limit)break;}
 }
 return ready;
}
// Only remote snapshots are authoritative. The local view is a deterministic
// fold of that checkpoint and immutable journal entries, never a second write.
export function project<T extends Tree>(base:T,queue:Operation[]):T{
 const s={...base};
 for(const o of queue){
  if(o.problem&&o.kind==='folder')continue;
  if(o.kind==='upload'){
   s.attachments=[...s.attachments.filter(a=>a.path!==o.path),{path:o.path,size:o.size,contentHash:o.contentHash}];continue;
  }
  if(o.kind==='file'){
   const old=s.notes.find(n=>n.id===o.id);
   const history=old?[...old.history,{rev:old.rev,path:old.path,content:old.content,deleted:old.deleted,time:old.time,templateIds:old.templateIds}]:[];
   const n:Note={id:o.id,rev:o.base+1,content:o.content,deleted:o.deleted,path:o.path,time:o.time??old?.time??'',templateIds:o.templateIds??old?.templateIds,history,mergeParents:old?.mergeParents};
   s.notes=[...s.notes.filter(v=>v.id!==o.id),n];continue;
  }
  const target=destination(o),match=(p:string)=>inside(p,o.path),move=(p:string)=>target+p.slice(o.path.length);
  if(o.mode==='create'){s.folders=[...new Set([...s.folders,o.path])];continue;}
  // If a remote descendant appeared, never hide it even optimistically.
  if(treeDigest(s,o.path)!==o.expected)continue;
  s.notes=s.notes.map(n=>n.deleted||!match(n.path)?n:{...n,path:target?move(n.path):n.path,deleted:!target,rev:n.rev+1,
   history:[...n.history,{rev:n.rev,path:n.path,content:n.content,deleted:n.deleted,time:n.time,templateIds:n.templateIds}]});
  s.folders=[...new Set([...s.folders.filter(p=>!match(p)),...target?[target,...s.folders.filter(match).map(move)]:[]])];
  s.attachments=s.attachments.filter(a=>target||!match(a.path)).map(a=>match(a.path)?{...a,path:move(a.path)}:a);
  s.styles=Object.fromEntries(Object.entries(s.styles).filter(([p])=>target||!match(p)).map(([p,v])=>[match(p)?move(p):p,v]));
 }
 return s;
}
