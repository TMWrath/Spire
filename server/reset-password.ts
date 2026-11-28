import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {createInterface} from 'node:readline';
import {lock} from './lock.ts';
import {noSymlinks} from './store.ts';
import {matches,passwordError,rotate} from './password.ts';

async function main(){
 if(process.argv.length!==2||!process.stdin.isTTY||!process.stderr.isTTY)throw Error('Use an interactive terminal with no arguments.');
 const root=process.env.SPIRE_DATA??'runtime',file=path.join(root,'auth.json');
 const unlock=lock(root);let restore=()=>{};
 const cleanup=()=>{try{restore();}finally{unlock();}};
 process.once('exit',cleanup);
 for(const signal of ['SIGINT','SIGTERM','SIGHUP','SIGTSTP'] as const)process.once(signal,()=>process.exit(1));
 noSymlinks(file);const auth=JSON.parse(fs.readFileSync(file,'utf8'));if(!auth.owner?.id)throw Error();
 const stty=(arg:string)=>execFileSync('stty',[arg],{stdio:['inherit','pipe','ignore']}).toString().trim();
 const previous=stty('-g');restore=()=>{stty(previous);};stty('-echo');
 const reader=createInterface({input:process.stdin,terminal:false}),lines=reader[Symbol.asyncIterator]();
 try{const ask=async(label:string)=>{process.stderr.write(label);const line=await lines.next();process.stderr.write('\n');if(line.done)throw Error();return line.value;};
 const secret=await ask('New password: '),confirm=await ask('Confirm new password: ');const problem=passwordError(secret,confirm);if(problem||matches(secret,auth.owner)){process.stderr.write((problem??'Choose a different password.')+'\n');throw Error();}
 rotate(file,auth,secret);console.info('Password reset. All sessions revoked.');
 }finally{reader.close();process.stdin.pause();}
}
main().catch(()=>{console.error('Reset unsuccessful. Check the interactive terminal, stopped server, data volume and owner account.');process.exitCode=1;});
