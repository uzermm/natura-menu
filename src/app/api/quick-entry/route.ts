import {db,transaction} from '@/lib/db';
import {currentOperator} from '@/lib/operator';
import {closingAccess,ownerMatches} from '@/lib/closing-access';
import {jsonBody,noStore,requireOrigin} from '@/lib/api';
import {readBook} from '@/lib/debts';
import {todayTR,requireKey} from '@/lib/daily-close';
import {tillAccess} from '@/lib/quick-options';
import {quickOptions,quickSave} from '@/lib/quick-entry';

const reply=(data:object,status=200)=>Response.json(data,{status,headers:noStore});
async function allowed(){
 const op=await currentOperator();
 if(!op||!ownerMatches())return null;
 const access=await closingAccess();
 if(access==='owner')return {username:op.username,owner:true};
 if(tillAccess(op)&&access===null)return {username:op.username,owner:false};
 return null;
}
export async function GET(){
 try{
  const op=await allowed();
  if(!op)return reply({},403);
  requireKey();
  return reply(op.owner?{...quickOptions(readBook(db()),todayTR()),owner:true}:{day:todayTR()});
 }catch{return reply({},503);}
}
export async function POST(req:Request){
 try{
  requireOrigin(req);
  const data=await jsonBody(req);
  const op=await allowed();
  if(!op)return reply({},403);
  if(!op.owner&&data?.type!=='expense')return reply({},403);
  return transaction(()=>quickSave(db(),data,op.username,op.owner))?reply({saved:true}):reply({},409);
 }catch{return reply({},400);}
}
