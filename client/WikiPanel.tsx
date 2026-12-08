import {ListChoice,WikiLinkedList} from './WikiLinkedList';
import {useBlockDrag} from './useBlockDrag';
import {useAI} from './AiSettings';
import {FileBreadcrumb,FileHeading} from './FileBreadcrumb';
import {EditableItemLabel} from './TreeItemParts';
import {ButtonCarousel} from './ButtonCarousel';
import React,{useEffect,useState} from 'react';
import {ListView} from './ListView';
import {createPortal} from 'react-dom';
import {ImageCredit,imageParts,splitColumns,initialWidget,packWidget,wikiTypes,wikiWidget,WikiAttributes,WikiInfobox,WikiSectionEditor,type WikiType} from './WikiSectionEditor';
import {BookOpen,FilePlus,ChevronRight,List,Pencil,GripVertical,Trash2} from 'lucide-react';
import {metadata,setProperty,type Note} from '../shared/model';

import {CollectionFileRow} from './TreeItemParts';

export const isWikiPage=(path:string)=>/^(?:Projects\/[^/]+\/)?Wiki\/.+\.md$/.test(path);

export function WikiPanel({collectionRows,project,notes,onOpen,onBack,onRename,onDelete}:{collectionRows:(directory:string,itemsLabel:string,notes:Note[],row:(note:Note)=>React.ReactNode)=>React.ReactNode;project?:string;notes:Note[];onOpen:(note:Note)=>void;onBack?:()=>void;onRename:(note:Note)=>void;onDelete:(note:Note)=>void}){
 const prefix=project?`Projects/${project}/Wiki/`:'Wiki/';
 const pages=notes.filter(n=>!n.deleted&&n.path.startsWith(prefix)&&n.path.endsWith('.md'));
 const title=(n:Note)=>n.path.slice(prefix.length,-3);
 const visible=pages.sort((a,b)=>Number(title(b)==='Home')-Number(title(a)==='Home')||title(a).localeCompare(title(b)));
 return <section id={project?undefined:'sidebar-wiki'} role={project?'region':'tabpanel'} aria-label={project?`${project} Wiki`:'Wiki'} className="sidebar-library journal-list">
 {onBack&&<button type="button" onClick={onBack}>Back to {project}</button>}
 
 <nav className="collection-file-tree" aria-label="Wiki pages">{collectionRows(prefix.slice(0,-1),"wiki pages",visible,n=><CollectionFileRow key={n.id} path={n.path} name={title(n)} icon={<BookOpen/>} onDelete={()=>onDelete(n)} onRename={()=>onRename(n)} onOpen={()=>onOpen(n)}/>)}</nav>
 {!visible.length&&<p className="muted">No wiki pages yet.</p>}
 </section>;
}

