// Delegate to scrollable control rows; leave document scrolling and text inputs alone.
const selector='.markdown-toolbar,.note-toolbar-actions,.sidebar-tabs,.context-tabs,.project-section-rail';
export function installLoopingBars(){
 const owner=(t:EventTarget|null)=>t instanceof Element?t.closest<HTMLElement>(selector):null;
 document.addEventListener('keydown',e=>{const bar=owner(e.target);if(!bar||e.defaultPrevented||e.altKey||e.ctrlKey||e.metaKey||!(e.target instanceof HTMLButtonElement)||!['ArrowLeft','ArrowRight'].includes(e.key))return;const buttons=Array.from(bar.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')).filter(b=>!b.closest('[aria-hidden="true"]')&&b.offsetWidth&&owner(b)===bar);const i=buttons.indexOf(e.target);if(i<0)return;e.preventDefault();buttons[(i+(e.key==='ArrowRight'?1:-1)+buttons.length)%buttons.length].focus();});
}
