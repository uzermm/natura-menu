import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {randomBytes} from 'node:crypto';
const root=mkdtempSync(path.join(tmpdir(),'naturapp-cache-test-'));process.env.DATA_DIR=root;process.env.ONLINE_DATA_DIR=root;process.env.ONLINE_BACKGROUND='0';
const {DB,sqlite}=await import('../online/dokploy/database.mjs'),{storage,seal}=await import('../online/portal/store.mjs'),{handle,syncPushOrders}=await import('../online/portal/worker.mjs'),{createPush}=await import('../online/dokploy/push.mjs');
after(()=>{sqlite.close();rmSync(root,{recursive:true,force:true});});
const store=storage({DB});

test('shared order snapshots are immutable, reuse chunks, and invalidate after writes from either connection',async()=>{
 const orders=Array.from({length:100},(_,i)=>({id:String(i),items:[{name:'Ürün '.repeat(200)}]}));await store.set('orders',orders);
 const first=await store.snapshot('orders',[]),second=await storage({DB}).snapshot('orders',[]);assert.equal(first,second);assert.ok(Object.isFrozen(first[0].items));assert.throws(()=>first[0].items.push({name:'changed'}));
 const mutable=await store.get('orders',[]);mutable[0].items[0].name='Local change';assert.notEqual(first[0].items[0].name,'Local change');
 await store.set('orders',[{id:'new'}]);const updated=await store.snapshot('orders',[]);assert.notEqual(updated,first);assert.equal(updated[0].id,'new');
 const external=new DatabaseSync(path.join(root,'sites.sqlite'));try{external.prepare('UPDATE portal_records SET value=? WHERE key=?').run(JSON.stringify([{id:'external'}]),'orders');assert.equal((await store.snapshot('orders',[]))[0].id,'external');}finally{external.close();}
});

test('state reads omit reviews and old audit data; empty push queues never load orders',async()=>{
 await store.set('orders',[]);await store.set('config',await seal({accounts:[]},randomBytes(32).toString('base64')));
 const original=DB.prepare;const reads:string[]=[];DB.prepare=function(sql:string){const statement=original(sql);return {...statement,bind(...args:any[]){if(sql.startsWith('SELECT value FROM portal_records'))reads.push(args[0]);return statement.bind(...args);}};};try{
  const push=createPush('https://panel.example',{sendNotification:async()=>{throw Error('No delivery expected');}});await push.drain();assert.ok(!reads.includes('orders'));
  // No config means no decryption and no external API calls.
  sqlite.prepare('DELETE FROM portal_records WHERE key=?').run('config');reads.length=0;
  const env={DB,DATA_KEY:randomBytes(32).toString('base64'),BUCKET:{},STATE_FROM_BACKGROUND:true,UNIFIED_BACKUPS:true,AUTH:{current:async()=>({id:'admin',role:'admin',username:'owner',enabled:true})}};
  const response=await handle(new Request('https://panel.example/api/state'),env);assert.equal(response.status,200);assert.ok(!reads.includes('reviews'));assert.ok(!reads.includes('order-history'));
 }finally{DB.prepare=original;}
});

test('unchanged polls publish lightweight health only and the unified backup owner suppresses legacy automatic backups',async()=>{
 const key=randomBytes(32).toString('base64'),account={id:'a',supplierId:'1',label:'Test',environment:'stage',apiKey:'test',apiSecret:'test',stores:[{id:'1',name:'Test'}]};await store.set('config',await seal({accounts:[account]},key));await store.set('orders',[]);await store.set('statuses',{});let full=0,health=0,legacy=0;
 const env={DB,DATA_KEY:key,BUCKET:{put:async()=>{legacy++;}},UNIFIED_BACKUPS:true,ONLINE_CHANGED:()=>full++,ONLINE_HEALTH:()=>health++};const original=globalThis.fetch;globalThis.fetch=async()=>Response.json({content:[],totalPages:0});
 try{await syncPushOrders(env,Date.now());assert.equal(full,1);assert.equal(health,1);assert.equal(legacy,0);full=0;const statuses=await store.get('statuses',{});statuses.a.nextAt=0;await store.set('statuses',statuses);await syncPushOrders(env,Date.now());assert.equal(full,0);assert.equal(health,2);assert.equal(legacy,0);}finally{globalThis.fetch=original;}
});
