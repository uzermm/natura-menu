import type {DatabaseSync} from 'node:sqlite';

export type Pair={cash:number;card:number};
export type Entry=Pair & {day:string;revision:number;stamp:string;sourceCash:number|null;sourceCard:number|null};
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
export function cents(input:string){
  const match=/^(\d{1,8}|\d{1,3}(?:\.\d{3}){1,2})(?:,(\d{1,2}))?$/.exec(input.trim());
  if(!match)return null;
  return Number(match[1].replaceAll('.',''))*100+Number((match[2]??'').padEnd(2,'0'));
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
  return {day,pos:rows.length?pos:null,ledger,entries:entries as unknown as Entry[],recent:recent as unknown as Entry[]};
}
// Caller holds BEGIN IMMEDIATE. Revisions are append-only and never touch POS.
export function appendClosing(d:DatabaseSync,day:string,pair:Pair,revision:number){
  const view=readClosing(d,day);
  if((view.entries[0]?.revision??0)!==revision)return false;
  d.exec(`CREATE TABLE IF NOT EXISTS owner_closings(
    day TEXT NOT NULL, revision INTEGER NOT NULL, stamp TEXT NOT NULL,
    cash INTEGER NOT NULL CHECK(cash>=0), card INTEGER NOT NULL CHECK(card>=0),
    sourceCash INTEGER, sourceCard INTEGER, PRIMARY KEY(day,revision))`);
  d.prepare('INSERT INTO owner_closings(day,revision,stamp,cash,card,sourceCash,sourceCard) VALUES(?,?,?,?,?,?,?)')
    .run(day,revision+1,new Date().toISOString(),pair.cash,pair.card,view.pos?.cash??null,view.pos?.card??null);
  return true;
}
