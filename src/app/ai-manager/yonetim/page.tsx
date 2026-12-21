import {Setup} from './setup';
import {reader} from '@/lib/closing-key';
import {notFound} from 'next/navigation';
import {closingAccess} from '@/lib/closing-access';
import {readClosing,todayTR,validDay} from '@/lib/daily-close';
import {db} from '@/lib/db';
import {Closing} from './closing';
import './closing.css';

export const dynamic='force-dynamic';
export const metadata={title:'Finans | NaturApp',robots:{index:false,follow:false}};
export default async function Page({searchParams}:{searchParams:Promise<{day?:string}>}){
  const role=await closingAccess();
  if(!role)notFound();
  if(role==='setup')return <div className="closebook"><h1>Finans</h1><Setup initial/></div>;
  const day=(await searchParams).day??todayTR();
  if(typeof day!=='string'||!validDay(day))notFound();
  const view=readClosing(db(),day);
  return <><Closing key={day+'-'+(view.entries[0]?.revision??0)} view={view} today={todayTR()} owner={role==='owner'}/>{role==='owner'&&<div className="closebook"><Setup initial={false} username={reader(db())?.username}/></div>}</>;
}

