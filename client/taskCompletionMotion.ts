// Animate only the presentation; completion still uses the owning board's save.
export async function completeWithMotion(box: HTMLInputElement, save:()=>Promise<void>) {
 const row=box.closest<HTMLElement>('article.project-task-card, li');
 if(!row || matchMedia('(prefers-reduced-motion: reduce)').matches || !row.animate){await save();return;}
 if(row.dataset.completing)return;
 row.dataset.completing='true';
 const title=row.querySelector<HTMLElement>('.task-title-wrap textarea,label span');
 const line=document.createElement('i');
 const r=row.getBoundingClientRect(), t=title?.getBoundingClientRect();
 const savedPosition=row.style.position;
 if(getComputedStyle(row).position==='static')row.style.position='relative';
 if(t){Object.assign(line.style,{position:'absolute',pointerEvents:'none',background:'currentColor',height:'1px',left:`${t.left-r.left}px`,top:`${t.top-r.top+Math.min(t.height/2,16)}px`,width:`${t.width}px`,transformOrigin:'left'});row.append(line);}
 const strike=line.animate([{transform:'scaleX(0)'},{transform:'scaleX(1)'}],{duration:120,fill:'both'});
 let exit:Animation|undefined;
 try{await strike.finished;const style=getComputedStyle(row);exit=row.animate([{height:`${r.height}px`,opacity:1},{height:'0px',opacity:0,paddingBlock:'0px',marginBlock:'0px',borderBlockWidth:'0px'}],{duration:170,easing:'ease-out',fill:'both'});row.style.overflow='hidden';await exit.finished;await save();}finally{strike.cancel();exit?.cancel();line.remove();row.style.position=savedPosition;row.style.removeProperty('overflow');delete row.dataset.completing;}
}
