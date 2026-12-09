'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import {Receipt,RefreshCw} from 'lucide-react';
import {api} from '@/lib/client';
import {Button} from './ui/button';
import type {Organization} from '@/lib/organization-model';
import type {Ticket} from '@/lib/pos-types';
type Finance={ticket:Ticket|null;day_id:string};
const money=(n:number)=>new Intl.NumberFormat('tr-TR',{style:'currency',currency:'TRY'}).format(n/100);
export function OrganizationFinancePanel({event,onLinked,onOpenTicket}:{event:Organization;onLinked:(linked:boolean)=>void;onOpenTicket:(id:string)=>void}){
 const [data,setData]=useState<Finance|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const notify=useRef(onLinked);notify.current=onLinked;
 const load=useCallback(async()=>{const d=await api<Finance>('/api/organizations?id='+event.id,undefined,'GET');setData(d);notify.current(!!d.ticket);},[event.id]);
 useEffect(()=>{void load().catch(e=>setError(e.message));},[load]);
 async function open(){if(!data)return;setBusy(true);setError('');try{const result=await api<Finance>('/api/organizations',{action:'open_ticket',request_id:crypto.randomUUID(),id:event.id,version:event.version,ticketVersion:data.ticket?.version??null,day_id:data.day_id});setData(result);notify.current(!!result.ticket);}catch(e){setError((e as Error).message);await load().catch(()=>{});}finally{setBusy(false);}}
 const t=data?.ticket,allowed=['confirmed','completed'].includes(event.status);
 return <section aria-label="Organizasyon Adisyonu" className="mt-5 space-y-3 rounded-xl border border-[#d6e2cc] bg-[#f4f7ef] p-4"><div className="flex items-center justify-between"><h3 className="flex items-center gap-2 text-sm font-bold text-[#315b3f]"><Receipt size={17}/>Adisyon</h3><Button type="button" variant="ghost" size="icon" aria-label="Adisyonu yenile" disabled={busy} onClick={()=>{setBusy(true);void load().then(()=>setError('')).catch(e=>setError(e.message)).finally(()=>setBusy(false));}}><RefreshCw size={15} className={busy?'animate-spin':''}/></Button></div>
 {!data&&<p className="text-xs text-slate-500">Adisyon yükleniyor…</p>}{data&&<>{t?<><div className="grid grid-cols-2 gap-2 text-xs">{[['Toplam Tahsilat',money(t.paid)],['Kalan',money(t.remaining)]].map(([title,value])=><div key={title} className="rounded-lg bg-white p-2"><span className="block text-slate-500">{title}</span><strong className="mt-1 block break-words text-sm text-[#315b3f]">{value}</strong></div>)}</div><p className="text-xs text-slate-600">Adisyon #{t.number} · {t.status==='closed'?'Kapandı':'Açık'} · Güncel hesap {money(t.total)}</p><Button type="button" variant="outline" className="w-full" disabled={busy} onClick={()=>onOpenTicket(t.id)}><Receipt size={16}/>Adisyonu Aç · Ek Tüketim / Ödeme</Button></>:<><Button type="button" variant="outline" className="w-full" disabled={!allowed||busy} onClick={()=>void open()}><Receipt size={16}/>{busy?'Oluşturuluyor…':'Organizasyon Adisyonunu Oluştur'}</Button>{!allowed&&<p className="text-xs text-amber-800">Adisyon açmadan önce yönetici rezervasyonu kesinleştirmeli.</p>}</>}
 <p className="text-[11px] text-slate-500">Ek tüketimleri ve ödemeleri bağlı adisyon ekranından yönetin.</p></>}{error&&<p role="alert" className="text-sm text-red-700">{error}</p>}</section>;
}