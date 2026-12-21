import {openingFor} from '@/lib/finance-opening';
import {activate,grant,reader} from '@/lib/closing-key';
import {db,dataDir,transaction} from '@/lib/db';
import {errorResponse,HttpError,jsonBody,noStore,requireOrigin} from '@/lib/api';
import {closingAccess} from '@/lib/closing-access';
import {appendClosing,cents,validDay,readClosing,todayTR} from '@/lib/daily-close';

export async function GET(req:Request){
  const headers={'Cache-Control':'private, no-store'};
  try{
    const role=await closingAccess();
    if(role==='setup')return Response.json({setup:true},{headers});
    if(role!=='owner')return Response.json({error:'Erişim yok.'},{status:403,headers});
    const today=todayTR(),day=new URL(req.url).searchParams.get('day')??today;
    if(!validDay(day))return Response.json({error:'Tarihi kontrol edin.'},{status:400,headers});
    return Response.json({setup:false,today,view:readClosing(db(),day),username:reader(db())?.username},{headers});
  }catch{return Response.json({error:'Kapanış okunamadı.'},{status:503,headers});}
}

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
    if(!['add','adjust','close'].includes(data.action)||typeof data.note!=='string'||data.note.length>140)
      throw new HttpError(400,'Sayfayı yenileyip işlem türünü kontrol edin.');
    const cash=cents(data.cash),card=cents(data.card);
    if(cash===null||card===null)throw new HttpError(400,'İki tutarı da girin. Örnek 1.250,50');
    const online=typeof data.online==='string'?cents(data.online):null;
    const meal=typeof data.meal==='string'?cents(data.meal):null;
    if(online===null||meal===null)throw new HttpError(400,'Online ve yemek kartını girin. Tahsilat yoksa 0 yazın.');
    if(!transaction(()=>appendClosing(db(),data.day,{cash,card,online,meal,action:data.action,note:data.note.trim(),opening:openingFor(db(),data.day)},data.revision)))
      throw new HttpError(409,'Bu gün başka bir ekranda değişti. Sayfayı yenileyin.');
    return Response.json({saved:true},{headers:noStore});
  }catch(e){return errorResponse(e);}
}
