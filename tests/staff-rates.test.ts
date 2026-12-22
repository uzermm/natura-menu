import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {randomBytes} from 'node:crypto';
import {readBook,record} from '../src/lib/debts.ts';
import {flow,rateOn} from '../src/lib/finance-flow.ts';

test('dated staff rates, advances and immutable earned amounts',()=>{
  process.env.NATURA_CLOSING_KEY=randomBytes(32).toString('hex');
  const db=new DatabaseSync(':memory:');
  const day='2025-05-01';
  const rates={day,index:0,revision:0,action:'rates',text:'Test A, Test B',amount:'100',unit:'Saat'};
  assert.ok(!record(db,{...rates,text:'Test A,test  a'}));
  assert.ok(record(db,rates));
  assert.ok(!record(db,rates));
  const shift={day,index:0,revision:2,action:'line',kind:'Mesai',note:'test a',start:'09:00',end:'15:30',pause:'30',amount:'100',unit:'Saat'};
  assert.ok(!record(db,{...shift,amount:'101'}));
  assert.ok(record(db,shift));
  assert.ok(record(db,{...rates,revision:3,day:'2025-05-02',text:'Test A',unit:'Gün',amount:'900'}));
  assert.ok(record(db,{...shift,revision:4,day:'2025-05-02',unit:'Gün',amount:'900'}));
  assert.ok(record(db,{...shift,revision:5,kind:'Avans',method:'Nakit'}));
  const book=readBook(db);
  assert.equal(rateOn(book.lines,'Test A',day)?.amount,10000);
  assert.equal(rateOn(book.lines,'Test B','2025-05-03')?.amount,10000);
  assert.equal(book.lines[2].amount,60000);
  assert.equal(book.lines[4].amount,90000);
  assert.equal(flow(book,[],day).expenses,10000);
  db.close();
});

test('direct daily pay without hours is expensed once and reversible',()=>{
 process.env.NATURA_CLOSING_KEY=randomBytes(32).toString('hex');
 const db=new DatabaseSync(':memory:');
 const day='2025-04-01';
 const pay={day,index:0,revision:0,action:'line',kind:'Günlük ücret',note:'Test',amount:'600',method:'Nakit'};
 assert.ok(!record(db,{...pay,method:''}));
 assert.ok(record(db,pay));
 assert.ok(!record(db,pay));
 const summary=()=>flow(readBook(db),[],day);
 assert.equal(summary().expenses,60000);
 assert.equal(summary().cashOut,60000);
 assert.ok(record(db,{...pay,revision:1,action:'undo'}));
 assert.equal(summary().expenses,0);
 assert.ok(record(db,{...pay,method:'Banka',revision:2}));
 assert.equal(summary().cashOut,0);
 assert.equal(summary().expenses,60000);
 db.close();
});
