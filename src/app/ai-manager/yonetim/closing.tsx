'use client';
import {Reports} from './reports';
import {QuickEntry} from '@/components/quick-entry';
import {Finance} from './finance';
import {useState} from 'react';
import {useRouter} from 'next/navigation';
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
  const router=useRouter();
  const closed=!!last&&!last.open;
  const labels=['Nakit','Kart','Online','Yemek Kartı'];
  const totals=[last?.cash??0,last?.card??0,last?.online??0,last?.meal??0];
  const [adjust,change]=useState(false);
  const [note,setNote]=useState('');
  const [values,setValues]=useState(['','','','']);
  const amounts=values.map(v=>v.trim()?cents(v):adjust?null:0);
  const valid=amounts.every(n=>n!==null);
  const added=amounts.reduce<number>((sum,n)=>sum+(n??0),0);
  const current=totals.reduce((s,n)=>s+n,0);
  const dirty=values.some(v=>v.trim())||!!note.trim();
  function toggle(){
    change(!adjust);setValues(adjust?['','','','']:totals.map(input));setNote('');setError('');
  }
  const [selected,setSelected]=useState(day);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const a=last?.cash??null,b=last?.card??null;
  const sum=a===null||b===null?null:a+b;
  const total=pos?pos.cash+pos.card:null;
  const diff=sum===null||total===null?null:sum-total;
  const mismatch=pos && (a!==pos.cash||b!==pos.card);
  const changed=!!last&&(last.sourceCash!==(pos?.cash??null)||last.sourceCard!==(pos?.card??null));
  async function save(action:'add'|'close'|'adjust'){
    if(busy||selected!==day||!valid||(action==='add'&&!added)||(action==='close'&&dirty))return;
    if(action==='close'&&!confirm(label(day)+' · '+money(current)+' tahsilatla finans günü kapatılsın mı? POS açık kalır.'))return;
    if(action==='adjust'&&!confirm('Gün toplamı '+money(added)+' olarak düzeltilecek. Onaylıyor musunuz?'))return;
    const [cash,card,online,meal]=action==='close'?totals.map(input):values.map(v=>v.trim()||'0');
    setBusy(true);setError('');
    try{
      const r=await fetch('/api/ai-manager/closing',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({action,note,day,cash,card,online,meal,revision:last?.revision??0})});
      if(!r.ok){setError((await r.json()).error||'Kaydedilemedi.');setBusy(false);return;}
      if(onDay)onDay(day);else router.refresh();
    }catch{setError('Kayıt doğrulanamadı. Tekrar denemeden önce sayfayı yenileyin.');setBusy(false);}
  }
  return <div className="closebook">

    <header><h1>{title}</h1><span>{owner?'İşletme sahibi':'Salt okunur'}</span></header>
    <Finance owner={owner} day={day} today={today}>
    <div className={'cb-grid cb-entry-grid'+(owner?'':' cb-entry-readonly')}><section className="cb-receipts" aria-label="Kafe günlük kasası">
      <h2>Kafe günlük kasası</h2>
      <form onSubmit={onDay?event=>{event.preventDefault();onDay(selected);}:undefined} method="get" className="cb-date"><label>Gün <input name="day" type="date" value={selected} onChange={e=>setSelected(e.target.value)} required max={today}/></label><button disabled={busy}>Aç</button></form>
      <p>{selected!==day?'Seçilen günü açmak için Aç düğmesine basın. Görüntülenen gün ':' '}{label(day)} · {closed?'Gün kapalı':last?'Gün açık':'Gün açık · Henüz hareket yok'}</p>
      <div className="fin-summary">{labels.map((l,i)=><div key={l}>{l}<strong>{money(totals[i])}</strong></div>)}</div>
      <div className="cb-total">Kayıtlı tahsilat <strong>{money(current)}</strong></div>
      {owner&&<>
        {(!closed||adjust)&&<form onSubmit={e=>{e.preventDefault();void save(adjust?'adjust':'add');}}>
          <p>{adjust?'Dört alanı günün doğru toplamlarıyla değiştirin.':'Sadece yeni tahsilatları yazın. Boş alanlar değişmez. Online için bankaya bugün yatan net tutarı kullanın. Yemek kartını ayrıca girin.'}</p>
          <div className="cb-fields">{labels.map((name,i)=><label key={name}>{name} (TL)
            <input inputMode="decimal" maxLength={16} value={values[i]} placeholder="0,00" required={adjust} disabled={busy}
            onChange={e=>setValues(values.map((v,j)=>i===j?e.target.value:v))}/></label>)}</div>
          <label style={{display:'grid',gridTemplateColumns:'minmax(0,1fr)',gap:6,marginTop:16,marginBottom:12}}>
            <span>Not (isteğe bağlı)</span>
            <input style={{width:'100%',minWidth:0,boxSizing:'border-box'}} value={note} disabled={busy} maxLength={140} onChange={e=>setNote(e.target.value)}/>
          </label>
          <p>{valid?(adjust?'Yeni toplam ':'Eklenecek ')+money(added):'Tutar örneği 1.250,50'}</p>
          <button className="cb-save" disabled={busy||selected!==day||!valid||(!adjust&&!added)}>{adjust?'Düzeltmeyi kaydet':'Hareket ekle'}</button>
        </form>}
        <div className="cb-date">
          {last&&<button disabled={busy||(!adjust&&dirty)} onClick={toggle}>{adjust?'Vazgeç':'Toplamları düzelt'}</button>}
          {!closed&&!adjust&&<button disabled={busy||selected!==day||dirty} onClick={()=>save('close')}>Günü kapat</button>}
        </div>
        {dirty&&!adjust&&<p>Önce hareketi ekleyin veya alanları temizleyin.</p>}
        {error&&<p role="alert">{error}</p>}
      </>}
      <p>23 Aralık 2026’dan itibaren kafe günü İstanbul saatiyle 05.00’te başlar. Cari tahsilat dahil. Açılış parasını ve kasa transferlerini eklemeyin. Günü kapatmak POS işlemlerini etkilemez.</p>
    </section>{owner&&<QuickEntry/>}</div><section className="cb-comparison" aria-label="NaturApp ile karşılaştırma">
      <div className="cb-comparison-copy"><h2>NaturApp ile karşılaştırma</h2>
      <p>Yalnız nakit ve kart · Bildirilen {fmt(sum)} − sistemde kayıtlı</p></div>
      <div className="cb-comparison-table">
      <table><thead><tr><th>Tür</th><th>Sistem</th><th>Fark</th></tr></thead>
      <tbody>{(['cash','card'] as const).map((k,i)=>{
        const n=i?b:a;
        return <tr key={k}><th>{i?'Kart':'Nakit'}</th><td>{fmt(pos?.[k]??null)}</td><td>{fmt(pos&&n!==null?n-pos[k]:null)}</td></tr>;
      })}<tr><th>Toplam</th><td>{fmt(total)}</td><td>{fmt(diff)}</td></tr></tbody></table></div>
      <div className="cb-comparison-notes"><p className="cb-note" aria-live="polite">{!pos?'Bu gün için nakit veya kart hareketi bulunamadı. Kapsamı kontrol et.':
        sum===null?'Henüz hareket girilmedi.':diff===0?(mismatch?'Toplam eşit, ödeme türleri farklı.':'Her iki tutar da eşleşiyor.'):
        (diff??0)>0?'Bildirilen tahsilat daha yüksek. Eksik kayıt, iade ve saat sınırını kontrol et.':'Sistemdeki tahsilat daha yüksek. Sayımı ve kart raporunu kontrol et.'}</p>
      {changed&&<p role="alert">Sistem tutarları son kayıttan sonra değişti.</p>}
      <p>Dahil edilen cari tahsilat · Nakit {money(ledger.cash)} / Kart {money(ledger.card)}</p>
      <p>Fark tek başına eksik satış kanıtı değildir. Bildirimler POS satışına eklenmez.</p></div>
    </section>
    <section><h2>Son 7 kayıtlı gün</h2>
      {!recent.length&&<p>İlk kapanış kaydedildiğinde burada görünecek.</p>}
      {recent.map(r=><a className="cb-row" key={r.day} href={link(r.day)} onClick={onDay?e=>{e.preventDefault();onDay(r.day);window.scrollTo(0,0);}:undefined}><span>{label(r.day)} · {r.open?'Açık':'Kapalı'}</span><strong>{money(r.cash+r.card+(r.online??0)+(r.meal??0))}</strong>
        <span>Kayıt anındaki fark {fmt(r.sourceCash===null||r.sourceCard===null?null:r.cash+r.card-r.sourceCash-r.sourceCard)}</span></a>)}
    </section>
    {last&&<section><h2>{label(day)} · Kayıt geçmişi</h2>{entries.map((r,i)=><div className="cb-row" key={r.revision}>
      <span>{r.action==='add'?'Hareket +'+money(r.cash+r.card+(r.meal??0)+(r.online??0)-(entries[i+1]?.cash??0)-(entries[i+1]?.card??0)-(entries[i+1]?.meal??0)-(entries[i+1]?.online??0)):r.action==='adjust'?'Düzeltme':'Kapanış'} · {r.note} · #{r.revision} · {new Date(r.stamp).toLocaleString('tr-TR',{timeZone:'Europe/Istanbul'})}</span>
      <span>Birikimli · Nakit {money(r.cash)}</span><span>Kart {money(r.card)}</span><span>Online {fmt(r.online??null)}</span><span>Yemek Kartı {fmt(r.meal??null)}</span></div>)}</section>}
    </Finance>
    {owner&&<Reports/>}
  </div>;
}
