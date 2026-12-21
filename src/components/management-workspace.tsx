'use client';
import {useState,useEffect} from 'react';
import type {ManagerReport} from '@/lib/ai-manager';
import type {ClosingView} from '@/lib/daily-close';
import {Closing} from '@/app/ai-manager/yonetim/closing';
import {Setup} from '@/app/ai-manager/yonetim/setup';
import {ManagerNav} from './manager-nav';
import {ManagerReportBody} from './manager-report';
import {usePanelRefresh} from '@/lib/panel-refresh';
import '@/app/ai-manager/style.css';
import '@/app/ai-manager/yonetim/closing.css';

type Finance={setup:true}|{setup:false;view:ClosingView;today:string;username?:string};
type Result={report:ManagerReport}|{finance:Finance};

export default function ManagementWorkspace({section,onSection}:{section:'aiManager'|'management';onSection:(next:'aiManager'|'management')=>void}){
  const [request,setRequest]=useState({query:''});
  const [result,setResult]=useState<Result|null>(null);
  const [error,setError]=useState('');
  const finance=section==='management';
  const [reportQuery,remember]=useState('');
  const nav=<ManagerNav finance activeFinance={finance} query={reportQuery} navigate={(open,query)=>{
    const next=open?'management':'aiManager';
    if(section!==next)onSection(next);
    load(open?'':query,open);
  }}/>;
  function load(query:string,isFinance=finance){
    if(!isFinance)remember(query);
    setError('');setResult(null);setRequest({query});
  }
  usePanelRefresh(section,async()=>load(request.query));
  useEffect(()=>{
    const controller=new AbortController();
    async function run(){
      try{
        const path=finance?'/api/ai-manager/closing':'/api/ai-manager';
        const res=await fetch(path+'?'+request.query,{cache:'no-store',signal:controller.signal});
        const data=await res.json();
        if(controller.signal.aborted)return;
        if(!res.ok){setError(data.error||'Veri alınamadı.');return;}
        if(!finance)remember(new URLSearchParams(Object.entries(data.query).map(([k,v])=>[k,String(v)])).toString());
        setResult(finance?{finance:data}:{report:data});
      }catch{if(!controller.signal.aborted)setError('Bağlantıyı kontrol edin.');}
    }
    void run();
    return ()=>controller.abort();
  },[finance,request]);
  function content(){
  if(error)return <div role="alert">{error} <button onClick={()=>load(request.query)}>Tekrar dene</button>
    <button onClick={()=>load('')}>Filtreleri sıfırla</button></div>;
  if(!result||finance!==('finance' in result))return <p role="status">Yükleniyor…</p>;
  if('finance' in result){
    const data=result.finance;
    const refresh=()=>load(request.query);
    if(data.setup)return <div className="closebook"><h1>Finans</h1><Setup initial onSaved={refresh}/></div>;
    return <>
      
      <Closing view={data.view} today={data.today} owner onDay={day=>load(new URLSearchParams({day}).toString())}/>
      <div className="closebook"><Setup initial={false} username={data.username} onSaved={refresh}/></div>
    </>;
  }
  return <div
    onClick={event=>{
      const link=(event.target as Element).closest('a');
      if(!link||link.target||link.pathname!=='/ai-manager'||link.origin!==location.origin)return;
      event.preventDefault();
      load(link.search.slice(1));
    }}
    onSubmit={event=>{
      event.preventDefault();
      const params=new URLSearchParams();
      new FormData(event.target as HTMLFormElement).forEach((v,k)=>params.set(k,String(v)));
      load(params.toString());
    }}>
    <ManagerReportBody q={result.report.query} data={result.report}/>
  </div>;
  }
  return <div className="ai-manager" style={{minHeight:0,padding:0}}>
    {nav}
    {content()}
  </div>;
}
