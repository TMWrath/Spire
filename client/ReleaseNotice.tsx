import React,{useEffect,useState} from 'react';
import {createPortal} from 'react-dom';
import {api} from './sync';
import './release-notice.css';

type Notice={id:string;title:string;message:string;expires?:number};
const demoWelcome={id:'demo-welcome-v1',title:'Welcome to the Demo of Spire',message:'Explore the sample workspace to see what Spire can do.'};
const demo=import.meta.env.VITE_SPIRE_DEMO==='true';
export function ReleaseNotice({csrf,review,account}:{account:boolean;csrf?:string;review:()=>void}){
 const [notice,setNotice]=useState<Notice|null>(demo?demoWelcome:null);
 const [dismissed,setDismissed]=useState('');
 useEffect(()=>{
  if(demo)return;
  setNotice(null);
  if(!csrf)return;
  let stopped=false,pending=false,last=0,expiry:number|undefined;
  let generation=0,retry:number|undefined;
  function accept(info:{approved:boolean;version:string;release?:{expires:number;confirmation:string;version:string}}){
    window.clearTimeout(retry);
    const r=info.release;
    window.clearTimeout(expiry);
    if(!info.approved||!r||!Number.isFinite(r.expires)||r.expires<=Date.now()||!/^[a-f0-9]{64}$/.test(r.confirmation)){setNotice(null);return}
    setNotice({id:r.confirmation,title:'What’s new in Spire',message:`Spire ${r.version} is available`,expires:r.expires});
    expiry=window.setTimeout(()=>setNotice(null),Math.min(2147483647,r.expires-Date.now()));
  }
  function verified(event:Event){generation++;accept((event as CustomEvent).detail)}
  async function check(){
   if(stopped||pending||document.hidden||Date.now()-last<10000)return;
   const id=++generation;last=Date.now();pending=true;
   try{
    const info=await api('/server-update/check',{method:'POST',body:'{}',signal:AbortSignal.timeout(20000)},csrf);
    if(!stopped&&generation===id)accept(info);
   }catch{if(!stopped&&generation===id){window.clearTimeout(retry);retry=window.setTimeout(check,30000)}}finally{pending=false}
  }
  window.addEventListener('spire:verified-update',verified);
  window.addEventListener('pageshow',check);
  const timer=window.setInterval(check,60000);
  document.addEventListener('visibilitychange',check);window.addEventListener('focus',check);
  const online=()=>{last=0;void check()};window.addEventListener('online',online);void check();
  return()=>{stopped=true;window.removeEventListener('spire:verified-update',verified);window.removeEventListener('pageshow',check);window.clearTimeout(retry);clearInterval(timer);window.clearTimeout(expiry);document.removeEventListener('visibilitychange',check);window.removeEventListener('focus',check);window.removeEventListener('online',online)};
 },[csrf]);
 if(account&&!demo||!notice||dismissed===notice.id||(!demo&&!csrf))return null;
 const key=`spire:announcement:dismissed:${notice.id}`;
 try{if(localStorage.getItem(key)==='1')return null}catch{/* session only */}
 return createPortal(<aside className="spire-release-notice" aria-label="Spire announcement">
  <div role="status"><strong>{notice.title}</strong><p>{notice.message}</p>
   {!demo&&<button type="button" className="review-server-update" aria-label="Review update" onClick={review}>Review</button>}
  </div>
  <button type="button" aria-label="Dismiss announcement" onClick={()=>{setDismissed(notice.id);try{localStorage.setItem(key,'1')}catch{/* session only */}}}>×</button>
 </aside>,document.body);
}