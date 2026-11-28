import React,{useState} from 'react';
import './account-settings.css';
import {api} from './sync';
export function PasswordChange({csrf,beforeLeave}:{csrf:string;beforeLeave:()=>Promise<boolean>}){
 const [error,setError]=useState(''),[busy,setBusy]=useState(false);
 return <section className="account-password"><h2>Change password</h2><p>Choose a new password for your account.</p><form className="account-password-form" onSubmit={async e=>{e.preventDefault();if(busy)return;const data=new FormData(e.currentTarget);setError('');if(data.get('newPassword')!==data.get('confirm')){setError('New passwords do not match.');return;}setBusy(true);try{if(!await beforeLeave())return;await api('/profile/password',{method:'POST',body:JSON.stringify(Object.fromEntries(data))},csrf);window.location.reload();}catch(err){setError(err instanceof Error?err.message:'Change failed.');}finally{setBusy(false);}}}>
 {([['current','Current password'],['newPassword','New password'],['confirm','Confirm new password']] as const).map(([name,label])=><label key={name}>{label}<input style={{width:'100%',boxSizing:'border-box'}} name={name} type="password" autoComplete={name==='current'?'current-password':'new-password'} minLength={name==='current'?undefined:12} maxLength={256} required/></label>)}
 <small>Use 12–256 characters. Changing your password signs out every session, including this one.</small>{error&&<p role="alert">{error}</p>}<button disabled={busy}>Change password and sign out</button></form></section>;
}
