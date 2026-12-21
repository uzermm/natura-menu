'use client';
import {useState} from 'react';
import type {Book} from '@/lib/debts';
import type {Entry} from '@/lib/daily-close';
import {flow,minutes} from '@/lib/finance-flow';
import {money} from '@/lib/types';
export type Ledger=Book & {opening:number;entries:Entry[]};
export function Method(){
  return <label>Ödeme şekli<select name="method" defaultValue="" required><option value="">Seçin</option><option>Nakit</option><option>Kart</option><option>Banka</option></select></label>;
}
export function Journal({book,day,mode,owner,load}:{book:Ledger;day:string;mode:string;owner:boolean;load:(data:object)=>void}){
  const daily=flow(book,book.entries,day);
  const expected=daily.drawer===null||daily.unknown?null:book.opening+daily.drawer;
  const staff=mode==='Personel ve puantaj';
  const credit=mode==='Vadeli alışlar';
  const options=staff?['Mesai','Ücret','Avans']:credit?['Vadeli']:['Sayım','Giriş','Çıkış'];
  const [kind,setKind]=useState(options[0]);
  const [unit,setUnit]=useState('Saat');
  const staffLines=book.lines.filter(l=>!l.voided&&['Mesai','Ücret','Avans'].includes(l.kind));
  const names=Array.from(new Set(staffLines.map(l=>l.name)));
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
    <p>Yalnız kayıtlı gün · {book.entries.filter(e=>e.day.startsWith(prefix)&&e.open).length} açıklar ve ödemeler. Online banka girişleri tahsilata dahildir. Kartların banka valörü, stok maliyeti ve kasa transferleri bu farka dahil değildir. Kâr veya banka bakiyesi olarak kullanmayın.</p>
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
    {staff&&<>
      <p>Mesai hakediş oluşturur. Ücret ve avans ödemeleri giderlere bir kez yansır. Giderler ekranından tekrar girmeyin. Personel adını her seferinde aynı yazın.</p>
      {names.map(name=>{
        const rows=staffLines.filter(l=>l.name===name);
        const earned=rows.reduce((a,l)=>a+(l.kind==='Mesai'?l.amount:0),0);
        const paid=rows.reduce((a,l)=>a+(l.kind==='Mesai'?0:l.amount),0);
        const mins=rows.reduce((a,l)=>a+(l.kind==='Mesai'&&l.day.startsWith(day.slice(0,7))?minutes(l.start!,l.end!,l.pause!):0),0);
        return <details key={name}><summary>{name} · Ay {(mins/60).toFixed(2)} saat · {earned>=paid?'Kalan':'Fazla ödeme'} {money(Math.abs(earned-paid))}</summary>
          <p>Tüm dönem · Hakediş {money(earned)} · Ödeme {money(paid)}</p>
          {rows.slice().reverse().map((l,i)=><p key={i}>{l.day} · {l.kind} {l.start} {l.end} {l.method} · {money(l.amount)}</p>)}</details>;
      })}
    </>}
    {credit&&<p>Firma ve belge numarasıyla kaydedin. Tutar ödendiğinde aşağıdaki borçtan düşün. Peşin giderlere eklemeyin.</p>}
    {owner&&<form key={book.revision} onSubmit={e=>{
      e.preventDefault();
      const data=Object.fromEntries(new FormData(e.currentTarget));
      if(confirm(day+' · '+kind+' · '+(data.note||'')+' · '+data.amount+' TL'+(kind==='Mesai'?' birim ücret':'')+' kaydedilsin mi?'))load({action:'line',kind,day,...data});
    }}>
      <div className="cb-fields">
        {!credit&&<label>İşlem<select value={kind} onChange={e=>setKind(e.target.value)}>{options.map(o=><option key={o}>{o}</option>)}</select></label>}
        {kind!=='Sayım'&&<label>{staff?'Personel':credit?'Firma ve belge no':'Açıklama'}<input name="note" required maxLength={120} list={staff?'fin-staff':undefined}/></label>}
        <datalist id="fin-staff">{names.map(n=><option key={n} value={n}/>)}</datalist>
        {credit&&<label>Vade<input type="date" min={day} name="due" required/></label>}
        {kind==='Mesai'&&<>
          <label>Giriş<input name="start" type="time" required/></label>
          <label>Çıkış<input name="end" type="time" required/></label>
          <label>Mola (dk)<input name="pause" type="number" defaultValue="0" min="0" required/></label>
          <label>Ücret tipi<select name="unit" value={unit} onChange={e=>setUnit(e.target.value)}><option>Saat</option><option>Gün</option></select></label>
        </>}
        {['Avans','Ücret'].includes(kind)&&<Method/>}
        <label>{kind==='Mesai'?unit+' ücreti':'Tutar'} (TL)<input key={kind+unit} name="amount" inputMode="decimal" required/></label>
      </div>
      <button className="cb-save">{kind} kaydet</button>
    </form>}
    {book.lines.map((l,index)=>l.day===day&&options.includes(l.kind)&&<div className="cb-row" key={index}>{l.kind} {l.name} {l.start} {l.end} {l.method} · {money(l.amount)}
      {l.voided?'İptal':owner&&<button onClick={()=>confirm('Bu kayıt geri alınsın mı?')&&load({action:'undo',index})}>Geri al</button>}</div>)}
  </>;
}
