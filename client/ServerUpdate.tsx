import React,{useEffect,useState} from 'react';
import {api} from './sync';

function UpdateProgress({label,max=1,value,children}:{label:string;max?:number;value?:number;children:React.ReactNode}){
 return <div role="status"><progress aria-label={label} style={{width:'100%',accentColor:'currentColor'}} max={max} value={value}/>{children}</div>;
}

type Release={version:string;notes:string;confirmation:string;expires:number};
const recovery='Manual recovery required. Keep the server data and recovery journal intact. Contact the server operator.';
export function ServerUpdate({csrf,beforeLeave,review}:{csrf:string;beforeLeave:()=>Promise<boolean>;review?:{current:boolean}}){
 const [release,setRelease]=useState<Release|null>(null),[message,setMessage]=useState(''),[busy,setBusy]=useState(false),[waiting,wait]=useState('');
 const call=(action:string,body={})=>api('/server-update/'+action,{method:'POST',body:JSON.stringify(body)},csrf);
 async function check(){
  setBusy(true);setRelease(null);setMessage('Checking server…');
  try{
   const status=await call('status');
   if(status.result==='recovery'){setMessage(recovery);return}
   if(status.result==='updating'){setMessage(status.phase);wait(status.confirmation);return}
   const info=await call('check');
   window.dispatchEvent(new CustomEvent('spire:verified-update',{detail:info}));
   setMessage(`${info.channel==='spire-server/stable'?'GitHub stable':'NasPi test · Forgejo'} · Installed: ${info.version}`+(!info.release?' · Up to date':!info.approved?' · Awaiting operator approval':''));
   if(info.approved)setRelease(info.release);
  }catch{setMessage('Could not verify updates. Check the updater and signed release feed.')}
  finally{setBusy(false)}
 }
 useEffect(()=>{void check()},[csrf]);
 useEffect(()=>{
  if(!review?.current||busy||!message)return;
  const frame=requestAnimationFrame(()=>{
   const target=document.querySelector<HTMLElement>('#server-updates aside button, #server-updates [role="status"]');
   const button=document.querySelector<HTMLButtonElement>('#server-updates aside button');
   (button??target)?.scrollIntoView({block:'center'});button?.focus({preventScroll:true});review.current=false;
  });return()=>cancelAnimationFrame(frame);
 },[busy,message,release,review]);
 useEffect(()=>{
  if(!waiting||busy)return;
  let cancelled=false,timer:ReturnType<typeof setTimeout>;
  const end=Date.now()+35*60000;
  async function reconnect(){
   try{
    const status=await call('status');if(cancelled)return;
    if(status.result==='recovery'){setMessage(recovery);wait('');return}
    if(status.result!=='updating'){
     if(status.installed===waiting){location.reload();return}
     setMessage(status.result==='failed'?'Update failed. The previous server is available. Check again before retrying.':'Update not confirmed. Check again before retrying.');wait('');return;
    }
    setMessage(status.phase||'Updating server…');
   }catch{if(!cancelled)setMessage('Server disconnected during update. Reconnecting…')}
   if(cancelled)return;
   if(Date.now()<end)timer=setTimeout(reconnect,2000);
   else{wait('');setMessage('Reconnect timed out. Check server status before retrying.')}
  }
  timer=setTimeout(reconnect,1000);return()=>{cancelled=true;clearTimeout(timer)};
 },[waiting,csrf,busy]);
 async function install(){
  if(!release||busy||waiting)return;
  setBusy(true);
  try{
   if(!await beforeLeave()||!window.confirm(`Install Spire Server ${release.version}? The server will briefly disconnect while Spire backs up your data and checks the replacement.`))return;
   setRelease(null);setMessage('Updating server. Waiting to reconnect…');
   wait(release.confirmation);
   try{await call('install',{confirmation:release.confirmation})}catch{setMessage('Checking whether the update started…')}
  }catch{setMessage('Save your changes before updating.')}
  finally{setBusy(false)}
 }
 return <><section id="server-updates" className="account-password"><h2>Server updates</h2>
  <button disabled={busy||!!waiting} onClick={()=>void check()}>Check for updates</button>
  {waiting?<UpdateProgress label="Server update in progress">{message||'Updating server…'}</UpdateProgress>:<p role="status">{message}</p>}
  {release&&<aside><strong>Server update available: {release.version}</strong><p style={{whiteSpace:'pre-wrap'}}>{release.notes}</p><button disabled={busy||!!waiting} onClick={()=>void install()}>Review and install</button></aside>}
 </section><AndroidUpdate/></>;
}
function AndroidUpdate(){
 const code=Number(navigator.userAgent.match(/SpireAndroid\/(\d+)/)?.[1]);
 const [message,setMessage]=useState(''),[busy,setBusy]=useState(false);
 const [release,setRelease]=useState<{version:string;notes:string;hash:string;size:number}|null>(null);
 const [transfer,setTransfer]=useState({phase:'checking',done:0,total:0});
 const [attempt,restart]=useState(0);
 useEffect(()=>{if(code>=5)void check();},[code]);
 useEffect(()=>{
  if(!release||code<5)return;
  let closed=false,timer=0;
  async function poll(){
   try{
    const response=await fetch('/api/android-app/local/'+release!.hash,{cache:'no-store'});
    if(!response.ok)throw Error();
    const state=await response.json();if(closed)return;
    setTransfer(state);
    if(['checking','downloading','busy'].includes(state.phase))timer=window.setTimeout(poll,200);
   }catch{if(!closed)setTransfer({phase:'failed',done:0,total:0});}
  }
  timer=window.setTimeout(poll,attempt?250:0);
  return ()=>{closed=true;clearTimeout(timer);};
 },[release,attempt,code]);
 const {phase,done}=transfer,total=transfer.total>0?transfer.total:release?.size||0;
 const pending=['checking','downloading','busy'].includes(phase);
 if(!code)return null;
 async function check(){
  setTransfer({phase:'checking',done:0,total:0});setRelease(null);setBusy(true);setMessage('Checking Android app…');
  try{
   const response=await fetch('/api/android-app/release',{cache:'no-store',redirect:'error'});
   if(!response.ok)throw Error();
   const next=await response.json();
   if(!Number.isSafeInteger(next.code)||!/^[0-9a-f]{64}$/.test(next.hash))throw Error();
   if(next.code>code){setRelease(next);setMessage('');}
   else setMessage('Android app is up to date.');
  }catch{setMessage('Cannot check Android updates. Check your connection and sign-in.');}
  finally{setBusy(false);}
 }
 return <section id="android-updates" className="account-password"><h2>Android app updates</h2>
  <p>Installed build {code}</p><button disabled={busy} onClick={check}>Check for updates</button>
  <p role="status">{message}</p>
  {release&&<aside><strong>Spire for Android {release.version}</strong><p>{release.notes}</p>
    {code<5?<button onClick={()=>{location.href='spire-install://app/'+release.hash;}}>Review and install</button>:<>
     {pending&&<UpdateProgress label="APK download" max={total||1} value={phase==='downloading'&&total?done:undefined}>
      {phase==='downloading'?`Downloading${total?' '+Math.floor(100*done/total)+'%':''} · ${(done/1048576).toFixed(1)}${total?' / '+(total/1048576).toFixed(1):''} MB`:phase==='busy'?'Another download is running…':'Checking APK…'}</UpdateProgress>}
     {phase==='failed'&&<p role="alert">Could not verify the download. Try again.</p>}
     {!pending&&<button onClick={()=>{
      const install=phase==='ready';
      setTransfer({phase:install?'checking':'downloading',done:0,total:release.size});restart(n=>n+1);
      location.href='spire-install://'+(install?'app':'download')+'/'+release.hash;
     }}>{phase==='ready'?'Install':'Download'}</button>}
    </>}</aside>}
 </section>;
}