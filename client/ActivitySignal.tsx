import {useLayoutEffect,useMemo,useRef,useState,type CSSProperties} from 'react';
import type {Note} from '../shared/model';
import './activity-signal.css';

const key=(d:Date)=>`${d.getFullYear()}-${d.getMonth()+1}-${d.getDate()}`;
const month=new Intl.DateTimeFormat(undefined,{month:'short'});
const label=new Intl.DateTimeFormat(undefined,{dateStyle:'full'});
export function ActivitySignal({notes,onOpen}:{notes:Note[];onOpen:(note:Note)=>void}){
 const rail=useRef<HTMLDivElement>(null);
 const [day,setDay]=useState<Date>();
 const today=key(new Date());
 const {dates,files,active}=useMemo(()=>{
  const now=new Date();now.setHours(23,59,59,999);const start=new Date(now.getFullYear(),now.getMonth(),now.getDate()-364,12);
  start.setDate(start.getDate()-((start.getDay()+6)%7));
  const dates:Date[]=[];for(const d=new Date(start);d<=now;d.setDate(d.getDate()+1))dates.push(new Date(d));
  const allowed=new Set(dates.map(key)),files=new Map<string,Map<string,Note>>();
  for(const note of notes){if(note.deleted)continue;let previous:string|undefined;
   for(const rev of [...note.history,note].sort((a,b)=>a.rev-b.rev)){
    if(rev.deleted||rev.content===previous)continue;previous=rev.content;
    const date=key(new Date(rev.time));if(!allowed.has(date))continue;
    if(!files.has(date))files.set(date,new Map());files.get(date)!.set(note.id,note);
   }
  }
  return {dates,files,active:files.size};
 },[notes,today]);
 useLayoutEffect(()=>{const el=rail.current;if(el)el.scrollLeft=el.scrollWidth;},[]);
 const weeks=Math.ceil(dates.length/7);
 const selected=day?[...(files.get(key(day))?.values()??[])]:[];
 return <section className="activity-signal" aria-label="Activity calendar">
  <h2>Activity</h2><p><strong>{active}</strong> active {active===1?'day':'days'} · Past year</p>
  <div className="signal-calendar"><div className="signal-weekdays" aria-hidden="true"><span>Mon</span><span>Wed</span><span>Fri</span></div><div className="signal-rail" ref={rail} tabIndex={0} aria-label="Activity dates; scroll horizontally to browse" style={{'--signal-weeks':weeks} as CSSProperties}>
   <div className="signal-months" aria-hidden="true">{dates.map((d,i)=>i===0||d.getDate()===1?<span key={key(d)} style={{gridColumn:Math.floor(i/7)+1}}>{month.format(d)}</span>:null)}</div>
   <div className="signal-days">{dates.map(d=>{const id=key(d),count=files.get(id)?.size??0,text=`${label.format(d)}: ${count} ${count===1?'file':'files'}`;return <button type="button" key={id} data-level={Math.min(4,count)} tabIndex={count||id===today?0:-1} title={text} aria-label={text} aria-pressed={day?key(day)===id:false} onClick={()=>setDay(d)}/>;})}</div>
  </div></div>
  <div className="signal-legend" aria-label="Activity intensity from less to more">Less {[0,1,2,3,4].map(n=><i key={n} data-level={n}/>)} More</div>
  {day&&<div className="signal-details"><strong>{label.format(day)}</strong>{selected.length?<ul key={key(day)} tabIndex={0} aria-label="Files edited on this day">{selected.map(note=><li key={note.id}><button type="button" onClick={()=>onOpen(note)}>{note.path.replace(/\.md$/i,'')}</button></li>)}</ul>:<p>No saved file activity.</p>}</div>}
 </section>;
}
