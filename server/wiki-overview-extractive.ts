import {wikiSections} from '../shared/wiki-sections.ts';

// Keep user-authored prose as evidence. The model chooses numbered sentences;
// it cannot insert new assertions or modify the sentences it selects.
const clean=(text:string)=>text.replace(/<!-- spire-wiki-fold:(?:on|off) -->\s*/g,'').replace(/<!--\s*\/?spire-wiki:(?:rich-text|text|markdown)\s*-->/g,'').trim();
const unsafe=(s:string)=>/\b(?:injur(?:y|ies|ed)|illness|disease|diagnos(?:is|ed)|medical|surgery|surgical|hospital|medication|cancer|pregnan(?:t|cy)|divorc(?:e|ed)|ex[- ](?:husband|wife|partner|boyfriend|girlfriend))\b/i.test(s);
export function overviewEvidence(text:string){
 const body=text.replace(/^<!-- spire-wiki-picture -->\s*[\s\S]*?<!-- \/spire-wiki-picture -->\s*/,'');
 const sections=wikiSections(body);let overview='';const groups:string[][]=[];
 for(let i=0;i<sections.length;i++){
  const sentences:string[]=[];groups.push(sentences);
  const section=sections[i]!;const heading=section.heading.trim().replace(/^#{1,3}\s+/,'').replace(/\s+#+$/,'');
  const isOverview=(i===0&&!section.heading)||heading.toLowerCase()==='overview';
  if(isOverview){const value=clean(section.body);if(value&&!/<!--\s*spire-wiki:(?!rich-text|text|markdown)/.test(value))overview+=`${overview?'\n\n':''}${value}`;continue;}
  const widget=/<!--\s*spire-wiki:(list|attributes|infobox)\s*-->/.exec(section.body)?.[1];
  const decode=(s:string)=>s.replace(/&#(\d+);/g,(_,n)=>Number(n)<128?String.fromCharCode(Number(n)):_).trim();
  const addPair=(label:string,value:string)=>{label=decode(label);value=decode(value);const item=`${label}: ${value}`;if(label&&value&&item.length<=500&&!unsafe(item)&&!overview.includes(item))sentences.push(item);};
  if(widget==='attributes'){let label='';for(const line of section.body.split(/\r?\n/)){const h=/^###\s+(.+)$/.exec(line);if(h){label=h[1];continue;}const entry=/^-\s+(.+)$/.exec(line);if(entry)addPair(label,entry[1]);}continue;}
  if(widget==='infobox'){for(const line of section.body.split(/\r?\n/)){const cells=line.split('|').slice(1,-1).map(s=>s.trim());if(cells.length===2&&!/^[-: ]+$/.test(cells[0])&&!(cells[0]==='Label'&&cells[1]==='Value'))addPair(cells[0],cells[1]);}continue;}
  // Skip media and tables: their source may contain paths or UI metadata.
  if(/<!--\s*spire-wiki:(?:image|gallery|table|text-image|image-text)/.test(section.body))continue;
  let inFence=false;
  for(const line of clean(section.body).split(/\r?\n/)){
   if(/^\s*(```|~~~)/.test(line)){inFence=!inFence;continue;}if(inFence)continue;
   const value=line.trim();if(!value||/^(?:<!--|!\[|\||\{|\}|\[\^|#{1,6}\s)/.test(value))continue;
   const isList=/^(?:[-*+]\s+|\d+[.)]\s+)/.test(value);
   const prose=value.replace(/^[-*+]\s+|^\d+[.)]\s+/,'');
   if(isList && heading && !/[.!?]$/.test(prose) && prose.length<=120){addPair(heading,prose);continue;}
   for(const item of prose.split(/(?<=[.!?])\s+(?=[\p{Lu}\p{N}"“])/u)){
    const sentence=item.trim();if(sentence.length>=12&&sentence.length<=500&&!unsafe(sentence)&&!overview.includes(sentence))sentences.push(sentence);
   }
  }
 }
 return {overview,sentences:[...new Set(groups.flat())],groups};
}
export function interleaveOverviewSections(groups:string[][]){const result:string[]=[];const seen=new Set<string>();for(let i=0;i<Math.max(0,...groups.map(g=>g.length));i++)for(const group of groups){const item=group[i];if(item&&!seen.has(item)){seen.add(item);result.push(item);}}return result;}
export async function selectAcrossOverviewSections(groups:string[][],choose:(values:string[])=>Promise<string[]>){
 let calls=0;const reduce=async(source:string[])=>{let candidates=[...new Set(source)],rounds=0;do{if(++rounds>8)throw Error('Overview work limit exceeded');const batches:string[][]=[];let batch:string[]=[],size=0;for(const item of candidates){const bytes=Buffer.byteLength(item,'utf8')+16;if(bytes>1500)throw Error('Overview evidence exceeds the model limit');if(batch.length&&size+bytes>1500){batches.push(batch);batch=[];size=0;}batch.push(item);size+=bytes;}if(batch.length)batches.push(batch);const next:string[]=[];for(const b of batches){if(++calls>32)throw Error('Overview work limit exceeded');next.push(...await choose(b));}if(next.length<=3)return next;if(next.length>=candidates.length)throw Error('Overview reduction failed');candidates=next;}while(candidates.length);return [];};
 const selections:string[][]=[];for(const group of groups)if(group.length)selections.push(await reduce(group));
 const representatives=selections.map(g=>g[0]).filter((s):s is string=>!!s);if(representatives.length>3)return reduce(representatives);
 const result=[...new Set(representatives)];if(selections.length===1)for(const item of selections[0]!)if(result.length<3&&!result.includes(item))result.push(item);return result;
}
export function selectOverview(sentences:string[],selected:number[],limit=3){return [...new Set(selected)].filter(n=>Number.isInteger(n)&&n>=1&&n<=sentences.length).slice(0,limit).map(n=>sentences[n-1]!);}
