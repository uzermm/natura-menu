'use client';
import {useState} from 'react';
import type {Book} from '@/lib/debts';
import type {Entry} from '@/lib/daily-close';
import {flow,staffKey,wageHistory} from '@/lib/finance-flow';
import {money} from '@/lib/types';
export type Ledger=Book & {opening:number;entries:Entry[]};
export function Method(){
  return <label>Ödeme şekli<select name="method" defaultValue="" required><option value="">Seçin</option><option>Nakit</option><option>Kart</option><option>Banka</option></select></label>;
}
export function Journal({book,day,mode,owner,load}:{book:Ledger;day:string;mode:string;owner:boolean;load:(data:object)=>void}){
  const daily=flow(book,book.entries,day);
  const expected=daily.drawer===null||daily.unknown?null:book.opening+daily.drawer;

  const credit=mode==='Vadeli alışlar';
  const options=credit?['Vadeli']:['Sayım','Giriş','Çıkış'];
  const [kind,setKind]=useState(options[0]);
  if(mode==='Ücret'){
    const history=wageHistory(book.lines);
    const names=Array.from(new Map(book.lines.filter(l=>!l.voided&&['Personel','Tarife','Mesai','Ücret','Avans','Günlük ücret'].includes(l.kind)).map(l=>[staffKey(l.name),l.name])).values()).sort((a,b)=>a.localeCompare(b,'tr'));
    return <>
     {owner&&<>
      <details key={'staff'+book.revision} open={!names.length}><summary>Personel ekle</summary>
       <form onSubmit={e=>{e.preventDefault();load({action:'staff',day,note:new FormData(e.currentTarget).get('note')})}}>
        <label>Adı<input name="note" required maxLength={120}/></label>
        <button className="cb-save">İsmi kaydet</button>
       </form>
      </details>
      <form key={book.revision} onSubmit={e=>{
       e.preventDefault();
       const data=Object.fromEntries(new FormData(e.currentTarget));
       if(confirm(day+' · '+data.note+' · '+data.amount+' TL · '+data.method+' kaydedilsin mi?'))load({action:'line',kind:'Ücret',day,...data});
      }}>
       <div className="cb-fields">
        <label>Personel<select name="note" defaultValue="" required><option value="">Seçin</option>{names.map(n=><option key={n}>{n}</option>)}</select></label>
        <label>Ücret (TL)<input name="amount" inputMode="decimal" placeholder="0,00" required/></label>
       </div>
       <details><summary>Ödeme şekli (varsayılan nakit)</summary><select name="method" aria-label="Ödeme şekli" defaultValue="Nakit"><option>Nakit</option><option>Banka</option><option>Kart</option></select></details>
       <button className="cb-save" disabled={!names.length}>Ücreti kaydet</button>
      </form>
     </>}
     <div className="cb-total">Günlük ödenen <strong>{money(history.filter(h=>h.day===day).reduce((a,h)=>a+h.paid,0))}</strong></div>
     {history.filter(h=>h.day<=day).map(h=><details key={h.day+h.name}>
      <summary>{h.day} · {h.name} · Ücret · {h.paid?money(h.paid):'Ödeme kaydı yok'}</summary>
      {h.earned>0&&<p>Eski hakediş {money(h.earned)}. Ödenen toplama yalnızca ödeme kayıtları dahildir.</p>}
      {h.items.map(({index,line})=><div key={index} className="cb-row">
       {line.kind==='Mesai'?'Hakediş kaydı':line.kind==='Avans'?'Avans ödemesi':'Ücret'} · {line.method} {money(line.amount)} {line.enteredBy}
       {owner&&<button onClick={()=>confirm(h.day+' · '+h.name+' · '+money(line.amount)+' kaydı geri alınsın mı?')&&load({action:'undo',index})}>Geri al</button>}
      </div>)}
     </details>)}
    </>;
  }
  if(mode==='Özet')return <>
    {[day,day.slice(0,7)].map(prefix=>{
      const s=flow(book,book.entries,prefix);
      return <div key={prefix}><h3>{prefix===day?'Günlük':'Aylık'} · {s.days} kayıtlı gün · {book.entries.filter(e=>e.day.startsWith(prefix)&&e.open).length} açık</h3>
        <div className="fin-summary">
          <div>Tahsilat<strong>{s.days?money(s.incoming):'—'}</strong></div>
          <div>İçinde online<strong>{s.days?money(s.online):'—'}</strong></div>
          <div>Ödenen giderler<strong>{money(s.expenses)}</strong></div>
          <div>Borç ödemeleri<strong>{money(s.debts)}</strong></div>
          <div>Tahsilat − ödemeler<strong>{s.days?money(s.balance):'—'}</strong></div>
        </div>
      </div>;
    })}
    <p>Açık günler dahil kayıtlı tahsilatlar ve ödemeler. Online banka girişleri tahsilata dahildir. Kartların banka valörü, stok maliyeti ve kasa transferleri bu farka dahil değildir. Kâr veya banka bakiyesi olarak kullanmayın.</p>
    <h3>Borç hedefi · 0 TL</h3>
    {['Devreden','Vadeli'].map((label,i)=>{
      const rows=book.rows.filter(r=>!r.voided&&Boolean(r.day)===Boolean(i));
      const total=rows.reduce((a,r)=>a+r.amount,0),paid=rows.reduce((a,r)=>a+r.paid,0);
      return <div key={label}><p>{label} · Kalan {money(total-paid)} · Ödenen {money(paid)} / {money(total)}</p>
        {total>0&&<progress style={{width:'100%'}} value={paid} max={total} aria-label={label}/>}</div>;
    })}
    <div className="cb-total">Güncel toplam borç <strong>{money(book.rows.reduce((a,r)=>r.voided?a:a+r.amount-r.paid,0))}</strong></div>
  </>;
  return <>
    {mode==='Kasa hareketleri'&&<>
      <div className="fin-summary">
        <div>Açılış<strong>{money(book.opening)}</strong></div>
        <div>Nakit tahsilat<strong>{daily.days?money(book.entries.find(e=>e.day===day)!.cash):'—'}</strong></div>
        <div>Nakit ödemeler<strong>{money(daily.cashOut)}</strong></div>
        <div>Diğer giriş − çıkış<strong>{money(daily.moves)}</strong></div>
        <div>Beklenen kasa<strong>{expected===null?'—':money(expected)}</strong></div>
        <div>Sayılan<strong>{daily.count===undefined?'—':money(daily.count)}</strong></div>
        <div>Sayım farkı<strong>{daily.count===undefined||expected===null?'—':money(daily.count-expected)}</strong></div>
      </div>
      <p>Beklenen kasa ilk hareketle hesaplanır. Açılış kaydedilene kadar POS ayarı kullanılır. Giriş ve çıkış yalnızca para takviyesi veya çekimi içindir. Kayıtlı gider ve ödemeleri tekrarlamayın. Sayımı değiştirmek için önce eski sayımı geri alın.</p>
      {daily.unknown&&<p role="alert">Ödeme şekli bilinmeyen borç ödemesi var.</p>}
    </>}
    {credit&&<p>Firma ve belge numarasıyla kaydedin. Peşin giderlere eklemeyin.</p>}
    {owner&&<form key={book.revision+':'+kind} onSubmit={e=>{
      e.preventDefault();
      const data=Object.fromEntries(new FormData(e.currentTarget));
      if(confirm(day+' · '+kind+' · '+(data.note||'')+' · '+data.amount+' TL kaydedilsin mi?'))load({action:'line',kind,day,...data});
    }}>
      <div className="cb-fields">
        {!credit&&<label>İşlem<select value={kind} onChange={e=>setKind(e.target.value)}>{options.map(o=><option key={o}>{o}</option>)}</select></label>}
        {kind!=='Sayım'&&<label>{credit?'Firma ve belge no':'Açıklama'}<input name="note" required maxLength={120}/></label>}
        {credit&&<label>Vade<input type="date" min={day} name="due" required/></label>}
        <label>Tutar (TL)<input name="amount" inputMode="decimal" required/></label>
      </div>
      <button className="cb-save">{kind} kaydet</button>
    </form>}
    {book.lines.map((l,index)=>l.day===day&&options.includes(l.kind)&&<div className="cb-row" key={index}>{l.kind} {l.name} {l.start} {l.end} {l.method} · {money(l.amount)} {l.enteredBy&&' · '+l.enteredBy}
      {l.voided?'İptal':owner&&<button onClick={()=>confirm('Bu kayıt geri alınsın mı?')&&load({action:'undo',index})}>Geri al</button>}</div>)}
  </>;
}
