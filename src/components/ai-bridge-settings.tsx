'use client';
import {useEffect,useState} from 'react';
import {RefreshCw,Sheet} from 'lucide-react';
import {Button} from './ui/button';
import {api} from '@/lib/client';
import type {BridgeStatus} from '@/lib/ai-bridge';
import {usePanelRefresh} from '@/lib/panel-refresh';
export function AiBridgeSettings(){
 const [state,setState]=useState<BridgeStatus|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 async function load(){setState(await api<BridgeStatus>('/api/admin/ai-bridge',undefined,'GET'));}
 usePanelRefresh('system',load);
 useEffect(()=>{void load().catch(()=>setError('Bağlantı durumu okunamadı.'));},[]);
 useEffect(()=>{if(!state?.running)return;const timer=setTimeout(()=>void load().catch(()=>{}),5000);return()=>clearTimeout(timer);},[state]);
 async function sync(){setBusy(true);setError('');try{await api('/api/admin/ai-bridge',{action:'sync'});}catch(e){setError((e as Error).message);}finally{await load().catch(()=>{});setBusy(false);}}
 return <section className="space-y-3 rounded-xl border bg-white p-4"><div className="flex items-center gap-2"><Sheet size={19}/><h2 className="text-base font-semibold">NaturApp AI Bridge</h2></div><p className="text-xs text-muted-foreground">Menü ve ürün satışları Google E-Tablolar’a 5 dakikada bir aktarılır. Google’dan talimat uygulanmaz.</p><p className="text-sm font-medium">{!state?'Durum yükleniyor…':state.running?'Aktarılıyor…':!state.enabled?'Devre dışı':!state.configured?'Google bağlantısı eksik':'Otomatik aktarım açık'}</p>{state?.last_success_at&&<p className="text-xs">Son başarılı aktarım: {new Date(state.last_success_at).toLocaleString('tr-TR')}</p>}{state?.coverage_start&&<p className="text-xs">Satış kapsamı: {state.coverage_start} — {state.coverage_end}</p>}{state?.counts&&<p className="text-xs text-muted-foreground">{state.counts.MENU||0} ürün · {state.counts.PRODUCT_SALES||0} satış özeti</p>}<div className="flex flex-wrap items-center gap-3"><Button type="button" size="sm" variant="outline" disabled={busy||!state?.enabled||!state?.configured||state.running} onClick={()=>void sync()}><RefreshCw size={15} className={busy?'animate-spin':undefined}/>{busy?'Aktarılıyor…':'Şimdi senkronize et'}</Button>{state?.spreadsheet_id&&/^[\w-]+$/.test(state.spreadsheet_id)&&<a className="text-xs underline" href={'https://docs.google.com/spreadsheets/d/'+state.spreadsheet_id+'/edit'} target="_blank" rel="noopener noreferrer">Google dosyasını aç</a>}</div>{(error||state?.error)&&<p role="alert" className="text-xs text-red-700">{error||state?.error}</p>}</section>;
}
