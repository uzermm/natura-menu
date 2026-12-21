'use client';
import {useState,type ReactNode} from 'react';
import {money} from '@/lib/types';
import {parseRows} from '@/lib/debt-rows';
import type {Book} from '@/lib/debts';

const url='/api/ai-manager/debts';
export function Finance({owner,day:initialDay,today,children}:{children:ReactNode;owner:boolean;day:string;today:string}){
  const [book,set]=useState<Book>();
  const [busy,lock]=useState(false);
  const [error,warn]=useState('');
  const [text,edit]=useState('');
  const [mode,select]=useState('Kasa girişi');
  const [day,setDay]=useState(initialDay);
  async function load(data?:object){
    if(busy)return;
    lock(true);warn('');
    try{
      if(data){
        const result=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...data,revision:book?.revision})});
        if(!result.ok){warn('Kayıt reddedildi. Tutarı, tekrarlanan açıklamaları ve güncel bakiyeyi kontrol edin.');return;}
        edit('');
      }
      const r=await fetch(url,{cache:'no-store'});
      if(!r.ok)throw Error();
      set(await r.json());
    }catch{set(undefined);warn('Durum doğrulanamadı. Yenilemeden tekrar kayıt girmeyin.');}
    finally{lock(false);}
  }
  let preview:ReturnType<typeof parseRows>=[];
  try{if(text)preview=parseRows(text);}catch{}
  const rows=book?.rows??[],expenses=book?.expenses??[];
  const total=rows.reduce((a,b)=>a+b.amount,0),paid=rows.reduce((a,b)=>a+b.paid,0);
  const sum=(date:string)=>expenses.reduce((a,e)=>a+(!e.voided&&e.day.startsWith(date)?e.amount:0),0);
  return <>
    <nav className="fin-tabs" aria-label="Finans bölümleri">
      {['Kasa girişi','Devreden borçlar','Alışveriş ve giderler'].map(m=>
        <button type="button" disabled={busy} key={m} aria-pressed={mode===m}
          onClick={()=>{select(m);if(m!=='Kasa girişi')load();}}>{m}</button>)}
    </nav>
    <div hidden={mode!=='Kasa girişi'}>{children}</div>
    {mode!=='Kasa girişi'&&<section className="fin-panel">
    <fieldset disabled={busy}>
      <div className="cb-total"><h2>{mode}</h2><button type="button" onClick={()=>load()}>Yenile</button></div>
      {error&&<p role="alert">{error}</p>}
      {busy&&<p>Güncelleniyor…</p>}
      {book&&mode==='Devreden borçlar'&&<>

        <div className="fin-summary"><div>Başlangıç<strong>{money(total)}</strong></div><div>Ödenen<strong>{money(paid)}</strong></div><div>Kapanan<strong>{rows.filter(r=>r.paid===r.amount).length} / {rows.length}</strong></div></div>
        <div className="cb-total">Kalan <strong>{money(total-paid)}</strong></div>
        {total>0&&<progress style={{width:'100%'}} value={paid} max={total} aria-label="Ödenen pay"/>}
        <p>Yalnızca gerçekleşmiş ödemeyi kaydedin. Bu işlem para göndermez ve günlük giderlere eklenmez.</p>
        {rows.map((r,index)=><details key={index}><summary style={{cursor:'pointer',padding:'10px 0'}}>{r.name} · {r.paid===r.amount?'Kapandı':money(r.amount-r.paid)}</summary>
          <p>Başlangıç {money(r.amount)} · Ödenen {money(r.paid)}</p>
          {owner&&r.amount>r.paid&&<form className="cb-date" key={book.revision} onSubmit={e=>{
            e.preventDefault();const f=new FormData(e.currentTarget);
            if(confirm(r.name+' için '+f.get('amount')+' TL ödeme kaydedilsin mi?'))load({action:'pay',index,...Object.fromEntries(f)});
          }}><input aria-label="Ödeme tarihi" name="day" type="date" max={today} defaultValue={today} required/>
          <input aria-label="Ödenen TL" name="amount" placeholder="Ödenen TL" inputMode="decimal" required/><button>Ödemeyi kaydet</button></form>}
          {book.payments.map((p,i)=>p.index===index&&<p key={i}>{p.day} · {money(p.amount)} {p.voided?'İptal':owner&&<button onClick={()=>confirm('Ödeme kaydı geri alınsın mı?')&&load({action:'cancel',index:i})}>Kaydı geri al</button>}</p>)}
        </details>)}
        {owner&&<details open={!rows.length}><summary>Borç ekle</summary>
          <p>Her satıra önce TL tutarını, ardından farklı bir açıklama girin.</p>
          <textarea aria-label="Borç listesi" rows={8} style={{width:'100%',border:'1px solid #aaa'}} value={text} onChange={e=>edit(e.target.value)}/>
          <p>{preview.length} kalem · {money(preview.reduce((a,b)=>a+b.amount,0))}</p>
          <button disabled={!preview.length} onClick={()=>confirm('Liste kontrol edildi mi? Borçlar kalıcı olarak eklenecek.')&&load({action:'add',text})}>Borçları kaydet</button>
        </details>}
      </>}
      {book&&mode==='Alışveriş ve giderler'&&<>
        <label className="cb-date">Gider tarihi<input type="date" required min="2000-01-01" max={today} value={day} onChange={e=>{if(e.target.validity.valid)setDay(e.target.value);}}/></label>
        <p>Yalnızca ödenen yeni giderleri girin. Eski borçları borç ekranından düşün.</p>
        <div className="cb-total">Gün {money(sum(day))} · Ay {money(sum(day.slice(0,7)))}</div>
        {owner&&<form key={book.expenses.length} onSubmit={e=>{
          e.preventDefault();const f=new FormData(e.currentTarget);
          if(confirm(day+' için '+f.get('amount')+' TL gider kaydedilsin mi?'))load({action:'expense',day,...Object.fromEntries(f)});
        }}>
          <div className="cb-fields"><label>Kategori <select name="category" required defaultValue=""><option value="">Seçin</option>
            {['Gıda','İçecek','Ambalaj','Temizlik','Personel','Kira','Faturalar','Vergi ve SGK','Bakım','Diğer'].map(c=><option key={c}>{c}</option>)}</select></label>
          <label>Ödeme <select name="method" required defaultValue=""><option value="">Seçin</option><option>Nakit</option><option>Kart</option><option>Banka</option></select></label>
          <label>Toplam (TL)<input required inputMode="decimal" name="amount"/></label>
          <label>Firma, belge no veya ürün (isteğe bağlı)<input name="note" maxLength={200}/></label></div>
          <button className="cb-save">Gideri kaydet</button></form>}
        {expenses.map((e,i)=>e.day===day&&<div className="cb-row" key={i}>{e.category} · {e.method} · {e.note} <strong>{money(e.amount)}</strong>
          {e.voided?'İptal':owner&&<button onClick={()=>confirm('Gider kaydı geri alınsın mı?')&&load({action:'reverse',index:i})}>Kaydı geri al</button>}</div>)}
      </>}
    </fieldset>
    </section>}
  </>;
}
