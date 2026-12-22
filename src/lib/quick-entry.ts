import type {DatabaseSync} from 'node:sqlite';
import {readBook,record,type Book} from './debts.ts';
import {todayTR,latestClosings,requireKey} from './daily-close.ts';
import {cents} from './closing-money.ts';
import {staffKey} from './finance-flow.ts';
import {categories,methods} from './quick-options.ts';

export function quickOptions(book:Book,day:string){
 const names=new Map<string,string>();
 for(const l of book.lines)if(!l.voided&&['Tarife','Personel'].includes(l.kind)&&l.day<=day)names.set(staffKey(l.name),l.name);
 return {day,names:[...names.values()].sort((a,b)=>a.localeCompare(b,'tr'))};
}
export function quickSave(d:DatabaseSync,raw:unknown,actor:string,owner=false){
 if(!raw||typeof raw!=='object'||Array.isArray(raw))return false;
 const data=raw as Record<string,unknown>;
 const {id,type,choice,method,amount,note,day}=data;
 if(type!=='expense'&&!(owner&&type==='pay'))return false;
 if(Object.keys(data).some(k=>!['id','type','choice','method','amount','note','day'].includes(k))||
    typeof id!=='string'||!/^[a-f0-9-]{36}$/.test(id)||typeof amount!=='string'||!cents(amount)||
    typeof method!=='string'||!methods.includes(method)||typeof choice!=='string'||
    typeof note!=='string'||note.length>200||day!==todayTR())return false;
 requireKey();
 const book=readBook(d);
 const existing=[...book.lines,...book.expenses].find(r=>r.requestId===id);
 if(existing)return existing.enteredBy===actor&&!existing.voided&&existing.day===day&&existing.method===method&&existing.amount===cents(amount)&&
  ('kind' in existing?type==='pay'&&existing.name===choice&&note==='':type==='expense'&&existing.category===choice&&existing.note===note.trim());
 const entry=latestClosings(d).find(e=>e.day===day);
 if(entry&&!entry.open)return false;
 const base={revision:book.revision,index:0,method,day,amount};
 const meta={enteredBy:actor,requestId:id};
 if(type==='expense'&&categories.includes(choice))
  return record(d,{...base,action:'expense',category:choice,note:note.trim()},meta);
 if(type==='pay'&&note===''&&quickOptions(book,day).names.includes(choice))
  return record(d,{...base,action:'line',kind:'Ücret',note:choice},meta);
 return false;
}
