'use client';
import {useCallback,useEffect,useState} from 'react';
import {CalendarDays,ChevronRight} from 'lucide-react';
import {api} from '@/lib/client';
import {usePanelRefresh} from '@/lib/panel-refresh';
import type {OrganizationRecord} from '@/lib/organization-model';
type Preview=Pick<OrganizationRecord,'id'|'customer'|'kind'|'date'|'start'|'end'|'children'|'adults'>;
export function OrganizationPreview({onOpen}:{onOpen:()=>void}){
 const [events,setEvents]=useState<Preview[]>([]),[error,setError]=useState(false),[ready,setReady]=useState(false);
 const load=useCallback(async()=>{try{const data=await api<{events:Preview[]}>('/api/organizations?upcoming=1',undefined,'GET');setEvents(data.events);setError(false);}catch{setError(true);}finally{setReady(true);}},[]);
 useEffect(()=>{void load();},[load]);usePanelRefresh('pos',load);
 return <section className="mb-4 rounded-xl border border-[#dce6d6] bg-[#f6f8f2] px-4 py-3" aria-label="Yaklaşan organizasyonlar"><button type="button" onClick={onOpen} className="flex w-full items-center justify-between gap-2 text-left text-sm font-bold text-[#315b3f]"><span className="flex items-center gap-2"><CalendarDays size={17}/>Organizasyon Ajandası</span><ChevronRight size={17}/></button>{error?<p className="mt-2 text-xs text-amber-800">Ajanda yüklenemedi. Yenileyin veya organizasyonlar ekranını açın.</p>:!ready?<p className="mt-1 text-xs text-slate-500">Ajanda yükleniyor…</p>:events.length?<div className="mt-2 grid gap-2 lg:grid-cols-3">{events.map(e=><button type="button" key={e.id} onClick={onOpen} className="min-w-0 rounded-lg bg-white px-3 py-2 text-left text-xs"><strong className="block text-[#315b3f]">{e.date.split('-').reverse().join('.')} · {e.start}</strong><span className="mt-1 block truncate font-semibold">{e.customer}</span><span className="mt-1 block text-slate-500">{e.kind}{e.children+e.adults>0&&` · ${e.children+e.adults} kişi`}</span></button>)}</div>:<p className="mt-1 text-xs text-slate-500">Yaklaşan teklif veya kesinleşmiş rezervasyon bulunmuyor.</p>}</section>;
}
