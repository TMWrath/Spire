import DOMPurify,{type Config} from 'dompurify';
const prefix='/api/attachment?path=';
export const mediaPath=(path:string)=>prefix+encodeURIComponent(path);
let resolver:(path:string)=>string=mediaPath;
export const attachmentUrl=(path:string)=>resolver(path);
let localBytes:((path:string)=>Promise<Blob>|undefined)|undefined;
export const setAttachmentResolver=(next:(path:string)=>string,read?:typeof localBytes)=>{resolver=next;localBytes=read;};
// Media elements can display object URLs, but fetch(blob:) is not allowed by
// the web CSP. Read the scoped bytes directly for export and transcription.
export async function attachmentBytes(path:string,signal?:AbortSignal){
 signal?.throwIfAborted();
 const local=localBytes?.(path);
 if(local){const bytes=await local;signal?.throwIfAborted();return bytes;}
 const response=await fetch(mediaPath(path),{signal});
 if(!response.ok)throw Error('Unable to read this workspace attachment.');
 return response.blob();
}

// Keep ordinary path URLs until after sanitization. Never whitelist an
// arbitrary blob: URL supplied in a Markdown file, or serialize one to disk.
export function sanitizeMedia(html:string,config:Config={}){
 DOMPurify.addHook('afterSanitizeAttributes',node=>{
  if(!['IMG','AUDIO','VIDEO','SOURCE','A'].includes(node.nodeName))return;
  const attr=node.nodeName==='A'?'href':'src',url=node.getAttribute(attr);
  if(!url?.startsWith(prefix))return;
  try{
   const resolved=attachmentUrl(decodeURIComponent(url.slice(prefix.length)));
   if(resolved.startsWith('blob:'))node.setAttribute(attr,resolved);
  }catch{/* Leave malformed paths inert. */}
 });
 try{return DOMPurify.sanitize(html,config);}
 finally{DOMPurify.removeHook('afterSanitizeAttributes');}
}
