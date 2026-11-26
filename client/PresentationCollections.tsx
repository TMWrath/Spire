import {ItemName} from './TreeItemParts';
import React,{useMemo,useState} from 'react';
import {ArrowLeft,FileText,List as ListIcon,Mic,Pencil,Trash2} from 'lucide-react';
import type {Note} from '../shared/model';
import {audioNoteData} from '../shared/audio-notes';
import {filePresentation,setFilePresentation} from '../shared/file-presentations';
import {StandaloneAudioTrack} from './StandaloneAudioTrack';
import {attachmentUrl} from './attachment-urls';
import './presentation-collections.css';
import {listTagLine,decodeListTags,normalizeListTags} from './list-tags';
import {TagFilter} from './ListTagEditor';

type Scope={kind:'files'}|{kind:'project';project:string};
const label=(scope:Scope)=>scope.kind==='files'?'Files':scope.project;
const backLabel=(scope:Scope)=>scope.kind==='files'?'files':scope.project;

export function ListsCollection({focusCreate=false,scope,notes,folders,onBack,onOpen,onCreate,onRename}:{focusCreate?:boolean;scope:Scope;notes:Note[];folders:string[];onRename:(note:Note)=>void;onBack:()=>void;onOpen:(note:Note)=>void;onCreate:(path:string,content:string)=>Promise<void>}){
 const lists=useMemo(()=>notes.filter(note=>!note.deleted&&filePresentation(note.content)==='list'),[notes]);
 const [filter,setFilter]=useState('');
 const labels=(note:Note)=>decodeListTags(listTagLine.exec(note.content)?.[1]);
 const available=normalizeListTags(lists.flatMap(labels));
 const active=available.some(tag=>tag.toLowerCase()===filter)?filter:'';
 const shown=lists.filter(note=>!active||labels(note).some(tag=>tag.toLowerCase()===active));
 const allowedFolders=folders.filter(folder=>scope.kind==='files'?!folder.startsWith('Projects/'):folder===`Projects/${scope.project}`||folder.startsWith(`Projects/${scope.project}/`));
 const defaultFolder=scope.kind==='files'?(allowedFolders[0]??'Lists'):`Projects/${scope.project}`;
 const[name,setName]=useState(''),[folder,setFolder]=useState(defaultFolder),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const create=async(event:React.FormEvent)=>{event.preventDefault();const title=name.trim();if(!title)return;setBusy(true);setError('');try{await onCreate(`${folder}/${title}.md`,setFilePresentation(`# ${title}\n\n- [ ] First item\n`,'list'));setName('');}catch(e){setError(e instanceof Error?e.message:String(e));}finally{setBusy(false);}};
 return <section className="workspace-collection presentation-collection" role="region" aria-label={`Lists in ${label(scope)}`}>{scope.kind!=='files'&&<header className="collection-header"><button type="button" aria-label={`Back to ${backLabel(scope)}`} onClick={onBack}><ArrowLeft/></button><h2>{label(scope)} Lists</h2></header>}
  <form className="presentation-create" onSubmit={create}><label>List name<input autoFocus={focusCreate} aria-label="List name" required value={name} onChange={e=>setName(e.target.value)} placeholder="Shopping list"/></label><label>Destination<select aria-label="List destination" value={folder} onChange={e=>setFolder(e.target.value)}>{[...new Set([defaultFolder,...allowedFolders])].map(value=><option key={value}>{value}</option>)}</select></label><button className="primary" disabled={busy||!name.trim()}><ListIcon/>Create List</button></form>
  {error&&<p role="alert">{error}</p>}<TagFilter label="Filter lists by tag" tags={available} value={active} onChange={setFilter}/><div className="presentation-file-list presentation-list-cards">{shown.map(note=><article key={note.id}><div role="button" tabIndex={0} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();onOpen(note);}}} className="presentation-list-open sidebar-name-row" aria-labelledby={`list-name-${note.id}`} aria-describedby={`list-path-${note.id}`} onClick={()=>onOpen(note)}><ListIcon aria-hidden="true"/><span><strong id={`list-name-${note.id}`}><ItemName direct path={note.path} onRename={()=>onRename(note)}>{note.path.split('/').at(-1)?.replace(/\.md$/i,'')}</ItemName></strong><small id={`list-path-${note.id}`}>{note.path}</small>{labels(note).map(tag=><small key={tag}>{tag}</small>)}</span></div></article>)}</div>{!lists.length&&<p className="muted">No designated Lists in this {scope.kind==='files'?'Files scope':'project'} yet.</p>}
 </section>;
}

export function AudioNotesCollection({scope,notes,onBack,onOpen,onCreate,onRename,onDelete,onRenameTitle}:{scope:Scope;notes:Note[];onBack:()=>void;onOpen:(note:Note)=>void;onCreate:()=>void;onRename:(note:Note)=>void;onRenameTitle:(note:Note)=>void;onDelete:(note:Note)=>Promise<void>}){
 const audio=useMemo(()=>notes.filter(note=>!note.deleted&&audioNoteData(note.content)),[notes]);
 return <section className="workspace-collection presentation-collection" role="region" aria-label={`Audio Notes in ${label(scope)}`}>{scope.kind!=='files'&&<header className="collection-header"><button type="button" aria-label={`Back to ${backLabel(scope)}`} onClick={onBack}><ArrowLeft/></button><h2>{label(scope)} Audio Notes</h2></header>}
  <div className="audio-note-create"><button type="button" className="primary" onClick={onCreate}><Mic/>New Audio Note</button></div>
  <div className="audio-note-player-list">{audio.map(note=>{const data=audioNoteData(note.content)!;return <article key={note.id}><StandaloneAudioTrack titleControl={<ItemName direct path={note.path} onRename={()=>onRenameTitle(note)}>{note.path.split('/').at(-1)?.replace(/\.md$/i,'')}</ItemName>} name={note.path.split('/').at(-1)?.replace(/\.md$/i,'')||'Audio Note'} url={attachmentUrl(data.audioPath)} menuActions={[{label:'Open note',run:()=>onOpen(note)},{label:'Edit',run:()=>onRename(note)},{label:'Delete',run:()=>void onDelete(note)}]}/></article>;})}</div>{!audio.length&&<p className="muted">No Audio Notes in this {scope.kind==='files'?'Files scope':'project'} yet.</p>}
 </section>;
}
