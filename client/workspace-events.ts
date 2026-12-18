// Push is a hint, never an authority: all data still goes through the authenticated APIs.
export function watchWorkspace(current:()=>number,refresh:()=>Promise<void>,expired:()=>void){
 const lifetime=new AbortController(),options={signal:lifetime.signal};
 let connection:AbortController|undefined,stream:EventSource|undefined;
 let watchdog:number|undefined,retry:number|undefined;
 let draft=-1;
 const stop=()=>{
  connection?.abort();stream?.close();stream=undefined;
  clearTimeout(watchdog);clearTimeout(retry);
 };
 const connect=()=>{
  stop();if(document.hidden||!navigator.onLine||lifetime.signal.aborted)return;
  const {signal}=connection=new AbortController();
  let previous:number|undefined;
  const receive=async(seq:number)=>{
   if(signal.aborted||previous===seq)return;
   previous=seq;
   window.dispatchEvent(new Event('spire-workspace-change'));
   if(seq===current())return;
   try{await refresh();}catch{if(!signal.aborted)retry=window.setTimeout(connect,1500);}
  };
  // Old servers and proxies that buffer event streams still have authenticated long polling.
  const fallback=async()=>{
   if(signal.aborted)return;
   clearTimeout(watchdog);stream?.close();stream=undefined;
   try{
    const result=await fetch('/api/live/sequence?after='+current()+'&draft='+draft,{cache:'no-store',signal:AbortSignal.any([signal,AbortSignal.timeout(20000)])});
    if(signal.aborted)return;
    if(result.status===401){expired();return;}
    if(!result.ok)throw Error();
    const hint=await result.json();draft=hint.draft??-1;
    await receive(hint.seq);
    if(!signal.aborted)retry=window.setTimeout(connect,200);
   }catch{if(!signal.aborted)retry=window.setTimeout(connect,1500);}
  };
  if(typeof EventSource==='undefined'){void fallback();return;}
  stream=new EventSource('/api/live/events');
  const alive=()=>{clearTimeout(watchdog);watchdog=window.setTimeout(fallback,25000);};
  watchdog=window.setTimeout(fallback,3500);
  stream.addEventListener('ping',()=>{if(!signal.aborted)alive();});
  stream.addEventListener('draft',event=>{
   if(signal.aborted)return;
   draft=Number((event as MessageEvent).data);alive();
   window.dispatchEvent(new Event('spire-workspace-change'));
  });
  stream.addEventListener('expired',()=>{if(!signal.aborted)expired();});
  stream.onmessage=event=>{if(!signal.aborted){alive();void receive(Number(event.data));}};
  stream.onerror=fallback;
 };
 lifetime.signal.addEventListener('abort',stop);
 window.addEventListener('online',connect,options);window.addEventListener('offline',stop,options);
 window.addEventListener('pageshow',connect,options);window.addEventListener('pagehide',stop,options);
 window.addEventListener('spire-resume',connect,options);
 document.addEventListener('visibilitychange',connect,options);
 connect();return lifetime;
}
