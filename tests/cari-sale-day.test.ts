import {test} from 'node:test';
import {cafeStart,cafeEnd} from '../src/lib/cafe-day.ts';
// @ts-ignore JavaScript reporting module
import {cafeFacts} from '../online/ai-manager/data.mjs';
import {DatabaseSync} from 'node:sqlite';
import assert from 'node:assert/strict';
test('Cari sales follow product time and do not recur on collection',()=>{
const d=new DatabaseSync(':memory:');
d.exec(`CREATE TABLE pos_tickets(id,status,merged_into,linked_account_id,closed_at,service_type,discount);
CREATE TABLE pos_lines(id,ticket_id,item_id,name,variant,unit_price,quantity,created_at,voided_at);
CREATE TABLE pos_payments(id,ticket_id,method);
CREATE TABLE pos_payment_adjustments(payment_id,kind,amount);
CREATE TABLE pos_payment_items(id,payment_id,line_id);
CREATE TABLE pos_refund_items(allocation_id,amount);
INSERT INTO pos_tickets VALUES(1,'open',null,'a',null,'counter',0);
INSERT INTO pos_lines VALUES(1,1,1,'Çay','',2000,2,'2026-12-30T01:59:00.000Z',null),(2,1,1,'Çay','',2000,1,'2026-12-30T02:00:00.000Z',null),(3,1,1,'Çay','',2000,5,'2026-12-30T02:00:00.000Z','x');`);
const gross=(day:string)=>cafeFacts(d,cafeStart(day),cafeEnd(day)).tickets.reduce((s:number,r:{gross:number})=>s+r.gross,0);
for(const sql of ["SELECT 1","UPDATE pos_tickets SET status='closed',closed_at='2026-12-31T10:00:00.000Z'; INSERT INTO pos_payments VALUES(1,1,'cash')","UPDATE pos_tickets SET linked_account_id=null;UPDATE pos_payments SET method='account'"]){
 d.exec(sql);assert.deepEqual([29,30,31].map(i=>gross('2026-12-'+i)),[4000,2000,0]);
}
d.exec("UPDATE pos_payments SET method='cash'");assert.equal(gross('2026-12-31'),6000);
d.close();
});