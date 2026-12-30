'use client';
import {Star} from 'lucide-react';

type OnlineSection='onlineOrders'|'onlineReviews';
export function OnlineSectionTabs({active,onSelect}:{active:OnlineSection;onSelect:(section:OnlineSection)=>void}){
 return <nav aria-label="Online bölümleri" className="no-print mb-4 grid w-full grid-cols-2 gap-1 rounded-xl border border-[#eadbb9] bg-[#faf6ed] p-1 sm:inline-flex sm:w-auto">
  {([['onlineOrders','Siparişler'],['onlineReviews','Yorumlar']] as const).map(([id,label])=>
   <button key={id} type="button" aria-pressed={active===id} onClick={()=>onSelect(id)}
    className={'inline-flex min-h-10 min-w-0 items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#a57524] sm:min-w-36 '+(active===id?'bg-white text-[#926a20] shadow-sm ring-1 ring-[#eadbb9]':'text-[#777568] hover:bg-white/60 hover:text-[#926a20]')}>
    {id==='onlineOrders'?<img src="/icons/online-courier.png" alt="" width={20} height={20} className="h-5 w-5 object-contain" style={{filter:'url(#natura-courier-yellow)'}}/>:<Star size={17} aria-hidden="true"/>}
    {label}
   </button>
  )}
 </nav>;
}
