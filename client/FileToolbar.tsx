import {ButtonCarousel} from './ButtonCarousel';
import React from 'react';
import './file-toolbar.css';
import {Save,LoaderCircle,Check,Undo2,Redo2,Trash2} from 'lucide-react';
export function SaveFileButton({onSave,disabled,label='Save file'}:{onSave:()=>Promise<void>;disabled?:boolean;label?:string}){
 const [phase,setPhase]=React.useState('Save');
 React.useEffect(()=>{if(phase!=='Saved')return;const t=setTimeout(()=>setPhase('Save'),1800);return ()=>clearTimeout(t);},[phase]);
 return <button type="button" className="file-action-icon" aria-label={label} aria-busy={phase==='Saving…'} title={phase} disabled={disabled||phase==='Saving…'} onClick={async()=>{setPhase('Saving…');try{await onSave();setPhase('Saved');}catch{setPhase('Save failed');}}}>{phase==='Saving…'?<LoaderCircle className="save-spinner"/>:phase==='Saved'?<Check/>:<Save/>}</button>;
}
export function FileToolbar({hidePath=false,path,onPathChange,onSave,onUndo,onRedo,onDelete,canUndo=true,canRedo=true,disabled=false,deleteLabel='Delete file',children}:{hidePath?:boolean;path:string;onPathChange?:(path:string)=>void;onSave?:()=>Promise<void>;onUndo:()=>void;onRedo:()=>void;onDelete:()=>void;canUndo?:boolean;canRedo?:boolean;disabled?:boolean;deleteLabel?:string;children?:React.ReactNode}){
 return <div className="note-toolbar" role="toolbar" aria-label="File actions">{!hidePath&&<input aria-label="File path" value={path} readOnly={!onPathChange} onChange={e=>onPathChange?.(e.target.value)}/>}<ButtonCarousel className="note-toolbar-actions">{onSave&&<SaveFileButton onSave={onSave} disabled={disabled}/>}<button aria-label="Undo" title="Undo" disabled={disabled||!canUndo} onMouseDown={e=>e.preventDefault()} onClick={onUndo}><Undo2/></button><button aria-label="Redo" title="Redo" disabled={disabled||!canRedo} onMouseDown={e=>e.preventDefault()} onClick={onRedo}><Redo2/></button>{children}<button aria-label={deleteLabel} title={deleteLabel} disabled={disabled} onClick={onDelete}><Trash2/></button></ButtonCarousel></div>;
}
