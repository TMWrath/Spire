import {documentLists} from './document-structures';
export const recipeSections=['Ingredients','Instructions'] as const;
export type RecipeSection=typeof recipeSections[number];
const flag='<!-- spire:list-type recipe -->';
export const isRecipe=(s:string)=>/^<!-- spire:list-type recipe -->\r?$/m.test(s);
function sectionAt(s:string,name:RecipeSection){return new RegExp(`^## ${name}[ \\t]*\\r?$`,'m').exec(s)?.index??-1;}
export function setRecipe(s:string,on:boolean){
 if(isRecipe(s)===on)return s;
 if(!on)return s.replace(/^<!-- spire:list-type recipe -->\r?\n?/m,'');
 const lists=documentLists(s);const at=lists[0]?.start??s.length;
 if(sectionAt(s,'Ingredients')<0){const first=sectionAt(s,'Instructions');const i=first<0?at:Math.min(first,at);s=s.slice(0,i)+'\n## Ingredients\n\n'+s.slice(i);}
 if(sectionAt(s,'Instructions')<0)s+='\n\n## Instructions\n';
 return s.replace(/^## Ingredients[ \t]*\r?$/m,h=>flag+'\n'+h);
}
export function recipeRows(s:string,name:RecipeSection){const ingredients=sectionAt(s,'Ingredients'),steps=sectionAt(s,'Instructions');return documentLists(s).flatMap(list=>{let pos=list.end;return list.items.map((_,i)=>{const start=s.lastIndexOf('\n',pos-1)+1;const raw=s.slice(start,pos);const row={start,end:pos,raw,checked:/^\s*[-*+] \[[xX]\]/.test(raw),text:list.items[list.items.length-1-i].text};pos=start-1;return row;}).reverse();}).filter(r=>(steps>=0&&r.start>steps&&(ingredients<steps||r.start<ingredients)?'Instructions':'Ingredients')===name);}
export function appendRecipeRow(s:string,name:RecipeSection,value:string){const i=sectionAt(s,name);if(i<0||!value.trim())return s;const boundary=s.indexOf('\n### ',i);const rows=recipeRows(s,name).filter(row=>boundary<0||row.start<boundary);const next=s.indexOf('\n',i);const at=rows.at(-1)?.end??(next<0?s.length:next);return s.slice(0,at)+(rows.length?'\n':'\n\n')+(name==='Ingredients'?'- [ ]':`${rows.length+1}.`)+' '+value.trim().replace(/[\r\n]+/g,' ')+s.slice(at);}