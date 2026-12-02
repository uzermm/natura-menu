'use client';
import {useRef,useState} from 'react';
import {Pencil,Wallet,Banknote,CreditCard,Utensils,Users,ArrowDownLeft,ArrowUpRight,RotateCcw,Percent,ReceiptText,Download,CheckCircle2,Clock3,UtensilsCrossed,ChartNoAxesCombined} from 'lucide-react';
import {api} from '@/lib/client';
import {clearDraft} from '@/lib/order-draft';
import {money} from '@/lib/types';
import {cashBreakdownSchema,cashTotal,DEFAULT_OPENING_BREAKDOWN,type CashBreakdown} from '@/lib/cash-breakdown';
import {type PosSummary} from '@/lib/pos-types';
import {Button} from './ui/button';
import {Input} from './ui/input';
import {Label} from './ui/label';
import {Textarea} from './ui/textarea';
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription} from './ui/dialog';

type Summary=PosSummary['today'];
type Tool='opening'|'in'|'out'|'close';
type Preset={breakdown:CashBreakdown;version:number};
type Preview={day:Summary;revision:string;open_count:number;kept_count:number;delete_count:number;opening_preset:Preset};
const moveTime=new Intl.DateTimeFormat('tr-TR',{timeZone:'Europe/Istanbul',dateStyle:'short',timeStyle:'short'});
const clone=(rows:CashBreakdown)=>rows.map(r=>({...r}));

