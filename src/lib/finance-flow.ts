import type {Book} from './debts.ts';
import type {Entry} from './daily-close.ts';

export type Line={enteredBy?:string;requestId?:string;day:string;kind:string;name:string;amount:number;method:string;voided?:boolean;start?:string;end?:string;pause?:number;rate?:number;unit?:string};
export function minutes(start:string,end:string,pause:number){
  const time=(v:string)=>/^([01]\d|2[0-3]):[0-5]\d$/.test(v)?Number(v.slice(0,2))*60+Number(v.slice(3)):NaN;
  const n=time(end)-time(start)-pause;
  return Number.isInteger(pause)&&pause>=0&&n>0?n:0;
}
export function flow(book:Book,entries:Entry[],prefix:string){
  const within=(r:{day:string;voided?:boolean})=>!r.voided&&r.day.startsWith(prefix);
  const closing=entries.filter(within);
  const sum=(rows:{amount:number}[])=>rows.reduce((s,r)=>s+r.amount,0);
  const incoming=closing.reduce((s,r)=>s+r.cash+r.card+(r.online??0)+(r.meal??0),0);
  const events=book.lines.filter(within);
  const wages=events.filter(r=>['Günlük ücret','Ücret','Avans'].includes(r.kind));
  const expenses=[...book.expenses.filter(within),...wages];
  const payments=book.payments.filter(within);
  const moves=sum(events.filter(r=>r.kind==='Giriş'))-sum(events.filter(r=>r.kind==='Çıkış'));
  const outgoing=sum(expenses)+sum(payments);
  const cashOut=sum([...expenses,...payments].filter(r=>r.method==='Nakit'));
  const c=closing[0];
  return {incoming,outgoing,expenses:sum(expenses),debts:sum(payments),moves,days:closing.length,
    online:sum(closing.map(r=>({amount:r.online??0}))),balance:incoming-outgoing,
    unknown:payments.some(r=>!r.method),cashOut,
    drawer:c?c.cash+moves-cashOut:null,
    count:events.find(r=>r.kind==='Sayım')?.amount};
}

export function staffKey(name:string){
  return name.trim().replace(/\s+/g,' ').toLocaleLowerCase('tr');
}
export function rateOn(lines:Line[],name:string,day:string){
  const key=staffKey(name);
  let found:Line|undefined;
  for(const l of lines){
    if(!l.voided&&l.kind==='Tarife'&&staffKey(l.name)===key&&l.day<=day&&(!found||found.day<=l.day))found=l;
  }
  return found;
}
export function earnings(unit:string,rate:number,n:number){
  return n>0?(unit==='Gün'?rate:Math.round(rate*n/60)):0;
}

export function wageHistory(lines:Line[]){
 const groups=new Map<string,{name:string;day:string;paid:number;earned:number;items:{index:number;line:Line}[]}>();
 lines.forEach((l,index)=>{
  if(l.voided||!['Mesai','Ücret','Günlük ücret','Avans'].includes(l.kind))return;
  const key=l.day+'|'+staffKey(l.name);
  const group=groups.get(key)??{name:l.name,day:l.day,paid:0,earned:0,items:[] as {index:number;line:Line}[]};
  if(l.kind==='Mesai')group.earned+=l.amount;
  else group.paid+=l.amount;
  group.items.push({index,line:l});
  groups.set(key,group);
 });
 return [...groups.values()].sort((a,b)=>b.day.localeCompare(a.day));
}
