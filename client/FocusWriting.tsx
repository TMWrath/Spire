import React from 'react';
import type {Editor} from '@tiptap/react';
import {Minimize2,Bold,Italic,Undo2,Redo2,List} from 'lucide-react';
import './focus-writing.css';
export function FocusWriting({title,editor,exit}:{title:string;editor:{current:Editor|null};exit:()=>void}){
 React.useEffect(()=>{
  const key=(e:KeyboardEvent)=>{if(e.key==='Escape'&&!e.isComposing&&![...document.querySelectorAll('[role="dialog"]')].some(el=>el.getClientRects().length))exit()};
  document.addEventListener('keydown',key,true);return()=>document.removeEventListener('keydown',key,true);
 },[exit]);
 const actions=[['Undo',Undo2,'undo'],['Redo',Redo2,'redo'],['Bold',Bold,'toggleBold'],['Italic',Italic,'toggleItalic'],['Bullet list',List,'toggleBulletList']] as const;
 return <><div className="focus-title"><strong>{title}</strong><button type="button" title="Exit focus mode" aria-label="Exit focus mode" onMouseDown={e=>e.preventDefault()} onClick={exit}><Minimize2 size={18}/></button></div>
 <div className="focus-format" role="group" aria-label="Quick formatting">{actions.map(([name,Icon,action])=><button key={name} type="button" aria-label={name} title={name} onMouseDown={e=>e.preventDefault()} onClick={()=>editor.current?.chain().focus()[action]().run()}><Icon size={18}/></button>)}</div></>;
}
