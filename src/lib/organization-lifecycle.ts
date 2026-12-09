import type {DatabaseSync} from 'node:sqlite';
import {randomUUID} from 'node:crypto';
export function isOrganizationDeposit(d:DatabaseSync,paymentId:string){return !!d.prepare(`WITH RECURSIVE chain(id) AS (SELECT payment_id FROM organization_deposits UNION SELECT a.replacement_id FROM pos_payment_adjustments a JOIN chain c ON c.id=a.payment_id WHERE a.replacement_id IS NOT NULL) SELECT 1 FROM chain WHERE id=?`).get(paymentId);}
export function syncOrganizationTicket(d:DatabaseSync,t:{organization_id?:string|null;status:string},actor:string){
 if(!t.organization_id)return;
 const row=d.prepare('SELECT data FROM organizations WHERE id=?').get(t.organization_id);if(!row)return;
 const data=JSON.parse(String(row.data)),status=t.status==='closed'?'completed':'confirmed';if(data.status===status)return;
 const now=new Date().toISOString(),next={...data,status,version:data.version+1};
 d.prepare('UPDATE organizations SET version=?,status=?,data=?,updated_at=? WHERE id=?').run(next.version,status,JSON.stringify(next),now,t.organization_id);
 d.prepare('INSERT INTO organization_history VALUES(?,?,?,?,?,?)').run(randomUUID(),t.organization_id,next.version,actor,JSON.stringify(next),now);
}
