import {useState} from 'react';
import {attachmentUrl} from './attachment-urls';
import './home-cover.css';

const key='spire-home-cover';
const formats: Record<string,string>={'image/png':'png','image/jpeg':'jpg','image/webp':'webp','image/gif':'gif','video/mp4':'mp4','video/webm':'webm'};
export function useHomeCover(){
 const [cover,setCover]=useState(()=>{try{const path=localStorage.getItem(key)??'';return /^Attachments\/home\/[a-f0-9-]+\.(png|jpg|webp|gif|mp4|webm)$/.test(path)?path:'';}catch{return '';}});
 return [cover,(path:string)=>{if(path)localStorage.setItem(key,path);else localStorage.removeItem(key);setCover(path);}] as const;
}
export function HomeCover({cover,fullWidth=false}:{cover:string;fullWidth?:boolean}){
 const [paused,setPaused]=useState(()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches);
 if(!cover)return null;
 const src=attachmentUrl(cover);
 return <div className={fullWidth?"home-cover file-cover":"home-cover"}>{/\.(mp4|webm)$/.test(cover)?<><video key={src} src={src} muted loop playsInline autoPlay={!paused} preload="metadata" aria-label="Home cover video"/><button type="button" onClick={event=>{const video=event.currentTarget.previousElementSibling as HTMLVideoElement;if(video.paused){void video.play().then(()=>setPaused(false)).catch(()=>setPaused(true));}else{video.pause();setPaused(true);}}}>{paused?'Play cover':'Pause cover'}</button></>:<img src={src} alt=""/>}</div>;
}
export function HomeCoverSettings({cover,save,upload}:{cover:string;save:(path:string)=>void;upload:(path:string,file:File)=>Promise<void>}){
 const [busy,setBusy]=useState(false),[status,setStatus]=useState('');
 return <section id="settings-home" role="tabpanel" aria-label="Home"><h2>Home cover</h2><p>Choose an image or a muted looping MP4 or WebM up to 10 MB. Your cover selection is saved in this browser.</p><HomeCover key={cover} cover={cover}/><label>{cover?'Replace Home cover':'Add Home cover'} <input type="file" accept={Object.keys(formats).join(',')} disabled={busy} onChange={async event=>{const file=event.currentTarget.files?.[0];event.currentTarget.value='';if(!file)return;const ext=formats[file.type];if(!ext||file.size===0||file.size>10_000_000){setStatus('Choose a supported image or video up to 10 MB.');return;}setBusy(true);setStatus('Uploading…');try{const path=`Attachments/home/${crypto.randomUUID()}.${ext}`;await upload(path,file);save(path);setStatus('Home cover saved.');}catch{setStatus('Could not save the Home cover.');}finally{setBusy(false);}}}/></label>{cover&&<button type="button" disabled={busy} onClick={()=>{try{save('');setStatus('Home cover removed.');}catch{setStatus('Could not remove the Home cover.');}}}>Remove Home cover</button>}<p role="status">{status}</p></section>;
}
