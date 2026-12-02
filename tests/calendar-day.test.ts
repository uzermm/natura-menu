import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {randomUUID} from 'node:crypto';
import {initPos,executePos,ticket,ticketsBatch,saveAccount,accounts,collectAccount,type PosCommand} from '../src/lib/pos-core.ts';
import {businessDay,dayTotals} from '../src/lib/pos-operations.ts';
import {recordOpeningCash} from '../src/lib/cash-opening.ts';
function fixture(){const d=new DatabaseSync(':memory:');d.exec(`PRAGMA foreign_keys=ON;CREATE TABLE settings(id INTEGER PRIMARY KEY,value TEXT);INSERT INTO settings VALUES(1,'{"table_count":35}');CREATE TABLE categories(id TEXT PRIMARY KEY,is_active INTEGER);INSERT INTO categories VALUES('food',1);CREATE TABLE items(id TEXT PRIMARY KEY,category_id TEXT,name TEXT,price INTEGER,variants TEXT,is_active INTEGER,sold_out INTEGER);INSERT INTO items VALUES('tea','food','Çay',2000,'[]',1,0);`);initPos(d);return d;}
const run=(d:DatabaseSync,c:PosCommand)=>executePos(d,randomUUID(),c);
const open=(d:DatabaseSync,table:number)=>run(d,{action:'open_order',table,lines:[{item_id:'tea',quantity:4,variant:'',note:''}]});
test('Istanbul midnight separates cash without closing tables or losing cari; no repeated writes within the day',t=>{
 t.mock.timers.enable({apis:['Date'],now:new Date('2026-12-01T20:59:59Z')});const d=fixture();try{
  const oldDay=businessDay(d).day_id;recordOpeningCash(d,75000,undefined,0,'');let old=open(d,1);old=run(d,{action:'pay',ticket_id:old.id,version:old.version,method:'cash',amount:8000,reference:'',close:true});
  let partial=open(d,2);partial=run(d,{action:'pay',ticket_id:partial.id,version:partial.version,method:'cash',amount:4000,reference:'',close:false});
  const account=saveAccount(d,{name:'Kalıcı cari',phone:'',note:'',is_active:true},'Kasa');let sale=open(d,3);sale=run(d,{action:'pay',ticket_id:sale.id,version:sale.version,method:'account',amount:8000,account_id:account.id,reference:'',close:true});assert.equal(dayTotals(d).cash,12000);
  t.mock.timers.tick(1000);const fresh=dayTotals(d);assert.equal(fresh.date,'2026-12-02');assert.notEqual(fresh.day_id,oldDay);assert.equal(fresh.cash,0);assert.equal(fresh.account,0);assert.equal(fresh.closed_count,0);assert.equal(fresh.opening_cash,65000);assert.equal(fresh.opening_version,0);assert.equal(ticket(d,partial.id).remaining,4000);assert.equal(accounts(d)[0].balance,8000);
  const changes=d.prepare('SELECT total_changes() AS n').get()!.n;for(let i=0;i<25;i++)assert.equal(businessDay(d).day_id,fresh.day_id);assert.equal(d.prepare('SELECT total_changes() AS n').get()!.n,changes);
  assert.throws(()=>executePos(d,randomUUID(),{action:'open',table:4},'Kasa','cashier',oldDay),/Gün kapatılmış/);
  partial=run(d,{action:'pay',ticket_id:partial.id,version:partial.version,method:'cash',amount:4000,reference:'',close:true});collectAccount(d,account.id,2000,'cash','',randomUUID(),'Kasa',fresh.day_id);old=run(d,{action:'refund',ticket_id:old.id,version:old.version,payment_id:old.payments[0].id,amount:1000,reason:'Ertesi gün iade'});assert.equal(dayTotals(d).cash,5000);assert.equal(dayTotals(d).refunds,1000);assert.equal(dayTotals(d).closed_count,1);assert.equal(dayTotals(d).expected_cash,70000);assert.equal(accounts(d)[0].balance,6000);assert.equal(d.prepare('PRAGMA foreign_key_check').all().length,0);
 }finally{d.close();}
});
test('upgrade repairs today entries mixed into an old session and preserves earlier records',t=>{
 t.mock.timers.enable({apis:['Date'],now:new Date('2026-12-01T12:00:00Z')});const d=fixture();try{
  const oldDay=businessDay(d).day_id;let a=open(d,1),b=open(d,2);a=run(d,{action:'pay',ticket_id:a.id,version:a.version,method:'cash',amount:8000,reference:'',close:true});b=run(d,{action:'pay',ticket_id:b.id,version:b.version,method:'card',amount:8000,reference:'',close:true});
  const now='2026-12-02T07:00:00.000Z';d.prepare('UPDATE pos_payments SET created_at=? WHERE id=?').run(now,a.payments[0].id);d.prepare('UPDATE pos_tickets SET closed_at=? WHERE id=?').run(now,a.id);d.prepare('INSERT INTO pos_cash_moves VALUES(?,?,?,?,?,?,?)').run(randomUUID(),oldDay,'in',2000,'Bugünkü giriş','Kasa',now);d.prepare('INSERT INTO pos_cash_moves VALUES(?,?,?,?,?,?,?)').run(randomUUID(),oldDay,'out',1000,'Dünkü çıkış','Kasa','2026-12-01T13:00:00.000Z');
  t.mock.timers.setTime(Date.parse('2026-12-02T08:00:00Z'));const today=dayTotals(d);assert.equal(today.cash,8000);assert.equal(today.card,0);assert.equal(today.cash_in,2000);assert.equal(today.cash_out,0);assert.equal(today.cash_moves.length,1);assert.equal(today.cash_moves[0].note,'Bugünkü giriş');assert.equal(today.cash_moves[0].actor,'Kasa');assert.equal(today.closed_count,1);assert.equal(d.prepare('SELECT day_id FROM pos_payments WHERE id=?').get(b.payments[0].id)!.day_id,oldDay);assert.equal(ticket(d,b.id).total,8000);
  const first=today.day_id;t.mock.timers.setTime(Date.parse('2026-12-05T08:00:00Z'));assert.equal(dayTotals(d).cash,0);assert.notEqual(businessDay(d).day_id,first);assert.equal(d.prepare('SELECT COUNT(*) AS n FROM pos_payments').get()!.n,2);
 }finally{d.close();}
});

