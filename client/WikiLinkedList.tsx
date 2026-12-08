import React,{useEffect,useState} from 'react';
import {links,resolveLink,type Note} from '../shared/model';
import {filePresentation} from '../shared/file-presentations';
import {ListView} from './ListView';

export function ListChoice({load,local,existing,cancel}:{load:()=>Promise<Note[]>;local:()=>void;existing:(n:Note)=>void;cancel:()=>void}){
 const [items,setItems]=useState<Note[]|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(false);
 async function browse(){setBusy(true);setError(false);try{setItems((await load()).filter(n=>!n.deleted&&filePresentation(n.content)==='list').sort((a,b)=>a.path.localeCompare(b.path)));}catch{setError(true);}finally{setBusy(false);}}
 return <fieldset><legend>List source</legend><button type="button" disabled={busy} onClick={()=>void browse()}>Existing list</button><button type="button" onClick={local}>New list local to wiki</button>{busy&&<p role="status">Loading lists…</p>}{error&&<p role="alert">Could not load lists. Try again.</p>}{items&&(items.length?<label>General lists <select value="" onChange={e=>{const n=items.find(n=>n.id===e.target.value);if(n)existing(n);}}><option value="">Choose a list</option>{items.map(n=><option key={n.id} value={n.id}>{n.path}</option>)}</select></label>:<p>No lists in General.</p>)}<button type="button" onClick={cancel}>Cancel</button></fieldset>;
}
export function WikiLinkedList({body,note,notes,load,render}:{body:string;note:Note;notes:Note[];load:(n:Note)=>Promise<Note>;render:(s:string)=>React.ReactNode}){
 const link=links(body)[0],target=link&&resolveLink(link,note,notes),key=target&&`${target.id}:${target.rev}`;
 const [result,setResult]=useState<{key:string;note?:Note}>();
 useEffect(()=>{let active=true;if(target&&key&&target.contentLoaded===false)load(target).then(n=>{if(active)setResult({key,note:n});},()=>{if(active)setResult({key});});return()=>{active=false;};},[key,target?.contentLoaded]);
 const current=target?.contentLoaded===false?(result?.key===key?result?.note:undefined):target;
 if(!current||current.deleted||filePresentation(current.content)!=='list')return <p role="status">{target?.contentLoaded===false&&result?.key!==key?'Loading list…':'Linked list unavailable.'}</p>;
 return <>{render(body)}<ListView key={current.id} note={current} embeddedTitle={current.path.split('/').pop()?.replace(/\.md$/i,'')} readOnly uploadImage={async()=>{throw Error('Read only');}} onSave={async()=>{throw Error('Edit the original list.');}}/></>;
}
