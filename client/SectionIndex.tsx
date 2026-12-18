import React,{useRef,useState} from 'react';

export function SectionIndex({names}:{names:string[]}){
 const rail=useRef<HTMLElement>(null);
 const [active,setActive]=useState<number|null>(null);
 const pointer=useRef<number|null>(null);
 const current=useRef(0);
 const timer=useRef<number|undefined>(undefined);
 const [leaving,setLeaving]=useState(false);
 function reveal(i:number){
  window.clearTimeout(timer.current);setLeaving(false);current.current=i;setActive(i);jump(i);
 }
 function settle(){
  window.clearTimeout(timer.current);
  timer.current=window.setTimeout(()=>{setLeaving(true);timer.current=window.setTimeout(()=>setActive(null),170)},780);
 }
 React.useEffect(()=>{
  const el=rail.current;if(!el)return;
  let delta=0,last=0;
  function wheel(e:WheelEvent){
   if(e.ctrlKey||e.metaKey||!e.deltaY||Math.abs(e.deltaX)>Math.abs(e.deltaY)||pointer.current!==null)return;
   e.preventDefault();e.stopPropagation();
   if(e.timeStamp-last>180||delta*e.deltaY<0)delta=0;
   last=e.timeStamp;delta+=e.deltaY*(e.deltaMode?40:1);
   if(Math.abs(delta)<32)return;
   const headings=rail.current?.closest('.section-list-panel')?.querySelectorAll(':scope > section > h2:has(.parent-fold)');
   const top=rail.current?.closest('.main')?.getBoundingClientRect().top??0;
   if(headings?.length&&!rail.current?.querySelector('output')){
    current.current=0;
    headings.forEach((h,i)=>{if(h.getBoundingClientRect().top<=top+16)current.current=i});
   }
   const next=Math.min(names.length-1,Math.max(0,current.current+Math.sign(delta)));delta=0;
   reveal(next);settle();
  }
  el.addEventListener('wheel',wheel,{passive:false});
  return()=>{el.removeEventListener('wheel',wheel);window.clearTimeout(timer.current)};
 },[names.length]);
 React.useEffect(()=>{setActive(null);current.current=0},[names.length]);
 if(names.length<2)return null;
 function jump(i:number){
  const targets=rail.current?.closest('.section-list-panel')?.querySelectorAll(':scope > section > h2:has(.parent-fold)');
  targets?.[i]?.scrollIntoView({block:'start',inline:'nearest',behavior:'instant'});
 }
 function scrub(e:React.PointerEvent<HTMLElement>){
  if(e.pointerId!==pointer.current)return;
  const {top,height}=e.currentTarget.getBoundingClientRect();
  const i=Math.max(0,Math.min(names.length-1,Math.floor((e.clientY-top)*names.length/height)));
  if(active!==i||current.current!==i)reveal(i);
 }
 function end(){if(pointer.current===null)return;pointer.current=null;settle();}
 const initials=names.map(n=>Array.from(n.trim())[0]?.toUpperCase()||'#');
 return <div className="section-index-anchor"><nav aria-label="Jump to section" ref={rail}
  onPointerDown={e=>{if(e.button!==0||!e.isPrimary)return;e.preventDefault();window.clearTimeout(timer.current);setLeaving(false);pointer.current=e.pointerId;e.currentTarget.setPointerCapture(e.pointerId);scrub(e);}}
  onPointerMove={scrub} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}>
  {names.map((name,i)=>{
   const first=initials[i];const label=initials.indexOf(first)===initials.lastIndexOf(first)?first:name.trim().split(/\s+/).slice(0,2).map(w=>Array.from(w)[0]).join('').toUpperCase();
   return <button type="button" key={i} aria-label={`Jump to ${name}`} data-active={active===i} onClick={e=>{if(!e.detail){reveal(i);settle();}}}>{label}</button>;
  })}
  {active!==null&&names[active]&&<output data-leaving={leaving} style={{top:`${100*(active+.5)/names.length}%`}}><span key={active}>{names[active]}</span></output>}
 </nav></div>;
}