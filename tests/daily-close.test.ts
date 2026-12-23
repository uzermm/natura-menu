import {randomBytes} from 'node:crypto';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {access,appendClosing,readClosing,cents,validDay} from '../src/lib/daily-close.ts';
process.env.NATURA_CLOSING_KEY=randomBytes(32).toString('hex');
const day='2025-12-17';
function fixture(){
 const d=new DatabaseSync(':memory:');
 for(const name of ['pos_payments','pos_ledger','pos_payment_adjustments','pos_collection_adjustments'])
   d.exec('CREATE TABLE '+name+'(method TEXT,amount INTEGER,created_at TEXT)');
 return d;
}
test('owner, reader and default deny',()=>{
 const owner={id:'admin',role:'admin',username:'owner'};
 assert.equal(access(owner),null);
 assert.equal(access(owner,'owner'),'owner');
 assert.equal(access({...owner,id:'staff'},'owner'),null);
 assert.equal(access({...owner,id:'77',role:'ai_manager'},'owner','77'),'reader');
 assert.equal(access({...owner,id:'77',role:'cashier'},'owner','77'),null);
 assert.equal(access({...owner,id:'76',role:'ai_manager'},'owner','77'),null);
 assert.equal(access(null,'owner','77'),null);
});
test('Turkish amounts in integer kuruş and strict dates',()=>{
 assert.equal(cents('12.000,05'),1200005);
 assert.equal(cents('0'),0);
 assert.equal(cents('123,5'),12350);
 for(const invalid of ['','-5','1,123','1.5','1e3','NaN'])assert.equal(cents(invalid),null);
 assert.ok(validDay(day));
 assert.ok(!validDay('2025-02-29'));
 assert.ok(!validDay('2099-01-01'));
});
test('Istanbul boundaries, card refunds, cash collections and reversals',()=>{
 const d=fixture();
 d.exec(`INSERT INTO pos_payments VALUES
 ('cash',500,'2025-12-16T20:59:59.999Z'),('cash',800,'2025-12-16T21:00:00.000Z'),
 ('card',1500,'2025-12-17T20:59:59.999Z'),('card',500,'2025-12-17T21:00:00.000Z'),
 ('meal_card',900,'2025-12-17T15:00:00.000Z'),('account',200,'2025-12-17T15:00:00.000Z');
 INSERT INTO pos_payment_adjustments VALUES('card',300,'2025-12-17T15:00:00.000Z');
 INSERT INTO pos_ledger VALUES('cash',-500,'2025-12-17T13:00:00.000Z');
 INSERT INTO pos_collection_adjustments VALUES('cash',100,'2025-12-17T14:00:00.000Z')`);
 assert.deepEqual(readClosing(d,day).pos,{cash:1200,card:1200});
 assert.deepEqual(readClosing(d,day).ledger,{cash:400,card:0});
 d.close();
});
test('missing source is unknown, corrections retain history without doubling sales',()=>{
 const d=fixture();
 assert.equal(readClosing(d,day).pos,null);
 assert.ok(appendClosing(d,day,{cash:0,card:200},0));
 assert.equal(appendClosing(d,day,{cash:0,card:200},0),false);
 d.exec("INSERT INTO pos_payments VALUES('card',300,'2025-12-17T12:00:00.000Z')");
 assert.ok(appendClosing(d,day,{cash:50,card:300},1));
 const v=readClosing(d,day);
 assert.equal(v.entries.length,2);
 assert.equal(v.entries[1].sourceCard,null);
 assert.equal(v.recent.length,1);
 assert.equal(v.recent[0].card,300);
 assert.deepEqual(v.pos,{cash:0,card:300});
 d.close();
});
test('closing amounts are sealed and unavailable without the correct server key',()=>{
 const d=fixture();
 const key=process.env.NATURA_CLOSING_KEY!;
 try{
   appendClosing(d,day,{cash:1234567,card:213},0);
   assert.deepEqual(Object.keys(d.prepare('SELECT * FROM owner_closings').get()!),['day','revision','sealed']);
   delete process.env.NATURA_CLOSING_KEY;
   assert.throws(()=>readClosing(d,day));
   process.env.NATURA_CLOSING_KEY=randomBytes(32).toString('hex');
   assert.throws(()=>readClosing(d,day));
   process.env.NATURA_CLOSING_KEY=key;
   assert.equal(readClosing(d,day).entries[0].cash,1234567);
   d.exec('UPDATE owner_closings SET revision=2');
   assert.throws(()=>readClosing(d,day));
 }finally{process.env.NATURA_CLOSING_KEY=key;d.close();}
});

