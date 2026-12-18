import {activate,grant} from '@/lib/closing-key';
import {db,dataDir,transaction} from '@/lib/db';
import {errorResponse,HttpError,jsonBody,noStore,requireOrigin} from '@/lib/api';
import {closingAccess} from '@/lib/closing-access';
import {appendClosing,cents,validDay} from '@/lib/daily-close';

export async function POST(req:Request){
  try{
    requireOrigin(req);
    const role=await closingAccess();
    if(role!=='owner'&&role!=='setup')throw new HttpError(403,'Kayıt yetkiniz yok.');
    const data=await jsonBody(req);
    if(role==='setup'){
      if(data?.action!=='activate')throw new HttpError(403,'Önce etkinleştirin.');
      activate(db(),dataDir);
      return Response.json({saved:true},{headers:noStore});
    }
    if(data?.action==='grant'||data?.action==='revoke'){
      const name=data.action==='revoke'?'':data.username;
      if(typeof name!=='string'||name.length>120||(data.action==='grant'&&!name.trim())||
         !transaction(()=>grant(db(),name)))throw new HttpError(400,'Etkin AI Manager hesabını kontrol edin.');
      return Response.json({saved:true},{headers:noStore});
    }
    if(!data||typeof data.day!=='string'||!validDay(data.day)||typeof data.cash!=='string'||
      typeof data.card!=='string'||!Number.isSafeInteger(data.revision)||data.revision<0)
      throw new HttpError(400,'Tarih ve tutarları kontrol edin.');
    const cash=cents(data.cash),card=cents(data.card);
    if(cash===null||card===null)throw new HttpError(400,'İki tutarı da girin. Örnek 1.250,50');
    if(!transaction(()=>appendClosing(db(),data.day,{cash,card},data.revision)))
      throw new HttpError(409,'Bu gün başka bir ekranda değişti. Sayfayı yenileyin.');
    return Response.json({saved:true},{headers:noStore});
  }catch(e){return errorResponse(e);}
}
