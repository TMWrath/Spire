import {ThemedSelect} from './ThemedSelect';
import {FileBreadcrumb,FileHeading} from './FileBreadcrumb';
import React,{useEffect,useState} from 'react';
import {marker,type ListBuilderStyle} from './ListDialog';
import {PresentedListEditor,settingsLine,markers as styleMarkers,heroTag,ratingTag,metadata as tags,metadataPieces,itemLabels} from './PresentedListEditor';
import type {Note} from '../shared/model';
import {documentLists} from './document-structures';
import {attachmentUrl} from './attachment-urls';
import './list-view.css';
import {GripVertical,Trash2} from 'lucide-react';
import {useBlockDrag} from './useBlockDrag';
import {listTagLine,decodeListTags,normalizeListTags} from './list-tags';
import {ListTagEditor,TagFilter} from './ListTagEditor';

const checkbox=/^(\s*[-*+]\s+\[)([ xX])(\]\s+)/;

export function ListView({shareAction,note,onSave,uploadImage,onIndex,embeddedTitle,readOnly=false,onDraftChange}:{shareAction?:React.ReactNode;onIndex?:()=>void;embeddedTitle?:string;readOnly?:boolean;note:Note;onSave:(content:string)=>Promise<void>;uploadImage:(file:File)=>Promise<string>;onDraftChange?:(dirty:boolean)=>void}){
 const id=React.useId();
 const [item,setItem]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [addSection,setAddSection]=useState('');
 const [itemFocused,setItemFocused]=useState(false);
 const [preview,setPreview]=useState<ListBuilderStyle|null>(null);
 const [modeTab,setModeTab]=useState<'list'|'source'>('list');
 const {content}=note, stored=settingsLine.exec(content);
 const [draftSlots,setDraftSlots]=useState<Record<string,number[]>>({});
 const dirtySections=React.useRef(new Set<number>()),draftListener=React.useRef(onDraftChange);draftListener.current=onDraftChange;
 useEffect(()=>()=>{dirtySections.current.clear();draftListener.current?.(false);},[note.id]);
 const sectionDirty=(index:number,dirty:boolean)=>{if(dirty)dirtySections.current.add(index);else dirtySections.current.delete(index);draftListener.current?.(dirtySections.current.size>0);};
 const retained=draftSlots[note.id]??[];
 const [filter,setFilter]=useState('');
 const [section,setSection]=useState<{id:string;name:string;item:string}|null>(null);
 const newSection=section?.id===note.id?section:null;
 useEffect(()=>setFilter(''),[note.id]);
 const itemTags=normalizeListTags(Array.from(content.matchAll(/ <!-- spire:list-labels ([^<>]+) -->/g)).flatMap(m=>decodeListTags(m[1])));
 const activeFilter=itemTags.some(t=>t.toLowerCase()===filter)?filter:'';
 const mode=stored?.[1]??(documentLists(content)[0]?.style==='checkboxes'||!documentLists(content).length?'checklist':'plain'), heroes=stored?.[2]==='1', ratings=stored?.[3]==='1';
 const lists=documentLists(content),last=lists.at(-1);
 const markers=stored?.[4]??(last?.style==='numbered'?'numbers':last?.style==='lettered'?'letters':'bullets');
 const displayMode=preview?(preview==='checkboxes'?'checklist':'plain'):mode,displayMarkers=preview?styleMarkers[preview]:markers;
 const title=embeddedTitle??note.path.split('/').at(-1)?.replace(/\.md$/i,'');
 const disabled=readOnly||busy||!!note.deleted;
 const [saveStatus,setSaveStatus]=useState('');
 const saveWithFeedback=async(content:string)=>{setSaveStatus('Saving…');try{await onSave(content);setSaveStatus('Saved');}catch(e){setSaveStatus(e instanceof Error?e.message:'Save failed');throw e;}};
 const save=async(next:string|(()=>Promise<string>),added=false)=>{setBusy(true);setError('');try{await saveWithFeedback(typeof next==='string'?next:await next());if(added)setItem('');}catch(e){setError(e instanceof Error?e.message:String(e));}finally{setBusy(false);}};
 const [opened,setOpened]=useState<Record<string,number[]>>({});
 // Adding a section can leave document-wide settings between two lists. Keep those lines in place when swapping section bodies.
 const reorderable=lists.length>1&&lists.every((list,i)=>/^#{2,6}[ \t]/.test(content.slice(list.start))&&(i===0||content.slice(lists[i-1].end,list.start).replace(settingsLine,'').replace(listTagLine,'').trim()===''));
 const locked=disabled||saveStatus==='Saving…'||retained.length>0;
 const latest=React.useRef({content,locked});latest.current={content,locked};
 const reorder=(from:number,slot:number)=>{
  if(!reorderable||latest.current.locked||latest.current.content!==content||slot<0||slot>lists.length||slot===from||slot===from+1)return;
  const order=lists.map((_,i)=>i);order.splice(from,1);order.splice(slot>from?slot-1:slot,0,from);
  const next=lists.map((list,i)=>content.slice(i===0?0:lists[i-1].end,list.start)+content.slice(lists[order[i]].start,lists[order[i]].end)).join('')+content.slice(lists.at(-1)!.end);
  setOpened(previous=>({...previous,[note.id]:(previous[note.id]??[]).map(i=>order.indexOf(i)).filter(i=>i>=0)}));
  void save(next);
 };
 const startDrag=useBlockDrag(()=>lists.map((_,i)=>i),i=>i+1,reorder);
 const removeSection=(index:number)=>{if(retained.length){setError('Save or cancel your section edits before removing a section.');return;}const section=lists[index];if(window.confirm(`Remove “${section.title}” and all its items?`)){setOpened(previous=>({...previous,[note.id]:(previous[note.id]??[]).filter(i=>i!==index).map(i=>i>index?i-1:i)}));void save(content.slice(0,section.start)+content.slice(section.end));}};
 return <>{onIndex&&<FileBreadcrumb action={shareAction} index="List" title={title??note.path} onIndex={onIndex}/>}
  <section className="interactive-list" aria-label={`${title} list`}>
  {!readOnly&&<FileHeading className="presented-list-header" title={embeddedTitle===undefined?title:undefined}><div className="presented-list-tabs" role="tablist" aria-label="List view">{(['list','source'] as const).map((tab,index)=><button key={tab} id={`${id}-tab-${tab}`} role="tab" type="button" aria-selected={modeTab===tab} aria-controls={`${id}-panel-${tab}`} tabIndex={modeTab===tab?0:-1} onClick={()=>setModeTab(tab)} onKeyDown={event=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;event.preventDefault();const next=event.key==='Home'?'list':event.key==='End'?'source':index===0?'source':'list';setModeTab(next);event.currentTarget.parentElement?.querySelector<HTMLButtonElement>(`[id="${id}-tab-${next}"]`)?.focus();}}>{tab==='list'?'List':'Source'}</button>)}</div></FileHeading>}
  {!readOnly&&<div role="tabpanel" id={`${id}-panel-source`} aria-labelledby={`${id}-tab-source`} hidden={modeTab!=='source'}>
   {!note.deleted?<div className="list-item-stack">{Array.from({length:Math.max(1,lists.length,...retained.map(i=>i+1))},(_,index)=>{
    const list=lists[index],name=list?.title||`Section ${index+1}`,named=!!list?.title&&/^#{2,6}[ \t]/.test(content.slice(list.start));
    const expanded=!(lists.length>1||named)||(opened[note.id]??[]).includes(index)||retained.includes(index);
    const remove=(icon:boolean)=>named&&<button data-section-remove type="button" aria-label={`Remove section ${name}`} title="Remove section" disabled={disabled||saveStatus==='Saving…'} onClick={()=>removeSection(index)}>{icon?<Trash2 size={17} aria-hidden="true"/>:'Remove section'}</button>;
    return <section className="list-section-card list-source-card" data-editor-open={expanded} key={`${note.id}:${index}`} data-block-row>
     {(lists.length>1||named)&&<div className="list-source-card-header wiki-row-header">{reorderable?<button type="button" style={{touchAction:'none'}} disabled={locked} aria-label={`Drag section ${name}`} title="Drag to reorder" onPointerDown={event=>startDrag(event,index)} onKeyDown={event=>{if(event.key==='ArrowUp'||event.key==='ArrowDown'){event.preventDefault();reorder(index,index+(event.key==='ArrowUp'?-1:2));}}}><GripVertical size={18} aria-hidden="true"/></button>:<i/>}<span>{name}</span>{expanded?<i/>:remove(true)||<i/>}<button type="button" aria-expanded={expanded} aria-label={`${expanded?'Collapse':'Expand'} ${name}`} onClick={()=>{if(expanded&&retained.includes(index)){setError('Save or cancel your section edits before closing this section.');return;}setError('');setOpened(previous=>{const slots=previous[note.id]??[];return {...previous,[note.id]:expanded?slots.filter(i=>i!==index):[...slots,index]};});}}>{expanded?'Done':'Edit'}</button></div>}
     <div hidden={!expanded}>{expanded&&<>{reorderable&&<div className="wiki-reorder-controls"><button type="button" aria-label={`Move ${name} up`} disabled={locked||index===0} onClick={()=>reorder(index,index-1)}>↑</button><button type="button" aria-label={`Move ${name} down`} disabled={locked||index===lists.length-1} onClick={()=>reorder(index,index+2)}>↓</button></div>}<PresentedListEditor sectionIndex={index} absent={index>=Math.max(1,lists.length)} onDirty={dirty=>{sectionDirty(index,dirty);setDraftSlots(previous=>{const slots=previous[note.id]??[];if(slots.includes(index)===dirty)return previous;return {...previous,[note.id]:dirty?[...slots,index]:slots.filter(i=>i!==index)};});}} note={note} saveStatus={saveStatus} inline uploadImage={uploadImage} onStylePreview={setPreview} onSave={saveWithFeedback} onDone={()=>setModeTab('list')} footerAction={remove(false)}/></>}</div>
    </section>;
   })}</div>:<p>This list is read-only.</p>}
   {!note.deleted&&(newSection?<form aria-label="New section" onSubmit={async e=>{e.preventDefault();const name=newSection.name.trim(),text=newSection.item.trim();if(!name||!text||disabled||saveStatus==='Saving…')return;const style:ListBuilderStyle=mode==='checklist'?'checkboxes':markers==='numbers'?'numbered':markers==='letters'?'lettered':markers==='dashes'?'dash':'bullets';setError('');try{await saveWithFeedback(content+(content.endsWith('\n')?'\n':'\n\n')+`## ${name}\n\n${marker(style,0,0)} ${text}\n`);setSection(null);}catch(e){setError(e instanceof Error?e.message:String(e));}}}>
    <input aria-label="Section name" placeholder="Section name" required autoFocus value={newSection.name} onChange={e=>setSection({...newSection,name:e.target.value})} disabled={saveStatus==='Saving…'}/>
    <input aria-label="First item" placeholder="First item" required value={newSection.item} onChange={e=>setSection({...newSection,item:e.target.value})} disabled={saveStatus==='Saving…'}/>
    <button className="primary" disabled={disabled||saveStatus==='Saving…'||!newSection.name.trim()||!newSection.item.trim()}>Save section</button>
    <button type="button" disabled={saveStatus==='Saving…'} onClick={()=>{setSection(null);setError('');}}>Cancel</button>
   </form>:<button className="list-section-add" type="button" disabled={disabled||saveStatus==='Saving…'} onClick={()=>{setError('');setSection({id:note.id,name:'',item:''});}}>Add section</button>)}
   {error&&modeTab==='source'&&<p role="alert">{error}</p>}
  </div>}
  <div role={readOnly?undefined:"tabpanel"} id={`${id}-panel-list`} aria-labelledby={readOnly?undefined:`${id}-tab-list`} hidden={modeTab!=='list'}>
  {!readOnly&&!note.deleted&&<form className="list-add-item" onSubmit={e=>{e.preventDefault();const value=item.trim();if(!value||disabled)return;const marker=mode==='checklist'?'- [ ]':last?.style==='numbered'?'1.':last?.style==='lettered'?'a.':last?.style==='bullets'?'*':'-';const target=lists.length>1?(lists.find((section,index)=>String(index)===addSection)??last):last;const at=target?.end??(stored?.index??content.length);const before=content.slice(0,at),after=content.slice(at);void save((target?before:before.trimEnd())+(target?'\n':'\n\n')+marker+' '+value+(after.startsWith('\n')?after:'\n'+(after?'\n'+after:'')),true);}}><div className="list-add-field"><input aria-label="New list item" placeholder="Add an item…" value={item} onChange={e=>setItem(e.target.value)} onFocus={()=>setItemFocused(true)} onBlur={()=>setItemFocused(false)} disabled={disabled}/>{lists.length>1&&<div className="list-section-picker-wrap" data-hidden={itemFocused||!!item} inert={itemFocused||!!item} aria-hidden={itemFocused||!!item}><ThemedSelect aria-label="Section for new item" value={lists.some((_,index)=>String(index)===addSection)?addSection:String(lists.length-1)} onChange={e=>setAddSection(e.target.value)} disabled={disabled}>{lists.map((section,index)=><option key={index} value={String(index)}>{section.title||`Section ${index+1}`}</option>)}</ThemedSelect></div>}</div><button className="primary" disabled={disabled||!item.trim()}>Add item</button></form>}
  {!readOnly&&modeTab==='list'&&<div role="status">{saveStatus}</div>}
  <ListTagEditor label="List tags" values={decodeListTags(listTagLine.exec(content)?.[1])} disabled readOnly onChange={()=>{}}/>
  <TagFilter label="Filter items by tag" tags={itemTags} value={activeFilter} onChange={setFilter}/>
  {error&&<p role="alert">{error}</p>}
  {lists.map((list,i)=>{const lines=content.slice(list.start,list.end).split('\n'),skip=lines.length-list.items.length;let at=list.start+lines.slice(0,skip).reduce((n,s)=>n+s.length+1,0);const Items=displayMode==='plain'&&(displayMarkers==='numbers'||displayMarkers==='letters')?'ol':'ul';return <section key={i}>{list.title&&list.title!==title&&<h2>{list.title}</h2>}<Items className={displayMode==='plain'?`list-markers-${displayMarkers}`:undefined}>{lines.slice(skip).map((raw,j)=>{
   const offset=at;at+=raw.length+1;const line=raw.replace(/\r$/,''),cr=raw.endsWith('\r')?'\r':'';
   const check=checkbox.exec(line), entry=list.items[j];
   const [meta='']=tags.exec(line)??[];
   const pieces=metadataPieces(meta);
   const hero=pieces.map(s=>heroTag.exec(s)).find(Boolean),rating=pieces.map(s=>ratingTag.exec(s)?.[1]).find(Boolean);
   const x=Math.min(100,Number(hero?.[2]??50)),y=Math.min(100,Number(hero?.[3]??50));
   const text=entry.text.replace(tags,'');
   const replace=(updated:string)=>content.slice(0,offset)+updated+cr+content.slice(offset+raw.length);
   const labels=itemLabels(pieces);
   if(activeFilter&&!labels.some(t=>t.toLowerCase()===activeFilter))return null;
   const showHero=heroes&&!!hero;
   return <li className={showHero?'spire-list-card':undefined} key={j} style={{marginInlineStart:`${Math.min(entry.depth,6)}rem`}}>
    {heroes&&hero&&<img className="list-item-hero" alt="" loading="lazy" src={attachmentUrl(hero[1])} style={{objectPosition:`${x}% ${y}%`}}/>}
    {displayMode==='checklist'?<label><input type="checkbox" checked={check?.[2].toLowerCase()==='x'} disabled={disabled||preview!==null} onChange={e=>{const mark=e.target.checked?'x':' ';const updated=check?line.slice(0,check[1].length)+mark+line.slice(check[1].length+1):line.replace(/^(\s*)(?:[-*+]|\d+[.)]|[a-z][.)])([ \t]+)/i,`$1- [${mark}]$2`);void save(replace(updated));}}/><span>{text}</span></label>:<span>{text}</span>}
    {showHero&&title?.toLowerCase()!=='anime'&&<small className="spire-card-caption">{title}</small>}<ListTagEditor label={`Tags for ${text}`} values={labels} disabled readOnly onChange={()=>{}}/>
    {ratings&&rating&&rating!=='none'&&<span className="list-item-rating">Rating: {rating} / 5</span>}
   </li>;
  })}</Items></section>;})}
  {!lists.length&&<p className="muted">No items yet.</p>}
  </div>
 </section></>;
}
