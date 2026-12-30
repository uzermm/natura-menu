import {parseStaffProfile,type StaffProfile} from './staff-profile.ts';
import type {DatabaseSync} from 'node:sqlite';
import {readBook,record,type Book} from './debts.ts';
import {todayTR,validDay,latestClosings,requireKey} from './daily-close.ts';
import {cents} from './closing-money.ts';
import {staffKey} from './finance-flow.ts';
import {categories,methods} from './quick-options.ts';

export function quickOptions(book:Book,day:string){
 const names=new Map<string,string>();
 const inactive=new Set(book.inactiveStaff??[]);
 for(const l of book.lines)if(!l.voided&&['Tarife','Personel'].includes(l.kind)&&l.day<=day&&!inactive.has(staffKey(l.name)))names.set(staffKey(l.name),l.name);
 const sorted=[...names.values()].sort((a,b)=>a.localeCompare(b,'tr'));
 const profiles:Record<string,StaffProfile>=Object.create(null);
 for(const name of sorted){const p=book.staffProfiles?.[staffKey(name)];if(p)profiles[name]=p;}
 return {day,names:sorted,...(Object.keys(profiles).length?{profiles}:{})};
}
export function quickSave(d:DatabaseSync,raw:unknown,actor:string,owner=false){
 if(!raw||typeof raw!=='object'||Array.isArray(raw))return false;
 const data=raw as Record<string,unknown>;
 const {id,type,choice,method,amount,note,day}=data;
 if(type!=='expense'&&!(owner&&type==='pay'))return false;
 if(Object.keys(data).some(k=>!['id','type','choice','method','amount','note','day'].includes(k))||
    typeof id!=='string'||!/^[a-f0-9-]{36}$/.test(id)||typeof amount!=='string'||!cents(amount)||
    typeof method!=='string'||(!methods.includes(method)&&!(type==='pay'&&method==='Banka'))||typeof choice!=='string'||
    typeof note!=='string'||note.length>200||typeof day!=='string'||!validDay(day)||(type!=='pay'&&day!==todayTR()))return false;
 const extra=type==='pay'&&choice==='Ekstra personel';
 if(extra&&(note.length>80||/[\r\n]/.test(note)))return false;
 const name=extra&&note.trim()?choice+' · '+note.trim():choice;
 requireKey();
 const book=readBook(d);
 const existing=[...book.lines,...book.expenses].find(r=>r.requestId===id);
 if(existing)return existing.enteredBy===actor&&!existing.voided&&existing.day===day&&existing.method===method&&existing.amount===cents(amount)&&
  ('kind' in existing?type==='pay'&&existing.name===name&&(extra||note===''):type==='expense'&&existing.category===choice&&existing.note===note.trim());
 if(type==='pay'&&!extra){const profile=book.staffProfiles?.[staffKey(choice)];if(profile&&day<profile.startDate)return false;}
 const entry=latestClosings(d).find(e=>e.day===day);
 if(entry&&!entry.open&&type!=='pay')return false;
 if(type==='pay'&&day!==todayTR()&&!entry)return false;
 const base={revision:book.revision,index:0,method,day,amount};
 const meta={enteredBy:actor,requestId:id};
 if(type==='expense'&&categories.includes(choice))
  return record(d,{...base,action:'expense',category:choice,note:note.trim()},meta);
 if(type==='pay'&&(extra||(note===''&&quickOptions(book,day).names.includes(choice))))
  return record(d,{...base,action:'line',kind:'Ücret',note:name},meta);
 return false;
}

export function quickStaff(d:DatabaseSync,raw:unknown,owner=false){
 if(!owner||!raw||typeof raw!=='object'||Array.isArray(raw))return false;
 const data=raw as Record<string,unknown>;
 const action=data.action;
 if(!['staff','updateStaff','removeStaff'].includes(String(action))||
   Object.keys(data).some(k=>!(action==='removeStaff'?['action','name','revision']:['action','name','revision','profile']).includes(k))||
   typeof data.name!=='string'||typeof data.revision!=='number'||
   !Number.isSafeInteger(data.revision)||data.revision<0)return false;
 const day=todayTR();
 if(action!=='removeStaff'&&!parseStaffProfile(data.profile,day))return false;
 return record(d,{action:String(action),note:data.name,revision:data.revision,index:0,day,
   ...(action!=='removeStaff'?{profile:data.profile}:{})});
}
