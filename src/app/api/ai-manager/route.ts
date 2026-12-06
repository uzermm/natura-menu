import {currentOperator} from '@/lib/operator';
import {noStore} from '@/lib/api';
import {managerQuery,managerReport,managerErrors} from '@/lib/ai-manager';
import {ZodError} from 'zod';
export const dynamic='force-dynamic';
export async function GET(req:Request){const op=await currentOperator();if(!op)return Response.json({error:'Lütfen giriş yapın.'},{status:401,headers:noStore});if(!['admin','ai_manager'].includes(op.role))return Response.json({error:'Bu rapora erişim yetkiniz yok.'},{status:403,headers:noStore});try{return Response.json(await managerReport(managerQuery(new URL(req.url).searchParams)),{headers:noStore});}catch(e){const code=(e as Error).message;return Response.json({error:e instanceof ZodError?'Filtreleri kontrol edin; en fazla 366 günlük aralık seçilebilir.':managerErrors[code]||'Rapor şu anda hazırlanamadı. Kaynak veriler değiştirilmedi.'},{status:e instanceof ZodError||code==='RANGE_TOO_LARGE'?400:503,headers:noStore});}}
