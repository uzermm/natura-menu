'use client';
import {Finance} from './finance';
import {useState,type FormEvent} from 'react';
import {money} from '@/lib/types';
import {cents} from '@/lib/closing-money';
import type {ClosingView} from '@/lib/daily-close';

const label=(s:string)=>s.split('-').reverse().join('.');
const input=(n?:number)=>n==null?'':(n/100).toFixed(2).replace('.',',');
const fmt=(n:number|null)=>n===null?'—':money(n);
const link=(day:string)=>'/ai-manager/yonetim?day='+day;
export function Closing({view,today,owner,onDay,title='Finans'}:{title?:string;onDay?:(day:string)=>void;view:ClosingView;today:string;owner:boolean}){
  const {day,pos,ledger,entries,recent}=view;
  const last=entries[0];
  const [cash,setCash]=useState(input(last?.cash));
  const [card,setCard]=useState(input(last?.card));
  const [online,setOnline]=useState(input(last?.online));
  const [meal,setMeal]=useState(input(last?.meal));
  const o=cents(online),m=cents(meal);
  const [selected,setSelected]=useState(day);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const a=cents(cash),b=cents(card);
  const sum=a===null||b===null?null:a+b;
  const total=pos?pos.cash+pos.card:null;
  const diff=sum===null||total===null?null:sum-total;
  const mismatch=pos && (a!==pos.cash||b!==pos.card);
  const changed=!!last&&(last.sourceCash!==(pos?.cash??null)||last.sourceCard!==(pos?.card??null));
  async function save(e:FormEvent){
    e.preventDefault();
    if(busy||selected!==day||sum===null||o===null||m===null)return;
    setBusy(true);setError('');
    try{
      const r=await fetch('/api/ai-manager/closing',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({day,cash,card,online,meal,revision:last?.revision??0})});
      if(!r.ok){setError((await r.json()).error||'Kaydedilemedi.');setBusy(false);return;}
      if(onDay)onDay(day);else window.location.replace(link(day));
    }catch{setError('Kayıt doğrulanamadı. Tekrar denemeden önce sayfayı yenileyin.');setBusy(false);}
  }
  return <div className="closebook">

    <header><h1>{title}</h1><span>{owner?'İşletme sahibi':'Salt okunur'}</span></header>
    <Finance owner={owner} day={day} today={today}>
    <div className="cb-grid"><section>
      <h2>Kafe günlük kapanışı</h2>
      <form onSubmit={onDay?event=>{event.preventDefault();onDay(selected);}:undefined} method="get" className="cb-date"><label>Gün <input name="day" type="date" value={selected} onChange={e=>setSelected(e.target.value)} required max={today}/></label><button disabled={busy}>Aç</button></form>
      <p>{selected!==day?'Seçilen günü açmak için Aç düğmesine basın. Görüntülenen gün ':' '}{label(day)} · {last?'Kaydedildi · Sürüm '+last.revision:'Henüz kaydedilmedi'}</p>
      <p>İstanbul saatiyle 00.00–24.00 arasındaki iade sonrası tahsilatları gir. Cari tahsilatı dahil et. Açılış parasını ve kasa hareketlerini hariç tut. Online alanına bugün bankaya geçen net tutarı, yemek kartına bugünkü yemek kartı tahsilatını yaz. Her tutarı yalnız bir alana gir.</p>
      <form onSubmit={save}>
        <div className="cb-fields">{(['Nakit','Kart','Online','Yemek Kartı'] as const).map((name,i)=><label key={name}>{name} (TL)
          <input inputMode="decimal" maxLength={16} value={[cash,card,online,meal][i]} placeholder={owner?'0,00':'—'} required
          readOnly={!owner||busy} onChange={e=>[setCash,setCard,setOnline,setMeal][i](e.target.value)}/></label>)}</div>
        <p>Binlik ayırıcı nokta, kuruş için virgül kullan. Tahsilat yoksa 0 gir.</p>
        <div className="cb-total">Toplam tahsilat <strong>{fmt(sum===null||o===null||m===null?null:sum+o+m)}</strong></div>
        {owner&&<button className="cb-save" disabled={busy||selected!==day||sum===null||o===null||m===null||(!changed&&last?.cash===a&&last?.card===b&&last?.online===o&&last?.meal===m)}>
          {busy?'Kaydediliyor…':last?'Düzeltmeyi kaydet':'Kapanışı kaydet'}</button>}
        {error&&<p role="alert">{error}</p>}
      </form>
    </section><section>
      <h2>NaturApp ile karşılaştırma</h2>
      <p>Yalnız nakit ve kart · Bildirilen {fmt(sum)} − sistemde kayıtlı</p>
      <table><thead><tr><th>Tür</th><th>Sistem</th><th>Fark</th></tr></thead>
      <tbody>{(['cash','card'] as const).map((k,i)=>{
        const n=i?b:a;
        return <tr key={k}><th>{i?'Kart':'Nakit'}</th><td>{fmt(pos?.[k]??null)}</td><td>{fmt(pos&&n!==null?n-pos[k]:null)}</td></tr>;
      })}<tr><th>Toplam</th><td>{fmt(total)}</td><td>{fmt(diff)}</td></tr></tbody></table>
      <p className="cb-note" aria-live="polite">{!pos?'Bu gün için nakit veya kart hareketi bulunamadı. Kapsamı kontrol et.':
        sum===null?'İki tutar da gerekli. Örnek 1.250,50':diff===0?(mismatch?'Toplam eşit, ödeme türleri farklı.':'Her iki tutar da eşleşiyor.'):
        (diff??0)>0?'Bildirilen tahsilat daha yüksek. Eksik kayıt, iade ve saat sınırını kontrol et.':'Sistemdeki tahsilat daha yüksek. Sayımı ve kart raporunu kontrol et.'}</p>
      {changed&&<p role="alert">Sistem tutarları son kayıttan sonra değişti.</p>}
      <p>Dahil edilen cari tahsilat · Nakit {money(ledger.cash)} / Kart {money(ledger.card)}</p>
      <p>Fark tek başına eksik satış kanıtı değildir. Bildirimler POS satışına eklenmez.</p>
    </section></div>
    <section><h2>Son 7 kayıtlı gün</h2>
      {!recent.length&&<p>İlk kapanış kaydedildiğinde burada görünecek.</p>}
      {recent.map(r=><a className="cb-row" key={r.day} href={link(r.day)} onClick={onDay?e=>{e.preventDefault();onDay(r.day);window.scrollTo(0,0);}:undefined}><span>{label(r.day)}</span><strong>{money(r.cash+r.card+(r.online??0)+(r.meal??0))}</strong>
        <span>Nakit ve kart farkı {fmt(r.sourceCash===null||r.sourceCard===null?null:r.cash+r.card-r.sourceCash-r.sourceCard)}</span></a>)}
    </section>
    {last&&<section><h2>{label(day)} · Kayıt geçmişi</h2>{entries.map(r=><div className="cb-row" key={r.revision}>
      <span>#{r.revision} · {new Date(r.stamp).toLocaleString('tr-TR',{timeZone:'Europe/Istanbul'})}</span>
      <span>Nakit {money(r.cash)}</span><span>Kart {money(r.card)}</span><span>Online {fmt(r.online??null)}</span><span>Yemek Kartı {fmt(r.meal??null)}</span></div>)}</section>}
    </Finance>
  </div>;
}
