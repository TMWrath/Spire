import React from 'react';
import './breadcrumb-path.css';
import {Home} from 'lucide-react';

export type CrumbEdit={value:string;label:string;commit:(value:string)=>void};
function CrumbTitle({title,editor}:{title:string;editor?:CrumbEdit}){
 const [text,setText]=React.useState<string|null>(null),[error,setError]=React.useState('');
 const finished=React.useRef(false);
 if(!editor)return <span aria-current="page">{title}</span>;
 if(text===null)return <button type="button" className="crumb-title" aria-current="page" title={'Edit '+editor.label.toLowerCase()} onClick={()=>{finished.current=false;setError('');setText(editor.value)}}>{title}</button>;
 function finish(cancel=false){
  if(finished.current)return;
  try{if(!cancel&&text!==null&&editor&&text.trim()!==editor.value)editor.commit(text.trim());}
  catch(e){setError(e instanceof Error?e.message:'Invalid name');return;}
  finished.current=true;setText(null);
 }
 return <div className="crumb-field"><input autoFocus className="breadcrumb-path" aria-label={editor.label} aria-invalid={!!error} value={text} autoCapitalize="none" spellCheck={false} enterKeyHint="done"
  onFocus={e=>e.currentTarget.select()} onChange={e=>{setText(e.target.value);setError('')}} onBlur={()=>finish()}
  onKeyDown={e=>{e.stopPropagation();if(!e.nativeEvent.isComposing&&(e.key==='Enter'||e.key==='Escape')){e.preventDefault();finish(e.key==='Escape')}}}/>
  {error&&<small role="alert">{error}</small>}</div>;
}
export function FileBreadcrumb({index,title,action,editor}:{action?:React.ReactNode;index:string;title:string;onIndex:()=>void;editor?:CrumbEdit}){
 return <div className="note-crumb-row"><nav className="wiki-crumb" aria-label={`${index} breadcrumb`}><span className="crumb-root"><Home size={16} aria-hidden="true"/>{index}</span><span aria-hidden="true">/</span><CrumbTitle key={editor?.value} title={title} editor={editor}/></nav>{action}</div>;
}

export function FileHeading({title,children,className=''}:{title?:React.ReactNode;children?:React.ReactNode;className?:string}){
 return <header className={`file-heading ${className}`}>{title!=null&&<h1>{title}</h1>}{children}</header>;
}
