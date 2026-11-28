import {randomBytes,scryptSync,timingSafeEqual} from 'node:crypto';
import {z} from 'zod';
import {atomic} from './store.ts';
export const password=z.string().min(12).max(256);
export const derive=(secret:string,salt:string)=>scryptSync(secret,salt,64,{N:32768,r:8,p:1,maxmem:64*1024*1024});
export function verifier(secret:string){const salt=randomBytes(16).toString('hex');return {salt,hash:derive(secret,salt).toString('hex')};}
export type Owner={id:string;username:string;salt:string;hash:string};
export const matches=(secret:string,owner:Owner)=>timingSafeEqual(derive(secret,owner.salt),Buffer.from(owner.hash,'hex'));
export function passwordError(secret:unknown,confirmation:unknown){if(!password.safeParse(secret).success)return 'Use a password of 12–256 characters.';if(secret!==confirmation)return 'New passwords do not match.';}
export function rotate(file:string,auth:{owner?:Owner;sessions:Record<string,{csrf:string;expires:number}>},secret:string){if(!auth.owner?.id||!auth.owner.username||!auth.owner.hash||!auth.owner.salt)throw Error('No valid owner');const next={...auth,owner:{...auth.owner,...verifier(password.parse(secret))},sessions:{}};atomic(file,JSON.stringify(next));return next;}