import {mkdtempSync,rmSync,statSync,unlinkSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {activate,localKey,grant,reader} from '../src/lib/closing-key.ts';
test('activation uses a private key file and cannot replace a missing key after a closing',()=>{
 const dir=mkdtempSync(join(tmpdir(),'owner-'));
 const d=fixture();
 const key=process.env.NATURA_CLOSING_KEY!,prior=process.env.DATA_DIR;
 try{
   delete process.env.NATURA_CLOSING_KEY;
   process.env.DATA_DIR=dir;
   activate(d,dir);
   assert.equal(localKey(dir)?.length,32);
   assert.equal(statSync(join(dir,'.natura-closing.key')).mode&0o777,0o600);
   assert.throws(()=>activate(d,dir));
   appendClosing(d,day,{cash:700,card:500},0);
   assert.equal(readClosing(d,day).entries[0].cash,700);
   unlinkSync(join(dir,'.natura-closing.key'));
   assert.throws(()=>activate(d,dir));
   assert.throws(()=>readClosing(d,day));
 }finally{
   process.env.NATURA_CLOSING_KEY=key;
   if(prior===undefined)delete process.env.DATA_DIR;else process.env.DATA_DIR=prior;
   d.close();rmSync(dir,{recursive:true,force:true});
 }
});
test('explicit single reader grant, revocation, password change and role restriction',()=>{
 const d=fixture();
 d.exec(`CREATE TABLE employees(id TEXT,username TEXT,role TEXT,password_hash TEXT,is_active INTEGER);
 INSERT INTO employees VALUES ('1','staff','cashier','a',1),('2','manager','ai_manager','b',1),('3','inactive','ai_manager','c',0)`);
 assert.equal(reader(d),null);
 assert.ok(!grant(d,'staff'));
 assert.ok(!grant(d,'inactive'));
 assert.ok(grant(d,'manager'));
 assert.equal(reader(d)?.id,'2');
 d.exec("UPDATE employees SET password_hash='changed' WHERE id='2'");
 assert.equal(reader(d),null);
 grant(d,'manager');grant(d,'');
 assert.equal(reader(d),null);
 d.close();
});

test('settlement and meal channels preserve POS scope and latest revision',async()=>{
 const {latestClosings}=await import('../src/lib/daily-close.ts');
 const d=fixture();
 assert.ok(appendClosing(d,day,{cash:500,card:200,online:300,meal:100,opening:65000},0));
 assert.ok(appendClosing(d,day,{cash:500,card:200,online:400,meal:100,opening:70000},1));
 const rows=latestClosings(d);
 assert.equal(rows.length,1);
 assert.equal(rows[0].online,400);
 assert.equal(rows[0].opening,65000);
 assert.equal(rows[0].meal,100);
 assert.equal(rows[0].sourceCash,null);
 d.close();
});

test('intraday entries accumulate once, corrections and closing never add turnover',async()=>{
 const {latestClosings}=await import('../src/lib/daily-close.ts');
 const d=fixture();
 const first={cash:0,card:0,online:12345,meal:0,action:'add' as const};
 assert.ok(appendClosing(d,day,first,0));
 assert.ok(!appendClosing(d,day,first,0));
 assert.ok(appendClosing(d,day,{...first,cash:500,online:0,meal:800},1));
 const current=latestClosings(d)[0];
 assert.equal(current.open,true);
 assert.equal(current.online,12345);
 assert.equal(current.meal,800);
 assert.ok(!appendClosing(d,day,{...first,action:'close'},2));
 assert.ok(appendClosing(d,day,{...current,action:'close'},2));
 assert.ok(!appendClosing(d,day,first,3));
 assert.ok(appendClosing(d,day,{...current,action:'adjust',cash:450},3));
 assert.equal(latestClosings(d)[0].open,false);
 assert.equal(latestClosings(d)[0].cash,450);
 assert.equal(readClosing(d,day).entries.length,4);
 d.close();
});

import {cafeDay,cafeStart,cafeEnd} from '../src/lib/cafe-day.ts';
test('late card receipt belongs to previous close until 05:00 Istanbul',()=>{
 const d=fixture();
 d.exec(`INSERT INTO pos_payments VALUES ('card',8000,'2026-12-22T21:05:00.000Z'),
 ('cash',100,'2026-12-23T01:59:59.999Z'),('card',500,'2026-12-23T02:00:00.000Z')`);
 assert.deepEqual(readClosing(d,'2026-12-22').pos,{cash:100,card:8000});
 assert.deepEqual(readClosing(d,'2026-12-23').pos,{cash:0,card:500});
 assert.equal(cafeEnd('2026-12-22'),cafeStart('2026-12-23'));
 assert.equal(cafeDay(new Date('2027-01-01T01:59:59Z')),'2026-12-31');
 assert.equal(cafeDay(new Date('2027-01-01T02:00:00Z')),'2027-01-01');
 d.close();
});
