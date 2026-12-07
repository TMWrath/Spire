import dictionary from 'dictionary-en';
import nspell from 'nspell';

const checker=nspell(Buffer.from(dictionary.aff),Buffer.from(dictionary.dic));
export type SpellingFinding={start:number;end:number;word:string;suggestions:string[]};
/** Positions are UTF-16 offsets into the supplied text. */
export async function checkSpelling(text:string,customWords:string[]):Promise<SpellingFinding[]>{
 const custom=new Set(customWords.map(word=>word.toLocaleLowerCase()));
 const findings:SpellingFinding[]=[];
 const suggestions=new Map<string,string[]>();
 let suggestionCalls=0;
 for(const match of text.matchAll(/[\p{L}]+(?:['’][\p{L}]+)*/gu)){
  const word=match[0];
  if(word.length<2||word.length>64||custom.has(word.toLocaleLowerCase())||checker.correct(word))continue;
  const start=match.index;
  let options=suggestions.get(word);
  if(!options){options=word.length<=24&&suggestionCalls<8?(suggestionCalls++,checker.suggest(word).slice(0,12)):[];suggestions.set(word,options);}
  findings.push({start,end:start+word.length,word,suggestions:options});
  if(findings.length>=200)break;
 }
 return findings;
}
