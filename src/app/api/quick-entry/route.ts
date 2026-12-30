import {db,transaction} from '@/lib/db';
import {currentOperator} from '@/lib/operator';
import {closingAccess,ownerMatches} from '@/lib/closing-access';
import {jsonBody,noStore,requireOrigin} from '@/lib/api';
import {readBook} from '@/lib/debts';
import {todayTR,requireKey} from '@/lib/daily-close';
import {canUseQuickEntry} from '@/lib/quick-options';
import {quickOptions,quickSave,quickStaff} from '@/lib/quick-entry';

const reply=(data:object,status=200)=>Response.json(data,{status,headers:noStore});
async function allowed(){
 const op=await currentOperator();
 if(!op||!canUseQuickEntry(op)||!ownerMatches())return null;
 return await closingAccess()==='owner'?op:null;
}
export async function GET(){
 try{
  const op=await allowed();
  if(!op)return reply({},403);
  requireKey();
  const book=readBook(db());
  return reply({...quickOptions(book,todayTR()),revision:book.revision,owner:true});
 }catch{return reply({},503);}
}
export async function POST(req:Request){
 try{
  requireOrigin(req);
  const data=await jsonBody(req);
  const op=await allowed();
  if(!op)return reply({},403);
  if(data?.action==='staff'||data?.action==='updateStaff'||data?.action==='removeStaff'){
   if(!transaction(()=>quickStaff(db(),data,true)))return reply({},409);
   const book=readBook(db());
   return reply({saved:true,...quickOptions(book,todayTR()),revision:book.revision,owner:true});
  }
  if(!transaction(()=>quickSave(db(),data,op.username,true)))return reply({},409);
  const book=readBook(db());
  return reply({saved:true,...quickOptions(book,todayTR()),revision:book.revision,owner:true});
 }catch{return reply({},400);}
}
