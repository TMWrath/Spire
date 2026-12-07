export type Section={heading:string;body:string};
// Keep the original Markdown bytes outside the edited widget, including frontmatter.
export function wikiSections(body:string):Section[]{
 const result:Section[]=[];let start=0,heading='',fence='',richEnd=-1;
 for(const m of body.matchAll(/[^\n]+/g)){
  const line=m[0],at=m.index!;if(at<=richEnd)continue;
  const widget=/^<!-- spire-wiki:(rich-text|list|attributes) -->$/.exec(line);
  if(!fence&&widget){richEnd=body.indexOf(`\n<!-- /spire-wiki:${widget[1]} -->`,at+line.length)+1;if(richEnd>0)continue;richEnd=-1;}
  const marker=/^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
  if(marker){if(!fence)fence=marker[1];else if(marker[1][0]===fence[0]&&marker[1].length>=fence.length&&!marker[2].trim())fence='';continue;}
  if(fence||!/^ {0,3}#{1,3}[ \t]+\S/.test(line)||(/^ {0,3}###\s/.test(line)&&!/^ {0,3}#{2,3}\s/.test(heading)))continue;
  if(heading||at>start)result.push({heading,body:body.slice(start,at)});
  const end=at+line.length+Number(body[at+line.length]==='\n');heading=body.slice(at,end);start=end;
 }
 if(heading||start<body.length||!result.length)result.push({heading,body:body.slice(start)});return result;
}
