import {closingAccess} from '@/lib/closing-access';

import {currentOperator} from '@/lib/operator';
import {redirect} from 'next/navigation';
import {managerQuery,managerReport,managerErrors,type ManagerQuery,type ManagerReport} from '@/lib/ai-manager';

import {ManagerReportBody} from '@/components/manager-report';

export const dynamic='force-dynamic';
export const metadata={title:'AI Manager | NaturApp',robots:{index:false,follow:false}};
export default async function AiManagerPage({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
 const op=await currentOperator();if(!op)redirect('/admin/login');if(!['admin','ai_manager'].includes(op.role))redirect('/admin');
 const input=await searchParams,params=new URLSearchParams();for(const [k,v]of Object.entries(input))if(typeof v==='string')params.set(k,v);
 if(!params.size&&await closingAccess())redirect('/ai-manager/yonetim');
 let q:ManagerQuery;try{q=managerQuery(params);}catch{return <section><h1>Filtreleri kontrol edin</h1><p>Geçerli bir tarih aralığı seçin; tek raporda en fazla 366 gün görüntülenebilir.</p><a href="/ai-manager?view=menu">Menüye dön</a></section>;}
 let data:ManagerReport;try{data=await managerReport(q);}catch(e){return <section><h1>Rapor hazırlanamadı</h1><p role="alert">{managerErrors[(e as Error).message]||'Kaynak şu anda okunamadı. Hiçbir işletme verisi değiştirilmedi.'}</p><a href="/ai-manager?view=menu">Menüye dön</a></section>;}
 return <ManagerReportBody q={q} data={data}/>;
}
