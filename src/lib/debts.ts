import {minutes,staffKey,rateOn,earnings,type Line} from './finance-flow.ts';
import {parseStaffProfile,type StaffProfile} from './staff-profile.ts';
import {requireKey,validDay,todayTR} from './daily-close.ts';
import {parseRows} from './debt-rows.ts';
import {cents} from './closing-money.ts';
import {createCipheriv,createDecipheriv,randomBytes} from 'node:crypto';
import type {DatabaseSync} from 'node:sqlite';

type Payment={method?:string;index:number;amount:number;day:string;voided?:boolean};
type Expense={enteredBy?:string;requestId?:string;day:string;category:string;amount:number;note:string;method:string;voided?:boolean};
export type Book={staffProfiles?:Record<string,StaffProfile>;inactiveStaff?:string[];order?:number[];lines:Line[];expenses:Expense[];revision:number;rows:{color?:"red"|"yellow";day?:string;due?:string;voided?:boolean;name:string;amount:number;paid:number}[];payments:Payment[]};
export function readBook(d:DatabaseSync):Book{
  const book:Book={lines:[],expenses:[],revision:0,rows:[],payments:[]};
  if(!d.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='owner_debts'").get())return book;
  for(const row of d.prepare('SELECT id,data FROM owner_debts ORDER BY id').all()){
    if(row.id!==++book.revision)throw Error('Sıra hatası');
    const raw=Buffer.from(String(row.data),'base64');
    const dec=createDecipheriv('aes-256-gcm',requireKey(),raw.subarray(0,12));
    dec.setAAD(Buffer.from('debts-v1:'+book.revision));
    dec.setAuthTag(raw.subarray(12,28));
    const event=JSON.parse(Buffer.concat([dec.update(raw.subarray(28)),dec.final()]).toString());
    if(event.staffProfile){
      book.staffProfiles??=Object.create(null) as Record<string,StaffProfile>;
      book.staffProfiles[staffKey(event.staffProfile.name)]=event.staffProfile.value;
    }
    if(event.staffStatus){
      const key=staffKey(event.staffStatus.name);
      const inactive=new Set(book.inactiveStaff??[]);
      if(event.staffStatus.active)inactive.delete(key);else inactive.add(key);
      book.inactiveStaff=[...inactive];
    }
    if(event.priority){
      const {order,index,color}=event.priority;
      book.order=order;
      book.rows[index].color=color||undefined;
    }
    else if(event.line)book.lines.push(event.line);
    else if(event.undo!==undefined)book.lines[event.undo].voided=true;
    else if(event.restoreOpening!==undefined)book.rows[event.restoreOpening].voided=false;
    else if(event.drop!==undefined)book.rows[event.drop].voided=true;
    else if(event.expense)book.expenses.push(event.expense);
    else if(event.reverse!==undefined)book.expenses[event.reverse].voided=true;
    else if(event.openingName){
      const {index,before,after}=event.openingName;
      const row=book.rows[index];
      if(!row||row.day||row.name!==before)throw Error('Borç adı doğrulanamadı.');
      row.name=after;
    }
    else if(event.openingCorrection){
      const {index,before,after}=event.openingCorrection;
      const row=book.rows[index];
      if(!row||row.day||row.amount!==before||after<row.paid)throw Error('Borç düzeltmesi doğrulanamadı.');
      row.amount=after;
    }
    else if(event.rows)book.rows.push(...event.rows);
    else if(event.cancel!==undefined){
      const p=book.payments[event.cancel];
      p.voided=true;
      book.rows[p.index].paid-=p.amount;
    }else{
      book.payments.push(event);
      book.rows[event.index].paid+=event.amount;
    }
  }
  return book;
}
export function record(d:DatabaseSync,input:{profile?:unknown;position?:number;color?:string;kind?:string;start?:string;end?:string;unit?:string;pause?:string;due?:string;revision:number;action:string;category?:string;note?:string;method?:string;text?:string;index:number;day?:string;amount?:string},meta?:{enteredBy:string;requestId:string}){
  const book=readBook(d);
  if(book.revision!==input.revision)return false;
  let event;
  const methodOK=['Nakit','Kart','Banka'].includes(input.method??'');
  if(input.action==='priority'){
    const {index,position,color}=input;
    const order=[...new Set([...(book.order??[]),...book.rows.map((_,i)=>i)])];
    const active=order.filter(i=>!book.rows[i].voided&&book.rows[i].paid<book.rows[i].amount);
    if(!Number.isSafeInteger(index)||!active.includes(index)||typeof position!=='number'||!Number.isSafeInteger(position)||position<0||position>=active.length||
      (color!==''&&color!=='red'&&color!=='yellow'))return false;
    active.splice(active.indexOf(index),1);
    active.splice(position,0,index);
    let k=0;
    event={rows:[],priority:{order:order.map(i=>active.includes(i)?active[k++]:i),index,color}};
  }else if(input.action==='excludeOpening'||input.action==='restoreOpening'){
    const i=input.index,r=book.rows[i];
    const restore=input.action==='restoreOpening';
    if(!Number.isSafeInteger(i)||!r||r.day||r.paid||!!r.voided!==restore)return false;
    event=restore?{restoreOpening:i}:{drop:i};
  }else if(input.action==='undo'||input.action==='drop'){
    const i=input.index;
    if(!Number.isSafeInteger(i))return false;
    if(input.action==='drop'){
      const r=book.rows[i];
      if(!r?.day||r.paid||r.voided)return false;
      event={drop:i};
    }else{
      if(!book.lines[i]||book.lines[i].voided||['Personel','Tarife'].includes(book.lines[i].kind))return false;
      event={undo:i};
    }
  }else if(input.action==='staff'){
    if(typeof input.note!=='string'||typeof input.day!=='string'||!validDay(input.day))return false;
    const name=input.note.trim().replace(/\s+/g,' ');
    if(!name||name.length>120||name.includes(',')||/[\x00-\x1f\x7f]/.test(input.note)||staffKey(name)===staffKey('Ekstra personel'))return false;
    const exists=book.lines.some(l=>!l.voided&&['Personel','Tarife'].includes(l.kind)&&staffKey(l.name)===staffKey(name));
    if(exists&&!(book.inactiveStaff??[]).includes(staffKey(name)))return false;
    const profile=input.profile===undefined?undefined:parseStaffProfile(input.profile,todayTR());
    if(profile===null)return false;
    event={line:{name,day:input.day,kind:'Personel',amount:0,method:''},staffStatus:{name,active:true,stamp:new Date().toISOString()},
      ...(profile?{staffProfile:{name,value:profile,stamp:new Date().toISOString()}}:{})};
  }else if(input.action==='updateStaff'){
    if(typeof input.note!=='string')return false;
    const name=input.note.trim().replace(/\s+/g,' '),profile=parseStaffProfile(input.profile,todayTR()),key=staffKey(name);
    if(!name||!profile||(book.inactiveStaff??[]).includes(key)||
      !book.lines.some(l=>!l.voided&&['Personel','Tarife'].includes(l.kind)&&staffKey(l.name)===key))return false;
    event={rows:[],staffProfile:{name,value:profile,stamp:new Date().toISOString()}};
  }else if(input.action==='removeStaff'){
    if(typeof input.note!=='string')return false;
    const name=input.note.trim().replace(/\s+/g,' '),key=staffKey(name);
    if(!name||name.length>120||(book.inactiveStaff??[]).includes(key)||
      !book.lines.some(l=>!l.voided&&['Personel','Tarife'].includes(l.kind)&&staffKey(l.name)===key))return false;
    // A roster change must never void rates, shifts, payments, or their historical indices.
    event={rows:[],staffStatus:{name,active:false,stamp:new Date().toISOString()}};
  }else if(input.action==='rates'){
    const {day,unit,text}=input;
    const amount=typeof input.amount==='string'?cents(input.amount):null;
    if(typeof day!=='string'||!validDay(day)||!amount||typeof text!=='string'||(unit!=='Gün'&&unit!=='Saat'))return false;
    const names=text.split(',').map(n=>n.trim().replace(/\s+/g,' '));
    if(names.length>50||names.some(n=>!n||n.length>120)||new Set(names.map(staffKey)).size!==names.length)return false;
    for(const name of names){
      const line={day,unit,amount,name,method:'',kind:'Tarife'};
      append(d,++book.revision,{line});
    }
    return true;
  }else if(input.action==='line'){
    const {day,kind,start,end,unit,due}=input;
    const name=typeof input.note==='string'?input.note.trim():'';
    const amount=typeof input.amount==='string'?cents(input.amount):null;
    if(!day||typeof day!=='string'||!validDay(day)||!kind||amount===null||(!amount&&kind!=='Sayım')||
      (!name&&kind!=='Sayım')||name.length>120)return false;
    const method=input.method??'';
    const line:Line={...meta,kind,name,amount,day,method};
    if(kind==='Vadeli'){
      if(typeof due!=='string'||!/^20\d\d-\d\d-\d\d$/.test(due)||due<day||!Number.isFinite(Date.parse(due))||
        new Date(due).toISOString().slice(0,10)!==due||book.rows.some(r=>!r.voided&&r.name===name&&r.day===day&&r.amount===amount))return false;
      event={rows:[{day,due,name,amount,paid:0}]};
    }else{
      if(kind==='Mesai'){
        if(typeof start!=='string'||typeof end!=='string'||(unit!=='Saat'&&unit!=='Gün'))return false;
        const card=rateOn(book.lines,name,day);
        if(card&&(card.amount!==amount||card.unit!==unit))return false;
        const pause=Number(input.pause??0),n=minutes(start,end,pause);
        if(!n||book.lines.some(r=>!r.voided&&r.kind===kind&&staffKey(r.name)===staffKey(name)&&r.day===day&&
          (unit==='Gün'||r.unit==='Gün'||(start<r.end!&&end>r.start!))))return false;
        Object.assign(line,{start,end,pause,unit,rate:amount,amount:earnings(unit,amount,n)});
      }else if(kind==='Sayım'){
        if(book.lines.some(r=>r.kind===kind&&!r.voided&&r.day===day))return false;
      }else if(['Günlük ücret','Avans','Ücret'].includes(kind)){if(!methodOK)return false;}
      else if(!['Giriş','Çıkış'].includes(kind))return false;
      event={line};
    }
  }else if(input.action==='expense'){
    const {category,note,method,day}=input;
    const amount=typeof input.amount==='string'&&cents(input.amount);
    if(!amount||typeof day!=='string'||!validDay(day)||typeof category!=='string'||!category.trim()||category.length>50||
      typeof note!=='string'||note.length>200||typeof method!=='string'||!['Nakit','Kart','Banka'].includes(method))return false;
    event={expense:{...meta,category,note,method,day,amount}};
  }else if(input.action==='renameOpening'){
    const {index,text}=input;
    const row=book.rows[index];
    if(!Number.isSafeInteger(index)||!row||row.day||row.voided||row.paid>=row.amount||typeof text!=='string')return false;
    const after=text.trim();
    if(!after||after.length>100||/[\x00-\x1f\x7f]/.test(after)||after===row.name)return false;
    if(book.rows.some((other,i)=>i!==index&&!other.voided&&other.paid<other.amount&&other.name.toLocaleLowerCase('tr-TR')===after.toLocaleLowerCase('tr-TR')))return false;
    event={rows:[],openingName:{index,before:row.name,after,stamp:new Date().toISOString()}};
  }else if(input.action==='correctOpening'){
    const {index}=input;
    const row=book.rows[index];
    const after=typeof input.amount==='string'&&cents(input.amount);
    if(!Number.isSafeInteger(index)||!row||row.voided||row.day||!after||after<row.paid||after===row.amount)return false;
    event={rows:[],openingCorrection:{index,before:row.amount,after,stamp:new Date().toISOString()}};
  }else if(input.action==='correctExpense'){
    const {index,day,category,note}=input;
    const old=book.expenses[index];
    if(!Number.isSafeInteger(index)||!old||old.voided||typeof day!=='string'||!validDay(day)||
      typeof category!=='string'||!category.trim()||category.length>50||
      typeof note!=='string'||note.length>200)return false;
    // Both entries are committed by the owner's ledger transaction.
    append(d,book.revision+1,{reverse:index});
    return append(d,book.revision+2,{expense:{...old,day,category:category.trim(),note:note.trim()},corrects:index});
  }else if(input.action==='reverse'){
    const e=book.expenses[input.index];
    if(!Number.isSafeInteger(input.index)||!e||e.voided)return false;
    event={reverse:input.index};
  }else if(input.action==='add'&&typeof input.text==='string'){
    let rows;
    try{rows=parseRows(input.text);}catch{return false;}
    if(rows.length+book.rows.length>500||rows.some(r=>book.rows.some(b=>b.name.toLocaleLowerCase('tr')===r.name.toLocaleLowerCase('tr'))))return false;
    event={rows:rows.map(r=>({...r,paid:0}))};
  }else if(Number.isSafeInteger(input.index)){
    const {index,day}=input;
    if(input.action==='cancel'){
      const p=book.payments[index];
      if(!p||p.voided)return false;
      event={cancel:index};
    }else{
      const row=book.rows[index],amount=typeof input.amount==='string'&&cents(input.amount);
      if(input.action!=='pay'||!row||!amount||amount>row.amount-row.paid||typeof day!=='string'||!validDay(day))return false;
      if(row.voided||(row.day&&day<row.day)||(input.method!==undefined&&!methodOK))return false;
      event={index,amount,day,method:input.method};
    }
  }else return false;
  return append(d,book.revision+1,event);
}
function append(d:DatabaseSync,id:number,event:object){
  const iv=randomBytes(12);
  const enc=createCipheriv('aes-256-gcm',requireKey(),iv);
  enc.setAAD(Buffer.from('debts-v1:'+id));
  const data=Buffer.concat([enc.update(JSON.stringify(event)),enc.final()]);
  d.exec('CREATE TABLE IF NOT EXISTS owner_debts(id INTEGER PRIMARY KEY,data TEXT NOT NULL)');
  d.prepare('INSERT INTO owner_debts VALUES(?,?)').run(id,Buffer.concat([iv,enc.getAuthTag(),data]).toString('base64'));
  return true;
}
