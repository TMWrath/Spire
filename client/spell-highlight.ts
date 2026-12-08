import type {SpellingOccurrence} from './spell-review';

/** Highlight a finding without changing the draft or opening the mobile keyboard. */
export function highlightSpelling(snapshot:string,finding:SpellingOccurrence):boolean {
 const registry=(CSS as typeof CSS & {highlights?:Map<string,unknown>}).highlights;
 registry?.delete('spell-review');
 if(snapshot.slice(finding.start,finding.end)!==finding.word)return false;
 const source=document.querySelector<HTMLTextAreaElement>('textarea[aria-label="Markdown source"]');
 if(source&&source.value===snapshot){source.focus({preventScroll:true});source.setSelectionRange(finding.start,finding.end);source.scrollIntoView({block:'nearest'});return true;}
 const root=document.querySelector<HTMLElement>('.document-writing-surface');
 const HighlightClass=(window as unknown as {Highlight?:new (...ranges:Range[])=>unknown}).Highlight;
 if(!root||!registry||!HighlightClass)return false;
 const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT),nodes:Text[]=[];let n:Node|null;
 while((n=walker.nextNode()))nodes.push(n as Text);
 const rendered=nodes.map(node=>node.data).join('');
 const indices=(text:string)=>{const out:number[]=[];let pos=0;while((pos=text.indexOf(finding.word,pos))!==-1){out.push(pos);pos+=finding.word.length;}return out;};
 const original=indices(snapshot),visible=indices(rendered),index=original.indexOf(finding.start);
 // Do not guess if markup, hidden content, or a stale editor makes the mapping ambiguous.
 if(index<0||original.length!==visible.length)return false;
 const start=visible[index],end=start+finding.word.length;let offset=0;let from:Text|undefined,to:Text|undefined,fromOffset=0,toOffset=0;
 for(const node of nodes){const next=offset+node.data.length;if(!from&&start>=offset&&start<next){from=node;fromOffset=start-offset;}if(end>offset&&end<=next){to=node;toOffset=end-offset;break;}offset=next;}
 if(!from||!to)return false;
 const range=document.createRange();range.setStart(from,fromOffset);range.setEnd(to,toOffset);
 registry.set('spell-review',new HighlightClass(range));from.parentElement?.scrollIntoView({block:'center',inline:'nearest'});return true;
}
export function clearSpellingHighlight(){(CSS as typeof CSS & {highlights?:Map<string,unknown>}).highlights?.delete('spell-review');}
