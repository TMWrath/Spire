import React,{useState} from 'react';
import {api} from './sync';
import type {SpellingOccurrence} from './spell-review';

type Finding=SpellingOccurrence & {suggestions:string[]};
type Result={snapshot:string;findings:Finding[]};
export function SpellReview({text,csrf,apply}:{text:string;csrf:string;apply:(snapshot:string,finding:Finding,replacement:string)=>void}){
 const [result,setResult]=useState<Result|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const stale=!!result&&result.snapshot!==text;
 async function check(){setBusy(true);setError('');try{const snapshot=text;const value=await api('/spell-check',{method:'POST',body:JSON.stringify({text:snapshot})},csrf);setResult({snapshot,findings:value.findings});}catch(e){setResult(null);setError((e as Error).message||'Spell check is unavailable.');}finally{setBusy(false);}}
 async function add(word:string){setBusy(true);setError('');try{await api('/spell-dictionary',{method:'POST',body:JSON.stringify({word})},csrf);setResult(r=>r&&({...r,findings:r.findings.filter(f=>f.word.toLocaleLowerCase()!==word.toLocaleLowerCase())}));}catch(e){setError((e as Error).message||'Could not add the word.');}finally{setBusy(false);}}
 return <section role="tabpanel" aria-label="Review" className="spell-review"><h2>Review</h2><p>Spell check runs on your server. Suggestions never change your writing unless you choose one.</p><button disabled={busy} onClick={()=>void check()}>Check spelling</button>{error&&<p role="alert">{error==='Forbidden'?'Enable AI features and Spell check in Settings first.':error}</p>}{stale&&<p role="status">The file changed since this check. Check spelling again before applying suggestions.</p>}{result&&!stale&&<>{result.findings.length===0?<p>No questionable words found.</p>:result.findings.map((f,i)=><article className="spell-finding" key={`${f.start}:${f.end}`}><strong>{f.word}</strong><p>{result.snapshot.slice(Math.max(0,f.start-35),f.start)}<b>{f.word}</b>{result.snapshot.slice(f.end,Math.min(result.snapshot.length,f.end+35))}</p><div>{f.suggestions.map(s=><button key={s} disabled={busy} onClick={()=>{apply(result.snapshot,f,s);setResult(null);}}>{s}</button>)}</div><button disabled={busy} onClick={()=>setResult(r=>r&&({...r,findings:r.findings.filter((_,index)=>index!==i)}))}>Ignore</button><button disabled={busy} onClick={()=>void add(f.word)}>Add to dictionary</button></article>)}</>}</section>;
}
