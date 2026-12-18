import React,{useEffect,useState} from 'react';

// A closed folder must not materialize its potentially large descendant tree.
export function LazyFolder({summary,children,defaultOpen=false,...props}:{summary:React.ReactNode;children:()=>React.ReactNode;defaultOpen?:boolean}&Omit<React.HTMLAttributes<HTMLDetailsElement>,'children'>){
 const [open,setOpen]=useState(defaultOpen),[error,setError]=useState('');
 const [retained,setRetained]=useState(defaultOpen);
 useEffect(()=>{if(open){setRetained(true);return;}const id=setTimeout(()=>setRetained(false),200);return()=>clearTimeout(id);},[open]);
 const path=(props as Record<string,unknown>)['data-folder'];
 useEffect(()=>{if(!open||typeof path!=='string'||React.isValidElement(summary)&&(summary.props as any)['data-mounted-drag'])return;let active=true;const browse=(globalThis as any).spireListFolder;if(browse)void browse(path).then(()=>{if(active)setError('');}).catch((e:Error)=>{if(active)setError(e.message);});return()=>{active=false;};},[open,path]);
 useEffect(()=>{if(defaultOpen)setOpen(true);},[defaultOpen]);
 // A snapshot render can land between native summary activation and its
 // asynchronous toggle event. Update the controlled state in the click turn,
 // including keyboard activation, without toggling any ancestor summaries.
 return <details {...props} open={open} onKeyDown={event=>{
  // Handle disclosure before an asynchronous refresh can redirect native activation.
  if(event.defaultPrevented||event.key!=='Enter'||!(event.target instanceof HTMLElement)||event.target.tagName!=='SUMMARY'||event.target.parentElement!==event.currentTarget)return;
  event.preventDefault();if(!event.repeat)event.target.click();
 }} onClick={event=>{
  if(event.defaultPrevented||!(event.target instanceof Element))return;
  if(event.target.closest('summary')?.parentElement!==event.currentTarget||event.target.closest('button,input,select,textarea,a'))return;
  event.preventDefault();setOpen(value=>!value);
 }} onToggle={event=>{if(event.target===event.currentTarget)setOpen(event.currentTarget.open);}}>{summary}{open&&error?<p role="alert">{error}<button onClick={()=>{setOpen(false);}}>Close and retry</button></p>:null}{open||retained?children():null}</details>;
}
