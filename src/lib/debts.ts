import {requireKey,validDay} from './daily-close.ts';
import {parseRows} from './debt-rows.ts';
import {cents} from './closing-money.ts';
import {createCipheriv,createDecipheriv,randomBytes} from 'node:crypto';
import type {DatabaseSync} from 'node:sqlite';

type Payment={index:number;amount:number;day:string;voided?:boolean};
type Expense={day:string;category:string;amount:number;note:string;method:string;voided?:boolean};
export type Book={expenses:Expense[];revision:number;rows:{name:string;amount:number;paid:number}[];payments:Payment[]};
export function readBook(d:DatabaseSync):Book{
  const book:Book={expenses:[],revision:0,rows:[],payments:[]};
  if(!d.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='owner_debts'").get())return book;
  for(const row of d.prepare('SELECT id,data FROM owner_debts ORDER BY id').all()){
    if(row.id!==++book.revision)throw Error('Sıra hatası');
    const raw=Buffer.from(String(row.data),'base64');
    const dec=createDecipheriv('aes-256-gcm',requireKey(),raw.subarray(0,12));
    dec.setAAD(Buffer.from('debts-v1:'+book.revision));
    dec.setAuthTag(raw.subarray(12,28));
    const event=JSON.parse(Buffer.concat([dec.update(raw.subarray(28)),dec.final()]).toString());
    if(event.expense)book.expenses.push(event.expense);
    else if(event.reverse!==undefined)book.expenses[event.reverse].voided=true;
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
export function record(d:DatabaseSync,input:{revision:number;action:string;category?:string;note?:string;method?:string;text?:string;index:number;day?:string;amount?:string}){
  const book=readBook(d);
  if(book.revision!==input.revision)return false;
  let event;
  if(input.action==='expense'){
    const {category,note,method,day}=input;
    const amount=typeof input.amount==='string'&&cents(input.amount);
    if(!amount||typeof day!=='string'||!validDay(day)||typeof category!=='string'||!category.trim()||category.length>50||
      typeof note!=='string'||note.length>200||typeof method!=='string'||!['Nakit','Kart','Banka'].includes(method))return false;
    event={expense:{category,note,method,day,amount}};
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
      event={index,amount,day};
    }
  }else return false;
  const id=book.revision+1,iv=randomBytes(12);
  const enc=createCipheriv('aes-256-gcm',requireKey(),iv);
  enc.setAAD(Buffer.from('debts-v1:'+id));
  const data=Buffer.concat([enc.update(JSON.stringify(event)),enc.final()]);
  d.exec('CREATE TABLE IF NOT EXISTS owner_debts(id INTEGER PRIMARY KEY,data TEXT NOT NULL)');
  d.prepare('INSERT INTO owner_debts VALUES(?,?)').run(id,Buffer.concat([iv,enc.getAuthTag(),data]).toString('base64'));
  return true;
}