test('read-only receipt snapshots crossing midnight never attempt a calendar write',t=>{
 t.mock.timers.enable({apis:['Date'],now:new Date('2026-12-01T20:59:59Z')});const root=mkdtempSync(path.join(tmpdir(),'natura-calendar-')),file=path.join(root,'test.sqlite'),d=fixture();let reader:DatabaseSync|undefined;try{const item=open(d,1);d.exec("VACUUM INTO '"+file.replaceAll("'","''")+"'");reader=new DatabaseSync(file,{readOnly:true});t.mock.timers.tick(1000);assert.equal(ticketsBatch(reader,[item.id])[0].id,item.id);assert.equal(businessDay(reader,false).day_id,businessDay(d,false).day_id);}finally{reader?.close();d.close();rmSync(root,{recursive:true,force:true});}
});

test('open table balance excludes paid portions, closed receipts, quick sales and cari tickets',t=>{
 t.mock.timers.enable({apis:['Date'],now:new Date('2026-12-02T08:00:00Z')});const d=fixture();try{let partial=open(d,1);partial=run(d,{action:'pay',ticket_id:partial.id,version:partial.version,method:'cash',amount:4000,reference:'',close:false});partial=run(d,{action:'refund',ticket_id:partial.id,version:partial.version,payment_id:partial.payments[0].id,amount:1000,reason:'Kısmi iade'});open(d,2);const closed=open(d,3);run(d,{action:'pay',ticket_id:closed.id,version:closed.version,method:'card',amount:8000,reference:'',close:true});run(d,{action:'open_quick',service_type:'counter',account_name:'Hızlı',lines:[{item_id:'tea',quantity:4,variant:'',note:''}]});const account=saveAccount(d,{name:'Firma',phone:'',note:'',is_active:true},'Kasa');run(d,{action:'open_account',account_id:account.id,lines:[{item_id:'tea',quantity:4,variant:'',note:''}]});let summary=dayTotals(d);assert.equal(summary.open_tables_count,2);assert.equal(summary.open_tables_total,12000);t.mock.timers.setTime(Date.parse('2026-12-03T08:00:00Z'));summary=dayTotals(d);assert.equal(summary.cash,0);assert.equal(summary.open_tables_total,12000);run(d,{action:'pay',ticket_id:partial.id,version:partial.version,method:'cash',amount:4000,reference:'',close:true});assert.equal(dayTotals(d).open_tables_total,8000);assert.equal(dayTotals(d).open_tables_count,1);}finally{d.close();}
});
