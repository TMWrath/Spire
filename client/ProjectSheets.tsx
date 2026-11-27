import {useLayoutEffect,useRef} from 'react';
import './project-sheets.css';

export function ProjectSheets({projects,onOpen}:{projects:string[];onOpen:(name:string)=>void}){
 const rail=useRef<HTMLDivElement>(null);
 useLayoutEffect(()=>{
  const bar=rail.current;if(!bar)return;
  const cards=Array.from(bar.children) as HTMLElement[];let frame=0;
  const paint=()=>{frame=0;const center=bar.getBoundingClientRect().left+bar.clientWidth/2;
   const scales=cards.map(card=>{const box=card.getBoundingClientRect();const t=Math.max(0,1-Math.abs(box.left+box.width/2-center)/Math.max(1,card.offsetWidth+16));return .82+.18*t*t*(3-2*t);});
   cards.forEach((card,i)=>card.style.setProperty('--sheet-scale',scales[i].toFixed(4)));};
  const schedule=()=>{if(!frame)frame=requestAnimationFrame(paint);};
  const observer=new ResizeObserver(schedule);observer.observe(bar);if(cards[0])observer.observe(cards[0]);bar.addEventListener('scroll',schedule,{passive:true});paint();
  return ()=>{observer.disconnect();bar.removeEventListener('scroll',schedule);cancelAnimationFrame(frame);};
 },[projects]);
 return <section className="project-sheets" aria-label="Projects carousel">
  {!projects.length?<p>No projects yet.</p>:<div className="project-sheets-rail" ref={rail}>
   {projects.map((name,index)=><button key={name} className="project-sheet" type="button" onClick={()=>onOpen(name)} onKeyDown={event=>{
    const target={ArrowLeft:index-1,ArrowRight:index+1,Home:0,End:projects.length-1}[event.key];
    if(target===undefined)return;
    event.preventDefault();
    const next=rail.current?.children[Math.max(0,Math.min(target,projects.length-1))] as HTMLButtonElement|undefined;
    next?.focus({preventScroll:true});
    next?.scrollIntoView({block:'nearest',inline:'center',behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth'});
   }}>
    <img alt="" loading="lazy" draggable={false} src={'/api/project-overview/'+encodeURIComponent(name)+'/background'} onLoad={event=>{event.currentTarget.dataset.loaded='true';}}/>
    <span className="project-sheet-title">{name}</span>
   </button>)}
  </div>}
 </section>;
}
