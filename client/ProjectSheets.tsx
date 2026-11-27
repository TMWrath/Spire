import {useRef} from 'react';
import './project-sheets.css';

export function ProjectSheets({projects,onOpen}:{projects:string[];onOpen:(name:string)=>void}){
 const rail=useRef<HTMLDivElement>(null);
 return <section className="project-sheets" aria-label="Projects carousel">
  {!projects.length?<p>No projects yet.</p>:<div className="project-sheets-rail" ref={rail}>
   {projects.map((name,index)=><button key={name} className="project-sheet" type="button" onClick={()=>onOpen(name)} onKeyDown={event=>{
    const target={ArrowLeft:index-1,ArrowRight:index+1,Home:0,End:projects.length-1}[event.key];
    if(target===undefined)return;
    event.preventDefault();
    const next=rail.current?.children[Math.max(0,Math.min(target,projects.length-1))] as HTMLButtonElement|undefined;
    next?.focus({preventScroll:true});
    next?.scrollIntoView({block:'nearest',inline:'center'});
   }}>
    <img alt="" loading="lazy" draggable={false} src={'/api/project-overview/'+encodeURIComponent(name)+'/background'} onLoad={event=>{event.currentTarget.dataset.loaded='true';}}/>
    <span className="project-sheet-title">{name}</span>
   </button>)}
  </div>}
 </section>;
}
