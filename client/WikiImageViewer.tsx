import React,{useEffect,useLayoutEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import './wiki-image-viewer.css';

const readerImage='.wiki-grid article img[src]';
const interactive='a,button,input,summary,[contenteditable=true],[role=button]';
function eligible(node:Element):node is HTMLImageElement {
 return node instanceof HTMLImageElement && node.matches(readerImage) && !node.parentElement?.closest(interactive);
}

function Enlargement({image,close}:{image:HTMLImageElement;close:()=>void}){
 const ref=useRef<HTMLDialogElement>(null);
 const credit=image.closest('figure')?.querySelector('figcaption');
 useLayoutEffect(()=>{
  const dialog=ref.current!;
  const positions:Array<[Element,number,number]>=[];
  for(let el=image.parentElement;el;el=el.parentElement)if(el.scrollHeight>el.clientHeight||el.scrollWidth>el.clientWidth)positions.push([el,el.scrollLeft,el.scrollTop]);
  dialog.showModal();
  return ()=>{dialog.close();image.focus({preventScroll:true});for(const [el,x,y] of positions){el.scrollLeft=x;el.scrollTop=y;}};
 },[image]);
 return createPortal(<dialog ref={ref} className="wiki-enlargement" aria-label="Wiki image viewer" onCancel={e=>{e.preventDefault();close();}} onClick={e=>{if(e.target===e.currentTarget)close();}} onKeyDown={e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close();}}}>
  <div className="wiki-enlargement-card"><button type="button" aria-label="Close image viewer" onClick={close}>×</button>
   <img src={image.src} alt={image.alt||'Wiki image'}/>
   {(credit||image.title)&&<div className="wiki-enlargement-credit">{credit?Array.from(credit.childNodes,(node,i)=>node instanceof HTMLAnchorElement&&/^https?:$/.test(node.protocol)?<a key={i} href={node.href} target="_blank" rel="noreferrer">{node.textContent}</a>:node.textContent):image.title}</div>}
  </div>
 </dialog>,document.body);
}

export function WikiImageViewer({children}:{children:React.ReactNode}){
 const root=useRef<HTMLDivElement>(null);
 const [image,setImage]=useState<HTMLImageElement|null>(null);
 useEffect(()=>{
  const host=root.current!;
  // Markdown previews replace their sanitized HTML; newly rendered images need tab stops too.
  const decorate=()=>host.querySelectorAll(readerImage).forEach(img=>{if(eligible(img)){
   img.tabIndex=0;img.setAttribute('role','button');img.setAttribute('aria-haspopup','dialog');img.setAttribute('aria-label',img.alt?`Enlarge image: ${img.alt}`:'Enlarge image');
  }});
  decorate();const observer=new MutationObserver(decorate);observer.observe(host,{childList:true,subtree:true});return ()=>observer.disconnect();
 },[]);
 return <div ref={root} style={{display:'contents'}} onClick={e=>{if(e.target instanceof Element&&eligible(e.target))setImage(e.target);}} onKeyDown={e=>{
  if((e.key==='Enter'||e.key===' ')&&e.target instanceof Element&&eligible(e.target)){e.preventDefault();e.stopPropagation();setImage(e.target);}
 }}>{children}{image&&<Enlargement image={image} close={()=>setImage(null)}/>}</div>;
}
