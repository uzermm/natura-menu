import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {bookings,sync,payload} from '../online/calendar/sync.mjs';

const row={id:'r1',version:1,status:'confirmed',date:'2027-01-02',start:'12:00',end:'14:00',
  kind:'Workshop',children:3,adults:1,phone:'SECRET',customer:'SECRET',fee:99999,notes:'SECRET'};
const run=(items,api)=>sync(items,api,Date.parse('2026-12-18T09:00:00+03:00'));
test('SQLite only exports required fields',()=>{
  const dir=mkdtempSync(join(tmpdir(),'natura-'));
  try{
    const file=join(dir,'natura.sqlite'),db=new DatabaseSync(file);
    db.exec('CREATE TABLE organizations(id,version,date,start,end,status,data)');
    for(const status of ['confirmed','offered','completed','draft'])
      db.prepare('INSERT INTO organizations VALUES(?,?,?,?,?,?,?)').run(row.id,1,row.date,row.start,row.end,status,JSON.stringify(row));
    db.close();
    const [item,...others]=bookings(file);
    assert.equal(others.length,0);
    assert.deepEqual(payload(item),payload(row));
    assert.doesNotMatch(JSON.stringify([item,payload({...row,kind:'SECRET'})]),/SECRET|99999/);
  }finally{rmSync(dir,{recursive:true});}
});
test('create, repeat, edit, cancel and repeat without duplicates',async()=>{
  let current;
  const calls=[];
  const api=async(method,path,data,etag)=>{
    if(method==='GET')return {items:current?[current]:[]};
    calls.push(method);
    if(method==='POST')current={...data,etag:'abc'};
    else{
      assert.equal(etag,'abc');
      assert.ok(path.startsWith('/'+current.id+'?'));
      current=method==='PATCH'?{...current,...data}:undefined;
    }
  };
  await run([row],api);
  assert.equal(current.start.dateTime,'2027-01-02T12:00:00+03:00');
  assert.equal(current.reminders.overrides.length,4);
  await run([row],api);
  await run([{...row,version:2,adults:4,start:'13:00'}],api);
  assert.equal(current.description,'Katılımcı sayısı: 7');
  assert.match(current.start.dateTime,/T13:00/);
  for(let i=0;i<2;i++)await run([{...row,status:'cancelled'}],api);
  assert.deepEqual(calls,['POST','PATCH','DELETE']);
});
test('skip unconfirmed, historical and unrelated events',async()=>{
  const api=async method=>{assert.equal(method,'GET');return {items:[{id:'other'}]};};
  const result=await run(['draft','offered','completed','cancelled'].map(status=>({...row,status})).concat({...row,date:'2020-01-01'}),api);
  assert.deepEqual(result,{created:0,updated:0,cancelled:0,failed:0});
});
test('pagination and recovery after a timeout',async()=>{
  const ids=[];
  const api=async(method,path,data)=>{
    if(method==='GET')return path.includes('pageToken=two')?{items:[]}:{nextPageToken:'two'};
    ids.push(data.id);
    if(ids.length===1)throw Error('timeout');
  };
  assert.equal((await run([row],api)).failed,1);
  assert.equal((await run([row],api)).created,1);
  assert.equal(ids[0],ids[1]);
});

test('only matching private markers are eligible for deletion',async()=>{
  const calls=[];
  await run([{...row,status:'cancelled'}],async(method)=>{
    calls.push(method);
    return {items:[{id:'manual',extendedProperties:{private:{source:'other',booking:row.id}}}]};
  });
  assert.deepEqual(calls,['GET']);
});
test('changing date and time keeps the remote event and uses its etag',async()=>{
 const event={...payload(row),id:'original',etag:'rev1'};
 const calls=[];
 const result=await run([{...row,date:'2027-01-03',version:3}],async(method,path,body,etag)=>{
   if(method==='GET')return {items:[event]};
   calls.push([method,path,body.start.dateTime,etag]);
 });
 assert.equal(result.updated,1);
 assert.deepEqual(calls,[['PATCH','/original?sendUpdates=none','2027-01-03T12:00:00+03:00','rev1']]);
});

test('shared calendar permissions apply once to private imports without resetting reminders',async()=>{
  assert.equal(payload(row).visibility,'default');
  let current={...payload(row),id:'original',etag:'v1',visibility:'private'};
  let writes=0;
  const api=async(method,path,data)=>{
    if(method==='GET')return {items:[current]};
    assert.equal(method,'PATCH');
    assert.equal(data.visibility,'default');
    assert.ok(!('reminders' in data));
    assert.ok(!JSON.stringify(data).includes('SECRET'));
    writes++;
    delete current.visibility;
  };
  assert.equal((await run([row],api)).updated,1);
  assert.equal((await run([row],api)).failed,0);
  assert.equal(writes,1);
});
