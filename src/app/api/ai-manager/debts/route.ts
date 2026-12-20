import {closingAccess} from '@/lib/closing-access';
import {db,transaction} from '@/lib/db';
import {jsonBody,requireOrigin,noStore} from '@/lib/api';
import {readBook,record} from '@/lib/debts';

const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:noStore});
export async function GET(){
  try{
    const role=await closingAccess();
    if(role!=='owner'&&role!=='reader')return reply({},403);
    return reply(readBook(db()));
  }catch{return reply({},503);}
}
export async function POST(req:Request){
  try{
    requireOrigin(req);
    const data=await jsonBody(req);
    if(await closingAccess()!=='owner')return reply({},403);
    return transaction(()=>record(db(),data))?reply({saved:true}):reply({},409);
  }catch{return reply({},400);}
}
