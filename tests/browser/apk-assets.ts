import {readFileSync} from 'node:fs';
import {unzipSync,strFromU8} from 'fflate';
import type {Page} from './fixtures';

// Browser surrogate only. One side loads the actual signed payload and portal
// CSP. Authentication, uploads, events and ALL other APIs stay on loopback.
let archive:ReturnType<typeof unzipSync>|undefined;
const types:Record<string,string>={html:'text/html',css:'text/css',js:'text/javascript',mjs:'text/javascript',svg:'image/svg+xml',json:'application/json',webmanifest:'application/manifest+json',png:'image/png',webp:'image/webp',ico:'image/x-icon',woff2:'font/woff2',wasm:'application/wasm'};
export async function useApk(page:Page,origin:string){
 if(!process.env.SPIRE_TEST_APK)return;
 if(new URL(origin).hostname!=='127.0.0.1')throw Error('APK checks require the isolated server');
 const files=archive??=unzipSync(readFileSync(process.env.SPIRE_TEST_APK),{filter:f=>f.name.startsWith('assets/')});
 const java=readFileSync('android/src/com/tmwrath/spire/Portal.java','utf8');
 const policy=java.split('String CSP = ')[1].split('private final')[0].match(/"[^"]*"/g)?.map(s=>JSON.parse(s)).join('');
 if(!policy?.includes("connect-src 'self' blob:"))throw Error('Missing portal CSP');
 await page.route('**/*',route=>{
  const url=new URL(route.request().url());
  if(url.origin!==origin)return route.abort();
  if(url.pathname.startsWith('/api/'))return route.continue();
  const name=decodeURIComponent(url.pathname).slice(1)||'index.html',data=files['assets/portal/'+name];
  if(!data)return route.abort();
  return route.fulfill({body:Buffer.from(data),contentType:types[name.split('.').pop()!]??'application/octet-stream',headers:{'Content-Security-Policy':policy,'Cache-Control':'no-cache','X-Content-Type-Options':'nosniff'}});
 });
 return strFromU8(files['assets/export-adapter.js']);
}