import {wikiSections} from '../shared/wiki-sections';
import type {Section} from '../shared/wiki-sections';
const child=(s:Section)=>/^ {0,3}###\s/.test(s.heading);
const parent=(s:Section)=>/^ {0,3}##\s/.test(s.heading);
const label=(s:Section)=>s.heading.trim().replace(/^#{1,3}\s+/,'').replace(/\s+#+$/,'')||'Overview';
const foldMarker=/^<!-- spire-wiki-fold:(on|off) -->\r?\n/;
const sectionBody=(s:Section)=>s.body.replace(foldMarker,'');
const collapsible=(s:Section)=>{const mode=foldMarker.exec(s.body)?.[1];return mode?mode==='on':/^(history|notable content|related pages)$/i.test(label(s));};
export function WikiPage({loadLists,loadNote,csrf,shareAction,note,notes,title,source,onTab,onChange,onSave,dirty,cover,editorCover,onIndex,render,attachments,upload,indexTarget,onSectionJump}:{loadLists:()=>Promise<Note[]>;loadNote:(n:Note)=>Promise<Note>;csrf:string;shareAction?:React.ReactNode;indexTarget:HTMLElement|null;onSectionJump:()=>void;attachments:string[];upload:(file:File)=>Promise<string>;note:Note;notes:Note[];title:string;source:boolean;onTab:(source:boolean)=>void;onChange:(content:string)=>void;onSave:()=>Promise<void>;dirty:boolean;cover:React.ReactNode;editorCover:React.ReactNode;onIndex:()=>void;render:(content:string)=>React.ReactNode}){
 const {body,tags}=metadata(note.content),prefix=note.content.slice(0,note.content.length-body.length);
 const pictureMatch=/^<!-- spire-wiki-picture -->\n([\s\S]*?)\n<!-- \/spire-wiki-picture -->\n*/.exec(body);
 const picture=pictureMatch?.[1]??'';
 const sections=wikiSections(pictureMatch?body.slice(pictureMatch[0].length):body);
 if(sections[0]?.heading&&label(sections[0]).toLowerCase()!=='overview')sections.unshift({heading:'',body:''});
 const fixedGlance=sections.findIndex(s=>parent(s)&&label(s).toLowerCase()==='at a glance'&&['infobox','attributes'].includes(wikiWidget(sectionBody(s)).type));
 if(fixedGlance<0)sections.splice(1,0,{heading:'## At a glance\n',body:packWidget('infobox',initialWidget('infobox'))});
 else if(fixedGlance!==1){let end=fixedGlance+1;while(end<sections.length&&child(sections[end]))end++;sections.splice(1,0,...sections.splice(fixedGlance,end-fixedGlance));}
 const pictureBlock=(value:string)=>value.trim()?`<!-- spire-wiki-picture -->\n${value}\n<!-- /spire-wiki-picture -->\n\n`:'';
 const [active,setActive]=useState(0),[adding,setAdding]=useState<number|null>(null),[uploads,setUploads]=useState(0);

 const [indexOpen,setIndexOpen]=useState<Record<number,boolean>>({});
 const [savePhase,setSavePhase]=useState('');
 const [ai]=useAI();
 const [overviewDraft,setOverviewDraft]=useState(''),[overviewSnapshot,setOverviewSnapshot]=useState(''),[overviewBusy,setOverviewBusy]=useState(false),[overviewError,setOverviewError]=useState('');
 const generateOverview=async()=>{setOverviewError('');setOverviewDraft('');const snapshot=note.content;if(!body.trim()){setOverviewError('Add some page content first.');return;}if(body.length>16000){setOverviewError('This page is too long to summarize right now (16,000 characters maximum).');return;}setOverviewBusy(true);try{const r=await fetch('/api/wiki-overview',{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':csrf},body:JSON.stringify({title,text:body})});if(!r.ok)throw Error(r.status===429?'The AI is busy. Try again shortly.':'Could not generate an overview. Check that server AI is ready and try again.');const result=await r.json();if(typeof result.overview!=='string'||!result.overview.trim())throw Error('The AI returned an empty overview. Try again.');setOverviewSnapshot(snapshot);setOverviewDraft(result.overview);}catch(e){setOverviewError(e instanceof Error?e.message:'Could not generate an overview.');}finally{setOverviewBusy(false);}};
 const ids=React.useRef<number[]>([]), serial=React.useRef(0);
 while(ids.current.length<sections.length)ids.current.push(++serial.current);
 const [expanded,setExpanded]=useState<Set<number>>(new Set());
 const write=(blocks:Section[])=>onChange(prefix+pictureBlock(picture)+blocks.map(({heading,body},i)=>heading+body+(i<blocks.length-1&&(heading+body)&&!(heading+body).endsWith('\n')?'\n':'')).join(''));
 const editBody=React.useRef((i:number,body:string)=>{});
 editBody.current=(i,body)=>write(sections.map((v,j)=>i===j?{...v,body:(foldMarker.exec(v.body)?.[0]??'')+body}:v));
 const endOf=(i:number)=>{let end=i+1;while(end<sections.length&&child(sections[end]))end++;return end;};
 const blockEnd=(i:number)=>parent(sections[i])?endOf(i):i+1;
 const peers=(i:number)=>{const sub=child(sections[i]);const inside=(j:number)=>child(sections[j])||(!sub&&parent(sections[j]));let a=i,b=i+1;while(a>0&&inside(a-1))a--;while(b<sections.length&&inside(b))b++;return sections.map((_,j)=>j).filter(j=>j>=a&&j<b&&child(sections[j])===sub);};
 const reorder=(from:number,slot:number)=>{if(uploads>0||from<2||slot<2)return;const end=blockEnd(from),length=end-from;if(slot>=from&&slot<=end)return;const at=slot<from?slot:slot-length,next=sections.slice();next.splice(at,0,...next.splice(from,length));const keys=ids.current.splice(from,length);ids.current.splice(at,0,...keys);setAdding(null);write(next);};
 const start=useBlockDrag(peers,blockEnd,reorder);
 const move=(i:number,direction:number)=>{const group=peers(i).filter(j=>j>=2),j=group[group.indexOf(i)+direction];if(i>=2&&j!==undefined)reorder(i,direction<0?j:blockEnd(j));};
 const [listSlot,setListSlot]=useState<number|null>(null);
 const insertWidget=(i:number,type:WikiType,value=initialWidget(type))=>{const blocks=sections.slice();blocks.splice(i<0?blocks.length:endOf(i),0,{heading:i<0?'## New section\n':'### New subsection\n',body:packWidget(type,value)});ids.current.splice(i<0?sections.length:endOf(i),0,++serial.current);write(blocks);setAdding(null);setListSlot(null);};
 const choose=(i:number)=>listSlot===i?<ListChoice load={loadLists} cancel={()=>{setListSlot(null);setAdding(null);}} local={()=>insertWidget(i,'list')} existing={n=>insertWidget(i,'list-reference',`[Open original list](${'../'.repeat(note.path.split('/').length-1)}${n.path.split('/').map(p=>encodeURIComponent(p).replaceAll(')','%29')).join('/')})\n\n`)}/>:<><label>Section type <select autoFocus value="" onChange={event=>{const type=event.target.value as WikiType;if(type==='list')setListSlot(i);else if(type)insertWidget(i,type);}}><option value="">Choose a section type</option>{Object.entries(wikiTypes).filter(([type])=>type!=='attributes'&&type!=='list-reference').map(([type,name])=><option key={type} value={type}>{name}</option>)}</select></label><button type="button" onClick={()=>setAdding(null)}>Cancel</button></>;
 const hiddenChildren=new Set<number>();
 let owner=-1;
 sections.forEach((s,i)=>{if(!child(s))owner=parent(s)?i:-1;else if(owner>=0&&!expanded.has(ids.current[owner]))hiddenChildren.add(i);});
 const indexGroups:{top:number;children:number[]}[]=[];
 sections.forEach((s,i)=>{if(child(s)&&indexGroups.length)indexGroups.at(-1)!.children.push(i);else indexGroups.push({top:i,children:[]});});
 const indexLink=(i:number)=><a href={`#wiki-part-${i}`} aria-current={active===i?'location':undefined} onClick={e=>{e.preventDefault();jump(i);}}>{label(sections[i])}</a>;
 const jump=(i:number)=>{const el=document.getElementById(`wiki-part-${i}`);if(el instanceof HTMLDetailsElement)el.open=true;let ancestor=el?.parentElement;while(ancestor){if(ancestor instanceof HTMLDetailsElement)ancestor.open=true;ancestor=ancestor.parentElement;}el?.scrollIntoView({block:'nearest'});setActive(i);onSectionJump();};
 const [wide,setWide]=useState(()=>window.matchMedia('(min-width:900px)').matches);
 useEffect(()=>{const query=window.matchMedia('(min-width:900px)');const sync=()=>setWide(query.matches);sync();query.addEventListener('change',sync);return ()=>query.removeEventListener('change',sync);},[]);
 const glanceIndex=sections.findIndex(s=>parent(s)&&label(s).toLowerCase()==='at a glance'&&['infobox','attributes'].includes(wikiWidget(sectionBody(s)).type));
 const pinGlance=wide&&!!picture.trim()&&glanceIndex>=0;
 const portrait=<aside className="wiki-main-picture" aria-label="Page picture">{render(imageParts(picture).image)}{imageParts(picture).caption&&<ImageCredit text={imageParts(picture).caption}/>}</aside>;
 const renderSection=(s:Section,i:number,flow=false)=>{if(i===glanceIndex)return <section key={i} id={`wiki-part-${i}`} className="wiki-section wiki-pinned-info" aria-label="Page facts">{wikiWidget(sectionBody(s)).type==='infobox'?<WikiInfobox value={wikiWidget(sectionBody(s)).value}/>:<WikiAttributes value={wikiWidget(sectionBody(s)).value} render={render}/>}</section>;const name=label(s),fold=collapsible(s)&&!(!wide&&parent(s)),widget=wikiWidget(sectionBody(s));const figure=(src:string)=>{const {image,caption}=imageParts(src);return <figure className="wiki-image-figure">{image&&render(image)}{caption&&<ImageCredit text={caption}/>}</figure>};const [copy,media]=splitColumns(widget.value);const headingBeside=flow&&!fold&&(widget.type==='image-text'||widget.type==='text-image')&&!!media.trim();const words=<div className="wiki-column-text">{copy}</div>;const custom=widget.type==='text-image'||widget.type==='image-text'?<div className={`wiki-column-pair${headingBeside?` wiki-flow-${widget.type}`:''}`}>{widget.type==='text-image'&&!headingBeside?<>{words}{figure(media)}</>:<>{figure(media)}{headingBeside&&render(s.heading)}{words}</>}</div>:widget.type==='image'?figure(widget.value):widget.type==='gallery'?<div className="wiki-gallery">{widget.value.trim().split(/\r?\n\s*\n/).filter(Boolean).map((photo,j)=><div key={j}>{figure(photo)}</div>)}</div>:widget.type==='attributes'?<WikiAttributes value={widget.value} render={render}/>:widget.type==='infobox'?<WikiInfobox value={widget.value}/>:widget.type==='list-reference'?<WikiLinkedList body={widget.value} note={note} notes={notes} load={loadNote} render={render}/>:widget.type==='list'?<ListView embeddedTitle={name} note={{...note,id:`${note.id}-section-${i}`,content:widget.value}} readOnly uploadImage={upload} onSave={async()=>{throw new Error('Edit the list in Wiki Source.');}}/>:null;return fold?<details key={i} id={`wiki-part-${i}`} className={child(s)?'wiki-subsection':undefined}><summary>{name}</summary>{custom??render(widget.value)}</details>:<section key={i} id={`wiki-part-${i}`} className={child(s)?'wiki-section wiki-subsection':'wiki-section'}>{custom?<>{!headingBeside&&render(s.heading)}{custom}</>:render(s.heading+widget.value)}</section>;};
 const renderRange=(start:number,end:number)=>{
  const blocks:React.ReactNode[]=[];
  for(let i=start;i<end;){
   const stop=parent(sections[i])?Math.min(endOf(i),end):i+1;
   const group=sections.slice(i,stop).map((s,j)=>renderSection(s,i+j,stop>i+1));
   const flow=stop>i+1?<div className="wiki-section-flow">{group}</div>:group[0];
   blocks.push(!wide&&parent(sections[i])&&i!==glanceIndex?<details key={`mobile-${i}`} className="wiki-mobile-section"><summary>{label(sections[i])}</summary>{flow}</details>:<React.Fragment key={`block-${i}`}>{flow}</React.Fragment>);
   i=stop;
  }
  return blocks;
 };
 return <>{source?editorCover:cover}<FileBreadcrumb action={shareAction} index="Wiki" title={title} onIndex={onIndex}/>
  <section className="wiki-page" aria-label="Wiki page">
  {indexTarget&&!source&&createPortal(<section className="wiki-context-index"><h2><List size={17}/> Page Index</h2><ul>{indexGroups.map(({top,children})=><li key={top}><div>{indexLink(top)}{!!children.length&&<button type="button" aria-label={`Subsections of ${label(sections[top])}`} aria-expanded={!!indexOpen[top]} onClick={()=>setIndexOpen(open=>({...open,[top]:!open[top]}))}><ChevronRight aria-hidden="true" size={16}/></button>}</div>{!!children.length&&<ul hidden={!indexOpen[top]}>{children.map(i=><li key={i}>{indexLink(i)}</li>)}</ul>}</li>)}</ul></section>,indexTarget)}
  <FileHeading className="wiki-header" title={<><BookOpen aria-hidden="true"/>{title}</>}><div className="presented-list-tabs" role="tablist" aria-label="Wiki page view">{[false,true].map(tab=><button key={String(tab)} id={tab?'wiki-source-tab':'wiki-reading-tab'} role="tab" aria-selected={tab===source} aria-controls="wiki-page-panel" tabIndex={tab===source?0:-1} onClick={()=>onTab(tab)} onKeyDown={event=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;event.preventDefault();const next=event.key==='Home'?false:event.key==='End'?true:!tab;onTab(next);document.getElementById(next?'wiki-source-tab':'wiki-reading-tab')?.focus();}}>{tab?<><Pencil size={14} aria-hidden="true"/> Source</>:'Wiki'}</button>)}</div>{!source&&tags.length>0&&<div className="wiki-tags">{tags.map(t=><span key={t}>#{t}</span>)}</div>}</FileHeading>
  <div role="tabpanel" id="wiki-page-panel" aria-labelledby={source?'wiki-source-tab':'wiki-reading-tab'}>{source?<div className="wiki-widgets">

   <fieldset><legend>Tags</legend><label>Page tags <input key={note.id} defaultValue={tags.join(', ')} onBlur={e=>{const next=e.target.value.split(',').map(t=>t.trim().replace(/^#/, '')).filter(Boolean);if(next.join()!==tags.join())onChange(setProperty(note.content,'tags',next));}}/></label></fieldset>
   <div className="wiki-picture-editor"><h2>Picture</h2><WikiSectionEditor note={{...note,id:`${note.id}-picture`}} notes={notes} depth={note.path.split('/').length-1} body={packWidget('image',picture)} name="Picture" attachments={attachments} upload={upload} onBusy={busy=>setUploads(n=>n+(busy?1:-1))} onChange={value=>onChange(prefix+pictureBlock(wikiWidget(value).value)+sections.map(s=>s.heading+s.body).join(''))}/></div>
   <div className="list-item-stack">{sections.map((s,i)=><section aria-label={label(s)} hidden={hiddenChildren.has(i)} className={child(s)?'wiki-subsection wiki-editor-block list-source-card':'wiki-editor-block list-source-card'} key={ids.current[i]} data-wiki-section-index={i} data-block-row>
    <div className="list-source-card-header wiki-row-header">{i>=2&&(parent(s)||child(s))?<button type="button" style={{touchAction:'none'}} disabled={uploads>0} aria-label={`Drag section ${label(s)}`} title="Drag to reorder" onPointerDown={e=>start(e,i)} onKeyDown={e=>{if(e.key==='ArrowUp'||e.key==='ArrowDown'){e.preventDefault();move(i,e.key==='ArrowUp'?-1:1);}}}><GripVertical size={18} aria-hidden="true"/></button>:<i/>}<span>{s.heading&&i>=2?<EditableItemLabel onOpen={()=>{const id=ids.current[i];setExpanded(current=>new Set(current).add(id));}} name={label(s)} onRename={value=>write(sections.map((v,j)=>i===j?{...v,heading:`${s.heading.trimStart().match(/^#+/)?.[0]??'##'} ${value}\n`}:v))}/>:label(s)}</span>{i>=2&&<button type="button" disabled={uploads>0||(!s.heading&&!s.body)} aria-label={`Remove section: ${label(s)}`} onClick={()=>{const end=parent(s)?endOf(i):i+1;if(!window.confirm(`Remove “${label(s)}”${end>i+1?' and its subsections':''} from this page?`))return;setAdding(null);ids.current.splice(i,end-i);write(sections.filter((_,index)=>index<i||index>=end));}} title="Remove section"><Trash2 size={17} aria-hidden="true"/></button>}<button type="button" aria-expanded={expanded.has(ids.current[i])} aria-label={`${expanded.has(ids.current[i])?'Collapse':'Expand'} ${label(s)}`} onClick={()=>{const id=ids.current[i];setExpanded(current=>{const next=new Set(current);if(next.has(id))next.delete(id);else next.add(id);return next;});}}>{expanded.has(ids.current[i])?'Done':'Edit'}</button></div>
    <div hidden={!expanded.has(ids.current[i])}>{i>=2&&(parent(s)||child(s))&&<div className="wiki-reorder-controls"><button type="button" disabled={uploads>0} aria-label={`Move ${label(s)} up`} onClick={()=>move(i,-1)}>↑</button><button type="button" disabled={uploads>0} aria-label={`Move ${label(s)} down`} onClick={()=>move(i,1)}>↓</button></div>}<label className="wiki-fold-setting"><input type="checkbox" checked={collapsible(s)} onChange={e=>{const mode=e.currentTarget.checked?'on':'off';write(sections.map((v,j)=>i===j?{...v,heading:v.heading&& !v.heading.endsWith('\n')?v.heading+'\n':v.heading,body:`<!-- spire-wiki-fold:${mode} -->\n`+sectionBody(v)}:v));}}/> Collapsible in Wiki view</label>{i===0&&ai?.enabled&&ai.features.wikiOverview&&<div className="wiki-overview-ai"><button type="button" disabled={overviewBusy||ai.state!=='ready'} onClick={()=>void generateOverview()}>{overviewBusy?'Generating…':'Generate overview'}</button>{overviewBusy&&<p role="status">Reading this page and drafting an overview…</p>}{overviewError&&<p role="alert">{overviewError}</p>}{overviewDraft&&<div><label>Generated overview<textarea aria-label="Generated overview" value={overviewDraft} onChange={e=>setOverviewDraft(e.target.value)}/></label>{overviewSnapshot!==note.content&&<p role="alert">The page changed since this draft was generated. Generate it again before applying.</p>}<button type="button" disabled={!overviewDraft.trim()||overviewSnapshot!==note.content} onClick={()=>{const widget=wikiWidget(sectionBody(s));const value=overviewDraft.trim();editBody.current(i,widget.rich?`<!-- spire-wiki:rich-text -->\n\n${value}\n\n<!-- /spire-wiki:rich-text -->\n\n`:widget.typed?packWidget(widget.type,value):value);setOverviewDraft('');}}>Use overview</button><button type="button" onClick={()=>setOverviewDraft('')}>Discard</button></div>}</div>}<WikiSectionEditor note={{...note,id:`${note.id}-section-${i}`}} notes={notes} depth={note.path.split('/').length-1} body={sectionBody(s)} name={label(s)} attachments={attachments} upload={upload} onBusy={busy=>setUploads(n=>n+(busy?1:-1))} onChange={body=>editBody.current(i,body)}/><div className="wiki-section-footer">{parent(s)&&(adding===i?choose(i):<button type="button" disabled={uploads>0} onClick={()=>setAdding(i)}>Add subsection</button>)}</div></div></section>)}
   </div><div className="wiki-actions">{adding===-1?choose(-1):<button type="button" disabled={uploads>0} onClick={()=>setAdding(-1)}>Add section</button>}<button type="button" className="primary" disabled={!dirty||uploads>0||savePhase==='Saving…'} onClick={async()=>{setSavePhase('Saving…');try{await onSave();setSavePhase('Saved');}catch{setSavePhase('Save failed');}}}>{savePhase==='Saved'&&dirty?'Save page':savePhase||'Save page'}</button></div>
  </div>:<div className="wiki-grid">{picture.trim()&&(!pinGlance?portrait:<div className="wiki-portrait-column">{portrait}{renderSection(sections[glanceIndex],glanceIndex)}</div>)}<article>{pinGlance?<><div className="wiki-lead">{renderRange(0,glanceIndex)}</div><div className="wiki-full-width">{renderRange(glanceIndex+1,sections.length)}</div></>:renderRange(0,sections.length)}</article></div>}</div>
 </section></>;
}
