import React from 'react';
import {Home} from 'lucide-react';

export function FileBreadcrumb({index,title,onIndex}:{index:string;title:string;onIndex:()=>void}){
 return <nav className="wiki-crumb" aria-label={`${index} breadcrumb`}><button type="button" onClick={onIndex}><Home size={16}/>{' '}{index}</button><span aria-hidden="true">/</span><span aria-current="page">{title}</span></nav>;
}

export function FileHeading({title,children,className=''}:{title?:React.ReactNode;children?:React.ReactNode;className?:string}){
 return <header className={`file-heading ${className}`}>{title!=null&&<h1>{title}</h1>}{children}</header>;
}
