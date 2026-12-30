'use client';
import {useEffect,useId,useRef,useState} from 'react';
import {Banknote,Check,CheckCircle2,CreditCard,Landmark,LoaderCircle,Pencil,ReceiptText,Trash2,UserPlus,Users} from 'lucide-react';
import {categories,methods} from '@/lib/quick-options';
import {cents} from '@/lib/closing-money';
import {money} from '@/lib/types';
import type {StaffProfile} from '@/lib/staff-profile';

const url='/api/quick-entry';
type Options={day:string;revision:number;owner?:boolean;names?:string[];profiles?:Record<string,StaffProfile>};
const formatDate=(day:string)=>day.split('-').reverse().join('.');
export function QuickEntry(){
 const heading=useId();
 const [options,setOptions]=useState<Options>();
 const [pay,setPay]=useState(false),[choice,choose]=useState(''),[method,setMethod]=useState('Nakit');
 const [date,setDate]=useState(''),[extra,setExtra]=useState('');
 const [amount,setAmount]=useState('');
 const [addingStaff,setAddingStaff]=useState(false),[staffName,setStaffName]=useState('');
 const [editingStaff,setEditingStaff]=useState(false);
 const [employment,setEmployment]=useState<StaffProfile['employment']|''>(''),[payBasis,setPayBasis]=useState<StaffProfile['payBasis']|''>('');
 const [staffAmount,setStaffAmount]=useState(''),[staffStart,setStaffStart]=useState('');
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
  setExtra('');choose('');setMethod('Nakit');setAmount('');say('');warn('');setAddingStaff(false);setStaffName('');setEditingStaff(false);setEmployment('');setPayBasis('');setStaffAmount('');setStaffStart('');request.current='';
 }
 const value=cents(amount);
 const day=(pay&&date)||options?.day;
 const profileFor=(name:string)=>options?.profiles&&Object.hasOwn(options.profiles,name)?options.profiles[name]:undefined;
 const selectedProfile=pay?profileFor(choice):undefined;
 const staffValid=!!(staffName.trim()&&employment&&payBasis&&cents(staffAmount)&&/^\d{4}-\d{2}-\d{2}$/.test(staffStart)&&staffStart>='2000-01-01'&&options&&staffStart<=options.day);
 const beforeStart=!!(selectedProfile&&day&&day<selectedProfile.startDate);
 function openStaffEditor(name=''){
  const profile=profileFor(name);
  setEditingStaff(!!name);setStaffName(name);setEmployment(profile?.employment||'');setPayBasis(profile?.payBasis||'');
  setStaffAmount(profile?(profile.rate/100).toFixed(2).replace('.',','):'');setStaffStart(profile?.startDate||'');
  setAddingStaff(true);warn('');
 }
 async function save(){
  if(!options||!choice||!value||saving.current||beforeStart)return;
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
   if(!response.ok)throw Error();
   const result=await response.json();
   if(!result.saved)throw Error();
   setOptions(result);
   reset();say('Kaydedildi · '+summary);
  }catch{warn('Sonuç doğrulanamadı. Bilgileri değiştirmeden tekrar deneyin.');}
  finally{saving.current=false;lock(false);}
 }
 async function manageStaff(action:'staff'|'updateStaff'|'removeStaff',name:string){
  if(!options?.owner||saving.current||!name.trim())return;
  if(action!=='removeStaff'&&!staffValid){warn('Çalışma şekli, ücret tarifesi, pozitif ücret ve geçerli işe giriş tarihini doldurun.');return;}
  if(action==='removeStaff'&&!confirm(name+' personel listesinden silinsin mi? Geçmiş ücret ve ödeme kayıtları korunacak.'))return;
  saving.current=true;lock(true);warn('');say('');
  try{
   const response=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,name,revision:options.revision,...(action!=='removeStaff'?{profile:{employment,payBasis,amount:staffAmount,startDate:staffStart}}:{})})});
   if(response.status===409){
    const latest=await fetch(url,{cache:'no-store'});
    if(latest.ok)setOptions(await latest.json());
    warn('Personel listesi güncellendi. İsim zaten kayıtlı olabilir; kontrol edip tekrar deneyin.');return;
   }
   if(response.status===403){warn('Personel düzenleme yetkiniz yok.');return;}
   if(!response.ok)throw Error();
   const result=await response.json();
   if(!result.saved)throw Error();
   setOptions(result);
   const key=(n:string)=>n.trim().replace(/\s+/g,' ').toLocaleLowerCase('tr');
   if(action==='staff'||action==='updateStaff'){
    reset();
    choose((result.names as string[]).find(n=>key(n)===key(name))||'');
    say(name.trim()+(action==='staff'?' personel listesine eklendi.':' bilgileri güncellendi.'));
    field.current?.focus();
   }else{
    if(key(choice)===key(name))reset();
    say(name+' listeden silindi. Geçmiş ödemeleri korundu.');
   }
  }catch{warn('Personel işleminin sonucu doğrulanamadı. Sayfayı yenileyip listeyi kontrol edin.');}
  finally{saving.current=false;lock(false);}
 }
 return <section className="quick-entry" aria-labelledby={heading} aria-busy={busy}>
  <div className="qe-heading"><div><span className="qe-eyebrow">Ödemeler</span><h2 id={heading}>Harcama ve Personel</h2></div>
   {day&&<span className="qe-day">{formatDate(day)}</span>}</div>
  <p className="qe-intro">Gider ve personel ödemelerini buradan kaydedin.</p>
  {error&&<p role="alert" className="qe-error">{error}</p>}
  {notice&&<p role="status" className="qe-success"><CheckCircle2 size={17} aria-hidden="true"/><span>{notice}</span></p>}
  {!options&&!error&&<p role="status" className="qe-loading"><LoaderCircle size={16} className="animate-spin" aria-hidden="true"/>Ödeme alanı yükleniyor…</p>}
  {options&&<form onSubmit={e=>{e.preventDefault();if(addingStaff)void manageStaff(editingStaff?'updateStaff':'staff',staffName);else void save()}}>
   <fieldset disabled={busy}>
    {options.owner?<div className="qe-tabs" role="group" aria-label="Ödeme türü">{['Harcama','Personel ücreti'].map((label,i)=>{
     const Icon=i?Users:ReceiptText;
     return <button key={label} type="button" aria-pressed={pay===!!i} onClick={()=>{if(pay!==!!i){reset();setPay(!!i)}}}><Icon size={16} aria-hidden="true"/>{label}</button>;
    })}</div>:<h3>Harcama</h3>}
    {pay?<label className="qe-label">Ödeme günü
     <input type="date" required min="2000-01-01" max={options.day} value={date||options.day} onChange={e=>{reset();setDate(e.target.value)}}/></label>
     :<p className="qe-date-note">Harcamalar {formatDate(options.day)} kasa gününe kaydedilir.</p>}
    <div className="qe-staff-heading"><span className="qe-label">{pay?'Personel':'Gider kategorisi'}</span>
     {pay&&options.owner&&<button type="button" className="qe-staff-add" aria-expanded={addingStaff} onClick={()=>{if(addingStaff){setAddingStaff(false);setEditingStaff(false);}else openStaffEditor();}}><UserPlus size={15} aria-hidden="true"/>Personel ekle</button>}</div>
    {pay&&addingStaff&&<div className="qe-staff-form" role="group" aria-label={editingStaff?'Personel bilgileri':'Yeni personel'}
     onKeyDown={e=>{if(e.key==='Enter'&&(e.target as HTMLElement).tagName==='INPUT'){e.preventDefault();void manageStaff(editingStaff?'updateStaff':'staff',staffName);}}}>
     <label className="qe-label">Personel adı<input autoFocus readOnly={editingStaff} maxLength={120} value={staffName} autoComplete="off" placeholder="Adı soyadı" onChange={e=>setStaffName(e.target.value)}/></label>
     <div className="qe-staff-fields">
      <label className="qe-label">Çalışma şekli<select aria-label="Çalışma şekli" required value={employment} onChange={e=>setEmployment(e.target.value as StaffProfile['employment']|'')}><option value="">Seçin</option><option value="full_time">Tam zamanlı (Full)</option><option value="part_time">Yarı zamanlı (Part)</option></select></label>
      <label className="qe-label">Ücret tarifesi<select aria-label="Ücret tarifesi" required value={payBasis} onChange={e=>{setPayBasis(e.target.value as StaffProfile['payBasis']|'');setStaffAmount('');}}><option value="">Seçin</option><option value="hourly">Saatlik</option><option value="monthly">Aylık</option></select></label>
      <label className="qe-label">{payBasis==='monthly'?'Aylık maaş (TL)':payBasis==='hourly'?'Saat ücreti (TL)':'Ücret (TL)'}<input inputMode="decimal" autoComplete="off" required value={staffAmount} maxLength={16} placeholder="0,00" onChange={e=>setStaffAmount(e.target.value)}/></label>
      <label className="qe-label">İşe giriş tarihi<input type="date" required min="2000-01-01" max={options.day} value={staffStart} onChange={e=>setStaffStart(e.target.value)}/></label>
     </div>
     <div className="qe-staff-actions"><button type="button" disabled={!staffValid} onClick={()=>void manageStaff(editingStaff?'updateStaff':'staff',staffName)}>{editingStaff?'Bilgileri kaydet':'Personeli kaydet'}</button><button type="button" onClick={()=>{setAddingStaff(false);setEditingStaff(false);setStaffName('');}}>Vazgeç</button></div>
    </div>}
    <div className="qe-choices" role="group" aria-label={pay?'Personel seçimi':'Gider kategorisi'}>{(pay?[...(options.names??[]),'Ekstra personel']:categories).map(n=>{
     const select=<button type="button" aria-pressed={n===choice} onClick={()=>{choose(n);say('');field.current?.focus()}}><span>{n}</span>{n===choice&&<Check size={13} aria-hidden="true"/>}</button>;
     return pay?<div key={n} className="qe-person" data-selected={n===choice}>
      {select}{n!=='Ekstra personel'&&options.owner&&<button type="button" className="qe-staff-remove" aria-label={n+' personelini sil'} title="Personeli listeden sil" onClick={()=>void manageStaff('removeStaff',n)}><Trash2 size={14} aria-hidden="true"/></button>}
     </div>:<div key={n} className="qe-category">{select}</div>;
    })}</div>
    {pay&&choice&&choice!=='Ekstra personel'&&<div className="qe-profile" aria-label="Seçili personel bilgileri">
     <div className="qe-profile-title"><strong>{choice}</strong><button type="button" aria-label="Personel bilgilerini düzenle" onClick={()=>openStaffEditor(choice)}><Pencil size={13} aria-hidden="true"/>Düzenle</button></div>
     {selectedProfile?<dl><div><dt>Çalışma</dt><dd>{selectedProfile.employment==='full_time'?'Tam zamanlı':'Yarı zamanlı'}</dd></div><div><dt>{selectedProfile.payBasis==='hourly'?'Saat ücreti':'Aylık maaş'}</dt><dd>{money(selectedProfile.rate)}</dd></div><div><dt>İşe giriş</dt><dd>{formatDate(selectedProfile.startDate)}</dd></div></dl>:<p>Çalışma ve ücret bilgileri henüz eklenmemiş.</p>}
    </div>}
    {beforeStart&&<p role="alert" className="qe-error">İşe giriş tarihinden önceki bir güne ücret kaydedilemez.</p>}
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
    <button type="submit" disabled={!choice||!value||busy||addingStaff||beforeStart} className="qe-save">{busy?<><LoaderCircle size={17} className="animate-spin" aria-hidden="true"/>Kaydediliyor…</>:<>{pay?'Ücreti kaydet':'Harcamayı kaydet'}{value?<strong>{money(value)}</strong>:<Check size={17} aria-hidden="true"/>}</>}</button>
   </fieldset>
  </form>}
 </section>;
}
