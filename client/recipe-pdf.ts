import {jsPDF} from 'jspdf';
import {metadata} from '../shared/model';
import {audioNoteData} from '../shared/audio-notes';
import {isRecipe,recipeRows,recipeSections} from './recipe-list';
type Photo={jpeg:Uint8Array;width:number;height:number};
export function makeRecipePdf(title:string,content:string,photo?:Photo){return layout(title,content,true,photo);}
export function makeFilePdf(title:string,content:string,photo?:Photo){return layout(title,content,isRecipe(content),photo);}
function layout(title:string,content:string,recipe:boolean,photo?:Photo){
 const doc=new jsPDF();doc.setProperties({title});let y=22;
 function text(value:string,size:number,bold=false){doc.setFont('helvetica',bold?'bold':'normal');doc.setFontSize(size);for(const line of doc.splitTextToSize(value,174)){if(y>278){doc.addPage();y=20;}doc.text(String(line),18,y);y+=size*.47;}}
 text(title,20,true);y+=3;
 if(photo){const scale=Math.min(174/photo.width,65/photo.height);const w=photo.width*scale,h=photo.height*scale;if(y+h>277){doc.addPage();y=20;}doc.addImage(photo.jpeg,'JPEG',(210-w)/2,y,w,h);y+=h+9;}
 if(!recipe){
  const body=metadata(content).body;const audio=audioNoteData(content);if(audio)text('Audio: '+audio.audioPath.split('/').pop(),11);
  let code=false;for(const original of body.split(/\r?\n/)){if(/^\s*(```|~~~)/.test(original)){code=!code;continue;}if(code){text(original,10);continue;}
   const line=original.replace(/<!--\s*spire[\s\S]*?-->/g,'').trimEnd();if(!line){if(!original.trim())y+=2;continue;}
   const heading=/^(#{1,6})\s+(.+)/.exec(line);if(heading){if(heading[2]!==title){y+=2;text(heading[2],heading[1].length===1?16:13,true);}continue;}
   text(line.replace(/^\s*[-*] \[([ xX])\] /,(_,mark)=>mark===' '?'[ ] ':'[x] ').replace(/!\[([^\]]*)\]\(([^)]*)\)/g,(_,alt,path)=>alt||path).replace(/\[([^\]]+)\]\(([^)]*)\)/g,'$1 ($2)'),11);
  }return doc;
 }
 for(const section of recipeSections){if(y>260){doc.addPage();y=20;}text(section,14,true);recipeRows(content,section).forEach((row,i)=>{text((section==='Instructions'?`${i+1}. `:'• ')+row.text,11);y+=1;});y+=5;}return doc;
}
export async function downloadFilePdf(title:string,content:string,hero:unknown){let photo:Photo|undefined;if(typeof hero==='string'&&hero.startsWith('Attachments/')){const {attachmentUrl}=await import('./attachment-urls');const response=await fetch(attachmentUrl(hero));if(!response.ok)throw Error('Could not load cover');const img=await createImageBitmap(await response.blob());try{const scale=Math.min(1,1600/Math.max(img.width,img.height)),canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(img.width*scale));canvas.height=Math.max(1,Math.round(img.height*scale));const ctx=canvas.getContext('2d');if(!ctx)throw Error('Could not prepare recipe photo.');ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);const jpeg=Uint8Array.from(atob(canvas.toDataURL('image/jpeg',.88).split(',')[1]),c=>c.charCodeAt(0));photo={jpeg,width:canvas.width,height:canvas.height};}finally{img.close();}}makeFilePdf(title,content,photo).save((title.replace(/[\\/:*?"<>|]/g,'-')||'Recipe')+'.pdf');}
