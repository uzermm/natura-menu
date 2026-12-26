import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes,randomUUID} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {quickSave,quickOptions} from '../src/lib/quick-entry.ts';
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
