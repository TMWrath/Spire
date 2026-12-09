import React from 'react';import {createRoot} from 'react-dom/client';import {ListView} from '../client/ListView';
const content='## Favorite Movies\n\n- Tombstone <!-- spire:list-hero Attachments/hero.jpg -->\n- No artwork\n\n<!-- spire:list-options plain 1 0 bullets -->\n';
const labels=['Year: 2007','Actor: Denzel Washington','Director: Ridley Scott'];
const tagged=location.search==='?tags';
const note={id:'fixture',path:'Lists/Favorite Movies.md',content:tagged?content.replace('<!-- spire:list-hero Attachments/hero.jpg -->',`<!-- spire:list-hero Attachments/hero.jpg --> <!-- spire:list-labels ${encodeURIComponent(JSON.stringify(labels))} -->`):content,deleted:false} as any;
createRoot(document.getElementById('root')!).render(<><div id="normal"><ListView note={note} onSave={async()=>{}} uploadImage={async()=>''}/></div><div id="wiki"><ListView embeddedTitle="Favorite Movies" note={note} onSave={async()=>{}} uploadImage={async()=>''}/></div></>);
