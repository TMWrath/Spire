import {useEffect,useRef,type PointerEvent as ReactPointer} from 'react';

// The model supplies legal peer groups. Geometry is scoped to direct rows of this editor.
export function useBlockDrag(peers:(from:number)=>number[],end:(index:number)=>number,move:(from:number,slot:number)=>void){
 const stop=useRef<(()=>void)|null>(null);
 useEffect(()=>()=>stop.current?.(),[]);
 return (event:ReactPointer<HTMLButtonElement>,from:number)=>{
  if(event.button!==0||!event.isPrimary||stop.current)return;
  const handle:HTMLButtonElement=event.currentTarget,row=handle.closest<HTMLElement>('[data-block-row]')!,stack=row.parentElement!;
  const rows=Array.from(stack.children) as HTMLElement[],legal=peers(from),r=row.getBoundingClientRect();
  const ghost=row.cloneNode(true) as HTMLElement,line=document.createElement('div');
  ghost.inert=true;ghost.setAttribute('aria-hidden','true');ghost.removeAttribute('id');ghost.querySelectorAll('[id]').forEach(el=>el.removeAttribute('id'));
  ghost.style.cssText=`position:fixed;pointer-events:none;z-index:2147483646;left:0;top:0;margin:0;width:${r.width}px;height:${r.height}px;overflow:hidden;background:#24252a;box-shadow:0 8px 24px #0009;transition:none`;
  line.style.cssText='position:fixed;pointer-events:none;z-index:2147483647;height:4px;background:white;box-shadow:0 0 2px black';
  document.body.append(ghost,line);const dx=event.clientX-r.left,dy=event.clientY-r.top,id=event.pointerId,controller=new AbortController(),options={signal:controller.signal};
  const cleanup=()=>{controller.abort();ghost.remove();line.remove();stop.current=null;if(handle.hasPointerCapture(id))handle.releasePointerCapture(id);};stop.current=cleanup;
  function update(x:number,y:number){ghost.style.transform=`translate(${x-dx}px,${y-dy}px)`;line.hidden=true;
   if(!stack.contains(document.elementFromPoint(x,y)))return null;
   for(const i of legal){const first=rows[i].getBoundingClientRect(),last=rows.slice(i,end(i)).filter(el=>el.getClientRects().length).at(-1)!.getBoundingClientRect();
    if(y<first.top-2||y>last.bottom+2)continue;const after=y>(first.top+last.bottom)/2,slot=after?end(i):i;
    if(slot>=from&&slot<=end(from))return null;line.hidden=false;Object.assign(line.style,{left:first.left+'px',width:first.width+'px',top:((after?last.bottom:first.top)-2)+'px'});return slot;
   }return null;
  }
  handle.focus({preventScroll:true});handle.setPointerCapture(id);event.preventDefault();update(event.clientX,event.clientY);
  handle.addEventListener('pointermove',e=>{if(e.pointerId===id)update(e.clientX,e.clientY);},options);
  handle.addEventListener('pointerup',e=>{if(e.pointerId!==id)return;const slot=update(e.clientX,e.clientY);cleanup();if(slot!==null)move(from,slot);},options);
  for(const name of ['pointercancel','lostpointercapture'])handle.addEventListener(name,cleanup,options);
  window.addEventListener('blur',cleanup,options);window.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();cleanup();}},{...options,capture:true});
 };
}
