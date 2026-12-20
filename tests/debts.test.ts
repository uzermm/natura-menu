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
