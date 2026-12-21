import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {makeSession,validSession,fixedSession,sessionSeconds} from '../src/lib/security.ts';
import {makeEmployeeSession,employeeSession} from '../src/lib/employee-session.ts';

test('trusted device has a fixed 30-day term, default stays at 12 hours',()=>{
 const now=Date.now(),hour=3600000;
 const db=new DatabaseSync(':memory:');
 db.exec("CREATE TABLE employees(id TEXT,username TEXT,name TEXT,role TEXT,password_hash TEXT,is_active INTEGER);INSERT INTO employees VALUES('1','demo','Demo','cashier','v1',1)");
 const e={id:'1',username:'demo',name:'Demo',role:'cashier',password_hash:'v1',is_active:1};
 for(const remember of [false,true]){
  const admin=makeSession(now,'v1',remember),staff=makeEmployeeSession(e,now,remember);
  const end=now+(remember?720:12)*hour;
  assert.equal(sessionSeconds(remember)*1000,end-now);
  for(const token of [admin,staff])assert.equal(fixedSession(token),remember);
  for(const t of [now+24*hour,end-1,end]){
   assert.equal(validSession(admin,t,'v1'),t<end);
   assert.equal(Boolean(employeeSession(db,staff,t)),t<end);
  }
  assert.equal(validSession(admin,now,'v2'),false);
  db.exec('UPDATE employees SET is_active=0');
  assert.equal(employeeSession(db,staff,now),null);
  db.exec("UPDATE employees SET is_active=1,password_hash='v2'");
  assert.equal(employeeSession(db,staff,now),null);
  db.exec("UPDATE employees SET password_hash='v1'");
 }
 db.close();
});
