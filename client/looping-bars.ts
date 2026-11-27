// Delegate to scrollable control rows; leave document scrolling and text inputs alone.
const selector='.markdown-toolbar,.note-toolbar-actions,.sidebar-tabs,.context-tabs,.project-section-rail';
export function installLoopingBars(){
 const owner=(t:EventTarget|null)=>t instanceof Element?t.closest<HTMLElement>(selector):null;
 let start:{bar:HTMLElement;x:number;y:number;edge:number}|undefined;
 document.addEventListener('touchstart',e=>{start=undefined;const bar=owner(e.target);if(!bar||e.touches.length!==1||bar.scrollWidth<=bar.clientWidth+1)return;const t=e.touches[0];start={bar,x:t.clientX,y:t.clientY,edge:bar.scrollLeft<=1?-1:bar.scrollLeft+bar.clientWidth>=bar.scrollWidth-1?1:0};},{passive:true});
 document.addEventListener('touchcancel',()=>{start=undefined;});
 document.addEventListener('touchend',e=>{const s=start;start=undefined;if(!s||!s.edge||!e.changedTouches.length)return;const t=e.changedTouches[0],dx=t.clientX-s.x;if(Math.abs(dx)<48||Math.abs(dx)<1.5*Math.abs(t.clientY-s.y))return;if(s.edge===1&&dx<0)s.bar.scrollLeft=0;if(s.edge===-1&&dx>0)s.bar.scrollLeft=s.bar.scrollWidth;},{passive:true});
 document.addEventListener('keydown',e=>{const bar=owner(e.target);if(!bar||e.defaultPrevented||e.altKey||e.ctrlKey||e.metaKey||!(e.target instanceof HTMLButtonElement)||!['ArrowLeft','ArrowRight'].includes(e.key))return;const buttons=Array.from(bar.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')).filter(b=>b.offsetWidth&&owner(b)===bar);const i=buttons.indexOf(e.target);if(i<0)return;e.preventDefault();buttons[(i+(e.key==='ArrowRight'?1:-1)+buttons.length)%buttons.length].focus();});
}
