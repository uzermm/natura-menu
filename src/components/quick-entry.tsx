'use client';
import {useEffect,useRef,useState} from 'react';
import {categories,methods} from '@/lib/quick-options';
import {cents} from '@/lib/closing-money';
import {money} from '@/lib/types';

const url='/api/quick-entry';
type Options={day:string;names:string[]};
function tile(active:boolean){
 return 'min-h-12 rounded-xl border px-2 py-3 text-sm font-semibold break-words '+(active?'bg-emerald-900 text-white border-emerald-900':'bg-white text-stone-700 border-stone-200');
}
export function QuickEntry(){
 const [options,setOptions]=useState<Options>();
 const [pay,setPay]=useState(false),[choice,choose]=useState(''),[method,setMethod]=useState('Nakit');
 const [amount,setAmount]=useState(''),[note,setNote]=useState('');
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
  choose('');setMethod('Nakit');setAmount('');setNote('');say('');warn('');request.current='';
 }
 const value=cents(amount);
 async function save(){
  if(!options||!choice||!value||saving.current)return;
  const summary=choice+' · '+money(value)+' · '+method;
  if(!confirm(summary+' kaydedilsin mi?'))return;
  saving.current=true;lock(true);warn('');say('');
  try{
   request.current ||= crypto.randomUUID();
   const response=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({
    id:request.current,type:pay?'pay':'expense',day:options.day,choice,method,amount,note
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
   <span className="text-sm text-stone-600">{options?.day.split('-').reverse().join('.')}</span></div>
  {error&&<p role="alert" className="text-red-800">{error}</p>}
  {notice&&<p role="status" className="rounded-xl bg-emerald-50 p-3 text-emerald-900">{notice}</p>}
  {!options&&!error&&<p>Yükleniyor…</p>}
  {options&&<form onSubmit={e=>{e.preventDefault();void save()}}>
   <fieldset disabled={busy} className="min-w-0 space-y-4">
    <div className="grid grid-cols-2 gap-2">{['Harcama','Personel ücreti'].map((label,i)=>
     <button key={label} type="button" className={tile(pay===!!i)} aria-pressed={pay===!!i} onClick={()=>{if(pay!==!!i){reset();setPay(!!i)}}}>{label}</button>)}</div>
    <div className="grid grid-cols-3 gap-2">{(pay?options.names:categories).map(n=>
     <button type="button" key={n} className={tile(n===choice)} aria-pressed={choice===n} onClick={()=>{choose(n);say('');field.current?.focus()}}>{n}</button>)}</div>
    {pay&&!options.names.length&&<p>Personel listesi boş. İşletme sahibi Personel ve puantaj bölümünden isim ekleyebilir.</p>}
    <label className="block text-sm font-medium">Tutar (TL)
     <input ref={field} className="mt-1 w-full rounded-xl border p-3 text-2xl font-bold" placeholder="0,00" inputMode="decimal" required value={amount} onChange={e=>setAmount(e.target.value)}/></label>
    {amount&&!value&&<p role="alert">Pozitif bir tutar yazın. Örnek 250,50</p>}
    <div className="grid grid-cols-3 gap-2">{methods.map(m=><button type="button" key={m} className={tile(method===m)} aria-pressed={method===m} onClick={()=>setMethod(m)}>{m}</button>)}</div>
    {!pay&&<input className="w-full rounded-xl border p-3" aria-label="Açıklama" placeholder="Firma veya fiş no (isteğe bağlı)" maxLength={200} value={note} onChange={e=>setNote(e.target.value)}/>}
    {pay&&<p className="text-sm text-stone-600">Günlük ödeme için kullanın. Aynı ücreti puantaja tekrar girmeyin.</p>}
    <button type="submit" disabled={!choice||!value||busy} className="w-full rounded-xl bg-emerald-900 p-4 font-semibold text-white disabled:opacity-50">{busy?'Kaydediliyor…':(pay?'Ücreti kaydet':'Harcamayı kaydet')+(value?' · '+money(value):'')}</button>
   </fieldset>
  </form>}
 </section>;
}
