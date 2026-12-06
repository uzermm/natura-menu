'use client';
import {disableDevicePush} from '@/lib/device-push';
import {useEffect,useState} from 'react';
export function AiManagerSession({restricted}:{restricted:boolean}){
 useEffect(()=>{if(restricted)void disableDevicePush().catch(()=>{});},[restricted]);
 const [expired,setExpired]=useState(false),[busy,setBusy]=useState(false);
 useEffect(()=>{let stopped=false,inflight=false;const renew=async()=>{if(stopped||inflight||document.hidden||!navigator.onLine)return;inflight=true;try{const r=await fetch('/api/auth/session',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});if(!stopped&&r.status===401)setExpired(true);}catch{}finally{inflight=false;}};const timer=setInterval(()=>void renew(),5*60*1000),wake=()=>void renew();document.addEventListener('visibilitychange',wake);window.addEventListener('online',wake);return()=>{stopped=true;clearInterval(timer);document.removeEventListener('visibilitychange',wake);window.removeEventListener('online',wake);};},[]);
 return <div className="ai-session">{expired&&<a href="/login">Oturum sona erdi; yeniden giriş yapın.</a>}<button type="button" disabled={busy} onClick={async()=>{setBusy(true);try{const r=await fetch('/api/auth/logout',{method:'POST'});if(r.ok)location.href='/admin/login';else setExpired(true);}catch{setExpired(true);}finally{setBusy(false);}}}>{busy?'Çıkış yapılıyor…':'Çıkış yap'}</button></div>;
}
