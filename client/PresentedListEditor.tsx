import React,{useEffect,useMemo,useRef,useState} from 'react';
import {attachmentUrl} from './attachment-urls';
import {ListTagEditor} from './ListTagEditor';
import {decodeListTags,encodeListTags,listTagLine,setListLabels} from './list-tags';
import type {Note} from '../shared/model';
import {ListDialog,marker,type ListBuilderStyle} from './ListDialog';
import {documentLists,replaceDocumentStructure} from './document-structures';

export const settingsLine=/^<!-- spire:list-options (plain|checklist) ([01]) ([01])(?: (bullets|numbers|letters|dashes))? -->\r?$/m;
export const markers={bullets:'bullets',numbered:'numbers',lettered:'letters',dash:'dashes',checkboxes:'bullets'} as const;
export const heroTag=/ <!-- spire:list-hero (Attachments\/[\w./-]+)(?: (\d{1,3}) (\d{1,3}))? -->$/;
export const ratingTag=/ <!-- spire:list-rating (none|[1-5](?:\.5)?|0\.5) -->$/;
export const metadata=/((?: <!-- spire:list-(?:hero|rating|labels) [^<>]+ -->)+)$/;
export function PresentedListEditor({recipeStyle,lockTitle=false,note,inline,saveStatus,onCancel,onSave,onStylePreview,onDone,uploadImage,sectionIndex=0,absent=false,onDirty,footerAction}:{recipeStyle?:'numbered'|'checkboxes';lockTitle?:boolean;footerAction?:React.ReactNode;absent?:boolean;onDirty?:(dirty:boolean)=>void;note:Note;uploadImage:(file:File)=>Promise<string>;inline?:boolean;saveStatus?:string;onCancel?:()=>void;onDone?:()=>void;onStylePreview?:(style:ListBuilderStyle|null)=>void;onSave:(content:string)=>Promise<void>;sectionIndex?:number}){
 const [source,setSource]=useState(note.content),[generation,reset]=useState(0),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const dirty=useRef(false),editVersion=useRef(0);
 const markDirty=(value:boolean)=>{if(dirty.current!==value){dirty.current=value;onDirty?.(value);}};
 const {stored,list}=useMemo(()=>({stored:settingsLine.exec(source),list:documentLists(source)[sectionIndex]}),[source,sectionIndex]);
 const [heroes,setHeroes]=useState(stored?.[2]==='1'),[ratings,setRatings]=useState(stored?.[3]==='1');
 const fixedStyle=recipeStyle??(lockTitle?(list?.title==='Instructions'?'numbered':'checkboxes'):undefined);
 const style:ListBuilderStyle=fixedStyle??(stored?.[1]==='checklist'?'checkboxes':stored?.[1]==='plain'?stored[4]==='numbers'?'numbered':stored[4]==='letters'?'lettered':stored[4]==='dashes'?'dash':'bullets':list?.style??'checkboxes');
 const initial=useMemo(()=>{
  const rows=list?source.slice(list.start,list.end).split('\n').slice(-list.items.length):[];
  return {title:list?.title??'',style,items:list?.items.map((item,i)=>({...item,text:item.text.trimEnd().replace(metadata,''),metadata:metadata.exec(item.text.trimEnd())?.[0],checked:/^\s*-\s+\[[xX]\]/.test(rows[i])}))??[]};
 },[list,source,style]);
 const [labels,setLabels]=useState(()=>decodeListTags(listTagLine.exec(note.content)?.[1]));
 useEffect(()=>{if(!dirty.current&&source!==note.content){setSource(note.content);setLabels(decodeListTags(listTagLine.exec(note.content)?.[1]));const settings=settingsLine.exec(note.content);setHeroes(settings?.[2]==='1');setRatings(settings?.[3]==='1');reset(n=>n+1);}},[note.content,source]);
 const cancel=()=>{if(busy)return;markDirty(false);onStylePreview?.(null);if(onCancel)onCancel();else{setSource(note.content);setLabels(decodeListTags(listTagLine.exec(note.content)?.[1]));const current=settingsLine.exec(note.content);setHeroes(current?.[2]==='1');setRatings(current?.[3]==='1');setError('');reset(n=>n+1);onDone?.();}};
 if(absent&&!dirty.current)return null;
 return <div style={{display:'contents'}} onChangeCapture={()=>{editVersion.current++;markDirty(true);}} onClickCapture={e=>{if(!(e.target instanceof Element&&e.target.closest('[data-section-remove]'))){editVersion.current++;markDirty(true);}}}><ListDialog lockTitle={lockTitle} footerAction={footerAction} key={generation} inline={inline} saveStatus={saveStatus} busy={busy||saveStatus==='Saving…'} error={error} initialItems={[]} initial={initial} onStylePreview={onStylePreview} onCancel={cancel} renderItemOptions={(item,index,update)=>fixedStyle?null:<ItemOptions key={item.id} text={item.text.trim()||`Item ${index+1}`} metadata={item.metadata??''} update={update} heroes={heroes} ratings={ratings} busy={busy} upload={async file=>{setBusy(true);setError('');try{return await uploadImage(file);}catch(e){setError(e instanceof Error?e.message:String(e));return null;}finally{setBusy(false);}}}/>} extra={!fixedStyle&&<><ListTagEditor label="List tags" values={labels} disabled={busy} readOnly={false} onChange={setLabels}/><fieldset className="page-layout-settings list-context-options" aria-label="Item display"><label><span>Item hero images</span><input type="checkbox" role="switch" checked={heroes} onChange={e=>setHeroes(e.target.checked)}/></label><label><span>Item ratings</span><input type="checkbox" role="switch" checked={ratings} onChange={e=>setRatings(e.target.checked)}/></label></fieldset></>} onDraft={async(title,kind,items)=>{
  if(busy||saveStatus==='Saving…')return;
  const current=note.content, oldLists=documentLists(source), currentLists=documentLists(current), target=currentLists[sectionIndex];
  const oldSection=list&&source.slice(list.start,list.end), currentSection=target&&current.slice(target.start,target.end);
  if(current!==source&&(oldLists.length>currentLists.length||(!list&&oldLists.length!==currentLists.length)||oldSection!==currentSection||oldLists.some((entry,i)=>i!==sectionIndex&&entry.title!==currentLists[i]?.title))){setError('This section changed while editing. Your draft is retained; cancel and reopen to load the latest items.');return;}
  const saveVersion=editVersion.current;setBusy(true);setError('');
  try{
   const originalHeading=list&&/^(#{1,6})\s/.exec(source.slice(list.start,list.end))?.[1];
   const counts:number[]=[];
   if(originalHeading==='###'&&!title.trim())throw new Error('Enter a subsection name.');
   const replacement=(title.trim()?`${originalHeading||'##'} ${title.trim()}\n\n`:'')+items.filter(item=>item.text.trim()).map(item=>{counts.length=item.depth+1;const index=counts[item.depth]??0;counts[item.depth]=index+1;const prefix=item.checked&&fixedStyle!=='numbered'?'- [x]':marker(fixedStyle??kind,index,item.depth);return `${'  '.repeat(item.depth)}${prefix} ${item.text.trim()}${item.metadata??''}`;}).join('\n');
   const body=target?replaceDocumentStructure(current,target,replacement):current.trimEnd()+'\n\n'+replacement+'\n';
   const settings=`<!-- spire:list-options ${kind==='checkboxes'?'checklist':'plain'} ${Number(heroes)} ${Number(ratings)} ${kind==='checkboxes'?stored?.[4]??'bullets':markers[kind]} -->`;
   const baseSettings=`<!-- spire:list-options ${style==='checkboxes'?'checklist':'plain'} ${Number(stored?.[2]==='1')} ${Number(stored?.[3]==='1')} ${style==='checkboxes'?stored?.[4]??'bullets':markers[style]} -->`;
   const currentSettings=settingsLine.exec(current)?.[0], baseRaw=stored?.[0];
   const changedSettings=settings!==baseSettings;
   if(changedSettings&&currentSettings!==baseRaw&&currentSettings!==settings)throw new Error('List display settings changed elsewhere. Your draft is retained.');
   const selected=changedSettings?settings:currentSettings??settings;
   const next=fixedStyle?body:settingsLine.test(body)?body.replace(settingsLine,selected):body.trimEnd()+'\n\n'+selected+'\n';
   const baseLabels=decodeListTags(listTagLine.exec(source)?.[1]),currentLabels=decodeListTags(listTagLine.exec(current)?.[1]);
   const changedLabels=JSON.stringify(labels)!==JSON.stringify(baseLabels);
   if(changedLabels&&JSON.stringify(currentLabels)!==JSON.stringify(baseLabels)&&JSON.stringify(currentLabels)!==JSON.stringify(labels))throw new Error('List tags changed elsewhere. Your draft is retained.');
   const updated=changedLabels?setListLabels(next,labels):next;
   await onSave(updated);setSource(updated);if(editVersion.current===saveVersion){markDirty(false);onStylePreview?.(null);if(onCancel)onCancel();else reset(n=>n+1);}
  }catch(e){setError(e instanceof Error?e.message:String(e));}finally{setBusy(false);}
 }}/></div>;
}


export const metadataPieces=(value:string)=>value.match(/ <!-- spire:list-(?:hero|rating|labels) [^<>]+ -->/g)??[];
export const itemLabels=(pieces:string[])=>decodeListTags(pieces.find(s=>s.startsWith(' <!-- spire:list-labels '))?.slice(' <!-- spire:list-labels '.length,-4));
function ItemOptions({text,metadata,update,heroes,ratings,busy,upload}:{text:string;metadata:string;update:(change:(metadata:string)=>string)=>void;heroes:boolean;ratings:boolean;busy:boolean;upload:(file:File)=>Promise<string|null>}){
 const [framing,setFraming]=useState(false),fileInput=useRef<HTMLInputElement>(null);
 const pieces=metadataPieces(metadata),hero=pieces.map(s=>heroTag.exec(s)).find(Boolean),rating=pieces.map(s=>ratingTag.exec(s)?.[1]).find(Boolean);
 const x=Math.min(100,Number(hero?.[2]??50)),y=Math.min(100,Number(hero?.[3]??50));
 const setTag=(kind:string,value:string)=>update(current=>metadataPieces(current).filter(s=>!s.startsWith(` <!-- spire:list-${kind} `)).join('')+(value?` <!-- spire:list-${kind} ${value} -->`:''));
 return <div className="list-source-item-options">
  {heroes&&hero&&<img className="list-item-hero" alt="" src={attachmentUrl(hero[1])} style={{objectPosition:`${x}% ${y}%`}}/>}
  <fieldset className="list-item-options" hidden={!heroes} disabled={busy} aria-label={`Image for ${text}`}>
   {heroes&&<><button type="button" onClick={()=>fileInput.current?.click()}>{hero?'Replace hero image':'Add hero image'}</button><input hidden ref={fileInput} type="file" aria-label={`Hero image for ${text}`} accept="image/png,image/jpeg,image/webp,image/gif" onChange={async e=>{const file=e.target.files?.[0];e.target.value='';if(!file)return;const path=await upload(file);if(path){setTag('hero',path);setFraming(true);}}}/>{hero&&<><button type="button" aria-expanded={framing} onClick={()=>setFraming(!framing)}>Reposition hero image</button><button type="button" onClick={()=>{setFraming(false);setTag('hero','');}}>Remove hero image</button></>}</>}
  </fieldset>
  {heroes&&hero&&framing&&<fieldset className="list-hero-framing" disabled={busy}><legend>Hero image position</legend>
   <label>Horizontal position<input type="range" min="0" max="100" value={x} onChange={e=>setTag('hero',`${hero[1]} ${e.target.value} ${y}`)}/></label>
   <label>Vertical position<input type="range" min="0" max="100" value={y} onChange={e=>setTag('hero',`${hero[1]} ${x} ${e.target.value}`)}/></label>
  </fieldset>}
  <ListTagEditor label="Tags" values={itemLabels(pieces)} disabled={busy} readOnly={false} onChange={values=>setTag('labels',values.length?encodeListTags(values):'')}/>
  <fieldset className="list-item-options" hidden={!ratings} disabled={busy} aria-label={`Rating options for ${text}`}>
   {ratings&&<label>Rating <select aria-label={`Rating for ${text}`} value={rating??'none'} onChange={e=>setTag('rating',e.target.value==='none'?'':e.target.value)}><option value="none">Not rated</option>{Array.from({length:10},(_,index)=>(index+1)/2).map(value=><option key={value} value={value}>{value} / 5</option>)}</select></label>}
  </fieldset>
 </div>;
}