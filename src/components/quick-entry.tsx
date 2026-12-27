'use client';
import {useEffect,useRef,useState} from 'react';
import {categories,methods} from '@/lib/quick-options';
import {cents} from '@/lib/closing-money';
import {money} from '@/lib/types';

const url='/api/quick-entry';
type Options={day:string;owner?:boolean;names?:string[]};
function tile(active:boolean){
 return 'min-h-12 rounded-xl border px-2 py-3 text-sm font-semibold break-words '+(active?'bg-emerald-900 text-white border-emerald-900':'bg-white text-stone-700 border-stone-200');
}
export function QuickEntry(){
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
  }).catch(()=>{if(!controller.signal.aborted)warn('Giriş ekranı açılamadı. Yetkinizi kontrol edip sayfayı yenileyin.')});
  return ()=>controller.abort();
 },[]);
 function reset(){
  setExtra('');choose('');setMethod('Nakit');setAmount('');say('');warn('');request.current='';
 }
 const value=cents(amount);
 async function save(){
  if(!options||!choice||!value||saving.current)return;
  const day=pay&&date?date:options.day;
  const note=pay&&choice==='Ekstra personel'?extra.trim():'';
  const summary=day.split('-').reverse().join('.')+' · '+choice+(note?' · '+note:'')+' · '+money(value)+' · '+(method==='Banka'?'Havale':method);
  if(!confirm(summary+' kaydedilsin mi?'))return;
  saving.current=true;lock(true);warn('');say('');
  try{
   request.current ||= crypto.randomUUID();
   const response=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({
    id:request.current,type:pay?'pay':'expense',day,choice,method,amount,note
   })});
   if(response.status===409){warn('Kayıt reddedildi. Tarihi, gün kapanışını ve seçiminizi kontrol edin.');return;}
   if(response.status===403){warn('Kayıt yetkiniz yok.');return;}
   if(!response.ok||!(await response.json()).saved)throw Error();
   reset();say('Kaydedildi · '+summary);
  }catch{warn('Sonuç doğrulanamadı. Bilgileri değiştirmeden tekrar deneyin.');}
  finally{saving.current=false;lock(false);}
 }
 return <section className="mx-auto w-full max-w-lg space-y-4 rounded-2xl border bg-white p-4 shadow-sm sm:p-6">
  <div className="flex items-center justify-between"><h2 className="text-xl font-bold">Hızlı Giriş</h2>
   <span className="text-sm text-stone-600">{((pay&&date)||options?.day)?.split('-').reverse().join('.')}</span></div>
  {error&&<p role="alert" className="text-red-800">{error}</p>}
  {notice&&<p role="status" className="rounded-xl bg-emerald-50 p-3 text-emerald-900">{notice}</p>}
  {!options&&!error&&<p>Yükleniyor…</p>}
  {options&&<form onSubmit={e=>{e.preventDefault();void save()}}>
   <fieldset disabled={busy} className="min-w-0 space-y-4">
    {options.owner?<div className="grid grid-cols-2 gap-2">{['Harcama','Personel ücreti'].map((label,i)=>
     <button key={label} type="button" className={tile(pay===!!i)} aria-pressed={pay===!!i} onClick={()=>{if(pay!==!!i){reset();setPay(!!i)}}}>{label}</button>)}</div>:<h3 className="font-semibold">Harcama</h3>}
    {pay&&<label className="block">Ödeme günü
     <input type="date" required max={options.day} value={date||options.day} className="ml-2 rounded-xl border p-2" onChange={e=>{reset();setDate(e.target.value)}}/></label>}
    <div className="grid grid-cols-3 gap-2">{(pay?[...(options.names??[]),'Ekstra personel']:categories).map(n=>
     <button type="button" key={n} className={tile(n===choice)} aria-pressed={choice===n} onClick={()=>{choose(n);say('');field.current?.focus()}}>{n}</button>)}</div>
    {pay&&choice==='Ekstra personel'&&<label>İsim (isteğe bağlı)<input className="w-full rounded-xl border p-3" value={extra} maxLength={80} onChange={e=>setExtra(e.target.value)}/></label>}
    <label className="block text-sm font-medium">Tutar (TL)
     <input ref={field} className="mt-1 w-full rounded-xl border p-3 text-2xl font-bold" placeholder="0,00" inputMode="decimal" required value={amount} onChange={e=>setAmount(e.target.value)}/></label>
    {amount&&!value&&<p role="alert">Pozitif bir tutar yazın. Örnek 250,50</p>}
    <div className="grid grid-cols-2 gap-2">{(pay?[...methods,'Banka']:methods).map(m=><button type="button" key={m} className={tile(method===m)} aria-pressed={method===m} onClick={()=>setMethod(m)}>{m==='Banka'?'Havale':m}</button>)}</div>
    {pay&&<p className="text-sm text-stone-600">Kapalı güne de ücret eklenebilir. Tahsilatlar değişmez. Nakit ödeme beklenen kasadan düşer.</p>}
    <button type="submit" disabled={!choice||!value||busy} className="w-full rounded-xl bg-emerald-900 p-4 font-semibold text-white disabled:opacity-50">{busy?'Kaydediliyor…':(pay?'Ücreti kaydet':'Harcamayı kaydet')+(value?' · '+money(value):'')}</button>
   </fieldset>
  </form>}
 </section>;
}
