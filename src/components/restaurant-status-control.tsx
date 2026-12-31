'use client';
import {useEffect,useState} from 'react';
import {Power,RefreshCw} from 'lucide-react';
import {Button} from './ui/button';
import type {RestaurantInfo} from '@/lib/online-status';
type Result={workingStatus:string;version:string;closure?:RestaurantInfo['closure'];verified?:boolean;message?:string};
const choices=[['15','15 dakika kapat'],['30','30 dakika kapat'],['60','1 saat kapat'],['manual','Ben açana kadar kapalı']];
export function RestaurantStatusControl({branchId,info,canEdit,onBusy}:{branchId:string;info?:RestaurantInfo;canEdit:boolean;onBusy:(value:boolean)=>void}){
 const [busy,setBusy]=useState(false),[target,setTarget]=useState<'OPEN'|'CLOSED'|null>(null),[choice,setChoice]=useState('15'),[source,setSource]=useState<Result|null>(null),[requestId,setRequestId]=useState(''),[error,setError]=useState(''),[message,setMessage]=useState(''),[reload,setReload]=useState(false);
 const [lastDuration,setLastDuration]=useState('15');
 const [now,setNow]=useState(0);
 useEffect(()=>{
  if(target!=='CLOSED')return;
  const timer=setInterval(()=>setNow(Date.now()),10000);
  return()=>clearInterval(timer);
 },[target]);
 const automatic=choice!=='manual';
 const preview=automatic&&now?new Date(now+Number(choice)*60000).toLocaleString('tr-TR',{timeZone:'Europe/Istanbul',day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'}):'';
 const closure=info?.closure;
 function working(value:boolean){setBusy(value);onBusy(value);}
 async function request(method:'GET'|'POST',body?:unknown){const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),35000);try{const r=await fetch('/api/admin/restaurant-status'+(method==='GET'?'?branchId='+encodeURIComponent(branchId):''),{method,cache:'no-store',headers:{'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined,signal:abort.signal});const data=await r.json();if(!r.ok)throw Error(data.error||'Mağaza durumu alınamadı.');return data as Result;}catch(e){if(abort.signal.aborted)throw Error('İşlemin sonucu alınamadı. Tekrar göndermeden güncel durumu kontrol edin.');throw e;}finally{clearTimeout(timer);}}
 async function load(intent:'OPEN'|'CLOSED'|null){if(busy)return;working(true);setError('');setMessage('');try{const data=await request('GET');setSource(data);setRequestId(crypto.randomUUID());setReload(false);if(intent&&intent===data.workingStatus){setMessage('Mağaza zaten seçilen durumda.');setTarget(null);}else {setNow(Date.now());setTarget(intent);}window.dispatchEvent(new CustomEvent('natura:online-command',{detail:'refresh'}));}catch(e){setError((e as Error).message);}finally{working(false);}}
 async function send(){if(busy||!source||!target||reload)return;working(true);setError('');try{const data=await request('POST',{branchId,version:source.version,status:target,minutes:target==='CLOSED'&&choice!=='manual'?Number(choice):null,confirm:true,requestId});setMessage(data.message||'İşlem gönderildi.');setReload(!data.verified);setTarget(null);window.dispatchEvent(new CustomEvent('natura:online-command',{detail:'refresh'}));}catch(e){setError((e as Error).message);setReload(true);setTarget(null);}finally{working(false);}}
 return <section className="restaurant-status-control">
  {closure&&['closed','pending-close','opening'].includes(closure.state)&&info?.workingStatus==='CLOSED'&&<p className="restaurant-closure-note">{closure.state==='pending-close'?'Kapatma sonucu doğrulanıyor.':closure.state==='opening'?'Otomatik açma sonucu doğrulanıyor.':closure.until?new Date(closure.until).toLocaleString('tr-TR',{timeZone:'Europe/Istanbul',day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'})+' itibarıyla otomatik açılacak.':'Siz açana kadar kapalı.'}</p>}
  {closure?.error&&closure.state!=='completed'&&<p role="alert" className="hours-editor-feedback hours-editor-error">{closure.error}</p>}
  {error&&<p role="alert" className="hours-editor-feedback hours-editor-error">{error}</p>}{message&&<p role="status" className="hours-editor-feedback">{message}</p>}
  {canEdit&&(target?<div className="restaurant-status-confirm"><h3>{target==='CLOSED'?'Mağazayı Kapat':'Mağazayı Aç'}</h3>{target==='CLOSED'?<><fieldset disabled={busy} aria-label="Kapatma süresi">{choices.map(([value,label])=><label key={value}><input type="radio" name="closureDuration" value={value} checked={choice===value} onChange={()=>{setChoice(value);if(value!=='manual')setLastDuration(value);setNow(Date.now());}}/>{label}</label>)}</fieldset>
 <label className="flex items-center gap-2 py-2 font-semibold">
  <input type="checkbox" disabled={busy} checked={automatic} onChange={e=>{setChoice(e.target.checked?lastDuration:'manual');setNow(Date.now());}}/>
  Süre sonunda otomatik açılsın
 </label>
 <p aria-live="polite">{automatic&&<strong>Tahmini açılış · {preview} (İstanbul)</strong>}</p>
 <p>Yeni sipariş alımı kapanacak. {choice==='manual'?'Mağaza siz açana kadar kapalı kalacak.':'Süre dolunca sunucu mağazayı yeniden açmayı dener. Uygulama kapalı olabilir.'}</p></>:<p>Mağaza Trendyol’da yeniden siparişe açılacak. Varsa süreli kapatma iptal edilecek.</p>}<div className="hours-editor-actions"><Button variant="outline" disabled={busy} onClick={()=>setTarget(null)}>Vazgeç</Button><Button className={target==='CLOSED'?'restaurant-close-button':''} disabled={busy} onClick={()=>void send()}>{busy?<><RefreshCw className="animate-spin"/>Gönderiliyor…</>:target==='CLOSED'?'Onayla ve Kapat':'Onayla ve Aç'}</Button></div></div>:<div className="restaurant-status-actions">{reload?<Button size="sm" variant="outline" disabled={busy} onClick={()=>void load(null)}><RefreshCw className={busy?'animate-spin':''}/>Güncel Durumu Kontrol Et</Button>:<Button size="sm" variant="outline" disabled={busy||!['OPEN','CLOSED'].includes(info?.workingStatus||'')} className={info?.workingStatus==='OPEN'?'restaurant-close-button':''} onClick={()=>void load(info?.workingStatus==='OPEN'?'CLOSED':'OPEN')}>{busy?<RefreshCw className="animate-spin"/>:<Power/>}{info?.workingStatus==='OPEN'?'Mağazayı Kapat':'Mağazayı Aç'}</Button>}</div>)}
 </section>;
}
