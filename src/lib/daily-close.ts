import {localKey} from './closing-key.ts';
import {createCipheriv,createDecipheriv,randomBytes} from 'node:crypto';
import type {DatabaseSync} from 'node:sqlite';

export type Pair={cash:number;card:number};
export type Mode='add'|'adjust'|'close';
export type Extras={action?:Mode;open?:boolean;note?:string;online?:number;meal?:number;opening?:number};
export type Entry=Pair & Extras & {day:string;revision:number;stamp:string;sourceCash:number|null;sourceCard:number|null};
export type ClosingView={day:string;pos:Pair|null;ledger:Pair;entries:Entry[];recent:Entry[]};
export function access(op:{id:string;role:string;username:string}|null,owner?:string,reader?:string){
  if(op?.role==='admin' && op.id==='admin' && owner && owner===op.username)return 'owner';
  if(op?.role==='ai_manager' && reader && reader===op.id)return 'reader';
  return null;
}
export function todayTR(){
  return new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Istanbul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
}
export function validDay(day:string){
  return /^20\d\d-\d\d-\d\d$/.test(day) && day<=todayTR() &&
    Number.isFinite(Date.parse(day)) && new Date(day).toISOString().slice(0,10)===day;
}
export {cents} from './closing-money.ts';
export function configuredKey(){
  const hex=process.env.NATURA_CLOSING_KEY;
  return hex && /^[a-f0-9]{64}$/i.test(hex)?Buffer.from(hex,'hex'):null;
}
export function requireKey(){
  const key=process.env.NATURA_CLOSING_KEY?configuredKey():localKey(process.env.DATA_DIR||'data');
  if(!key)throw Error('Kapanış anahtarı eksik.');
  return key;
}
function unseal(row:{day:string;revision:number;sealed:string}):Entry{
  const data=Buffer.from(row.sealed,'base64');
  const decipher=createDecipheriv('aes-256-gcm',requireKey(),data.subarray(0,12));
  decipher.setAAD(Buffer.from('closing-v1:'+row.day+':'+row.revision));
  decipher.setAuthTag(data.subarray(12,28));
  return JSON.parse(Buffer.concat([decipher.update(data.subarray(28)),decipher.final()]).toString('utf8'));
}
function seal(entry:Entry){
  const iv=randomBytes(12);
  const cipher=createCipheriv('aes-256-gcm',requireKey(),iv);
  cipher.setAAD(Buffer.from('closing-v1:'+entry.day+':'+entry.revision));
  const data=Buffer.concat([cipher.update(JSON.stringify(entry),'utf8'),cipher.final()]);
  return Buffer.concat([iv,cipher.getAuthTag(),data]).toString('base64');
}
export function readClosing(d:DatabaseSync,day:string):ClosingView {
  const start=Date.parse(day+'T00:00:00+03:00');
  const from=new Date(start).toISOString(),to=new Date(start+86400000).toISOString();
  const rows=d.prepare(`WITH flow(method,value,ledger) AS (
    SELECT method,amount,0 FROM pos_payments WHERE created_at>=? AND created_at<?
    UNION ALL SELECT method,-amount,0 FROM pos_payment_adjustments WHERE created_at>=? AND created_at<?
    UNION ALL SELECT method,-amount,1 FROM pos_ledger WHERE amount<0 AND created_at>=? AND created_at<?
    UNION ALL SELECT method,-amount,1 FROM pos_collection_adjustments WHERE created_at>=? AND created_at<?
  ) SELECT method,SUM(value) total,SUM(value*ledger) collected FROM flow
    WHERE method IN ('cash','card') GROUP BY method`).all(from,to,from,to,from,to,from,to);
  const pos={cash:0,card:0},ledger={cash:0,card:0};
  for(const r of rows){
    const k=r.method==='cash'?'cash':'card';
    pos[k]=Number(r.total);ledger[k]=Number(r.collected);
  }
  const exists=d.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='owner_closings'").get();
  const entries=exists?d.prepare('SELECT * FROM owner_closings WHERE day=? ORDER BY revision DESC').all(day):[];
  const recent=exists?d.prepare(`SELECT c.* FROM owner_closings c WHERE revision=(
    SELECT MAX(revision) FROM owner_closings WHERE day=c.day) ORDER BY day DESC LIMIT 7`).all():[];
  return {day,pos:rows.length?pos:null,ledger,entries:(entries as unknown as Parameters<typeof unseal>[0][]).map(unseal),recent:(recent as unknown as Parameters<typeof unseal>[0][]).map(unseal)};
}
// Caller holds BEGIN IMMEDIATE. Revisions are append-only and never touch POS.
export function appendClosing(d:DatabaseSync,day:string,pair:Pair & Extras,revision:number){
  const view=readClosing(d,day);
  if((view.entries[0]?.revision??0)!==revision)return false;
  d.exec(`CREATE TABLE IF NOT EXISTS owner_closings(
    day TEXT NOT NULL, revision INTEGER NOT NULL, sealed TEXT NOT NULL, PRIMARY KEY(day,revision))`);
  const previous=view.entries[0];
  const action=pair.action;
  if(previous?.open&&!action)return false;
  if(action){
    const closed=previous&&!previous.open;
    if((closed&&action!=='adjust')||(!previous&&action==='adjust'))return false;
    const keys=['cash','card','online','meal'] as const;
    if(action==='add'&&!keys.some(k=>pair[k]))return false;
    if(action==='close'&&keys.some(k=>(pair[k]??0)!==(previous?.[k]??0)))return false;
    pair={...pair};
    for(const k of keys){
      const n=(pair[k]??0)+(action==='add'?(previous?.[k]??0):0);
      if(!Number.isSafeInteger(n)||n<0||n>9999999999)return false;
      pair[k]=n;
    }
  }
  const sealed=seal({action,open:action==='add'||(action==='adjust'&&!!previous?.open),note:pair.note,online:pair.online??previous?.online,meal:pair.meal??previous?.meal,opening:previous?.opening??pair.opening,day,revision:revision+1,stamp:new Date().toISOString(),cash:pair.cash,card:pair.card,
    sourceCash:view.pos?.cash??null,sourceCard:view.pos?.card??null});
  d.prepare('INSERT INTO owner_closings(day,revision,sealed) VALUES(?,?,?)').run(day,revision+1,sealed);
  return true;
}

export function latestClosings(d:DatabaseSync):Entry[]{
  if(!d.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='owner_closings'").get())return [];
  return (d.prepare('SELECT c.* FROM owner_closings c JOIN (SELECT day,MAX(revision) revision FROM owner_closings GROUP BY day) USING(day,revision) ORDER BY day DESC').all() as unknown as Parameters<typeof unseal>[0][]).map(unseal);
}
