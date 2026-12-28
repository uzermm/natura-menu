import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {randomBytes} from 'node:crypto';
import {readBook,record} from '../src/lib/debts.ts';

test('private opening balances, payments and separate expense ledger',()=>{
  process.env.NATURA_CLOSING_KEY=randomBytes(32).toString('hex');
  const db=new DatabaseSync(':memory:');
  const base={index:0,day:'2020-01-01',action:'add',revision:0,text:'100 Örnek firma\n50,25 Test'};
  assert.ok(record(db,base));
  assert.ok(!record(db,base));
  assert.ok(!record(db,{...base,revision:1}));
  const pay={...base,revision:1,action:'pay',amount:'60'};
  assert.ok(record(db,pay));
  assert.ok(!record(db,{...pay,revision:2}));
  assert.equal(readBook(db).rows[0].paid,6000);
  assert.ok(record(db,{...pay,revision:2,action:'expense',method:'Kart',note:'',category:'Diğer'}));
  assert.equal(readBook(db).expenses.length,1);
  assert.ok(record(db,{...pay,revision:3,action:'cancel'}));
  assert.equal(readBook(db).rows[0].paid,0);
  assert.ok(record(db,{...pay,revision:4,action:'reverse'}));
  assert.ok(readBook(db).expenses[0].voided);
  assert.ok(!JSON.stringify(db.prepare('SELECT * FROM owner_debts').all()).includes('Örnek firma'));
  db.close();
});

test('credit, paid wages, advances and drawer transfers stay separate',async()=>{
 const {flow}=await import('../src/lib/finance-flow.ts');
 const db=new DatabaseSync(':memory:');
 const day='2025-01-01';
 const base={day,index:0,amount:'100',action:'line',note:'Demo',revision:0,method:'Nakit'};
 const shift={...base,kind:'Mesai',start:'17:30',end:'23:30',pause:'30',unit:'Saat'};
 assert.ok(record(db,shift));
 assert.equal(readBook(db).lines[0].amount,55000);
 assert.ok(!record(db,{...shift,revision:1}));
 assert.ok(record(db,{...base,kind:'Avans',revision:1}));
 assert.ok(record(db,{...base,kind:'Vadeli',due:day,revision:2}));
 assert.ok(record(db,{...base,action:'pay',revision:3,method:'Banka'}));
 assert.ok(record(db,{...base,kind:'Çıkış',revision:4}));
 const s=flow(readBook(db),[{day,cash:50000,card:10000,online:15000,meal:5000,revision:1,stamp:'',sourceCash:null,sourceCard:null}],day);
 assert.equal(s.balance,60000);
 assert.equal(s.drawer,30000);
 assert.equal(s.expenses,10000);
 assert.equal(s.debts,10000);
 db.close();
});

test('expense correction keeps amount and method and rejects stale changes',()=>{
 process.env.NATURA_CLOSING_KEY=randomBytes(32).toString('hex');
 const d=new DatabaseSync(':memory:');
 const original={action:'expense',index:0,revision:0,day:'2020-01-02',category:'Diğer',method:'Banka',amount:'25',note:''};
 assert.ok(record(d,original));
 const edit={...original,action:'correctExpense',day:'2020-01-01',category:'Etkinlik',revision:1,method:'Kart',amount:'90'};
 assert.ok(record(d,edit));
 assert.ok(!record(d,edit));
 const rows=readBook(d).expenses;
 assert.ok(rows[0].voided);
 assert.deepEqual(rows.filter(r=>!r.voided),[{day:edit.day,category:'Etkinlik',amount:2500,method:'Banka',note:''}]);
 d.close();
});

test('opening correction preserves payments, identity and revision checks',()=>{
 process.env.NATURA_CLOSING_KEY=randomBytes(32).toString('hex');
 const db=new DatabaseSync(':memory:');
 assert.ok(record(db,{action:'add',index:0,revision:0,text:'3000 Örnek'}));
 assert.ok(record(db,{action:'pay',revision:1,index:0,amount:'500',method:'Kart',day:'2020-01-01'}));
 const edit={action:'correctOpening',index:0,revision:2,amount:'4000'};
 assert.ok(!record(db,{...edit,amount:'499'}));
 assert.ok(record(db,edit));
 assert.ok(!record(db,edit));
 const b=readBook(db);
 assert.deepEqual(b.rows,[{amount:400000,name:'Örnek',paid:50000}]);
 assert.equal(b.payments.length,1);
 assert.equal(b.expenses.length,0);
 db.close();
});

test('priority persists without moving payment references',()=>{
 process.env.NATURA_CLOSING_KEY=randomBytes(32).toString('hex');
 const db=new DatabaseSync(':memory:');
 assert.ok(record(db,{index:0,action:'add',revision:0,text:'100 A\n200 B'}));
 const change={index:1,action:'priority',revision:1,position:0,color:'red'};
 assert.ok(!record(db,{...change,color:'green'}));
 assert.ok(!record(db,{...change,position:2}));
 assert.ok(record(db,change));
 assert.ok(!record(db,change));
 assert.deepEqual(readBook(db).order,[1,0]);
 assert.equal(readBook(db).rows[1].color,'red');
 assert.ok(record(db,{index:1,revision:2,action:'pay',amount:'30',method:'Banka',day:'2020-01-01'}));
 assert.deepEqual(readBook(db).rows.map(r=>r.paid),[0,3000]);
 assert.ok(record(db,{...change,revision:3,color:'yellow'}));
 assert.equal(readBook(db).rows[1].color,'yellow');
 db.close();
});