export function PosDay({summary:s,onChange,canEditOpening=false,canClose=false}:{summary:Summary;canEditOpening?:boolean;canClose?:boolean;onChange:()=>Promise<void>}){
 const [tool,setTool]=useState<Tool|null>(null),[preview,setPreview]=useState<Preview|null>(null);
 const [amount,setAmount]=useState(''),[note,setNote]=useState(''),[confirm,setConfirm]=useState('');
 const [busy,setBusy]=useState(false),[locked,setLocked]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [breakdown,setBreakdown]=useState<CashBreakdown>(()=>clone(DEFAULT_OPENING_BREAKDOWN));
 const [preset,setPreset]=useState<Preset>({breakdown:clone(DEFAULT_OPENING_BREAKDOWN),version:1});
 const [contextDay,setContextDay]=useState(s.day_id),[openingVersion,setOpeningVersion]=useState(s.opening_version??0),[previousOpening,setPreviousOpening]=useState<number|null>(s.opening_cash);
 const attempt=useRef<{payload:Record<string,unknown>;id:string}|null>(null);
 const counted=tool==='opening',controlsDisabled=busy||locked;
 const cents=counted?cashTotal(breakdown):Math.round(Number(amount.replace(',','.'))*100);
 const validCounts=cashBreakdownSchema.safeParse(breakdown).success,difference=preview?cents-preview.day.expected_cash:0;

 const title=tool==='close'?'Gün kapat':tool==='opening'?(previousOpening===null?'Açılış kasası':'Açılış kasasını düzenle'):tool==='in'?'Kasa girişi':'Kasa çıkışı';

 async function start(kind:Tool){
  if(busy||kind==='opening'&&!canEditOpening)return;setError('');setNotice('');setNote('');setConfirm('');setAmount('');setTool(kind);setPreview(null);setLocked(false);attempt.current=null;setContextDay(s.day_id);setPreviousOpening(s.opening_cash);setOpeningVersion(s.opening_version??0);
  if(kind==='in'||kind==='out')return;
  setBusy(true);try{
   const p=await api<Preview>('/api/pos/day',undefined,'GET');setPreview(p);setContextDay(p.day.day_id);setPreviousOpening(p.day.opening_cash);setOpeningVersion(p.day.opening_version??0);setPreset(p.opening_preset);
   if(kind==='close')setAmount(String(p.day.expected_cash/100));
   else setBreakdown(clone(kind==='opening'&&p.day.opening_breakdown?p.day.opening_breakdown:p.opening_preset.breakdown));
  }catch(e){setError((e as Error).message);}finally{setBusy(false);}
 }
 async function submit(event:React.FormEvent){
  event.preventDefault();setBusy(true);setError('');try{
   const payload:Record<string,unknown>=tool==='close'?{action:'close',day_id:preview!.day.day_id,revision:preview!.revision,counted_cash:cents,note,confirm}
    :tool==='opening'?{action:'opening',day_id:contextDay,amount:cents,note:note||'Açılış kasası kartından düzenlendi.',breakdown,opening_version:openingVersion,save_preset:true,preset_version:preset.version}
    :{action:tool,day_id:contextDay,amount:cents,note};
   const current=attempt.current??{payload,id:crypto.randomUUID()};attempt.current=current;setLocked(true);
   await api('/api/pos/day',{...current.payload,request_id:current.id});if(tool==='close')clearDraft();await onChange();attempt.current=null;setLocked(false);
   setNotice(tool==='close'?'Gün kapatıldı. Cari kayıtları ve sabit açılış kasası korundu.':'Kasa işlemi kaydedildi.');setTool(null);
  }catch(e){const error=e as Error&{status?:number};setError(error.message);if(error.status&&error.status>=400&&error.status<500){attempt.current=null;setLocked(false);}}finally{setBusy(false);}
 }

 return <section className="space-y-4">
  {error&&!tool&&<p role="alert" className="text-sm text-red-700">{error}</p>}{notice&&<p role="status" className="rounded-xl bg-green-50 p-3 text-sm">{notice}</p>}
  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground"><span className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 font-semibold text-emerald-800"><span className="h-1.5 w-1.5 rounded-full bg-emerald-500"/>Kasa açık</span><span className="inline-flex items-center gap-1.5"><Clock3 size={14}/>{new Date(s.date+'T12:00:00+03:00').toLocaleDateString('tr-TR',{timeZone:'Europe/Istanbul',day:'numeric',month:'long',year:'numeric'})} · 00:00–23:59</span></div>
  <div aria-label="Günlük kasa özeti" className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">{[
   {label:'Nakit',value:s.cash,Icon:Banknote,tone:'border-emerald-200 bg-emerald-50 text-emerald-950',hint:'Net nakit hareketi'},
   {label:'Kredi kartı',value:s.card,Icon:CreditCard,tone:'border-blue-200 bg-blue-50 text-blue-950',hint:'Net kart hareketi'},
   {label:'Yemek kartı',value:s.meal_card,Icon:Utensils,tone:'border-amber-200 bg-amber-50 text-amber-950',hint:'Net yemek kartı hareketi'},
   {label:'Cari hesap',value:s.account,Icon:Users,tone:'border-violet-200 bg-violet-50 text-violet-950',hint:'Net cariye aktarılan'},
   {label:'Açık masalar',value:s.open_tables_total??0,Icon:UtensilsCrossed,tone:'border-orange-200 bg-orange-50 text-orange-950',hint:(s.open_tables_count??0)+' masa · Kalan hesap'},
   {label:'Genel toplam',value:s.cash+s.card+s.meal_card+s.account+(s.open_tables_total??0),Icon:ChartNoAxesCombined,tone:'border-[#244b39] bg-[#244b39] text-white',hint:'Ödemeler + cari + açık'},
  ].map(({label,value,Icon,tone,hint})=><div key={label} aria-label={label+' toplamı'} className={`min-w-0 rounded-xl border px-3 py-3 ${tone}`}><div className="flex items-center gap-2"><Icon size={16} className="shrink-0 opacity-75"/><h2 className="text-xs font-semibold">{label}</h2></div><strong className="mt-2 block break-words text-xl font-bold tracking-tight tabular-nums">{money(value)}</strong><p className="mt-1 text-[10px] opacity-70">{hint}</p></div>)}</div>
  <div className="grid items-start gap-3 lg:grid-cols-2">
   <div aria-label="Açılış kasası kartı" className="rounded-xl border bg-white px-4 py-3"><div className="flex items-center justify-between gap-3"><div className="flex min-w-0 items-center gap-2"><Wallet size={18} className="shrink-0 text-[#315b3f]"/><h2 className="text-sm font-semibold">Açılış kasası</h2></div><div className="flex items-center gap-2"><strong className="break-words text-lg font-bold tabular-nums">{money(s.opening_cash??0)}</strong>{canEditOpening&&<Button type="button" variant="ghost" size="icon" className="h-8 w-8 shrink-0" aria-label="Açılış kasasını düzenle" onClick={()=>start('opening')}><Pencil size={15}/></Button>}</div></div><details className="mt-2 border-t pt-2"><summary className="cursor-pointer text-xs font-medium text-muted-foreground">Banknot dökümünü göster</summary><div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1">{s.opening_breakdown?.map(row=><div key={row.value} className="flex justify-between gap-2 text-xs"><span>{row.quantity} × {money(row.value)}</span><strong>{money(row.quantity*row.value)}</strong></div>)}</div></details></div>
   <div aria-label="Beklenen nakit" className="flex min-w-0 items-center justify-between gap-3 rounded-xl border border-[#dbe5d6] bg-[#edf3e7] px-4 py-3"><div><h2 className="text-sm font-semibold text-[#244b39]">Kasada beklenen nakit</h2><p className="mt-1 text-[10px] text-[#5c705d]">Açılış + nakit + kasa giriş / çıkışları</p></div><strong className="break-words text-right text-xl font-bold tabular-nums text-[#244b39]">{money(s.expected_cash)}</strong></div>
  </div>
  <div className="overflow-hidden rounded-xl border border-[#dbe5d6] bg-white">
   <dl className="grid grid-cols-2 gap-3 p-3 sm:grid-cols-4 sm:p-4">{[
    {label:'Kasa girişi',value:s.cash_in,Icon:ArrowDownLeft,color:'text-emerald-700 bg-emerald-50'},
    {label:'Kasa çıkışı',value:s.cash_out,Icon:ArrowUpRight,color:'text-orange-700 bg-orange-50'},
    {label:'İade toplamı',value:s.refunds,Icon:RotateCcw,color:'text-rose-700 bg-rose-50'},
    {label:'İndirim',value:s.discount,Icon:Percent,color:'text-violet-700 bg-violet-50'},
   ].map(({label,value,Icon,color})=><div key={label} className="min-w-0"><dt className="flex items-center gap-2 text-xs font-medium text-muted-foreground"><span className={`rounded-lg p-1.5 ${color}`}><Icon size={15}/></span>{label}</dt><dd className="mt-1 break-words text-lg font-bold tabular-nums">{money(value)}</dd></div>)}</dl>
   <div className="flex items-center gap-2 border-t bg-[#fafbf8] px-5 py-3 text-xs text-muted-foreground sm:px-6"><ReceiptText size={16}/><span>Kapanan adisyon</span><strong className="ml-auto rounded-lg border bg-white px-3 py-1 text-sm text-foreground">{s.closed_count}</strong></div>
  </div>
  <section aria-label="Kasa hareketleri" className="overflow-hidden rounded-xl border border-[#dbe5d6] bg-white"><div className="flex items-center justify-between gap-3 border-b bg-[#fafbf8] px-4 py-3"><h2 className="text-sm font-semibold">Kasa Hareketleri</h2><span className="text-xs text-muted-foreground">{s.cash_moves?.length??0} işlem</span></div>{s.cash_moves?.length?<ul className="divide-y">{s.cash_moves.map(move=><li key={move.id} className="flex items-start gap-3 px-4 py-3"><span className={`mt-0.5 shrink-0 rounded-lg p-2 ${move.kind==='in'?'bg-emerald-50 text-emerald-700':'bg-orange-50 text-orange-700'}`}>{move.kind==='in'?<ArrowDownLeft size={16}/>:<ArrowUpRight size={16}/>}</span><div className="min-w-0 flex-1"><p className="text-xs font-semibold">{move.kind==='in'?'Kasa girişi':'Kasa çıkışı'}</p><p className="mt-1 whitespace-pre-wrap text-sm [overflow-wrap:anywhere]">{move.note}</p><p className="mt-1 break-words text-[11px] text-muted-foreground"><time dateTime={move.created_at}>{moveTime.format(new Date(move.created_at))}</time> · {move.actor}</p></div><strong className={`max-w-[40%] break-words text-right text-sm font-bold tabular-nums ${move.kind==='in'?'text-emerald-700':'text-orange-700'}`}>{move.kind==='in'?'+':'−'}{money(move.amount)}</strong></li>)}</ul>:<p className="px-4 py-4 text-sm text-muted-foreground">Bugün kasa girişi veya çıkışı yok.</p>}</section>
  <div className="flex flex-wrap gap-2 sm:gap-3"><Button variant="outline" className="h-11 border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100" onClick={()=>start('in')}><ArrowDownLeft size={17}/>Kasa girişi</Button><Button variant="outline" className="h-11 border-orange-200 bg-orange-50 text-orange-800 hover:bg-orange-100" onClick={()=>start('out')}><ArrowUpRight size={17}/>Kasa çıkışı</Button>{canClose&&<Button className="h-11" onClick={()=>start('close')}><CheckCircle2 size={17}/>Gün kapat</Button>}<Button variant="outline" className="h-11 bg-white" asChild><a href="/api/pos/day?export=cari" download><Download size={17}/>Cari Excel indir</a></Button></div>

  <Dialog open={!!tool} onOpenChange={v=>!busy&&!locked&&!v&&setTool(null)}><DialogContent className="max-h-[90dvh] overflow-y-auto"><DialogHeader className={counted?"rounded-xl bg-[#edf3e7] p-4":""}><DialogTitle className="flex items-center gap-2 text-xl font-bold">{counted&&<Wallet size={22} className="text-[#315c40]"/>}{title}</DialogTitle><DialogDescription className="sr-only">{tool==='close'?'Silinecek kayıtları ve kasa sayımını kontrol edin.':counted?'Kupür adetlerini düzenleyin; toplam otomatik hesaplanır.':'Tutarı ve açıklamayı kaydedin.'}</DialogDescription></DialogHeader>
   {tool!=='in'&&tool!=='out'&&!preview?<p>{busy?'Kasa bilgileri yükleniyor…':'Bilgiler yüklenemedi.'}</p>:<form className="space-y-4" onSubmit={submit}>
    {tool==='close'&&preview&&<><div className="space-y-1 rounded-xl bg-red-50 p-3 text-xs text-red-900"><p>Silinecek adisyon: {preview.delete_count}</p><p>Korunacak cari bağlantılı adisyon: {preview.kept_count}</p><p>Açık hesap: {preview.open_count}</p><p className="pt-2 font-bold">Menü, ayarlar, çalışanlar ve cari hareketleri korunur. Diğer satış/kasa kayıtları geri alınamaz biçimde silinir.</p></div><p className="text-sm">Beklenen nakit: <strong>{money(preview.day.expected_cash)}</strong></p></>}
    {counted?<fieldset disabled={controlsDisabled} className="min-w-0 space-y-2"><legend className="mb-2 text-sm font-bold">Para dökümü</legend><div className="grid grid-cols-[minmax(0,1fr)_104px_64px] gap-2 text-[11px] text-muted-foreground"><span>Kupür</span><span>Adet</span><span className="text-right">Tutar</span></div>{breakdown.map((row,index)=><div key={row.value} className="grid grid-cols-[minmax(0,1fr)_104px_64px] items-center gap-2 rounded-xl border p-2 text-sm"><Label htmlFor={`cash-count-${row.value}`}>{money(row.value)}</Label><div className="flex min-w-0 items-center rounded-lg border bg-white"><Button type="button" variant="ghost" size="icon" className="h-10 w-8 shrink-0 rounded-r-none" aria-label={`${money(row.value)} adedini azalt`} disabled={controlsDisabled||row.quantity<=0} onClick={()=>setBreakdown(rows=>rows.map((r,i)=>i===index?{...r,quantity:Math.max(0,r.quantity-1)}:r))}>−</Button><Input id={`cash-count-${row.value}`} aria-label={`${money(row.value)} adedi`} type="text" inputMode="numeric" pattern="[0-9]+" required value={row.quantity} onChange={e=>{if(/^\d*$/.test(e.target.value))setBreakdown(rows=>rows.map((r,i)=>i===index?{...r,quantity:Number(e.target.value)}:r));}} className="h-10 min-w-0 flex-1 rounded-none border-0 px-0 text-center shadow-none"/><Button type="button" variant="ghost" size="icon" className="h-10 w-8 shrink-0 rounded-l-none" aria-label={`${money(row.value)} adedini artır`} disabled={controlsDisabled||row.quantity>=100000} onClick={()=>setBreakdown(rows=>rows.map((r,i)=>i===index?{...r,quantity:Math.min(100000,r.quantity+1)}:r))}>+</Button></div><strong className="break-words text-right text-xs">{money(row.value*row.quantity)}</strong></div>)}<p aria-label="Açılış dökümü toplamı" className="flex justify-between rounded-xl bg-[#edf3e7] p-3 text-sm font-bold"><span>Toplam</span><span>{money(cents)}</span></p></fieldset>:<><Label htmlFor="cash-amount">{tool==='close'?'Sayılan nakit (₺)':'Tutar (₺)'}</Label><Input id="cash-amount" disabled={controlsDisabled} inputMode="decimal" required pattern="[0-9]+([.,][0-9]{1,2})?" value={amount} onChange={e=>setAmount(e.target.value)}/></>}
    {tool==='close'&&<p className="text-sm">Kasa farkı: <strong>{money(Number.isFinite(difference)?difference:0)}</strong></p>}
    {tool!=='opening'&&<><Label htmlFor="cash-note">{tool==='close'?'Fark nedeni / açıklama':'Açıklama'}</Label><Textarea id="cash-note" disabled={controlsDisabled} value={note} onChange={e=>setNote(e.target.value)} maxLength={500} required={tool==='close'?difference!==0:true}/></>}
    {tool==='close'&&<><Label htmlFor="close-day-confirm">Onay için GÜNÜ KAPAT yazın</Label><Input id="close-day-confirm" disabled={controlsDisabled} value={confirm} onChange={e=>setConfirm(e.target.value)} autoComplete="off"/></>}
    {error&&<p role="alert" className="text-sm text-red-700">{error}</p>}
    <Button type="submit" disabled={busy||!locked&&(!Number.isSafeInteger(cents)||cents<0||counted&&!validCounts||tool==='close'&&(confirm!=='GÜNÜ KAPAT'||!preview||preview.open_count>0))} className="w-full">{locked?'İşlemi tekrar kontrol et':tool==='close'?'Günü kapat ve kayıtları temizle':'Kaydet'}</Button>
   </form>}{error&&!preview&&tool!=='in'&&tool!=='out'&&<p role="alert" className="text-sm text-red-700">{error}</p>}
  </DialogContent></Dialog>
 </section>;
}
