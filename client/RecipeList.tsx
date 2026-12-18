import React,{useState} from 'react';
import {appendRecipeRow,recipeRows,recipeSections} from './recipe-list';
import {documentLists} from './document-structures';
import {metadata} from './PresentedListEditor';
export function RecipeList({content,disabled,readOnly,save}:{content:string;disabled:boolean;readOnly:boolean;save:(s:string)=>Promise<void>}){
 const [folded,fold]=useState<Record<string,boolean>>({});
 const [values,set]=useState<Record<string,string>>({});
 const lists=documentLists(content);
 return <>{recipeSections.map(name=>{
  const ingredients=name==='Ingredients',Rows=ingredients?'ul':'ol';
  const groups=[{title:String(name),index:-1,rows:[] as ReturnType<typeof recipeRows>}];
  for(const row of recipeRows(content,name)){
   const index=lists.findIndex(list=>row.start>=list.start&&row.start<list.end);
   if(index>=0&&content.startsWith('### ',lists[index].start)&&groups.at(-1)!.index!==index)groups.push({title:lists[index].title,index,rows:[]});
   groups.at(-1)!.rows.push(row);
  }
  return <section key={name} aria-label={name}><h2><button type="button" className="subsection-fold parent-fold" aria-expanded={!folded[name]} onClick={()=>fold(prev=>({...prev,[name]:!prev[name]}))}><span aria-hidden="true">{folded[name]?'▸':'▾'}</span>{name}</button></h2>{!folded[name]&&groups.map(({title,index,rows})=>{
   const sub=index>=0,key=JSON.stringify([name,index,title]),closed=sub&&!!folded[key];
   const label=sub?title:ingredients?'ingredient':'instruction';
   return <div key={key} data-subsection={sub}>
    {sub&&<h3><button className="subsection-fold" aria-expanded={!closed} onClick={()=>fold(prev=>({...prev,[key]:!closed}))}>{title}</button></h3>}
    {!closed&&<>{!readOnly&&<form className="list-add-item" onSubmit={async e=>{
     e.preventDefault();const text=values[key]?.trim();if(disabled||!text)return;
     const at=lists[index]?.end;
     await save(sub?content.slice(0,at)+'\n'+(ingredients?'- [ ]':`${rows.length+1}.`)+' '+text+content.slice(at):appendRecipeRow(content,name,text));
     set(prev=>({...prev,[key]:''}));
    }}><input aria-label={`New ${label}`} value={values[key]??''} onChange={e=>set({...values,[key]:e.target.value})} disabled={disabled}/><button disabled={disabled||!values[key]?.trim()}>Add {label}</button></form>}
    <Rows className={ingredients?undefined:'list-markers-numbers'}>{rows.map(row=><li key={row.start}>{ingredients?<label><input type="checkbox" disabled={disabled} checked={row.checked} onChange={e=>{const next=row.raw.replace(/^(\s*)(?:[-*+]\s+\[[ xX]\]|[-*+]|\d+[.)]|[a-z]+[.)])\s+/i,`$1- [${e.target.checked?'x':' '}] `);void save(content.slice(0,row.start)+next+content.slice(row.end));}}/>{row.text.replace(metadata,'')}</label>:row.text.replace(metadata,'')}</li>)}</Rows></>}
   </div>;
  })}</section>;
 })}</>;
}