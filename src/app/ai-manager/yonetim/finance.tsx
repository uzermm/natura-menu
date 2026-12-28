'use client';
import {useState,type ReactNode} from 'react';
import {money} from '@/lib/types';
import {parseRows} from '@/lib/debt-rows';
import {Journal,Method,type Ledger} from './journal';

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
  const rows=(book?.rows??[]).filter(r=>!r.voided);
  const pending=book?[...new Set([...(book.order??[]),...book.rows.map((_,i)=>i)])]
    .filter(i=>!book.rows[i].voided&&book.rows[i].paid<book.rows[i].amount)
    .map(index=>({index,r:book.rows[index]})):[];
  const total=rows.reduce((a,b)=>a+b.amount,0),paid=rows.reduce((a,b)=>a+b.paid,0);
  return <>
    <nav className="fin-tabs" aria-label="Finans bölümleri">
      {['Kasa girişi','Kasa hareketleri','Devreden borçlar','Özet'].map(m=>
        <button type="button" disabled={busy} key={m} aria-pressed={mode===m}
          onClick={()=>{select(m);if(m==='Kasa hareketleri'){setDay(today);set(undefined);load(undefined,today);return;}if(m!=='Kasa girişi')load();}}>{m}</button>)}
    </nav>
    <div hidden={mode!=='Kasa girişi'}>{children}</div>
    {mode!=='Kasa girişi'&&<section className="fin-panel">
    <fieldset disabled={busy}>
      <div className="cb-total"><h2>{mode}</h2><button type="button" onClick={()=>load()}>Yenile</button></div>
      {error&&<p role="alert">{error}</p>}
      {busy&&<p>Güncelleniyor…</p>}
      {mode!=='Devreden borçlar'&&<label className="cb-date">{mode==='Kasa hareketleri'?'Kasa günü':'Tarih'}<input type="date" required min="2000-01-01" max={today} value={day} onChange={e=>{
        const v=e.target.value;if(e.target.validity.valid){setDay(v);set(undefined);load(undefined,v);}
      }}/></label>}
      {book&&['Özet','Kasa hareketleri'].includes(mode)&&<Journal today={today} key={mode+day} book={book} day={day} mode={mode} owner={owner} load={load}/>}
      {book&&mode==='Devreden borçlar'&&<>

        <div className="fin-summary"><div>Başlangıç<strong>{money(total)}</strong></div><div>Ödenen<strong>{money(paid)}</strong></div><div>Kapanan<strong>{rows.filter(r=>r.paid===r.amount).length} / {rows.length}</strong></div></div>
        <div className="cb-total">Kalan <strong>{money(total-paid)}</strong></div>
        {total>0&&<progress style={{width:'100%'}} value={paid} max={total} aria-label="Ödenen pay"/>}
        {total===paid&&<p role="status">Açık borç yok.</p>}
        <p>Ödenen borçlar listeden kalkar. Yalnızca gerçekleşmiş ödemeyi kaydedin. Bu işlem para göndermez ve günlük giderlere eklenmez.</p>
        {pending.map(({r,index},position)=><details key={index}>
          <summary style={{cursor:'pointer',padding:'12px 8px',borderRadius:8,marginBottom:4,background:r.color==='red'?'#fee2e2':r.color==='yellow'?'#fef3c7':undefined}}>
            <strong>{position+1}. </strong>{r.color&&<span style={{color:r.color==='red'?'#991b1b':'#854d0e'}}>{r.color==='red'?'Acil':'Bekleyebilir'} · </span>}{r.name} {r.due&&(" · Vade "+r.due+(r.due<today&&r.paid<r.amount?" · Gecikti":""))} · {money(r.amount-r.paid)}</summary>
          {owner&&<div style={{display:'flex',gap:12,flexWrap:'wrap',padding:'8px 0'}}>
            <label>Sıra <select aria-label={r.name+' sırası'} value={position} onChange={e=>load({action:'priority',index,position:Number(e.target.value),color:r.color??''})}>
              {pending.map((_,i)=><option key={i} value={i}>{i+1}</option>)}
            </select></label>
            <label>Öncelik <select aria-label={r.name+' önceliği'} value={r.color??''} onChange={e=>load({action:'priority',index,position,color:e.target.value})}>
              <option value="">Renksiz</option><option value="red">🔴 Acil</option><option value="yellow">🟡 Bekleyebilir</option>
            </select></label>
          </div>}
          <p>Başlangıç {money(r.amount)} · Ödenen {money(r.paid)}</p>
          {owner&&!r.day&&<details key={'correct'+book.revision}>
            <summary>Başlangıç borcunu düzelt</summary>
            <form className="cb-date" onSubmit={e=>{
              e.preventDefault();
              const amount=new FormData(e.currentTarget).get('amount');
              if(confirm(r.name+' başlangıç borcu '+money(r.amount)+' yerine '+amount+' TL olacak. Ödemeler korunacak.'))load({action:'correctOpening',index,amount});
            }}>
              <label>Yeni başlangıç borcu (TL)<input name="amount" inputMode="decimal" required/></label>
              <button type="submit">Borç düzeltmesini kaydet</button>
            </form>
          </details>}
          {owner&&!r.day&&!r.paid&&<button type="button" disabled={busy} onClick={()=>confirm(r.name+' · '+money(r.amount)+' ödeme kaydedilmeden listeden çıkarılsın mı?')&&load({action:'excludeOpening',index})}>Listeden çıkar</button>}
          {r.day&&<p>Alış {r.day} {owner&&!r.paid&&<button onClick={()=>confirm('Vadeli alış iptal edilsin mi?')&&load({action:'drop',index})}>Alışı iptal et</button>}</p>}
          {owner&&r.amount>r.paid&&<form className="cb-date" key={book.revision} onSubmit={e=>{
            e.preventDefault();const f=new FormData(e.currentTarget);
            if(confirm(r.name+' için '+f.get('amount')+' TL ödeme kaydedilsin mi? Borç biterse adı listeden kalkar.'))load({action:'pay',index,...Object.fromEntries(f)});
          }}><input aria-label="Ödeme tarihi" name="day" type="date" max={today} defaultValue={today} required/>
          <Method/><input aria-label="Ödenen TL" name="amount" placeholder="Ödenen TL" inputMode="decimal" required/><button>Ödemeyi kaydet</button></form>}
          {book.payments.map((p,i)=>p.index===index&&<p key={i}>{p.day} · {p.method} · {money(p.amount)} {p.voided?'İptal':owner&&<button onClick={()=>confirm('Ödeme kaydı geri alınsın mı?')&&load({action:'cancel',index:i})}>Kaydı geri al</button>}</p>)}
        </details>)}
        {owner&&mode==='Devreden borçlar'&&book.rows.some(r=>r.voided&&!r.day)&&<details><summary>Takip dışı kayıtlar</summary>
          {book.rows.map((r,index)=>r.voided&&!r.day&&<p key={index}>{r.name} · {money(r.amount)} <button disabled={busy} onClick={()=>confirm(r.name+' listeye geri alınsın mı?')&&load({action:'restoreOpening',index})}>Listeye geri al</button></p>)}
        </details>}
        {owner&&mode==='Devreden borçlar'&&<details open={!rows.length}><summary>Borç ekle</summary>
          <p>Her satıra önce TL tutarını, ardından farklı bir açıklama girin.</p>
          <textarea aria-label="Borç listesi" rows={8} style={{width:'100%',border:'1px solid #aaa'}} value={text} onChange={e=>edit(e.target.value)}/>
          <p>{preview.length} kalem · {money(preview.reduce((a,b)=>a+b.amount,0))}</p>
          <button disabled={!preview.length} onClick={()=>confirm('Liste kontrol edildi mi? Borçlar kalıcı olarak eklenecek.')&&load({action:'add',text})}>Borçları kaydet</button>
        </details>}
      </>}
    </fieldset>
    </section>}
  </>;
}

