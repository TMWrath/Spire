import {mutationSchema} from '../shared/model.ts';
import {randomUUID} from 'node:crypto';
import {z} from 'zod';
import {Store,atomic,HttpError} from './store.ts';
import {LiveText,seedText} from '../shared/live-text.ts';
type Room={epoch:string;rev:number;state:string};
const encode=(v:Uint8Array)=>Buffer.from(v).toString('base64');
export function liveRoom(store:Store,id:string,input?:unknown,actor='owner'){
 z.string().uuid().parse(id);const note=store.state.notes[id];if(!note||note.deleted)throw new HttpError(404,'File unavailable');
 const file='live-'+id+'.json';let room=store.load(file) as Room|undefined;
 if(!room||room.rev!==note.rev){room={epoch:randomUUID(),rev:note.rev,state:encode(seedText(note.content))};atomic(store.file(file),JSON.stringify(room));}
 if(input===undefined)return room;
 const {epoch,update,addTemplates}=z.object({addTemplates:mutationSchema.shape.templateIds,epoch:z.string().uuid(),update:z.string().min(1).max(2000000)}).parse(input);
 if(epoch!==room.epoch)throw new HttpError(409,'File changed outside collaboration. Keep a recovery copy before reopening.');
 const doc=new LiveText(Buffer.from(room.state,'base64'));try{
 doc.apply(Buffer.from(update,'base64'));const content=doc.text.toString();const state=encode(doc.snapshot());if(state.length>4000000||content.length>1000000)throw new HttpError(413,'Collaborative file too large');
 const templateIds=[...new Set([...(note.templateIds??[]),...(actor==='owner'?addTemplates??[]:[])])];let rev=note.rev;if(content!==note.content||templateIds.length!==(note.templateIds??[]).length)rev=store.mutate({op:randomUUID(),id,base:note.rev,path:note.path,content,deleted:false,templateIds},actor).rev;
 room={epoch,rev,state};atomic(store.file(file),JSON.stringify(room));return room;
 }finally{doc.destroy();}
}
