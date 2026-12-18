import React,{useLayoutEffect,useRef,useState} from 'react';
import {DocumentEditor} from './DocumentEditor';
import {EditorPresence} from './EditorPresence';
import {LiveSession} from './live-session';
import {engine} from './sync';
type Props=React.ComponentProps<typeof DocumentEditor>;
type PanelProps={id:string;csrf:string;token?:string;readOnly?:boolean;scope?:string;editorProps?:Props;onDraftDirty?:(value:boolean)=>void;flushRef?:React.MutableRefObject<LiveSession['flush']|null>;changeRef?:React.MutableRefObject<((fn:(text:string)=>string,ids?:string[])=>void)|null>;onLiveText?:(id:string,text:string,rev:number,local?:boolean)=>void;showEditor?:boolean};

export function LivePanel({id,csrf,token,readOnly=false,scope,editorProps,changeRef,flushRef,onDraftDirty,onLiveText,showEditor=true}:PanelProps){
 const [text,set]=useState(editorProps?.note.content??''),[status,msg]=useState(editorProps&&!token&&!readOnly?'Ready to write':'Connecting');
 const [rev,revision]=useState(0),[blocked,block]=useState(false);
 const ed=useRef<Parameters<Props['onReady']>[0]>(null),session=useRef<LiveSession|null>(null);
 const latest=useRef({onDraftDirty,onLiveText});latest.current={onDraftDirty,onLiveText};
 useLayoutEffect(()=>{
  const source=document.querySelector<HTMLTextAreaElement>('.canvas textarea[aria-label="Markdown source"]');
  if(source){source.readOnly=blocked||readOnly;return()=>{source.readOnly=false;};}
 },[blocked,readOnly,showEditor]);
 useLayoutEffect(()=>{
  block(false);
  const live=session.current=new LiveSession({id,csrf,token,readOnly,identity:token?undefined:engine.cache.identity,
   initial:editorProps?.note.content??'',rev:editorProps?.note.rev??0,
   status:msg,block:()=>block(true),dirty:value=>latest.current.onDraftDirty?.(value),
   render:(value,rev,local)=>{set(value);revision(rev);latest.current.onLiveText?.(id,value,rev,local);}
  });
  if(changeRef)changeRef.current=live.edit;
  if(flushRef)flushRef.current=live.flush;
  return()=>{
   live.dispose();session.current=null;
   if(changeRef?.current===live.edit)changeRef.current=null;
   if(flushRef?.current===live.flush)flushRef.current=null;
  };
 },[id,token,scope,readOnly,changeRef,flushRef]);
 const checkpoint=!token&&engine.durable?engine.serverNote(id):undefined;
 const conflict=!token&&engine.cache.snapshot.conflicts.some(c=>c.mutation.id===id);
 const stale=checkpoint&&(checkpoint.rev>rev||checkpoint.rev===rev&&checkpoint.content!==text);
 const label=conflict?'Review conflict':status==='Synced'&&stale?'Checking server…':status;
 const displayed=!token&&engine.localFile(id)&&!conflict&&!blocked?`${status.startsWith('Unsaved')?'Unsaved changes':engine.connected&&navigator.onLine?'Saved on device':'Offline'} · ${engine.pending} pending`:label;
 const props=editorProps??{note:{id,path:'Shared.md',time:'',content:text,rev,deleted:false,history:[],templateIds:[]},notes:[],attachments:[],onReady:()=>{},onChange:()=>{},onSource:()=>{}} as Props;
 return <>{!flushRef&&!readOnly&&<button onClick={()=>void session.current?.flush().catch(e=>msg(String(e)))}>Save file</button>}<small role="status">{displayed}</small>{showEditor&&<DocumentEditor {...props} note={{...props.note,content:text,deleted:readOnly||blocked||(!rev&&!editorProps)||props.note.deleted}} onChange={value=>session.current?.edit(()=>value)} onReady={editor=>{ed.current=editor;props.onReady(editor);}}/>}<EditorPresence id={id} rev={rev} token={token} csrf={csrf} getEditor={()=>ed.current}/></>;
}