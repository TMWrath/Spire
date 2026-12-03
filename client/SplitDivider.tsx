import {useRef, useState} from 'react';
import './split-divider.css';

/** Resizes the source and preview without remounting either editor. */
export function SplitDivider() {
 const [value,setValue]=useState(50);
 const drag=useRef<number|null>(null);
 const update=(target:HTMLElement,clientX:number,clientY:number)=>{
  const canvas=target.parentElement;
  if(!canvas)return;
  const rect=canvas.getBoundingClientRect();
  const vertical=getComputedStyle(canvas).flexDirection.startsWith('column');
  const size=vertical?rect.height:rect.width;
  if(!size)return;
  const next=Math.max(15,Math.min(85,((vertical?clientY-rect.top:clientX-rect.left)/size)*100));
  canvas.style.setProperty('--split-position',`${next}%`);
  setValue(Math.round(next));
 };
 return <div role="separator" aria-label="Resize source and preview" aria-valuemin={15} aria-valuemax={85} aria-valuenow={value} tabIndex={0} className="split-divider"
  onPointerDown={event=>{if(event.button!==0)return;event.preventDefault();drag.current=event.pointerId;event.currentTarget.setPointerCapture(event.pointerId);update(event.currentTarget,event.clientX,event.clientY);}}
  onPointerMove={event=>{if(drag.current===event.pointerId)update(event.currentTarget,event.clientX,event.clientY);}}
  onPointerUp={event=>{if(drag.current===event.pointerId)drag.current=null;}}
  onPointerCancel={()=>{drag.current=null;}}
  onKeyDown={event=>{const vertical=getComputedStyle(event.currentTarget.parentElement!).flexDirection.startsWith('column');const previous=vertical?'ArrowUp':'ArrowLeft',next=vertical?'ArrowDown':'ArrowRight';if(event.key!==previous&&event.key!==next&&event.key!=='Home'&&event.key!=='End')return;event.preventDefault();const updated=event.key==='Home'?15:event.key==='End'?85:Math.max(15,Math.min(85,value+(event.key===next?5:-5)));event.currentTarget.parentElement!.style.setProperty('--split-position',`${updated}%`);setValue(updated);}}
 />;
}
