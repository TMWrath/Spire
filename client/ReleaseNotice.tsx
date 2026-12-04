import React, {useState} from 'react';
import {createPortal} from 'react-dom';
import './release-notice.css';

// Give each announcement a new ID so dismissing one never hides future updates.
const update = {id:'update-notices-v1', title:'What’s new in Spire', message:'Spire now shows update announcements here. Dismiss this message whenever you’re ready.'};
const demoWelcome = {id:'demo-welcome-v1', title:'Welcome to the Demo of Spire', message:'Explore the sample workspace to see what Spire can do.'};

export function ReleaseNotice(){
 const notice=import.meta.env.VITE_SPIRE_DEMO==='true'?demoWelcome:update;
 const key=`spire:announcement:dismissed:${notice.id}`;
 const [dismissed,setDismissed]=useState(()=>{try{return localStorage.getItem(key)==='1';}catch{return false;}});
 if(dismissed)return null;
 return createPortal(<aside className="spire-release-notice" aria-label="Spire announcement">
  <div role="status"><strong>{notice.title}</strong><p>{notice.message}</p></div>
  <button type="button" aria-label="Dismiss announcement" onClick={()=>{setDismissed(true);try{localStorage.setItem(key,'1');}catch{/* Keep the notice dismissed for this session. */}}}>×</button>
 </aside>,document.body);
}
