import type {DatabaseSync} from 'node:sqlite';
import {randomUUID} from 'node:crypto';
import {z} from 'zod';
import {executePos,ticket} from './pos-core.ts';
import {businessDay} from './pos-operations.ts';
import {recordOrderActivity} from './order-activity.ts';
import {OrganizationError} from './organizations.ts';
import {organizationTotals,type Organization} from './organization-model.ts';

const requestFields={request_id:z.string().uuid(),id:z.string().uuid(),version:z.number().int().positive(),ticketVersion:z.number().int().positive().nullable(),day_id:z.string().uuid()};
export const organizationFinanceSchema=z.object({action:z.literal('open_ticket'),...requestFields});
// Preserve field order for payload comparison with historical requests.
const legacyReceipt=z.object({action:z.literal('deposit'),...requestFields,amount:z.number().int().positive().max(100_000_000),method:z.enum(['cash','card'])});
export type OrganizationFinanceCommand=z.infer<typeof organizationFinanceSchema>;
export function organizationFinance(d:DatabaseSync,id:string){
 if(!d.prepare('SELECT 1 FROM organizations WHERE id=?').get(id))throw new OrganizationError('Organizasyon bulunamadı.',404);
 const row=d.prepare('SELECT id FROM pos_tickets WHERE organization_id=?').get(id),t=row?ticket(d,String(row.id)):null;
 return {ticket:t,day_id:businessDay(d).day_id,depositPaid:t?Number(d.prepare(`WITH RECURSIVE chain(id) AS (SELECT payment_id FROM organization_deposits WHERE organization_id=? UNION SELECT a.replacement_id FROM pos_payment_adjustments a JOIN chain c ON c.id=a.payment_id WHERE a.replacement_id IS NOT NULL) SELECT COALESCE(SUM(p.amount-COALESCE((SELECT SUM(a.amount) FROM pos_payment_adjustments a WHERE a.payment_id=p.id),0)),0) AS amount FROM chain c JOIN pos_payments p ON p.id=c.id`).get(id)!.amount):0};
}
export function organizationFinanceCommand(d:DatabaseSync,input:unknown,actorId:string,actorName:string){
 if(input && typeof input==='object' && 'action' in input && input.action==='deposit'){
  const c=legacyReceipt.parse(input);
  const previous=d.prepare('SELECT payload FROM organization_financial_requests WHERE id=?').get(c.request_id);
  if(!previous)throw new OrganizationError('Kapora işlemi kaldırıldı. Ödemeleri adisyon ekranından yönetin.',410);
  if(previous.payload!==JSON.stringify({c,actorId}))throw new OrganizationError('İşlem anahtarı başka bir işlemde kullanılmış.',409);
  return organizationFinance(d,c.id);
 }
 const c=organizationFinanceSchema.parse(input),payload=JSON.stringify({c,actorId});d.exec('BEGIN IMMEDIATE');
 try{
  const previous=d.prepare('SELECT payload FROM organization_financial_requests WHERE id=?').get(c.request_id);
  if(previous){if(previous.payload!==payload)throw new OrganizationError('İşlem anahtarı başka bir işlemde kullanılmış.',409);d.exec('COMMIT');return organizationFinance(d,c.id);}
  const row=d.prepare('SELECT data FROM organizations WHERE id=?').get(c.id);if(!row)throw new OrganizationError('Organizasyon bulunamadı.',404);
  const v=JSON.parse(String(row.data)) as Organization;
  if(v.version!==c.version)throw new OrganizationError('Organizasyon değişti. Kaydı yenileyin.',409);
  if(v.status!=='confirmed'&&v.status!=='completed')throw new OrganizationError('Önce yönetici organizasyonu kesinleştirmeli.');
  if(c.day_id!==businessDay(d).day_id)throw new OrganizationError('Gün değişti. Güncel ödeme durumunu yenileyin.',409);
  let t=organizationFinance(d,c.id).ticket;
  if(t){d.prepare('INSERT INTO organization_financial_requests VALUES(?,?,?,?,?)').run(c.request_id,payload,t.id,actorId,new Date().toISOString());d.exec('COMMIT');return organizationFinance(d,c.id);}
  {
   if(c.ticketVersion!==null)throw new OrganizationError('Adisyon durumu değişti. Yenileyin.',409);
   if(v.status!=='confirmed')throw new OrganizationError('Tamamlanmış organizasyona yeni adisyon açılamaz.');
   const totals=organizationTotals(v);if(totals.total<=0)throw new OrganizationError('Adisyon açmak için teklif tutarı sıfırdan büyük olmalı.');
   t=executePos(d,randomUUID(),{action:'open_quick',service_type:'counter',account_name:`Organizasyon · ${v.customer}`.slice(0,120),ticket_note:`${v.kind} · ${v.date} ${v.start}${v.children+v.adults>0?` · ${v.children+v.adults} kişi`:""}`.slice(0,500)},actorName);
   d.prepare('UPDATE pos_tickets SET organization_id=?,discount=?,version=version+1 WHERE id=?').run(v.id,totals.discount,t.id);
   const quoteLines=[...(v.fee?[{id:'fee',name:'Organizasyon / Servis Bedeli',quantity:1,price:v.fee,productId:undefined,variant:undefined}]:[]),...v.lines],now=new Date().toISOString();
   for(const l of quoteLines){const lineId=randomUUID();d.prepare('INSERT INTO pos_lines(id,ticket_id,item_id,name,variant,unit_price,quantity,note,source,actor,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)').run(lineId,t.id,l.productId||`org:${v.id}:${l.id}`,l.name,l.variant||'',l.price,l.quantity,'Organizasyon teklifi','cashier',actorName,now);d.prepare('INSERT INTO organization_quote_lines VALUES(?,?)').run(lineId,v.id);}
   recordOrderActivity(d,t.id);t=ticket(d,t.id);
  }
  d.prepare('INSERT INTO organization_financial_requests VALUES(?,?,?,?,?)').run(c.request_id,payload,t.id,actorId,new Date().toISOString());
  d.exec('COMMIT');return organizationFinance(d,c.id);
 }catch(e){d.exec('ROLLBACK');throw e;}
}
