import * as aiFs from 'node:fs';
import {overviewEvidence,selectOverview,selectAcrossOverviewSections} from './wiki-overview-extractive.ts';
import {checkSpelling} from './spell-check.ts';
import {classifyKeyTab} from '../shared/key-tab-scope';
import {normalizeListTags,setListLabels} from '../client/list-tags.ts';
import {taskBoardSchema,emptyTaskBoard} from '../shared/project-tasks.ts';
import {byteRange} from '../shared/byte-range';
import {workspaceSnapshot} from './workspace-index.ts';
import {workspaceDirectory} from '../shared/workspace-directory.ts';
import {quickActionInputSchema} from '../shared/quick-actions.ts';
import {registerVideo} from './video.ts';

import express, { type Request, type Response, type NextFunction } from 'express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import { randomBytes, randomUUID, scryptSync, timingSafeEqual, createHash } from 'node:crypto';
import path from 'node:path';
import {isIP} from 'node:net';
import { z } from 'zod';
import {filePresence} from './file-presence.ts';
import {liveRoom} from './live-room.ts';
import { Store, HttpError, atomic } from './store.ts';
import { unpack, exportVault } from './archive.ts';
import {sourceInputSchema} from '../shared/sources.ts';
import { safePath,templateInputSchema } from '../shared/model.ts';
import {visualGroupsSchema} from '../shared/visual-groups.ts';
import {transcribeOnServer} from './voice-transcription.ts';
import {password, matches, rotate, passwordError} from './password.ts';
type Session = {csrf:string;expires:number};
type Auth = {owner?:{id:string;username:string;salt:string;hash:string};sessions:Record<string,Session>};
const hash=(s:string)=>createHash('sha256').update(s).digest('hex');
export function createApp(root:string,origin:string,options:{contentDirectory?:string;staticDirectory?:string}={}){
 const app=express(),store=new Store(root,options);const url=new URL(origin);if(url.origin!==origin)throw new Error('SPIRE_ORIGIN must be an exact origin');if(url.protocol!=='https:'&&!['127.0.0.1','localhost','[::1]'].includes(url.hostname))throw new Error('Non-loopback origins require HTTPS');
 app.set('trust proxy',1);
 let auth:Auth=store.load('auth.json')??{sessions:{}};const saveAuth=()=>atomic(store.file('auth.json'),JSON.stringify(auth));
 const serverIdentity:{id:string;name:string}=store.load('server-identity.json')??{id:randomUUID(),name:'Server'};if(!store.load('server-identity.json'))atomic(store.file('server-identity.json'),JSON.stringify(serverIdentity));
 app.disable('x-powered-by');app.use(helmet({contentSecurityPolicy:{directives:{defaultSrc:["'self'"],scriptSrc:["'self'","'wasm-unsafe-eval'"],styleSrc:["'self'","'unsafe-inline'"],imgSrc:["'self'",'data:','blob:'],mediaSrc:["'self'",'blob:'],objectSrc:["'none'"],frameSrc:["'none'"],upgradeInsecureRequests:url.protocol==='https:'?[]:null}},strictTransportSecurity:url.protocol==='https:'?undefined:false}));
 app.use((req,res,next)=>{if(req.headers.host!==url.host)return res.status(403).json({error:'Host rejected'});next();});
 app.use('/api',(req,res,next)=>{res.set('Cache-Control','no-store');if(!['GET','HEAD'].includes(req.method)){const started=Date.now();res.on('finish',()=>console.info(JSON.stringify({event:'api_mutation',method:req.method,path:req.path,status:res.statusCode,durationMs:Date.now()-started})));}if(!['GET','HEAD'].includes(req.method)&&req.headers.origin!==origin)return res.status(403).json({error:'Origin rejected'});next();});
 app.use(cookieParser());app.use(express.json({limit:'10mb'}));
 type Grant={id:string;file:string;name:string;role:'view'|'edit';digest:string;expires:number};
 const grants=()=>store.load('collaborators.json') as Grant[]|undefined??[];
 const saveGrants=(list:Grant[])=>atomic(store.file('collaborators.json'),JSON.stringify(list));
 const capability=z.enum(['metadata','folders','tags','templates']);
 const tabRule=z.object({area:z.enum(['general','project']),project:z.string().min(1).max(100).optional(),projectId:z.string().uuid().optional(),section:z.enum(['files','wiki','lists','journal','audio','tasks','overview']),ops:z.array(z.enum(['read','write','create','delete'])).max(4)}).strict().refine(x=>x.area==='project'?!!x.project&&x.section!=='journal':!x.project);
 const creationSpec=z.object({files:z.boolean(),folders:z.boolean(),roots:z.array(safePath).max(1024)}).strict();
 const rule=z.object({folder:z.string().min(1).max(255),ops:z.array(z.enum(['read','write','create','delete'])).max(4)}).strict();
 type PersonalKey={workspaceGrid?:true;style?:'admin';creation?:z.infer<typeof creationSpec>;creationProjectIds?:Record<string,string>;tabRules?:z.infer<typeof tabRule>[];id:string;owner:string;name:string;folder?:string;folders?:string[];all?:boolean;role:'read'|'edit';fileOps?:z.infer<typeof rule>['ops'];capabilities?:z.infer<typeof capability>[];media?:string[];allowIPs?:string[];perMinute?:number;rules?:z.infer<typeof rule>[];description?:string;expires?:number;writeFolders?:string[];upload?:boolean;digest:string};
 const permits=(k:PersonalKey,path:string)=>k.style==='admin'||k.all===true||(k.folders??(k.folder?[k.folder]:[])).some(f=>path.startsWith(f+'/'));
 // Virtual collection folders have an explicit namespace. Existing ordinary folders
 // named Lists or Audio Notes are not collection grants. File content must still match.
 const gridFolderSection=(parts:string[],project:boolean)=>{
  const [root,kind]=parts;
  if(root==='@sections')return (project?['lists','audio','tasks','overview']:['lists','audio','tasks']).includes(kind)?kind:undefined;
  if(root==='Wiki')return 'wiki';
  if(!project&&root?.toLowerCase()==='journal')return 'journal';
  return 'files';
 };
 const authorized=(k:PersonalKey,p:string,op:'read'|'write'|'create'|'delete',content='')=>k.style==='admin'?true:k.fileOps&&!k.fileOps.includes(op)?false:k.tabRules!==undefined&&k.role==='read'&&op!=='read'?false:k.tabRules!==undefined?k.tabRules.some(r=>{const t=classifyKeyTab(p,content);return r.area===t.area&&r.section===t.section&&(t.area==='general'||r.projectId!==undefined&&r.projectId===store.state.projectIdentities?.[t.project])&&r.ops.includes(op)}):k.rules!==undefined?k.rules.some(r=>r.folder===(p.includes('/')?p.slice(0,p.lastIndexOf('/')):'/')&&r.ops.includes(op)):op==='read'?permits(k,p):op==='write'&&writable(k,p);
 const creationRoot=(k:Pick<PersonalKey,'creationProjectIds'>,root:string)=>{const id=k.creationProjectIds?.[root];if(!id)return root;const current=Object.entries(store.state.projectIdentities??{}).find(([,v])=>v===id)?.[0];return current?'Projects/'+current+root.slice(('Projects/'+root.split('/')[1]).length):undefined;};
 const insideCreation=(k:PersonalKey,p:string)=>k.creation?.roots.some(root=>{const current=creationRoot(k,root);return current!==undefined&&p.startsWith(current+'/');})??false;
 const creationArea=(k:PersonalKey,p:string)=>{const parts=p.split('/');if(parts[0]==='Projects'&&parts.length<3)return false;return (k.tabRules??[]).some(r=>r.ops.includes('create')&&(parts[0]==='Projects'?r.area==='project'&&r.projectId===store.state.projectIdentities?.[parts[1]]:r.area==='general'));};
 const writable=(k:PersonalKey,p:string)=>k.role==='edit'&&permits(k,p)&&(k.writeFolders===undefined||k.writeFolders.includes(p.slice(0,p.lastIndexOf('/'))));
 const keys=():PersonalKey[]=>store.load('personal-keys.json')??[];
 const saveKeys=(v:PersonalKey[])=>atomic(store.file('personal-keys.json'),JSON.stringify(v));
 const usage=new Map<string,{requests:number,lastUsed:number}>();
 const windows=new Map<string,{start:number,count:number}>();
 const authenticateKey=(req:Request)=>{const token=/^Bearer (spire_[a-f0-9]{64})$/.exec(req.headers.authorization??'')?.[1];const key=token&&keys().find(k=>k.owner===auth.owner?.id&&k.digest===hash(token));if(!key||(key.expires!==undefined&&key.expires<=Date.now()))throw new HttpError(401,'API key required');if(key.allowIPs?.length&&!key.allowIPs.includes((req.socket.remoteAddress??'').replace(/^::ffff:/,'')))throw new HttpError(403,'Peer IP not allowed');if(key.perMinute){const now=Date.now();let w=windows.get(key.id);if(!w||now-w.start>=60000){w={start:now,count:0};windows.set(key.id,w);}if(++w.count>key.perMinute)throw new HttpError(429,'Key rate limit reached');}usage.set(key.id,{requests:(usage.get(key.id)?.requests??0)+1,lastUsed:Date.now()});return key;};
 app.use('/api/key/files',(req,res,next)=>{res.locals.personalKey=authenticateKey(req);next();});
 app.get('/api/key/files',(_req,res)=>{const k:PersonalKey=res.locals.personalKey;res.json(Object.values(store.state.notes).filter(n=>!n.deleted&&authorized(k,n.path,'read',n.content)).map(({id,path,rev})=>({id,path,rev})));});
 app.post('/api/key/files',(req,res)=>{const k:PersonalKey=res.locals.personalKey;const {path:p,content}=z.object({path:safePath,content:z.string()}).strict().parse(req.body);if(k.workspaceGrid){const parts=p.split('/'),proj=parts[0]==='Projects',rel=parts.slice(proj?2:0);if((proj&&parts.length<3)||(rel[0]==='@sections'&&(rel.length<3||gridFolderSection(rel,proj)!==classifyKeyTab(p,content).section)))throw new HttpError(403,'Content does not match collection');}if((k.creation&&(!k.creation.files||!insideCreation(k,p)))||!authorized(k,p,'create',content))throw new HttpError(403,'Creation not permitted');if(!p.endsWith('.md')||Object.values(store.state.notes).some(n=>n.path.toLowerCase()===p.toLowerCase()))throw new HttpError(409,'Path unavailable');const id=randomUUID();const n=store.mutate({id,op:randomUUID(),base:0,path:p,content,deleted:false},'api-key:'+k.id);res.status(201).json({id,rev:n.rev});});
 app.get('/api/key/files/media',(_req,res)=>{const k:PersonalKey=res.locals.personalKey;res.json(k.style==='admin'?store.state.attachments.map(a=>a.path):(k.media??[]).filter(p=>store.state.attachments.some(a=>a.path===p)));});
 const requireCap=(res:Response,c:z.infer<typeof capability>)=>{const k:PersonalKey=res.locals.personalKey;if(k.style!=='admin'&&!k.capabilities?.includes(c))throw new HttpError(403,'Capability not granted');return k;};
 app.get('/api/key/files/:id/metadata',(req,res)=>{const k=requireCap(res,'metadata'),n=store.state.notes[z.string().uuid().parse(req.params.id)];if(!n||n.deleted||!authorized(k,n.path,'read',n.content))throw new HttpError(404,'File unavailable');res.json({id:n.id,path:n.path,rev:n.rev,modified:n.time,bytes:Buffer.byteLength(n.content)});});
 app.get('/api/key/files/templates',(_req,res)=>{const k=requireCap(res,'templates');const paths=new Set(Object.values(store.state.notes).filter(n=>!n.deleted&&authorized(k,n.path,'read',n.content)).map(n=>n.path));res.json((store.state.templates??[]).filter(t=>paths.has(t.sourcePath)));});
 app.post('/api/key/files/folders',(req,res)=>{const grid:PersonalKey=res.locals.personalKey;if(grid.workspaceGrid){const p=safePath.parse(req.body?.path);const parts=p.split('/');const project=parts[0]==='Projects';const root=parts[project?2:0];const section=gridFolderSection(parts.slice(project?2:0),project);if(!root||grid.role!=='edit'||!grid.tabRules?.some(r=>r.section===section&&r.ops.includes('create')&&(project?r.area==='project'&&!!r.projectId&&r.projectId===store.state.projectIdentities?.[parts[1]]:r.area==='general')))throw new HttpError(403,'Folder creation not permitted');store.createFolder(p);res.status(201).json({path:p});return;}const k=requireCap(res,'folders'),p=safePath.parse(req.body?.path);if(k.style!=='admin'&&(k.tabRules!==undefined?(!k.creation?.folders||k.role==='read'||!!k.fileOps&&!k.fileOps.includes('create')||!insideCreation(k,p)||!creationArea(k,p)):!authorized(k,p,'create')))throw new HttpError(403,'Folder creation not permitted');store.createFolder(p);res.status(201).json({path:p});});
 app.put('/api/key/files/:id/tags',(req,res)=>{const k=requireCap(res,'tags'),n=store.state.notes[z.string().uuid().parse(req.params.id)];if(!n||n.deleted||!authorized(k,n.path,'write',n.content))throw new HttpError(404,'File unavailable');const {base,tags}=z.object({base:z.number().int(),tags:z.array(z.string().trim().min(1).max(60)).max(30)}).strict().parse(req.body);if(base!==n.rev)throw new HttpError(409,'Revision changed');const saved=store.mutate({id:n.id,op:randomUUID(),base,path:n.path,content:setListLabels(n.content,normalizeListTags(tags)),deleted:false,templateIds:n.templateIds},'api-key:'+k.id);res.json({rev:saved.rev});});
 app.get('/api/key/files/projects',(_req,res)=>{const k:PersonalKey=res.locals.personalKey;res.json(Object.entries(store.state.projectIdentities??{}).flatMap(([name,id])=>{const sections=k.style==='admin'?['files','wiki','lists','audio','tasks','overview']:(k.tabRules??[]).filter(r=>r.area==='project'&&r.projectId===id&&r.ops.includes('read')&&(!k.fileOps||k.fileOps.includes('read'))).map(r=>r.section);return sections.length?[{id,name,sections}]:[];}));});
 const projectGrant=(res:Response,id:string,section:'tasks'|'overview',op:'read'|'write'|'delete')=>{const k:PersonalKey=res.locals.personalKey;const project=Object.entries(store.state.projectIdentities??{}).find(([,v])=>v===id)?.[0];if(!project||(k.style!=='admin'&&!k.tabRules?.some(r=>r.area==='project'&&r.projectId===id&&r.section===section&&r.ops.includes(op)))||(k.fileOps&&!k.fileOps.includes(op))||(k.role==='read'&&op!=='read'))throw new HttpError(404,'Project section unavailable');return project;};
 app.get('/api/key/files/projects/:id/tasks',(req,res)=>{const project=projectGrant(res,z.string().uuid().parse(req.params.id),'tasks','read');res.json(store.projectTaskBoards()[project]??emptyTaskBoard());});
 app.put('/api/key/files/projects/:id/tasks',(req,res)=>{const project=projectGrant(res,z.string().uuid().parse(req.params.id),'tasks','write');res.json(store.saveProjectTasks(project,taskBoardSchema.parse(req.body)));});
 app.get('/api/key/files/projects/:id/overview',(req,res)=>{const project=projectGrant(res,z.string().uuid().parse(req.params.id),'overview','read');res.json(store.getProjectOverview(project));});
 app.put('/api/key/files/projects/:id/overview',(req,res)=>{const project=projectGrant(res,z.string().uuid().parse(req.params.id),'overview','write');res.json(store.saveProjectOverview(project,req.body));});
 app.delete('/api/key/files/projects/:id/overview',(req,res)=>{const project=projectGrant(res,z.string().uuid().parse(req.params.id),'overview','delete');res.json(store.trashProjectOverview(project,z.number().int().nonnegative().parse(req.body?.revision)));});
 app.all('/api/key/files/:id',(req,res)=>{const k:PersonalKey=res.locals.personalKey;const id=z.string().uuid().parse(req.params.id);const n=store.state.notes[id];if(!n||n.deleted||!authorized(k,n.path,req.method==='PUT'&&(k.rules||k.tabRules)?'write':req.method==='DELETE'?'delete':'read',n.content))throw new HttpError(404,'File unavailable');if(req.method==='GET')return res.json({id,path:n.path,rev:n.rev,content:n.content});if(req.method==='DELETE'){const {base}=z.object({base:z.number().int()}).strict().parse(req.body);if(n.rev!==base)throw new HttpError(409,'Revision changed');const removed=store.mutate({op:randomUUID(),id,base,path:n.path,content:n.content,deleted:true,templateIds:n.templateIds},'api-key:'+k.id);return res.json({rev:removed.rev});}if(req.method!=='PUT'||!authorized(k,n.path,'write',n.content))throw new HttpError(403,'Editing not permitted');const {base,content}=z.object({base:z.number().int(),content:z.string()}).strict().parse(req.body);if(n.rev!==base)throw new HttpError(409,'Revision changed');if(k.tabRules!==undefined&&!authorized(k,n.path,'write',content))throw new HttpError(403,'New content outside permitted scope');const result=store.mutate({op:randomUUID(),id,base,path:n.path,content,deleted:false,templateIds:n.templateIds},'api-key:'+k.id);return res.json({rev:result.rev});});
 app.post('/api/key/files/:id/attachments',express.raw({type:'application/octet-stream',limit:'10mb'}),(req,res)=>{const k:PersonalKey=res.locals.personalKey;const id=z.string().uuid().parse(req.params.id);const note=store.state.notes[id];if(!note||note.deleted||!(k.tabRules!==undefined?authorized(k,note.path,'read',note.content):permits(k,note.path)))throw new HttpError(404,'File unavailable');if(!authorized(k,note.path,'write',note.content)||(k.style!=='admin'&&k.upload!==true))throw new HttpError(403,'Attachment upload not permitted');const p=safePath.parse(req.query.path);if(!p.startsWith('Attachments/'))throw new HttpError(400,'Attachments must be stored in Attachments');if(!Buffer.isBuffer(req.body)||!req.body.length)throw new HttpError(400,'Expected binary upload');const b:Buffer=req.body,ext=path.extname(p).toLowerCase();const valid=(ext==='.jpg'||ext==='.jpeg')?b.subarray(0,3).equals(Buffer.from([255,216,255])):ext==='.png'?b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])):ext==='.webp'?b.subarray(0,4).toString()==='RIFF'&&b.subarray(8,12).toString()==='WEBP':ext==='.gif'?['GIF87a','GIF89a'].includes(b.subarray(0,6).toString()):ext==='.webm'?b.subarray(0,4).equals(Buffer.from([26,69,223,163])):ext==='.mp4'?b.subarray(4,8).toString()==='ftyp':false;if(!valid)throw new HttpError(400,'Unsupported or mismatched media');store.attachment(p,b);res.status(201).json({path:p});});
 app.get('/api/key/files/media/download',(req,res)=>{
  const k:PersonalKey=res.locals.personalKey,p=safePath.parse(req.query.path);
  if(k.style!=='admin'&&!k.media?.includes(p))throw new HttpError(404,'Attachment not found');
  sendAttachment(req,res,p);
 });
 const presence=filePresence();
 app.post('/api/collaborator/presence',(req,res)=>{const h=req.headers.authorization??'';const g=h.startsWith('Bearer ')?grants().find(g=>g.digest===hash(h.slice(7))&&g.expires>Date.now()):undefined;if(!g||!store.state.notes[g.file]||store.state.notes[g.file].deleted)throw new HttpError(403,'File unavailable');res.json(presence(g.file,g.id,g.name,req.body));});
 app.all('/api/collaborator/file',(req,res)=>{const header=req.headers.authorization??'';const grant=header.startsWith('Bearer ')?grants().find(g=>g.digest===hash(header.slice(7))&&g.expires>Date.now()):undefined;
 if(!grant)throw new HttpError(401,'Collaborator sign-in required');if(req.method!=='GET'&&(req.method!=='POST'||grant.role!=='edit'))throw new HttpError(403,'Editing not permitted');res.json({...liveRoom(store,grant.file,req.method==='POST'?req.body:undefined,'collaborator:'+grant.name+':'+grant.id),id:grant.file,role:grant.role,principal:grant.id});});
 app.get('/api/health',(_req,res)=>res.json({ok:!store.poisoned}));
 app.get('/api/bootstrap',(_req,res)=>res.json({setup:!auth.owner}));
 const credentials=z.object({username:z.string().trim().min(1).max(80),password});
 const issue=(res:Response)=>{const token=randomBytes(32).toString('hex'),csrf=randomBytes(32).toString('hex');auth.sessions[hash(token)]={csrf,expires:Date.now()+30*24*3600*1000};for(const [key,session] of Object.entries(auth.sessions))if(session.expires<Date.now())delete auth.sessions[key];saveAuth();res.cookie('spire_session',token,{httpOnly:true,secure:url.protocol==='https:',sameSite:'strict',path:'/',maxAge:30*24*3600*1000});res.json({owner:auth.owner!.id,username:auth.owner!.username,server:serverIdentity,csrf,browser:true});};
 app.use(['/api/setup','/api/login'],rateLimit({windowMs:15*60*1000,limit:20,standardHeaders:'draft-8',legacyHeaders:false}));
 app.post('/api/setup',(req,res)=>{if(auth.owner)throw new HttpError(409,'Owner already exists');const c=credentials.extend({reliquary:z.string().trim().min(1).max(100)}).parse(req.body);const salt=randomBytes(16).toString('hex');const owner={id:randomUUID(),username:c.username,salt,hash:scryptSync(c.password,salt,64,{N:32768,r:8,p:1,maxmem:64*1024*1024}).toString('hex')};store.moveReliquary(c.reliquary);auth.owner=owner;issue(res);});
 app.post('/api/login',(req,res)=>{const c=credentials.parse(req.body);const owner=auth.owner;const computed=scryptSync(c.password,owner?.salt??'no-owner',64,{N:32768,r:8,p:1,maxmem:64*1024*1024});if(!owner||!timingSafeEqual(computed,Buffer.from(owner.hash,'hex'))||c.username!==owner.username)throw new HttpError(401,'Invalid credentials');issue(res);});
 app.use('/api',(req,res,next)=>{const token=req.cookies.spire_session;const session=typeof token==='string'?auth.sessions[hash(token)]:undefined;if(!session&&req.headers.authorization){try{const key=authenticateKey(req);if(key.style==='admin'){res.locals.personalKey=key;res.locals.session={csrf:'',expires:key.expires??Number.MAX_SAFE_INTEGER};res.locals.device={id:'server',name:'Server'};return next();}}catch(e){return next(e);}}if(!session||session.expires<Date.now()||!auth.owner)return res.status(401).json({error:'Sign in required'});if(!['GET','HEAD'].includes(req.method)&&req.headers['x-csrf-token']!==session.csrf)return res.status(403).json({error:'CSRF token rejected'});res.locals.session=session;res.locals.device={id:'server',name:'Server'};next();});
 const aiDir=process.env.SPIRE_AI_DIR||path.join(root,'ai-control');
 const readAI=(key:string)=>{try{return aiFs.readFileSync(path.join(aiDir,key),'utf8')}catch{return ''}};
 const writeAI=(key:string,value:string)=>{aiFs.mkdirSync(aiDir,{recursive:true});aiFs.writeFileSync(path.join(aiDir,key+'.new'),value);aiFs.renameSync(path.join(aiDir,key+'.new'),path.join(aiDir,key));};
 const aiStatus=()=>{const enabled=!!readAI('request'),state=enabled?(readAI('state')||'starting'):'off';let bytes=0;try{bytes=aiFs.statSync(path.join(aiDir,'partial')).size}catch{}return {enabled,state,percent:Math.min(100,Math.floor(bytes/639446688*100)),installed:aiFs.existsSync(path.join(aiDir,'model.gguf')),features:{taskTitle:readAI('taskTitle')!=='off',spellCheck:readAI('spellCheck')==='on',wikiOverview:readAI('wikiOverview')==='on'}}};
 app.get('/api/ai/settings',(req,res)=>{if(res.locals.personalKey||process.env.SPIRE_PUBLIC_DEMO==='1')return res.sendStatus(403);res.set('Cache-Control','no-store').json(aiStatus());});
 app.post('/api/ai/settings',(req,res)=>{if(res.locals.personalKey||process.env.SPIRE_PUBLIC_DEMO==='1')return res.sendStatus(403);const v=z.discriminatedUnion('action',[z.object({action:z.literal('master'),enabled:z.boolean()}),z.object({action:z.literal('feature'),feature:z.enum(['taskTitle','spellCheck','wikiOverview']),enabled:z.boolean()}),z.object({action:z.literal('remove')})]).parse(req.body);if(v.action==='master')writeAI('request',v.enabled?randomUUID():'');else if(v.action==='feature')writeAI(v.feature,v.enabled?'on':'off');else{if(aiStatus().enabled)return res.sendStatus(409);writeAI('remove','1');}res.set('Cache-Control','no-store').json(aiStatus());});
 const spellAllowed=(res:Response)=>!res.locals.personalKey&&process.env.SPIRE_PUBLIC_DEMO!=='1'&&aiStatus().enabled&&aiStatus().features.spellCheck;
 app.post('/api/spell-check',async(req,res)=>{if(!spellAllowed(res))return res.sendStatus(403);const text=z.string().max(25000).parse(req.body?.text);const words=z.array(z.string()).max(10000).parse(store.load('spell-dictionary.json')??[]);res.json({findings:await checkSpelling(text,words)});});
 app.post('/api/spell-dictionary',(req,res)=>{if(!spellAllowed(res))return res.sendStatus(403);const word=z.string().trim().min(2).max(64).regex(/^[\p{L}]+(?:['’][\p{L}]+)*$/u).parse(req.body?.word);const words=z.array(z.string()).max(10000).parse(store.load('spell-dictionary.json')??[]);if(!words.some(w=>w.toLocaleLowerCase()===word.toLocaleLowerCase())){if(words.length>=10000)return res.sendStatus(409);words.push(word);atomic(store.file('spell-dictionary.json'),JSON.stringify(words));}res.json({ok:true});});
 let titleBusy=false;
 app.post('/api/wiki-overview',async(req,res)=>{
  if(res.locals.personalKey||process.env.SPIRE_PUBLIC_DEMO==='1')return res.sendStatus(403);
  const ai=aiStatus();if(!ai.enabled||!ai.features.wikiOverview)return res.sendStatus(403);if(ai.state!=='ready')return res.sendStatus(503);
  const title=z.string().trim().min(1).max(200).parse(req.body?.title).replace(/<\|/g,'');
  const text=z.string().trim().min(1).max(16000).parse(req.body?.text).replace(/<\|/g,'');
  if(titleBusy)return res.sendStatus(429);titleBusy=true;
  let overviewStage='tokenize';
  try{
   const split=async(input:string)=>{const chunks:string[]=[];let rest=input;while(rest){let lo=1,hi=rest.length,best=0;while(lo<=hi){const mid=Math.floor((lo+hi)/2);const r=await fetch('http://spire-title-engine:8080/tokenize',{method:'POST',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(10000),body:JSON.stringify({content:rest.slice(0,mid),add_special:false})});if(!r.ok)throw Error();const tokens=(await r.json()).tokens;if(!Array.isArray(tokens))throw Error();if(tokens.length<=1500){best=mid;lo=mid+1;}else hi=mid-1;}if(!best)throw Error();if(best<rest.length&&/[\uD800-\uDBFF]/.test(rest[best-1]))best--;if(!best)throw Error();chunks.push(rest.slice(0,best));rest=rest.slice(best);}return chunks;};
   const parts=await split(text);
   overviewStage='classification';
   const kindResponse=await fetch('http://spire-title-engine:8080/completion',{method:'POST',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(180000),body:JSON.stringify({prompt:`<|im_start|>system\nClassify the main subject of this wiki page as PERSON, PLACE, THING, or OTHER. Abstract concepts are OTHER. Reply with one label.<|im_end|>\n<|im_start|>user\nPage: ${title}\n${parts[0]}<|im_end|>\n<|im_start|>assistant\n`,n_predict:384,temperature:0,stop:['<|im_end|>'],cache_prompt:false})});
   if(!kindResponse.ok)throw Error();const kr=await kindResponse.json();const kt=String(kr.content??'').replace(/^\s*<think>[\s\S]*?<\/think>\s*/,'').trim().toUpperCase();const kind=(!kr.truncated&&!kr.stopped_limit&&/^(PERSON|PLACE|THING|OTHER)[.!]?$/.exec(kt)?.[1])||'OTHER';
   const {overview:existing,sentences,groups}=overviewEvidence(text);if(existing.length>6000)return res.status(422).json({error:'Existing overview is too long to include in a draft.'});
   const choose=async(options:string[])=>{const list=options.map((s,i)=>`${i+1}. ${s}`).join('\n');const r=await fetch('http://spire-title-engine:8080/completion',{method:'POST',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(60000),body:JSON.stringify({prompt:`<|im_start|>system\nSelect up to three relevant statements for a wiki overview about a ${kind.toLowerCase()}. Avoid incidental medical and relationship facts. Return ONLY numbers, e.g. 2,4. Use NONE if no others are useful.<|im_end|>\n<|im_start|>user\nTitle: ${title}\n${list}<|im_end|>\n<|im_start|>assistant\n<think>\n\n</think>\n\n`,grammar:`root ::= "NONE" | number ("," number)? ("," number)?\nnumber ::= [1-9] [0-9]? [0-9]?\n`,n_predict:40,temperature:0,stop:['<|im_end|>'],cache_prompt:false})});if(!r.ok)throw Error('selection_http');const result=await r.json();if(result.truncated||result.stopped_limit)throw Error('selection_limit');const answer=String(result.content??'').trim();if(/^none[.!]?$/i.test(answer))return [];if(!/^\d+(?:[\s,.;)]+\d+)*[\s,.;)]*$/.test(answer))throw Error('selection_format');return selectOverview(options,answer.match(/\d+/g)!.map(Number));};
   // Give each source section an independent chance before selecting a bounded draft.
   overviewStage='selection';
   const candidates=await selectAcrossOverviewSections(groups,choose);
   overviewStage='assembly';
   candidates.sort((a,b)=>sentences.indexOf(a)-sentences.indexOf(b));const overview=[existing,...candidates].filter(Boolean).join('\n\n');if(!overview)throw Error();res.set('Cache-Control','no-store').json({overview});
  }catch(err){const known=['Overview work limit exceeded','Overview evidence exceeds the model limit','Overview reduction failed','selection_http','selection_limit','selection_format'];const reason=err instanceof Error&&known.includes(err.message)?err.message:'model_or_format';console.error(JSON.stringify({event:'wiki_overview_failure',stage:overviewStage,reason}));return res.sendStatus(503);}finally{titleBusy=false;}
 });
 app.post('/api/task-title',async(req,res)=>{
  if(res.locals.personalKey||process.env.SPIRE_PUBLIC_DEMO==='1')return res.sendStatus(403);
  const ai=aiStatus();if(!ai.enabled||!ai.features.taskTitle)return res.sendStatus(403);if(ai.state!=='ready')return res.sendStatus(503);
  const details=z.string().trim().min(1).max(1400).parse(req.body?.details).replace(/<\|/g,'');
  if(titleBusy)return res.sendStatus(429);titleBusy=true;
  try{const r=await fetch('http://spire-title-engine:8080/completion',{method:'POST',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(45000),body:JSON.stringify({prompt:`<|im_start|>system\nWrite a single task title naming the user action and its purpose. Keep concrete gestures and objects. Return the title only.<|im_end|>\n<|im_start|>user\n${details}<|im_end|>\n<|im_start|>assistant\n<think>\n\n</think>\n\n`,n_predict:36,temperature:0,stop:['\n','<|im_end|>'],cache_prompt:false})});if(!r.ok)throw Error();const title=(await r.json()).content?.trim().slice(0,240);if(!title)throw Error();res.set('Cache-Control','no-store').json({title});}catch{return res.sendStatus(503);}finally{titleBusy=false;}
 });
 app.post('/api/video/capture',express.raw({type:'application/octet-stream',limit:'8mb'}),(req,res)=>{
  const id=z.string().uuid().parse(req.query.id),extension=z.enum(['jpg','webm','mp4']).parse(req.query.extension);let input;try{input=JSON.parse(z.string().max(16000).parse(req.query.source));}catch{throw new HttpError(400,'Invalid video source metadata');}
  const data=req.body;if(!Buffer.isBuffer(data)||!data.length)throw new HttpError(400,'Expected captured media');
  const magic=extension==='jpg'?data.subarray(0,3).equals(Buffer.from([255,216,255])):extension==='webm'?data.subarray(0,4).equals(Buffer.from([26,69,223,163])):data.subarray(4,8).toString()==='ftyp';if(!magic)throw new HttpError(400,'Capture format does not match its media');
  res.json(store.captureVideo(sourceInputSchema.parse(input),id,extension,data));
 });
 app.post('/api/voice/transcribe',express.raw({type:'application/octet-stream',limit:'10mb'}),async(req,res)=>{
  if(!Buffer.isBuffer(req.body)||!req.body.length)throw new HttpError(400,'Expected recorded audio');
  const language=z.enum(['en','de','fr','es','it','nl','pl']).optional().parse(req.query.language||undefined);
  const keywords=z.string().max(500).optional().transform(value=>value?.split(',').map(item=>item.trim()).filter(Boolean).slice(0,20)??[]).parse(req.query.keywords||undefined);
  try{res.json(await transcribeOnServer(req.body,{language,keywords}));}catch(error){const status=(error as {status?:number}).status;if(status)throw new HttpError(status,error instanceof Error?error.message:'Transcription failed');throw error;}
 });
 registerVideo(app);
 const identity=(res:Response)=>({owner:auth.owner!.id,username:auth.owner!.username,server:serverIdentity,csrf:res.locals.session.csrf,browser:true});
 app.get('/api/account/keys',(_req,res)=>res.json(keys().filter(k=>k.owner===auth.owner!.id).map(({id,name,folder,folders,all,role,upload,rules,expires,description,allowIPs,perMinute,media,capabilities,fileOps,tabRules,creation,creationProjectIds,style})=>({style,creation:creation?{...creation,roots:creation.roots.map(root=>creationRoot({creationProjectIds},root)??'[Unavailable] '+root)}:undefined,tabRules:tabRules?.map(r=>r.area==='project'?{...r,project:Object.entries(store.state.projectIdentities??{}).find(([,id])=>id===r.projectId)?.[0]??r.project}:r),fileOps,capabilities:capabilities??[],media:media??[],id,name,folder,folders,all,role,rules,expires,description,allowIPs,perMinute,usage:usage.get(id)??{requests:0,lastUsed:null},upload:upload===true}))));
 const folderOptions=()=>Array.from(new Set([...(store.state.folders??[]),...Object.values(store.state.notes).filter(n=>!n.deleted).flatMap(n=>n.path.split('/').slice(0,-1).map((_,i,a)=>a.slice(0,i+1).join('/')))])).sort();
 app.get('/api/account/key-projects',(_req,res)=>{const paths=[...(store.state.folders??[]),...Object.values(store.state.notes).filter(n=>!n.deleted).map(n=>n.path)];res.json([...new Set(paths.filter(p=>p.startsWith('Projects/')).map(p=>p.split('/')[1]).filter(Boolean))].sort());});
 app.get('/api/account/key-folders',(_req,res)=>res.json(folderOptions()));
 app.post('/api/account/keys',(req,res)=>{const spec=z.object({workspaceGrid:z.literal(true).optional(),name:z.string().trim().min(1).max(64),style:z.literal('admin').optional(),creation:creationSpec.optional(),tabRules:z.array(tabRule).min(1).max(1024).optional(),folder:z.string().trim().min(1).max(255).optional(),folders:z.array(z.string().min(1).max(255)).max(1024).optional(),all:z.boolean().optional(),role:z.enum(['read','edit']),allowIPs:z.array(z.string().refine(v=>!!isIP(v))).max(32).optional(),perMinute:z.number().int().min(1).max(10000).optional(),fileOps:rule.shape.ops.optional(),capabilities:z.array(capability).max(4).optional(),rules:z.array(rule).max(1024).optional(),description:z.string().max(512).optional(),expires:z.number().int().positive().optional(),writeFolders:z.array(z.string().max(255)).max(1024).optional(),upload:z.boolean().optional()}).strict().parse(req.body);if(spec.workspaceGrid&&(!spec.tabRules||spec.style||spec.creation||spec.capabilities||spec.fileOps||spec.upload))throw new HttpError(400,'Workspace keys use section rules only');const chosen=spec.folders??(spec.folder?[spec.folder]:[]);const available=new Set(folderOptions());if(spec.rules?.some(r=>!(r.folder==='/'?spec.all:available.has(r.folder)&&(spec.all||chosen.includes(r.folder)))))throw new HttpError(400,'Invalid rule folder');if(spec.writeFolders?.some(f=>!available.has(f)||(!spec.all&&!chosen.some(c=>f===c||f.startsWith(c+'/')))))throw new HttpError(400,'Invalid write folder');if(spec.tabRules&&(spec.folder||spec.folders?.length||spec.all||spec.rules||spec.writeFolders))throw new HttpError(400,'Tab and folder scopes cannot be combined');if(spec.style!=='admin'&&!spec.tabRules&&((spec.folder&&spec.folders)||(spec.all?chosen.length>0:!chosen.length||chosen.some(f=>!available.has(f)))))throw new HttpError(400,'Choose an existing folder containing files');if(spec.creation&&(!spec.tabRules||spec.creation.roots.some(p=>!available.has(p))||((spec.creation.files||spec.creation.folders)&&!spec.creation.roots.length)))throw new HttpError(400,'Choose existing creation folders');const identities=spec.tabRules?.some(r=>r.area==='project')?store.ensureProjectIdentities():{};if(spec.tabRules?.some(r=>r.area==='project'&&(!r.project||!identities[r.project]||r.projectId)))throw new HttpError(400,'Unknown project');const tabRules=spec.tabRules?.map(r=>r.area==='project'?{...r,projectId:identities[r.project!]}:r);const creationProjectIds=Object.fromEntries((spec.creation?.roots??[]).flatMap(root=>{const parts=root.split('/');return parts[0]==='Projects'&&parts.length>1&&identities[parts[1]]?[[root,identities[parts[1]]]]:[]}));if(spec.style==='admin'&&(spec.tabRules||spec.rules||spec.creation||spec.folder||spec.folders?.length||spec.all||spec.fileOps||spec.capabilities||spec.upload||spec.writeFolders||spec.role!=='edit'))throw new HttpError(400,'Admin cannot have scoped permissions');const token='spire_'+randomBytes(32).toString('hex');saveKeys([...keys(),{...spec,tabRules,creationProjectIds,id:randomUUID(),owner:auth.owner!.id,digest:hash(token)}]);res.status(201).json({token});});
 app.put('/api/account/keys/:id/media',(req,res)=>{
  const id=z.string().uuid().parse(req.params.id),list=keys(),key=list.find(k=>k.id===id&&k.owner===auth.owner!.id);
  if(!key)throw new HttpError(404,'Key unavailable');
  const {paths}=z.object({paths:z.array(safePath).max(512)}).strict().parse(req.body);
  const existing=new Set(store.state.attachments.map(a=>a.path));
  if(paths.some(p=>!existing.has(p)))throw new HttpError(400,'Unknown attachment');
  key.media=[...new Set(paths)];saveKeys(list);return res.json({paths:key.media});
 });
 app.delete('/api/account/keys/:id',(req,res)=>{saveKeys(keys().filter(k=>k.owner!==auth.owner!.id||k.id!==req.params.id));windows.delete(req.params.id);usage.delete(req.params.id);res.json({ok:true});});
 app.post('/api/profile/username',rateLimit({windowMs:15*60*1000,limit:10,keyGenerator:()=> 'owner'}),(req,res)=>{
  const {username,current}=credentials.pick({username:true}).extend({current:password}).strict().parse(req.body);
  if(!matches(current,auth.owner!))throw new HttpError(403,'Current password is incorrect.');
  const updated={...auth,owner:{...auth.owner!,username}};atomic(store.file('auth.json'),JSON.stringify(updated));auth=updated;res.json({username});
 });
 app.get('/api/me',(_req,res)=>res.json(identity(res)));
 app.get('/api/reliquary',(_req,res)=>res.json(store.location()));
 app.post('/api/reliquary/migrate',(req,res)=>res.json(store.moveReliquary(z.object({name:z.string().trim().min(1).max(100)}).parse(req.body).name)));
 app.post('/api/profile/password',rateLimit({windowMs:15*60*1000,limit:10,keyGenerator:()=> 'owner',message:{error:'Too many attempts. Try again in 15 minutes.'}}),(req,res)=>{
  if(auth.sessions[hash(req.cookies.spire_session)]!==res.locals.session)throw new HttpError(401,'Sign in required');
  const {current,newPassword,confirm}=req.body??{};
  if(!password.safeParse(current).success||!matches(current,auth.owner!))throw new HttpError(403,'Current password is incorrect.');
  const problem=passwordError(newPassword,confirm);if(problem)throw new HttpError(400,problem);
  if(current===newPassword)throw new HttpError(400,'Choose a different password.');
  auth=rotate(store.file('auth.json'),auth,newPassword);
  res.clearCookie('spire_session',{path:'/'}).json({ok:true});
 });
 app.post('/api/logout',(req,res)=>{delete auth.sessions[hash(req.cookies.spire_session)];saveAuth();res.clearCookie('spire_session',{path:'/'});res.json({ok:true});});

 app.post('/api/workspace/fields',(req,res)=>res.json(store.updateWorkspaceFields(req.body)));
 app.post('/api/quick-actions',(req,res)=>res.status(201).json(store.saveQuickAction(req.body)));
 app.put('/api/quick-actions/order',(req,res)=>{const body=z.object({ids:z.array(z.string().uuid()),expected:z.array(z.string().uuid())}).parse(req.body);res.json(store.reorderQuickActions(body.ids,body.expected));});
 app.put('/api/quick-actions/:id',(req,res)=>{const body=quickActionInputSchema.extend({revision:z.number().int().positive()}).parse(req.body);res.json(store.saveQuickAction(body,String(req.params.id),body.revision));});
 app.delete('/api/quick-actions/:id',(req,res)=>res.json(store.deleteQuickAction(String(req.params.id),z.coerce.number().int().positive().parse(req.query.revision))));
 app.post('/api/quick-actions/:id/activate',(req,res)=>res.status(201).json(store.activateQuickAction(String(req.params.id),z.object({op:z.string().uuid()}).parse(req.body).op,res.locals.device.id)));
 app.put('/api/templates/:id',(req,res)=>{const body=templateInputSchema.extend({expectedContent:z.string().max(1_000_000)}).parse(req.body);res.json(store.updateTemplate(req.params.id,body,body.expectedContent));});
 app.post('/api/templates',(req,res)=>{const body=templateInputSchema.parse(req.body);res.status(201).json(store.saveTemplate(body));});
 app.post('/api/sources',(req,res)=>res.status(201).json(store.saveSource(sourceInputSchema.parse(req.body))));
 app.put('/api/sources/:id',(req,res)=>{const body=sourceInputSchema.extend({expectedRevision:z.number().int().positive()}).parse(req.body);const {expectedRevision,...input}=body;res.json(store.saveSource(input,String(req.params.id),expectedRevision));});
 app.delete('/api/sources/:id',(req,res)=>res.json(store.deleteSource(String(req.params.id),z.coerce.number().int().positive().parse(req.query.revision))));
 app.get('/api/workspace/directory',(_req,res)=>res.json(workspaceDirectory(store.state)));
 app.get('/api/workspace/files/:id/content',(req,res)=>{const note=store.state.notes[String(req.params.id)];if(!note||note.deleted)throw new HttpError(404,'File unavailable');const directory=workspaceDirectory(store.state).files.find(file=>file.id===note.id)!;res.json({id:note.id,path:note.path,rev:note.rev,deleted:note.deleted,time:note.time,content:note.content,createdTime:directory.createdTime,editTimes:directory.editTimes,...(note.navigation?{navigation:note.navigation}:{}),...(note.templateIds?{templateIds:note.templateIds}:{})});});
 app.get('/api/workspace/files/:id/history',(req,res)=>{const note=store.state.notes[String(req.params.id)];if(!note)throw new HttpError(404,'File unavailable');res.json(note.history);});
 app.get('/api/snapshot',(_req,res)=>res.json(workspaceSnapshot(store)));
 app.put('/api/visual-groups',(req,res)=>{const body=z.object({directory:z.string().max(240),groups:visualGroupsSchema}).parse(req.body);res.json(store.saveVisualGroups(body.directory,body.groups));});
 app.get('/api/project-tasks',(_req,res)=>{store.migrateProjectFiles();res.json(store.projectTaskBoards());});
 app.get('/api/project-overview/:project/background',(req,res)=>{
  const {background}=store.getProjectOverview(String(req.params.project));
  const image=/^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(background);
  if(!image){res.status(204).end();return;}
  res.type(image[1]).send(Buffer.from(image[2],'base64'));
 });
 app.get('/api/project-overview/:project',(req,res)=>res.json(store.getProjectOverview(String(req.params.project))));
 app.put('/api/project-overview/:project',(req,res)=>res.json(store.saveProjectOverview(String(req.params.project),req.body)));
 app.delete('/api/project-overview/:project',(req,res)=>{const revision=z.number().int().nonnegative().parse(req.body?.revision);res.json(store.trashProjectOverview(String(req.params.project),revision));});
 app.post('/api/project-task-file/:project',(req,res)=>{const body=z.object({taskId:z.string().uuid(),revision:z.number().int().nonnegative(),path:safePath}).parse(req.body);res.json(store.createTaskFile(String(req.params.project),body.taskId,body.revision,body.path));});
 app.put('/api/project-tasks/:project',(req,res)=>{const project=z.string().min(1).max(100).refine(n=>!/[\\/]/.test(n)&&n!=='.'&&n!=='..').parse(req.params.project);res.json(store.saveProjectTasks(project,taskBoardSchema.parse(req.body)));});
 app.get('/api/projects',(_req,res)=>{const prefix='Projects/';const names=new Set<string>();for(const folder of store.state.folders??[])if(folder.startsWith(prefix)){const name=folder.slice(prefix.length).split('/')[0];if(name)names.add(name);}for(const note of Object.values(store.state.notes))if(!note.deleted&&note.path.startsWith(prefix)){const name=note.path.slice(prefix.length).split('/')[0];if(name)names.add(name);}res.json([...names].sort((a,b)=>a.localeCompare(b)).map(name=>({name,path:prefix+name})));});
 app.post('/api/projects',(req,res)=>{const name=z.string().trim().min(1).max(100).refine(value=>!/[\\/]/.test(value)&&value!=='.'&&value!=='..','Use a project name without slashes').parse(req.body?.name);const projectPath='Projects/'+name;if((store.state.folders??[]).some(folder=>folder.toLowerCase()===projectPath.toLowerCase())||Object.values(store.state.notes).some(note=>!note.deleted&&note.path.toLowerCase().startsWith(projectPath.toLowerCase()+'/')))throw new HttpError(409,'A project with this name already exists');store.createFolder(projectPath);res.status(201).json({name,path:projectPath});});
 app.put('/api/styles',(req,res)=>{const body=z.object({path:safePath.refine(p=>p.toLowerCase().endsWith('.css'),'Stylesheets must end in .css'),content:z.string().max(100_000)}).parse(req.body);res.json(store.putStyle(body.path,body.content));});
 app.post('/api/folders',(req,res)=>res.status(201).json(store.createFolder(z.object({path:safePath}).parse(req.body).path)));
 app.post('/api/folders/move',(req,res)=>{const body=z.object({path:safePath,destination:safePath}).parse(req.body);res.json(store.moveFolder(body.path,body.destination,res.locals.device.id));});
 app.delete('/api/folders',(req,res)=>{const body=z.discriminatedUnion('mode',[z.object({path:safePath,mode:z.literal('empty')}),z.object({path:safePath,mode:z.literal('trash')}),z.object({path:safePath,mode:z.literal('reassign'),destination:safePath})]).parse(req.body);res.json(store.deleteFolder(body.path,body.mode==='empty'?{mode:'empty'}:body.mode==='trash'?{mode:'trash'}:{mode:'reassign',destination:body.destination},res.locals.device.id));});
 app.post('/api/folders/rename',(req,res)=>{const body=z.object({path:safePath,name:safePath}).parse(req.body);res.json(store.moveFolder(body.path,body.path.split('/').slice(0,-1).join('/'),res.locals.device.id,body.name));});
 // Owner workspace notification only: no document contents or paths on this channel.
 app.get('/api/live/sequence',(req,res)=>{
  const after=z.coerce.number().int().nonnegative().parse(req.query.after);
  res.set('Cache-Control','no-store');
  const key=hash(req.cookies.spire_session),deadline=Date.now()+15000;
  const check=()=>{
   const current=auth.sessions[key];
   if(!current||current.expires<Date.now()){res.status(401).end();return true;}
   if(store.state.seq!==after||Date.now()>=deadline){res.json({seq:store.state.seq});return true;}
   return false;
  };
  if(check())return;
  const timer=setInterval(()=>{if(check())clearInterval(timer);},250);
  res.once('close',()=>clearInterval(timer));
 });
 app.post('/api/live/files/:id/presence',(req,res)=>{const id=String(req.params.id),n=store.state.notes[id];if(!n||n.deleted)throw new HttpError(404,'File unavailable');res.json(presence(id,'owner',auth.owner!.username,req.body));});
 app.get('/api/live/files/:id/grants',(req,res)=>res.json(grants().filter(g=>g.file===req.params.id).map(({digest,...g})=>g)));
 app.post('/api/live/files/:id/grants',(req,res)=>{const file=z.string().uuid().parse(req.params.id);if(!store.state.notes[file]||store.state.notes[file].deleted)throw new HttpError(404,'File unavailable');const {name,role}=z.object({name:z.string().trim().min(1).max(64),role:z.enum(['view','edit'])}).parse(req.body);const token=randomBytes(32).toString('hex');saveGrants([...grants(),{id:randomUUID(),file,name,role,digest:hash(token),expires:Date.now()+30*86400000}]);res.status(201).json({token});});
 app.delete('/api/live/files/:id/grants/:grant',(req,res)=>{saveGrants(grants().filter(g=>g.file!==req.params.id||g.id!==req.params.grant));res.json({ok:true});});
 app.get('/api/live/files/:id',(req,res)=>res.set('Cache-Control','no-store').json(liveRoom(store,String(req.params.id))));
 app.post('/api/live/files/:id',(req,res)=>res.json(liveRoom(store,String(req.params.id),req.body)));
 app.get('/api/events',(req,res)=>{const after=z.coerce.number().int().nonnegative().parse(req.query.after??0);res.json(store.state.events.filter(e=>e.seq>after));});
 app.get('/api/search',(req,res)=>{const q=z.string().max(300).parse(req.query.q??'').toLowerCase();res.json(Object.values(store.state.notes).filter(n=>!n.deleted&&q.trim().split(/\s+/).every(term=>(n.path+'\n'+n.content).toLowerCase().includes(term))).map(n=>({id:n.id,path:n.path})));});

 app.post('/api/mutate',(req,res)=>res.json(store.mutate(req.body,res.locals.device.id)));
 app.post('/api/restore/:id',(req,res)=>{const b=z.object({base:z.number().int(),rev:z.number().int(),op:z.string().uuid()}).parse(req.body);const n=store.state.notes[String(req.params.id)];if(!n)throw new HttpError(404,'Note not found');const revision=[...n.history,n].find(h=>h.rev===b.rev);if(!revision)throw new HttpError(404,'Revision not found');res.json(store.mutate({...revision,id:n.id,base:b.base,op:b.op,deleted:false},res.locals.device.id));});
 app.delete('/api/trash/:id',(req,res)=>{const base=z.coerce.number().int().nonnegative().parse(req.query.base);res.json(store.purge(String(req.params.id),base,res.locals.device.id));});
 app.post('/api/trash-files/:id/restore',(req,res)=>res.json(store.restoreTrashedFile(String(req.params.id))));
 app.delete('/api/trash-files/:id',(req,res)=>res.json(store.purgeTrashedFile(String(req.params.id))));
 app.post('/api/conflicts/:id/resolve',(req,res)=>{const body=z.discriminatedUnion('action',[
  z.object({action:z.literal('keep-server'),expectedServerRevision:z.number().int().nonnegative()}),
  z.object({action:z.literal('keep-device'),expectedServerRevision:z.number().int().nonnegative()}),
  z.object({action:z.literal('keep-both'),expectedServerRevision:z.number().int().nonnegative(),path:safePath.refine(p=>p.endsWith('.md'),'Files must end in .md')}),
  z.object({action:z.literal('merge'),expectedServerRevision:z.number().int().nonnegative(),content:z.string().max(1_000_000)})
 ]).parse(req.body);res.json(store.resolveConflict(String(req.params.id),body,res.locals.device.id));});

 app.post('/api/attachments',express.raw({type:'application/octet-stream',limit:'10mb'}),(req,res)=>{const p=safePath.parse(req.query.path);if(!Buffer.isBuffer(req.body))throw new HttpError(400,'Expected binary upload');store.attachment(p,req.body);res.json({path:p});});
 function sendAttachment(req:Request,res:Response,p:string){const a=store.state.attachments.find(a=>a.path===p);if(!a)throw new HttpError(404,'Attachment not found');const ext=path.extname(p).toLowerCase();const types:Record<string,string>={'.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.gif':'image/gif','.mp3':'audio/mpeg','.mp4':'video/mp4','.webm':'video/webm','.ogv':'video/ogg','.pdf':'application/pdf'};res.set('Content-Security-Policy',"sandbox; default-src 'none'");res.type(types[ext]??'application/octet-stream');res.set('Content-Disposition',`${types[ext]?'inline':'attachment'}; filename*=UTF-8''${encodeURIComponent(path.basename(p))}`);const bytes=Buffer.from(a.data,'base64');res.set('Accept-Ranges','bytes');if(req.headers.range){const range=byteRange(req.headers.range,bytes.length);if(!range){res.status(416).set('Content-Range',`bytes */${bytes.length}`).end();return;}res.status(206).set('Content-Range',`bytes ${range.start}-${range.end}/${bytes.length}`).send(bytes.subarray(range.start,range.end+1));return;}res.send(bytes);}
 app.get('/api/attachment',(req,res)=>sendAttachment(req,res,safePath.parse(req.query.path)));
 app.post('/api/import',express.raw({type:'application/zip',limit:'25mb'}),(req,res)=>{if(!Buffer.isBuffer(req.body))throw new HttpError(400,'Expected ZIP');res.json(store.importFiles(unpack(req.body),res.locals.device.id));});
 app.get('/api/export',(_req,res)=>res.type('application/zip').attachment('spire-vault.zip').send(Buffer.from(exportVault(store))));
 app.use('/api',(_req,res)=>res.status(404).json({error:'Not found'}));
 app.use(express.static(path.resolve(options.staticDirectory??'dist'),{setHeaders:(res,p)=>{if(p.endsWith('sw.js')||p.endsWith('index.html'))res.setHeader('Cache-Control','no-cache');}}));
 app.get('/',(_req,res)=>res.sendFile(path.resolve(options.staticDirectory??'dist','index.html')));
 app.use((e:unknown,_req:Request,res:Response,_next:NextFunction)=>{if(e instanceof z.ZodError)return res.status(400).json({error:e.issues.map(i=>i.message).join('; ')});if(e instanceof HttpError)return res.status(e.status).json({error:e.message,details:e.details});const status=(e as {status?:number}).status;if(status===413)return res.status(413).json({error:'Payload too large'});if(status===400)return res.status(400).json({error:'Invalid request body'});console.error('Request failed:',e instanceof Error?e.name:'unknown');res.status(500).json({error:'Storage or archive error; no success acknowledged'});});
 return{app,store};
}
