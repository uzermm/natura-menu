'use client';
import {useState} from 'react';
import type {Book} from '@/lib/debts';
import type {Entry} from '@/lib/daily-close';
import {cents} from '@/lib/closing-money';
import {flow,minutes,rateOn,staffKey,earnings} from '@/lib/finance-flow';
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
  const options=staff?['Günlük ücret','Ücret','Avans','Mesai']:credit?['Vadeli']:['Sayım','Giriş','Çıkış'];
  const [kind,setKind]=useState(options[0]);
  const [manual,setUnit]=useState('Saat');
  const [person,choose]=useState('');
  const [estimate,setEstimate]=useState({revision:0,value:''});
  const show=(value:string)=>setEstimate({revision:book.revision,value});
  const preview=estimate.revision===book.revision?estimate.value:'';
  const card=rateOn(book.lines,person,day);
  const unit=card?.unit??manual;
  const decimal=(amount:number)=>(amount/100).toFixed(2).replace('.',',');
  const staffLines=book.lines.filter(l=>!l.voided&&['Günlük ücret','Mesai','Ücret','Avans'].includes(l.kind));
  const profiles=book.lines.filter(l=>!l.voided&&l.kind==='Tarife');
  const names=Array.from(new Map([...staffLines,...profiles].map(l=>[staffKey(l.name),l.name])).values());
  const balance=staffLines.reduce((sum,l)=>staffKey(l.name)===staffKey(person)&&l.day<=day&&l.kind!=='Günlük ücret'?sum+(l.kind==='Mesai'?l.amount:-l.amount):sum,0);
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
    {staff&&<>
      <p>Günlük ücret için personeli seçip ödenen tutarı yazın. Aynı çalışma için ayrıca mesai veya gider girmeyin. Kayıtlı mesai borcunu ödemek için Mesai ödemesi seçin.</p>
      {owner&&<details key={'rates'+book.revision} open={!profiles.length}>
        <summary>Personel ekle veya ücret güncelle</summary>
        <form onSubmit={e=>{
          e.preventDefault();
          const data=Object.fromEntries(new FormData(e.currentTarget));
          if(confirm(day+' itibarıyla '+data.text+' · '+data.unit+' başına '+data.amount+' TL kaydedilsin mi? Kayıtlı mesailer değişmez.'))
            load({action:'rates',day,...data});
        }}>
          <p>Başlangıç tarihi {day}. Aynı ücreti alan isimleri virgülle ayırın. Değişiklik için aynı adı kullanın. Aynı tarih için son tarife geçerlidir.</p>
          <div className="cb-fields">
            <label>Personel adları<input name="text" required list="fin-staff" placeholder="Ad, Ad, Ad"/></label>
            <label>Birim<select name="unit"><option>Saat</option><option>Gün</option></select></label>
            <label>Birim ücret (TL)<input name="amount" inputMode="decimal" required/></label>
          </div>
          <button className="cb-save">Tarifeyi kaydet</button>
        </form>
      </details>}
    </>}
    {credit&&<p>Firma ve belge numarasıyla kaydedin. Tutar ödendiğinde aşağıdaki borçtan düşün. Peşin giderlere eklemeyin.</p>}
    {owner&&<form key={book.revision+':'+person+':'+kind} onChange={e=>{
      if(kind!=='Mesai'||e.target.getAttribute('name')==='note'||e.target.getAttribute('name')==='unit'){show('');return;}
      const f=new FormData(e.currentTarget);
      const n=minutes(String(f.get('start')),String(f.get('end')),Number(f.get('pause')));
      const v=cents(String(f.get('amount')));
      show(n&&v?n+' dk · Hakediş '+money(earnings(String(f.get('unit')),v,n)):'');
    }} onSubmit={e=>{
      e.preventDefault();
      const data=Object.fromEntries(new FormData(e.currentTarget));
      if(kind==='Mesai'&&!minutes(String(data.start),String(data.end),Number(data.pause))){
        alert('Çıkış girişten sonra olmalı ve mola çalışma süresinden kısa olmalı.');return;
      }
      if(confirm(day+' · '+kind+' · '+(data.note||'')+' · '+data.amount+' TL'+(data.method?' · '+data.method:'')+(kind==='Mesai'?' birim ücret · '+preview:'')+' kaydedilsin mi?'))load({action:'line',kind,day,...data});
    }}>
      <div className="cb-fields">
        {!credit&&<label>İşlem<select value={kind} onChange={e=>{setKind(e.target.value);show('')}}>{options.map(o=><option key={o} value={o}>{o==='Ücret'?'Mesai ödemesi':o}</option>)}</select></label>}
        {staff?<label>Personel<select required name="note" value={person} onChange={e=>{choose(e.target.value);show('')}}>
          <option value="">Seçin</option>{names.map(n=><option key={n}>{n}</option>)}
        </select></label>:kind!=='Sayım'&&<label>{credit?'Firma ve belge no':'Açıklama'}<input name="note" required maxLength={120}/></label>}
        <datalist id="fin-staff">{names.map(n=><option key={n} value={n}/>)}</datalist>
        {credit&&<label>Vade<input type="date" min={day} name="due" required/></label>}
        {kind==='Mesai'&&<>
          <label>Giriş<input name="start" type="time" required/></label>
          <label>Çıkış<input name="end" type="time" required/></label>
          <label>Mola (dk)<input name="pause" type="number" defaultValue="0" min="0" required/></label>
          {card?<label>Ücret tipi<input readOnly name="unit" value={unit}/></label>:<label>Ücret tipi<select name="unit" value={unit} onChange={e=>setUnit(e.target.value)}><option>Saat</option><option>Gün</option></select></label>}
        </>}
        {['Avans','Ücret'].includes(kind)&&<Method/>}
        <label>{kind==='Mesai'?unit+' ücreti':'Tutar'} (TL)<input key={kind+unit+person} defaultValue={kind==='Mesai'&&card?decimal(card.amount):kind==='Ücret'&&balance>0?decimal(balance):''} readOnly={kind==='Mesai'&&!!card} name="amount"  inputMode="decimal" required/></label>
      </div>
      {staff&&person&&kind!=='Günlük ücret'&&<p>{balance>=0?'Seçili gün sonuna kadar kalan':'Fazla ödeme'} {money(Math.abs(balance))}</p>}
      {kind==='Mesai'&&<p aria-live="polite">{preview}</p>}
      {kind==='Günlük ücret'&&<>
        <label>Ödeme şekli<select name="method" defaultValue="Nakit"><option>Nakit</option><option>Banka</option><option>Kart</option></select></label>
        {person&&balance>0&&<p role="alert">Kayıtlı mesai alacağı {money(balance)}. Günlük ücret bu bakiyeyi düşürmez.</p>}
      </>}
      <button className="cb-save">{kind==='Günlük ücret'?'Ücreti kaydet':kind+' kaydet'}</button>
    </form>}
    {staff&&<>
      {names.map(name=>{
        const rows=staffLines.filter(l=>staffKey(l.name)===staffKey(name));
        const rate=rateOn(profiles,name,day);
        const earned=rows.reduce((a,l)=>a+(['Mesai','Günlük ücret'].includes(l.kind)?l.amount:0),0);
        const paid=rows.reduce((a,l)=>a+(l.kind==='Mesai'?0:l.amount),0);
        const mins=rows.reduce((a,l)=>a+(l.kind==='Mesai'&&l.day.startsWith(day.slice(0,7))?minutes(l.start!,l.end!,l.pause!):0),0);
        return <details key={name}><summary>{name} · {rate?money(rate.amount)+"/"+rate.unit:"Tarife yok"} · Ay {(mins/60).toFixed(2)} saat · {earned>=paid?'Kalan':'Fazla ödeme'} {money(Math.abs(earned-paid))}</summary>
          <p>Tüm dönem · Hakediş {money(earned)} · Ödeme {money(paid)}</p>
          {profiles.filter(l=>staffKey(l.name)===staffKey(name)).slice().reverse().map((l,i)=><p key={'r'+i}>{l.day} · Tarife · {money(l.amount)}/{l.unit}</p>)}
          {rows.slice().reverse().map((l,i)=><p key={i}>{l.day} · {l.kind} {l.start} {l.end} {l.method} · {money(l.amount)} {l.enteredBy&&' · '+l.enteredBy}</p>)}</details>;
      })}
    </>}
    {book.lines.map((l,index)=>l.day===day&&options.includes(l.kind)&&<div className="cb-row" key={index}>{l.kind} {l.name} {l.start} {l.end} {l.method} · {money(l.amount)} {l.enteredBy&&' · '+l.enteredBy}
      {l.voided?'İptal':owner&&<button onClick={()=>confirm('Bu kayıt geri alınsın mı?')&&load({action:'undo',index})}>Geri al</button>}</div>)}
  </>;
}
