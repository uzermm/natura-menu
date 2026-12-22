'use client';
import {useState} from 'react';
import type {Book} from '@/lib/debts';
import type {Entry} from '@/lib/daily-close';
import {flow} from '@/lib/finance-flow';
import {money} from '@/lib/types';
export type Ledger=Book & {opening:number;entries:Entry[]};
export function Method(){
  return <label>Ödeme şekli<select name="method" defaultValue="" required><option value="">Seçin</option><option>Nakit</option><option>Kart</option><option>Banka</option></select></label>;
}
export function Journal({today,book,day,mode,owner,load}:{today:string;book:Ledger;day:string;mode:string;owner:boolean;load:(data:object)=>void}){
  const daily=flow(book,book.entries,day);
  const expected=daily.drawer===null||daily.unknown?null:book.opening+daily.drawer;

  const credit=mode==='Vadeli alışlar';
  const options=credit?['Vadeli']:['Sayım','Giriş','Çıkış'];
  const [kind,setKind]=useState(options[0]);
  const [from,start]=useState(day);
  const [to,end]=useState(day);
  const valid=from>='2000-01-01'&&from<=to&&to<=today;
  const rows=mode!=='Kasa hareketleri'||!valid?[]:[
    ...book.expenses.map((r,index)=>({...r,index,action:'reverse',label:[r.category,r.note].filter(Boolean).join(' · ')})),
    ...book.lines.flatMap((r,index)=>['Günlük ücret','Ücret','Avans'].includes(r.kind)?
      [{...r,index,action:'undo',label:'Ücret · '+r.name}]:[])
  ].filter(r=>from<=r.day&&r.day<=to).reverse().sort((a,b)=>b.day.localeCompare(a.day));
  const sum=(action:string)=>rows.reduce((s,r)=>r.voided||r.action!==action?s:s+r.amount,0);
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
    {!credit&&<section aria-label="Ödeme dökümü">
      <h3>Harcama ve ücret dökümü</h3>
      <div className="cb-date">
        <label>Başlangıç tarihi<input type="date" min="2000-01-01" max={today} value={from} onChange={e=>start(e.target.value)}/></label>
        <label>Bitiş tarihi<input type="date" min="2000-01-01" max={today} value={to} onChange={e=>end(e.target.value)}/></label>
        <button type="button" onClick={()=>{start(today);end(today)}}>Bugün</button>
      </div>
      {!valid?<p role="alert">Bugünü geçmeyen geçerli bir tarih aralığı seçin.</p>:<>
        <div className="fin-summary">
          <div>Harcamalar<strong>{money(sum('reverse'))}</strong></div>
          <div>Ücretler<strong>{money(sum('undo'))}</strong></div>
          <div>Toplam<strong>{money(sum('reverse')+sum('undo'))}</strong></div>
        </div>
        {!rows.length&&<p>Bu aralıkta kayıt yok.</p>}
        {rows.map(r=><div className="cb-row" key={r.action+r.index}>
          <span>{r.day.split('-').reverse().join('.')} · {r.label} · {r.method} {r.enteredBy&&' · '+r.enteredBy}</span>
          <strong>{money(r.amount)}</strong>
          {owner&&!r.voided&&'category' in r&&<details><summary>Gideri düzelt</summary>
           <form onSubmit={e=>{
            e.preventDefault();
            const data=Object.fromEntries(new FormData(e.currentTarget));
            if(confirm(r.day+' → '+data.day+' · '+data.category+' · '+money(r.amount)+' · '+r.method+' olarak düzeltilecek. Onaylıyor musunuz?'))
             load({...data,action:'correctExpense',index:r.index});
           }}>
            <label>Gider günü<input name="day" type="date" required min="2000-01-01" max={today} defaultValue={r.day}/></label>
            <label>Gider kategorisi<input name="category" required maxLength={50} defaultValue={r.category}/></label>
            <label>Gider açıklaması<input name="note" maxLength={200} defaultValue={r.note}/></label>
            <button type="submit">Gider düzeltmesini kaydet</button>
           </form>
          </details>}
          {r.voided?'İptal':owner&&<button type="button" onClick={()=>confirm(r.day+' · '+r.label+' · '+money(r.amount)+' geri alınsın mı?')&&load({action:r.action,index:r.index})}>Geri al</button>}
        </div>)}
      </>}
      {owner&&<details key={'staff'+book.revision}><summary>Personel ekle</summary>
       <form onSubmit={e=>{e.preventDefault();load({action:'staff',day,note:new FormData(e.currentTarget).get('note')})}}>
        <label>Adı<input name="note" required maxLength={120}/></label>
        <button className="cb-save">İsmi kaydet</button>
       </form>
      </details>}
    </section>}
  </>;
}
