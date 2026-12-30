import {appendClosing,latestClosings} from '../src/lib/daily-close.ts';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes,randomUUID} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {quickSave,quickOptions,quickStaff} from '../src/lib/quick-entry.ts';
import {canUseQuickEntry} from '../src/lib/quick-options.ts';
import {todayTR} from '../src/lib/daily-close.ts';
import {readBook,record} from '../src/lib/debts.ts';
import {flow} from '../src/lib/finance-flow.ts';

test('quick entry is restricted to the primary administrator',()=>{
 const cashier={id:'1',role:'cashier',username:'kasa'};
 assert.equal(canUseQuickEntry(cashier),false);
 for(const role of ['cashier','waiter','kitchen','ai_manager','admin'])
  assert.equal(canUseQuickEntry({id:'1',role}),false);
 assert.equal(canUseQuickEntry(null),false);
 assert.equal(canUseQuickEntry({id:'admin',role:'cashier'}),false);
 assert.equal(canUseQuickEntry({id:'admin',role:'admin'}),true);
});
test('limited input, private totals and safe retry',()=>{
 process.env.NATURA_CLOSING_KEY=randomBytes(32).toString('hex');
 const db=new DatabaseSync(':memory:'),day=todayTR();
 assert.ok(record(db,{index:0,action:'rates',revision:0,day,text:'Demo',amount:'500',unit:'Gün'}));
 const body={type:'expense',day,choice:'Gıda',amount:'125,50',method:'Kart',note:'',id:randomUUID()};
 for(const patch of [{day:'2020-01-01'},{action:'undo'},{amount:'0'},{type:'Avans'},{type:'pay',choice:'Unknown'},{enteredBy:'admin'}])
  assert.ok(!quickSave(db,{...body,...patch},'kasa'));
 assert.ok(quickSave(db,body,'kasa'));
 assert.ok(quickSave(db,body,'kasa'));
 const wage={...body,id:randomUUID(),method:'Nakit',type:'pay',choice:'Demo',amount:'500'};
 assert.ok(!quickSave(db,wage,'kasa'));
 assert.ok(!quickSave(db,{...body,method:'Banka',id:randomUUID()},'kasa'));
 assert.ok(quickSave(db,wage,'owner',true));
 const b=readBook(db);
 assert.deepEqual(quickOptions(b,day),{day,names:['Demo']});
 assert.equal(b.expenses[0].enteredBy,'kasa');
 assert.equal(flow(b,[],day).expenses,62550);
 assert.equal(flow(b,[],day).cashOut,50000);
 db.close();
});

test('prior wages group by day without paying a shift twice',async()=>{
 const {wageHistory}=await import('../src/lib/finance-flow.ts');
 const base={name:'Demo',day:'2026-01-10',amount:50000,method:'Nakit'};
 const rows=wageHistory([{...base,kind:'Mesai'},{...base,kind:'Ücret'},{...base,kind:'Ücret',voided:true},{...base,day:'2026-01-09',kind:'Mesai'}]);
 assert.deepEqual(rows.map(r=>[r.paid,r.earned]),[[50000,50000],[0,50000]]);
});

test('owner supplement after close preserves receipts and temporary staff stays off roster',()=>{
 process.env.NATURA_CLOSING_KEY=randomBytes(32).toString('hex');
 const db=new DatabaseSync(':memory:'),day=new Date(Date.parse(todayTR())-86400000).toISOString().slice(0,10);
 for(const table of ['payments','payment_adjustments','ledger','collection_adjustments'])
  db.exec('CREATE TABLE pos_'+table+'(method TEXT,amount INTEGER,created_at TEXT)');
 assert.ok(appendClosing(db,day,{cash:60000,card:0},0));
 const before=latestClosings(db);
 const p={type:'pay',choice:'Ekstra personel',day,id:randomUUID(),method:'Banka',amount:'1000',note:'Börekçi abla'};
 assert.ok(!quickSave(db,p,'kasa'));
 assert.ok(!quickSave(db,{...p,type:'expense',choice:'Gıda'},'owner',true));
 for(let i=0;i<2;i++)assert.ok(quickSave(db,p,'owner',true));
 assert.equal(readBook(db).lines.length,1);
 assert.equal(flow(readBook(db),[],day).cashOut,0);
 assert.deepEqual(quickOptions(readBook(db),day).names,[]);
 assert.ok(quickSave(db,{...p,id:randomUUID(),method:'Nakit',amount:'600'},'owner',true));
 assert.equal(flow(readBook(db),[],day).cashOut,60000);
 assert.deepEqual(latestClosings(db),before);
 db.close();
});

test('staff roster removal preserves wages and rates and supports explicit re-adding',()=>{
 process.env.NATURA_CLOSING_KEY=randomBytes(32).toString('hex');
 const db=new DatabaseSync(':memory:'),day=todayTR();
 assert.ok(record(db,{index:0,action:'rates',revision:0,day,text:'İnci Çelik',amount:'500',unit:'Gün'}));
 const wage={type:'pay',day,choice:'İnci Çelik',amount:'500',method:'Nakit',note:'',id:randomUUID()};
 assert.ok(quickSave(db,wage,'owner',true));
 const before=readBook(db),cash=flow(before,[],day).cashOut;
 const command={action:'removeStaff',name:'İnci Çelik',revision:before.revision};
 assert.ok(!quickStaff(db,command,false));
 assert.ok(!quickStaff(db,{...command,revision:0},true));
 assert.ok(!quickStaff(db,{...command,amount:'100'},true));
 assert.ok(quickStaff(db,command,true));
 const removed=readBook(db);
 assert.deepEqual(removed.lines,before.lines);
 assert.equal(flow(removed,[],day).cashOut,cash);
 assert.deepEqual(quickOptions(removed,day).names,[]);
 assert.ok(!quickSave(db,{...wage,id:randomUUID()},'owner',true));
 assert.ok(quickSave(db,wage,'owner',true)); // A retry of a previously saved payment is still safe.
 assert.equal(readBook(db).lines.length,before.lines.length);
 assert.ok(!quickStaff(db,{...command,revision:removed.revision},true));
 assert.ok(quickStaff(db,{action:'staff',name:'  inci   çelik ',revision:removed.revision},true));
 const restored=readBook(db);
 assert.equal(quickOptions(restored,day).names.length,1);
 assert.equal(flow(restored,[],day).cashOut,cash);
 assert.deepEqual(restored.lines.slice(0,before.lines.length),before.lines);
 assert.ok(!quickStaff(db,{action:'staff',name:'İNCİ ÇELİK',revision:restored.revision},true));
 assert.ok(!quickStaff(db,{action:'staff',name:'Ekstra personel',revision:restored.revision},true));
 assert.ok(!quickStaff(db,{action:'staff',name:'Ali\nVeli',revision:restored.revision},true));
 assert.ok(!quickStaff(db,{action:'removeStaff',name:'Bulunmayan',revision:restored.revision},true));
 db.close();
});
