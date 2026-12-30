'use client';
import {useEffect,useId,useRef,useState} from 'react';
import {Banknote,Check,CheckCircle2,CreditCard,Landmark,LoaderCircle,ReceiptText,Users} from 'lucide-react';
import {categories,methods} from '@/lib/quick-options';
import {cents} from '@/lib/closing-money';
import {money} from '@/lib/types';

const url='/api/quick-entry';
type Options={day:string;owner?:boolean;names?:string[]};
const formatDate=(day:string)=>day.split('-').reverse().join('.');
export function QuickEntry(){
 const heading=useId();
 const [options,setOptions]=useState<Options>();
 const [pay,setPay]=useState(false),[choice,choose]=useState(''),[method,setMethod]=useState('Nakit');
 const [date,setDate]=useState(''),[extra,setExtra]=useState('');
 const [amount,setAmount]=useState('');
 const [busy,lock]=useState(false),[notice,say]=useState(''),[error,warn]=useState('');
 const request=useRef(''),saving=useRef(false),field=useRef<HTMLInputElement>(null);
 useEffect(()=>{
  const controller=new AbortController();
  fetch(url,{cache:'no-store',signal:controller.signal}).then(async r=>{
   if(!r.ok)throw Error();
   setOptions(await r.json());
  }).catch(()=>{if(!controller.signal.aborted)warn('Ödeme alanı açılamadı. Yetkinizi kontrol edip sayfayı yenileyin.')});
  return ()=>controller.abort();
 },[]);
 function reset(){
  setExtra('');choose('');setMethod('Nakit');setAmount('');say('');warn('');request.current='';
 }
 const value=cents(amount);
 const day=(pay&&date)||options?.day;
 async function save(){
  if(!options||!choice||!value||saving.current)return;
  const entryDay=pay&&date?date:options.day;
  const note=pay&&choice==='Ekstra personel'?extra.trim():'';
  const summary=formatDate(entryDay)+' · '+choice+(note?' · '+note:'')+' · '+money(value)+' · '+(method==='Banka'?'Havale':method);
  if(!confirm(summary+' kaydedilsin mi?'))return;
  saving.current=true;lock(true);warn('');say('');
  try{
   request.current ||= crypto.randomUUID();
   const response=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({
    id:request.current,type:pay?'pay':'expense',day:entryDay,choice,method,amount,note
   })});
   if(response.status===409){warn('Kayıt reddedildi. Tarihi, gün kapanışını ve seçiminizi kontrol edin.');return;}
   if(response.status===403){warn('Kayıt yetkiniz yok.');return;}
   if(!response.ok||!(await response.json()).saved)throw Error();
   reset();say('Kaydedildi · '+summary);
  }catch{warn('Sonuç doğrulanamadı. Bilgileri değiştirmeden tekrar deneyin.');}
  finally{saving.current=false;lock(false);}
 }
 return <section className="quick-entry" aria-labelledby={heading} aria-busy={busy}>
  <div className="qe-heading"><div><span className="qe-eyebrow">Ödemeler</span><h2 id={heading}>Harcama ve Personel</h2></div>
   {day&&<span className="qe-day">{formatDate(day)}</span>}</div>
  <p className="qe-intro">Gider ve personel ödemelerini buradan kaydedin.</p>
  {error&&<p role="alert" className="qe-error">{error}</p>}
  {notice&&<p role="status" className="qe-success"><CheckCircle2 size={17} aria-hidden="true"/><span>{notice}</span></p>}
  {!options&&!error&&<p role="status" className="qe-loading"><LoaderCircle size={16} className="animate-spin" aria-hidden="true"/>Ödeme alanı yükleniyor…</p>}
  {options&&<form onSubmit={e=>{e.preventDefault();void save()}}>
   <fieldset disabled={busy}>
    {options.owner?<div className="qe-tabs" role="group" aria-label="Ödeme türü">{['Harcama','Personel ücreti'].map((label,i)=>{
     const Icon=i?Users:ReceiptText;
     return <button key={label} type="button" aria-pressed={pay===!!i} onClick={()=>{if(pay!==!!i){reset();setPay(!!i)}}}><Icon size={16} aria-hidden="true"/>{label}</button>;
    })}</div>:<h3>Harcama</h3>}
    {pay?<label className="qe-label">Ödeme günü
     <input type="date" required min="2000-01-01" max={options.day} value={date||options.day} onChange={e=>{reset();setDate(e.target.value)}}/></label>
     :<p className="qe-date-note">Harcamalar {formatDate(options.day)} kasa gününe kaydedilir.</p>}
    <div className="qe-label">{pay?'Personel':'Gider kategorisi'}</div>
    <div className="qe-choices" role="group" aria-label={pay?'Personel seçimi':'Gider kategorisi'}>{(pay?[...(options.names??[]),'Ekstra personel']:categories).map(n=>
     <button type="button" key={n} aria-pressed={n===choice} onClick={()=>{choose(n);say('');field.current?.focus()}}><span>{n}</span>{n===choice&&<Check size={13} aria-hidden="true"/>}</button>)}</div>
    {pay&&choice==='Ekstra personel'&&<label className="qe-label">İsim (isteğe bağlı)<input value={extra} maxLength={80} onChange={e=>setExtra(e.target.value)}/></label>}
    <label className="qe-label qe-amount">Tutar (TL)
     <input ref={field} placeholder="0,00" inputMode="decimal" autoComplete="off" required value={amount} onChange={e=>setAmount(e.target.value)}/></label>
    {amount&&!value&&<p role="alert" className="qe-error">Pozitif bir tutar yazın. Örnek 250,50</p>}
    <span className="qe-label">Ödeme yöntemi</span>
    <div className="qe-methods" role="group" aria-label="Ödeme yöntemi">{(pay?[...methods,'Banka']:methods).map(m=>{
     const Icon=m==='Nakit'?Banknote:m==='Kart'?CreditCard:Landmark;
     return <button type="button" key={m} aria-pressed={method===m} onClick={()=>setMethod(m)}><Icon size={16} aria-hidden="true"/>{m==='Banka'?'Havale':m}</button>;
    })}</div>
    {pay&&<p className="qe-help">Kapalı güne de ücret eklenebilir. Tahsilatlar değişmez. Nakit ödeme beklenen kasadan düşer.</p>}
    <button type="submit" disabled={!choice||!value||busy} className="qe-save">{busy?<><LoaderCircle size={17} className="animate-spin" aria-hidden="true"/>Kaydediliyor…</>:<>{pay?'Ücreti kaydet':'Harcamayı kaydet'}{value?<strong>{money(value)}</strong>:<Check size={17} aria-hidden="true"/>}</>}</button>
   </fieldset>
  </form>}
 </section>;
}
