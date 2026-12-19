import type {DatabaseSync} from 'node:sqlite';
import {randomUUID} from 'node:crypto';
import {mkdirSync} from 'node:fs';
import path from 'node:path';
import {organizationSchema,pricingSchema,type Organization,type OrganizationRecord,type OrganizationPricing} from './organization-model.ts';
export class OrganizationError extends Error{status:number;constructor(message:string,status=400){super(message);this.status=status;}}
export function initOrganizations(d:DatabaseSync){
 const upgrading=!d.prepare("SELECT 1 FROM sqlite_master WHERE name='organization_financial_requests'").get();
 const file=String(d.prepare('PRAGMA database_list').all().find(r=>r.name==='main')?.file||'');
 if(upgrading&&file&&d.prepare("SELECT 1 FROM sqlite_master WHERE name='pos_tickets'").get()){
  const dir=path.join(path.dirname(file),'backups');mkdirSync(dir,{recursive:true});
  d.prepare('VACUUM INTO ?').run(path.join(dir,'natura-before-organizations-'+new Date().toISOString().replace(/[:.]/g,'-')+'-'+randomUUID().slice(0,8)+'.sqlite'));
 }
 d.exec(`
 CREATE TABLE IF NOT EXISTS organizations(id TEXT PRIMARY KEY,version INTEGER NOT NULL,date TEXT NOT NULL,status TEXT NOT NULL,start TEXT NOT NULL,end TEXT NOT NULL,data TEXT NOT NULL,created_at TEXT NOT NULL,updated_at TEXT NOT NULL);
 CREATE INDEX IF NOT EXISTS organizations_date ON organizations(date,start);
 CREATE TABLE IF NOT EXISTS organization_history(id TEXT PRIMARY KEY,organization_id TEXT NOT NULL,version INTEGER NOT NULL,actor TEXT NOT NULL,data TEXT NOT NULL,created_at TEXT NOT NULL,UNIQUE(organization_id,version));
 CREATE TABLE IF NOT EXISTS organization_pricing(id INTEGER PRIMARY KEY CHECK(id=1),version INTEGER NOT NULL,data TEXT NOT NULL);
 INSERT OR IGNORE INTO organization_pricing VALUES(1,0,'[]');
 CREATE TABLE IF NOT EXISTS organization_quote_lines(line_id TEXT PRIMARY KEY REFERENCES pos_lines(id),organization_id TEXT NOT NULL REFERENCES organizations(id));
 CREATE TABLE IF NOT EXISTS organization_deposits(payment_id TEXT PRIMARY KEY REFERENCES pos_payments(id),organization_id TEXT NOT NULL REFERENCES organizations(id),request_id TEXT NOT NULL UNIQUE,actor TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS organization_financial_requests(id TEXT PRIMARY KEY,payload TEXT NOT NULL,ticket_id TEXT NOT NULL REFERENCES pos_tickets(id),actor TEXT NOT NULL,created_at TEXT NOT NULL);
 `);
 if(d.prepare("SELECT 1 FROM sqlite_master WHERE name='pos_tickets'").get()){
  if(!d.prepare('PRAGMA table_info(pos_tickets)').all().some(c=>c.name==='organization_id'))d.exec('ALTER TABLE pos_tickets ADD COLUMN organization_id TEXT REFERENCES organizations(id)');
  d.exec('CREATE UNIQUE INDEX IF NOT EXISTS pos_organization_ticket ON pos_tickets(organization_id) WHERE organization_id IS NOT NULL');
 }
}
export function organizationPricing(d:DatabaseSync):OrganizationPricing{const r=d.prepare('SELECT version,data FROM organization_pricing WHERE id=1').get()!;return {version:Number(r.version),rules:JSON.parse(String(r.data))};}
export function upcomingOrganizations(d:DatabaseSync,date:string){
 return d.prepare("SELECT data FROM organizations WHERE date>=? AND status IN ('offered','confirmed') ORDER BY date,start LIMIT 3").all(date).map(row=>{
  const {id,customer,kind,date,start,end,children,adults}=JSON.parse(String(row.data)) as OrganizationRecord;
  return {id,customer,kind,date,start,end,children,adults};
 });
}
export function saveOrganizationPricing(d:DatabaseSync,input:unknown,actor:string){const v=pricingSchema.parse(input);d.exec('BEGIN IMMEDIATE');try{if(!d.prepare('UPDATE organization_pricing SET version=version+1,data=? WHERE id=1 AND version=?').run(JSON.stringify(v.rules),v.version).changes)throw new OrganizationError('Fiyat şablonları değişti. Yenileyin.',409);d.prepare('INSERT INTO organization_history VALUES(?,?,?,?,?,?)').run(randomUUID(),'pricing',v.version+1,actor,JSON.stringify(v),new Date().toISOString());d.exec('COMMIT');return organizationPricing(d);}catch(e){d.exec('ROLLBACK');throw e;}}
export function listOrganizations(d:DatabaseSync,from:string,to:string){return d.prepare('SELECT data,created_at,updated_at FROM organizations WHERE date>=? AND date<=? ORDER BY date,start LIMIT 1001').all(from,to).map(r=>({...JSON.parse(String(r.data)),createdAt:String(r.created_at),updatedAt:String(r.updated_at)})) as OrganizationRecord[];}
export function organizationConflicts(d:DatabaseSync,v:Organization){return d.prepare("SELECT id FROM organizations WHERE id<>? AND date=? AND status IN ('offered','confirmed') AND start<? AND end>?").all(v.id,v.date,v.end,v.start).map(r=>String(r.id));}
export function simpleOrganizationInput(d:DatabaseSync,input:unknown,isAdmin:boolean):Organization{
 const value=organizationSchema.parse(input),row=d.prepare('SELECT data FROM organizations WHERE id=?').get(value.id),old=row?JSON.parse(String(row.data)) as Organization:null;
 return {...value,status:isAdmin&&(!old||['draft','offered'].includes(old.status))?'confirmed':old?.status??'offered',discount:old?.discount??0,discountKind:old?.discountKind??'amount',extras:old?.extras??'',title:old?.title??'',customerProvides:old?.customerProvides??''};
}
export function saveOrganization(d:DatabaseSync,input:unknown,actor:string,isAdmin:boolean){const v=organizationSchema.parse(input);d.exec('BEGIN IMMEDIATE');try{
 const old=d.prepare('SELECT data,version FROM organizations WHERE id=?').get(v.id);
 if(old&&Number(old.version)!==v.version||!old&&v.version!==0)throw new OrganizationError('Organizasyon değişti. Güncel kaydı açıp tekrar deneyin.',409);
 if(old&&d.prepare("SELECT 1 FROM sqlite_master WHERE name='pos_tickets'").get()&&d.prepare('SELECT 1 FROM pos_tickets WHERE organization_id=?').get(v.id))throw new OrganizationError('Adisyon açılmış organizasyonun teklifi korunuyor. Ek tüketimleri adisyondan yönetin.',409);
 if(old&&!isAdmin&&JSON.parse(String(old.data)).status!=='draft')throw new OrganizationError('Teklif verilmiş veya kesinleşmiş kayıtları yalnız yönetici değiştirebilir.',403);
 if(!isAdmin&&(v.discount>0||!['draft','offered'].includes(v.status)))throw new OrganizationError('İndirim ve rezervasyon onayı için yönetici yetkisi gerekiyor.',403);
 const now=new Date().toISOString(),saved={...v,version:v.version+1};
 if(old)d.prepare('UPDATE organizations SET version=?,date=?,status=?,start=?,end=?,data=?,updated_at=? WHERE id=?').run(saved.version,v.date,v.status,v.start,v.end,JSON.stringify(saved),now,v.id);
 else d.prepare('INSERT INTO organizations VALUES(?,?,?,?,?,?,?,?,?)').run(v.id,saved.version,v.date,v.status,v.start,v.end,JSON.stringify(saved),now,now);
 d.prepare('INSERT INTO organization_history VALUES(?,?,?,?,?,?)').run(randomUUID(),v.id,saved.version,actor,JSON.stringify(saved),now);
 d.exec('COMMIT');return {organization:saved,conflicts:organizationConflicts(d,saved)};
 }catch(e){d.exec('ROLLBACK');throw e;}}
