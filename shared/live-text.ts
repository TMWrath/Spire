import * as Y from 'yjs';

/** A room is seeded once by its owner; replicas open from that same encoded state. */
export function seedText(markdown:string){const doc=new Y.Doc();doc.getText('markdown').insert(0,markdown);const state=Y.encodeStateAsUpdate(doc);doc.destroy();return state;}
export class LiveText {
 readonly doc=new Y.Doc(); readonly text=this.doc.getText('markdown');
 constructor(seed:Uint8Array){Y.applyUpdate(this.doc,seed);}
 edit(offset:number,remove:number,insert:string){
  if(!Number.isInteger(offset)||!Number.isInteger(remove)||offset<0||remove<0||offset+remove>this.text.length)throw new RangeError('Invalid edit range');
  const before=Y.encodeStateVector(this.doc);this.doc.transact(()=>{if(remove)this.text.delete(offset,remove);if(insert)this.text.insert(offset,insert);});return Y.encodeStateAsUpdate(this.doc,before);
 }
 apply(update:Uint8Array){Y.applyUpdate(this.doc,update);}
 snapshot(){return Y.encodeStateAsUpdate(this.doc);}
 destroy(){this.doc.destroy();}
}
