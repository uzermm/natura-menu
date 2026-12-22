'use client';
import {useState,type ReactNode} from 'react';
import {money} from '@/lib/types';
import {parseRows} from '@/lib/debt-rows';
import {Journal,Method,type Ledger} from './journal';
import {flow} from '@/lib/finance-flow';

const url='/api/ai-manager/debts';
export function Finance({owner,day:initialDay,today,children}:{children:ReactNode;owner:boolean;day:string;today:string}){
  const [book,set]=useState<Ledger>();
  const [busy,lock]=useState(false);
  const [error,warn]=useState('');
  const [text,edit]=useState('');
  const [mode,select]=useState('Kasa girişi');
  const [day,setDay]=useState(initialDay);
  async function load(data?:object,date=day){
    if(busy)return;
    lock(true);warn('');
    try{
      if(data){
        const result=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...data,revision:book?.revision})});
        if(!result.ok){warn('Kayıt reddedildi. Tutar, tarih, çakışan mesai veya tekrar eden kayıtları kontrol edin. Gerekirse yenileyin.');return;}
        edit('');
      }
      const r=await fetch(url+'?day='+date,{cache:'no-store'});
      if(!r.ok)throw Error();
      set(await r.json());
    }catch{set(undefined);warn('Durum doğrulanamadı. Yenilemeden tekrar kayıt girmeyin.');}
    finally{lock(false);}
  }
  let preview:ReturnType<typeof parseRows>=[];
  try{if(text)preview=parseRows(text);}catch{}
  const rows=(book?.rows??[]).filter(r=>!r.voided&&Boolean(r.day)===(mode==='Vadeli alışlar')),expenses=book?.expenses??[];
  const total=rows.reduce((a,b)=>a+b.amount,0),paid=rows.reduce((a,b)=>a+b.paid,0);
  const sum=(date:string)=>book?flow(book,book.entries,date).expenses:0;
  return <>
    <nav className="fin-tabs" aria-label="Finans bölümleri">
      {['Kasa girişi','Kasa hareketleri','Alışveriş ve giderler','Vadeli alışlar','Devreden borçlar','Personel ve puantaj','Özet'].map(m=>
        <button type="button" disabled={busy} key={m} aria-pressed={mode===m}
          onClick={()=>{select(m);if(m!=='Kasa girişi')load();}}>{m}</button>)}
    </nav>
    <div hidden={mode!=='Kasa girişi'}>{children}</div>
    {mode!=='Kasa girişi'&&<section className="fin-panel">
    <fieldset disabled={busy}>
      <div className="cb-total"><h2>{mode}</h2><button type="button" onClick={()=>load()}>Yenile</button></div>
      {error&&<p role="alert">{error}</p>}
      {busy&&<p>Güncelleniyor…</p>}
      {mode!=='Devreden borçlar'&&<label className="cb-date">Tarih<input type="date" required min="2000-01-01" max={today} value={day} onChange={e=>{
        const v=e.target.value;if(e.target.validity.valid){setDay(v);set(undefined);load(undefined,v);}
      }}/></label>}
      {book&&['Özet','Kasa hareketleri','Personel ve puantaj','Vadeli alışlar'].includes(mode)&&<Journal key={mode+day} book={book} day={day} mode={mode} owner={owner} load={load}/>}
      {book&&(mode==='Devreden borçlar'||mode==='Vadeli alışlar')&&<>

        <div className="fin-summary"><div>Başlangıç<strong>{money(total)}</strong></div><div>Ödenen<strong>{money(paid)}</strong></div><div>Kapanan<strong>{rows.filter(r=>r.paid===r.amount).length} / {rows.length}</strong></div></div>
        <div className="cb-total">Kalan <strong>{money(total-paid)}</strong></div>
        {total>0&&<progress style={{width:'100%'}} value={paid} max={total} aria-label="Ödenen pay"/>}
        <p>Yalnızca gerçekleşmiş ödemeyi kaydedin. Bu işlem para göndermez ve günlük giderlere eklenmez.</p>
        {book.rows.map((r,index)=>!r.voided&&Boolean(r.day)===(mode==='Vadeli alışlar')&&<details key={index}><summary style={{cursor:'pointer',padding:'10px 0'}}>{r.name} {r.due&&(" · Vade "+r.due+(r.due<today&&r.paid<r.amount?" · Gecikti":""))} · {r.paid===r.amount?'Kapandı':money(r.amount-r.paid)}</summary>
          <p>Başlangıç {money(r.amount)} · Ödenen {money(r.paid)}</p>
          {r.day&&<p>Alış {r.day} {owner&&!r.paid&&<button onClick={()=>confirm('Vadeli alış iptal edilsin mi?')&&load({action:'drop',index})}>Alışı iptal et</button>}</p>}
          {owner&&r.amount>r.paid&&<form className="cb-date" key={book.revision} onSubmit={e=>{
            e.preventDefault();const f=new FormData(e.currentTarget);
            if(confirm(r.name+' için '+f.get('amount')+' TL ödeme kaydedilsin mi?'))load({action:'pay',index,...Object.fromEntries(f)});
          }}><input aria-label="Ödeme tarihi" name="day" type="date" max={today} defaultValue={today} required/>
          <Method/><input aria-label="Ödenen TL" name="amount" placeholder="Ödenen TL" inputMode="decimal" required/><button>Ödemeyi kaydet</button></form>}
          {book.payments.map((p,i)=>p.index===index&&<p key={i}>{p.day} · {p.method} · {money(p.amount)} {p.voided?'İptal':owner&&<button onClick={()=>confirm('Ödeme kaydı geri alınsın mı?')&&load({action:'cancel',index:i})}>Kaydı geri al</button>}</p>)}
        </details>)}
        {owner&&mode==='Devreden borçlar'&&<details open={!rows.length}><summary>Borç ekle</summary>
          <p>Her satıra önce TL tutarını, ardından farklı bir açıklama girin.</p>
          <textarea aria-label="Borç listesi" rows={8} style={{width:'100%',border:'1px solid #aaa'}} value={text} onChange={e=>edit(e.target.value)}/>
          <p>{preview.length} kalem · {money(preview.reduce((a,b)=>a+b.amount,0))}</p>
          <button disabled={!preview.length} onClick={()=>confirm('Liste kontrol edildi mi? Borçlar kalıcı olarak eklenecek.')&&load({action:'add',text})}>Borçları kaydet</button>
        </details>}
      </>}
      {book&&mode==='Alışveriş ve giderler'&&<>
        <p>Ücret ve avanslar için Personel ve puantajı kullanın. Eski borçları borç ekranından düşün.</p>
        <div className="cb-total">Gün {money(sum(day))} · Ay {money(sum(day.slice(0,7)))}</div>
        {owner&&<form key={book.expenses.length} onSubmit={e=>{
          e.preventDefault();const f=new FormData(e.currentTarget);
          if(confirm(day+' için '+f.get('amount')+' TL gider kaydedilsin mi?'))load({action:'expense',day,...Object.fromEntries(f)});
        }}>
          <div className="cb-fields"><label>Kategori <select name="category" required defaultValue=""><option value="">Seçin</option>
            {['Gıda','İçecek','Ambalaj','Temizlik','Kira','Faturalar','Vergi ve SGK','Bakım','Diğer'].map(c=><option key={c}>{c}</option>)}</select></label>
          <label>Ödeme <select name="method" required defaultValue=""><option value="">Seçin</option><option>Nakit</option><option>Kart</option><option>Banka</option></select></label>
          <label>Toplam (TL)<input required inputMode="decimal" name="amount"/></label>
          <label>Firma, belge no veya ürün (isteğe bağlı)<input name="note" maxLength={200}/></label></div>
          <button className="cb-save">Gideri kaydet</button></form>}
        {book.lines.map((l,i)=>l.day===day&&!l.voided&&['Günlük ücret','Ücret','Avans'].includes(l.kind)&&<div className="cb-row" key={'staff'+i}>{l.kind} · {l.name} · {l.method} · {money(l.amount)} (Puantaj) {l.enteredBy&&" · "+l.enteredBy}</div>)}
        {expenses.map((e,i)=>e.day===day&&<div className="cb-row" key={i}>{e.category} · {e.method} · {e.note} {e.enteredBy&&' · '+e.enteredBy} <strong>{money(e.amount)}</strong>
          {e.voided?'İptal':owner&&<button onClick={()=>confirm('Gider kaydı geri alınsın mı?')&&load({action:'reverse',index:i})}>Kaydı geri al</button>}</div>)}
      </>}
    </fieldset>
    </section>}
  </>;
}

