'use client';
import Link from 'next/link';
import {usePathname,useSearchParams} from 'next/navigation';
import {useEffect,useState} from 'react';
import {views} from './manager-views';

export function StandaloneNav({finance,admin}:{finance:boolean;admin:boolean}){
  const path=usePathname(),params=useSearchParams();
  const [last,setLast]=useState('');
  const inFinance=path.endsWith('/yonetim');
  const query=params.toString();
  useEffect(()=>{if(!inFinance)setLast(query);},[inFinance,query]);
  return <ManagerNav finance={finance} admin={admin} activeFinance={inFinance} query={inFinance?last:query}/>;
}

export function ManagerNav({finance,admin,activeFinance,query,navigate}:{
  finance:boolean;admin?:boolean;activeFinance:boolean;query:string;navigate?:(finance:boolean,query:string)=>void;
}){
  const params=new URLSearchParams(query);
  const active=activeFinance?'finance':params.get('view')||'menu';
  function item(id:string,label:string){
    const isFinance=id==='finance';
    const next=new URLSearchParams(params);
    next.set('view',id);
    next.set('page','1');
    const href=isFinance?'/ai-manager/yonetim':'/ai-manager?'+next.toString();
    const current=active===id?'page':undefined;
    return navigate?<a key={id} href={href} aria-current={current} onClick={e=>{
      if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
      e.preventDefault();
      if(!isFinance||!activeFinance)navigate(isFinance,next.toString());
    }}>{label}</a>:<Link key={id} href={href} prefetch={false} scroll={false} aria-current={current}
      onClick={e=>{if(isFinance&&activeFinance)e.preventDefault();}}>{label}</Link>;
  }
  return <nav className="ai-nav" aria-label="AI Manager raporları">
    {finance&&item('finance','Finans')}
    {views.map(([id,label])=>item(id,label))}
    {admin&&<a href="/admin">Yönetim Paneli</a>}
  </nav>;
}
