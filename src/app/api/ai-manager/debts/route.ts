import {latestClosings,todayTR,validDay} from '@/lib/daily-close';
import {openingFor} from '@/lib/finance-opening';
import {closingAccess} from '@/lib/closing-access';
import {db,transaction} from '@/lib/db';
import {jsonBody,requireOrigin,noStore} from '@/lib/api';
import {readBook,record} from '@/lib/debts';

const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:noStore});
export async function GET(req:Request){
  try{
    const role=await closingAccess();
    if(role!=='owner'&&role!=='reader')return reply({},403);
    const date=new URL(req.url).searchParams.get('day')??todayTR();
    if(!validDay(date))return reply({},400);
    const d=db(),entries=latestClosings(d);
    return reply({...readBook(d),entries,opening:entries.find(e=>e.day===date)?.opening??openingFor(d,date)});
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
