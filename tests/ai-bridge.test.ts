import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync,mkdirSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {catalog,cafeSales,onlineSales,aggregate,allocate,HEADERS} from '../online/ai-bridge/export.mjs';
import {runJob,bridgeStatus} from '../online/ai-bridge/job.mjs';
import {publish,valueRows} from '../online/ai-bridge/google.mjs';
import {Worker} from 'node:worker_threads';

function source(file=':memory:'){
 const d=new DatabaseSync(file);d.exec(`CREATE TABLE items(id TEXT,category_id TEXT,name TEXT,description TEXT,menu_note TEXT,service_note TEXT,price INTEGER,is_active INTEGER,sold_out INTEGER,image_url TEXT,qr_visible INTEGER,version INTEGER,variants TEXT);
 CREATE TABLE categories(id TEXT,name TEXT,display_order INTEGER,qr_visible INTEGER);
 CREATE TABLE pos_tickets(id TEXT,status TEXT,merged_into TEXT,closed_at TEXT,service_type TEXT,discount INTEGER);
 CREATE TABLE pos_lines(ticket_id TEXT,id TEXT,item_id TEXT,name TEXT,variant TEXT,unit_price INTEGER,quantity INTEGER,voided_at TEXT);
 CREATE TABLE pos_payments(id TEXT,ticket_id TEXT);CREATE TABLE pos_payment_adjustments(id TEXT,payment_id TEXT,kind TEXT,amount INTEGER);
 CREATE TABLE pos_payment_items(id TEXT,line_id TEXT,payment_id TEXT);CREATE TABLE pos_refund_items(allocation_id TEXT,amount INTEGER);
 INSERT INTO categories VALUES('c','İçecekler',1,1);
 INSERT INTO items VALUES('p','c','=Ürün','Açıklama','','',12000,1,0,'/media/test.webp',1,2,'[{"name":"Büyük","price":15000}]');
 INSERT INTO pos_tickets VALUES('old','closed',NULL,'2024-01-01T22:30:00Z','table',1),('open','open',NULL,NULL,'counter',0),('merged','closed','old','2024-01-01T22:30:00Z','table',0);
 INSERT INTO pos_lines VALUES('old','l1','p','Ürün','',10000,1,NULL),('old','l2','q','Diğer','',10000,1,NULL),('old','void','x','İptal','',99999,1,'yes'),('open','openline','p','Ürün','',20000,1,NULL),('merged','mergedline','p','Ürün','',20000,1,NULL);`);
 d.exec("ALTER TABLE items ADD COLUMN display_order INTEGER DEFAULT 0");return d;
}
test('bridge exports catalog in TRY with safe URLs and stable derived variant identifiers',()=>{const d=source();try{const a=catalog(d,'https://menu.example');assert.equal(a.MENU[0][4],120);assert.equal(a.MENU[0][7],'https://menu.example/media/test.webp');assert.equal(a.PRODUCT_VARIANTS[0][3],150);assert.equal(a.PRODUCT_VARIANTS[0][1],catalog(d,'https://menu.example').PRODUCT_VARIANTS[0][1]);assert.equal(a.MENU[0][2],'=Ürün');assert.deepEqual(valueRows([['=IMPORTXML("bad")']])[0].values[0],{userEnteredValue:{stringValue:'=IMPORTXML("bad")'}});}finally{d.close();}});
test('bridge includes all retained history, skips open/merged/void rows, uses Istanbul day and exact cent allocation',()=>{const d=source();try{const groups=cafeSales(d),rows=aggregate(groups);assert.equal(rows.length,2);assert.equal(rows[0][0],'2024-01-02');assert.equal(rows.reduce((n,r)=>n+Number(r[5]),0),200);assert.equal(rows.reduce((n,r)=>n+Number(r[6]),0),.01);assert.equal(rows.reduce((n,r)=>n+Number(r[8]),0),199.99);assert.ok(rows.every(r=>r[10]==='DISCOUNT_PROPORTIONAL'));assert.deepEqual(allocate(1,[1,1]),[1,0]);}finally{d.close();}});
test('bridge never reports unallocated ticket refunds as zero',()=>{const d=source();try{d.exec("INSERT INTO pos_payments VALUES('pay','old');INSERT INTO pos_payment_adjustments VALUES('refund','pay','refund',5000)");const rows=aggregate(cafeSales(d));assert.ok(rows.every(r=>r[7]===''&&r[8]===''&&r[10]==='REFUND_NOT_ALLOCATED'));d.exec("INSERT INTO pos_payment_items VALUES('allocation','l1','pay');INSERT INTO pos_refund_items VALUES('allocation',5000)");assert.equal(aggregate(cafeSales(d)).reduce((n,r)=>n+Number(r[7]),0),50);}finally{d.close();}});
test('online export is deduplicated and excludes personal information, invented IDs and unknown net amounts',()=>{const o={id:'order',accountId:'a',storeId:'s',status:'Delivered',createdAt:Date.parse('2025-01-01T12:00:00Z'),customer:'PRIVATE NAME',address:'PRIVATE ADDRESS',note:'PRIVATE NOTE',items:[{name:'Tavuk',quantity:2,unitPrice:99.5,modifiers:[],extras:[]}]};const groups=onlineSales([o,o,{...o,id:'pending',status:'Picking'},{...o,id:'test',test:true}]);const rows=aggregate(groups);assert.equal(rows.length,1);assert.equal(rows[0][4],2);assert.equal(rows[0][5],199);assert.equal(rows[0][1],'');assert.equal(rows[0][6],'');assert.equal(rows[0][8],'');assert.doesNotMatch(JSON.stringify(groups),/PRIVATE/);const unknown=aggregate(onlineSales([{...o,items:[{name:'Tavuk',quantity:null,unitPrice:null}]}]));assert.equal(unknown[0][4],null);assert.equal(unknown[0][5],'');});
test('job archives source facts once, retains history after source pruning, corrects reopened tickets and isolates errors',async()=>{
 const root=mkdtempSync(path.join(tmpdir(),'ai-bridge-')),onlineDir=path.join(root,'online');mkdirSync(onlineDir);const cafe=source(path.join(root,'natura.sqlite')),online=new DatabaseSync(path.join(onlineDir,'sites.sqlite'));online.exec("CREATE TABLE portal_records(key TEXT PRIMARY KEY,value TEXT);INSERT INTO portal_records VALUES('orders','[]')");
 const env={...process.env,DATA_DIR:root,ONLINE_DATA_DIR:onlineDir,AI_BRIDGE_ENABLED:'1',AI_BRIDGE_SPREADSHEET_ID:'test_spreadsheet_id_12345',AI_BRIDGE_GOOGLE_CREDENTIALS_FILE:'test-only',MENU_URL:'https://menu.example'};
 const before=JSON.stringify(cafe.prepare('SELECT * FROM pos_lines').all());let captured:any;const publisher=async(_api:any,_id:any,tables:any)=>{captured=tables;};
 try{
  assert.equal((await runJob(env,async()=>async()=>({}),publisher)).ok,true);assert.equal(captured.PRODUCT_SALES.length,2);assert.equal(bridgeStatus(env).running,false);
  await runJob(env,async()=>async()=>({}),publisher);assert.equal(captured.PRODUCT_SALES.reduce((n:number,r:any)=>n+Number(r[4]),0),2);assert.equal(JSON.stringify(cafe.prepare('SELECT * FROM pos_lines').all()),before);
  cafe.exec("UPDATE pos_tickets SET status='open' WHERE id='old'");await runJob(env,async()=>async()=>({}),publisher);assert.equal(captured.PRODUCT_SALES.length,0);
  cafe.exec("UPDATE pos_tickets SET status='closed' WHERE id='old'");await runJob(env,async()=>async()=>({}),publisher);cafe.exec("DELETE FROM pos_tickets WHERE id='old';DELETE FROM pos_lines WHERE ticket_id='old'");await runJob(env,async()=>async()=>({}),publisher);assert.equal(captured.PRODUCT_SALES.length,2);
  const success=bridgeStatus(env).last_success_at;assert.equal((await runJob(env,async()=>{throw Error('SECRET CONTENT');},publisher)).ok,false);assert.equal(bridgeStatus(env).last_success_at,success);assert.doesNotMatch(JSON.stringify(bridgeStatus(env)),/SECRET/);
  const d=new DatabaseSync(path.join(root,'ai-bridge.sqlite'));d.prepare('INSERT INTO bridge_lease VALUES(1,?,?)').run('other',Date.now()+60000);assert.deepEqual(await runJob(env,async()=>async()=>({}),publisher),{busy:true});d.close();
 }finally{cafe.close();online.close();rmSync(root,{recursive:true,force:true});}
});
test('disabled bridge never creates a database or makes network requests',async()=>{const root=mkdtempSync(path.join(tmpdir(),'bridge-disabled-'));try{await assert.rejects(()=>runJob({...process.env,AI_BRIDGE_ENABLED:"0",DATA_DIR:root}),/CONFIG/);assert.equal(bridgeStatus({...process.env,AI_BRIDGE_ENABLED:"0",DATA_DIR:root}).enabled,false);assert.throws(()=>readFileSync(path.join(root,'ai-bridge.sqlite')));}finally{rmSync(root,{recursive:true,force:true});}});
test('native worker isolates unavailable credentials and releases its durable lease without touching POS',async()=>{const root=mkdtempSync(path.join(tmpdir(),'bridge-worker-')),onlineDir=path.join(root,'online');mkdirSync(onlineDir);const cafe=source(path.join(root,'natura.sqlite')),online=new DatabaseSync(path.join(onlineDir,'sites.sqlite'));online.exec("CREATE TABLE portal_records(key TEXT PRIMARY KEY,value TEXT)");cafe.close();online.close();const env={...process.env,DATA_DIR:root,ONLINE_DATA_DIR:onlineDir,AI_BRIDGE_ENABLED:'1',AI_BRIDGE_SPREADSHEET_ID:'test_spreadsheet_id_12345',AI_BRIDGE_GOOGLE_CREDENTIALS_BASE64:'',AI_BRIDGE_GOOGLE_CREDENTIALS_FILE:path.join(root,'does-not-exist.json')};try{const result:any=await new Promise((resolve,reject)=>{const w=new Worker(new URL('../online/ai-bridge/worker.mjs',import.meta.url),{env,execArgv:[]});w.once('message',resolve);w.once('error',reject);});assert.equal(result.ok,false);assert.match(result.error,/anahtarı/);assert.equal(bridgeStatus(env).running,false);}finally{rmSync(root,{recursive:true,force:true});}});
test('Google publish stages data before atomic visible replacement; failed staging cannot clear visible data',async()=>{
 const names=[...Object.keys(HEADERS),'_AI_STAGE_MENU','_AI_STAGE_DATA_STATUS'];let final:any,uploads=0;
 const api=async(method:string,url:string,body?:any)=>{if(method==='GET'&&url.includes('fields='))return {sheets:names.map((title,i)=>({properties:{title,sheetId:i,gridProperties:{rowCount:1000,columnCount:16}}}))};if(url.includes('values:batchGet'))return {valueRanges:Object.values(HEADERS).map(h=>({values:[h]}))};if(body.requests.some((r:any)=>r.copyPaste))final=body;else uploads++;return {};};
 await publish(api,'id',{MENU:[['p']],DATA_STATUS:[['MENU','now']]});assert.equal(uploads,2);assert.equal(final.requests.filter((r:any)=>r.copyPaste).length,2);assert.ok(final.requests.some((r:any)=>r.copyPaste?.destination.sheetId===4));final=null;
 await assert.rejects(()=>publish(async(m:string,u:string,b:any)=>{if(m==='POST')throw Error('FAILED');return api(m,u,b);},'id',{MENU:[['p']]}),/FAILED/);assert.equal(final,null);
});
