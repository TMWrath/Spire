import {Lexer} from 'marked';
import {attachmentUrl} from './attachment-urls';

export function galleryPreview(image:string,from:string,attachments:string[]){
 const token=Lexer.lexInline(image.trim())[0];
 if(token?.type!=='image')return;
 const href=token.href;
 if(/^https?:\/\//i.test(href))return href;
 if(/^(?:[a-z][a-z\d+.-]*:|\/)/i.test(href))return;
 let path:string;try{path=decodeURIComponent(href.split('#')[0]);}catch{return;}
 const parts=from.split('/').slice(0,-1);
 for(const segment of path.split('/')){if(segment==='..'){if(!parts.length)return;parts.pop();}else if(segment&&segment!=='.')parts.push(segment);}
 const relative=parts.join('/');
 return attachmentUrl(attachments.includes(relative)||!attachments.includes(path)?relative:path);
}
