import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {randomBytes,createHash} from 'node:crypto';
import type {DatabaseSync} from 'node:sqlite';

const file=(dir:string)=>join(dir,'.natura-closing.key');
export function localKey(dir:string){
  try{
    const bytes=readFileSync(file(dir));
    if(bytes.length!==32)throw Error('Geçersiz kapanış anahtarı');
    return bytes;
  }catch(e){
    if((e as NodeJS.ErrnoException).code==='ENOENT')return null;
    throw e;
  }
}
export function activate(d:DatabaseSync,dir:string){
  if(d.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name IN ('owner_closings','owner_debts')").get())
    throw Error('Mevcut kapanışların anahtarı geri yüklenmeli.');
  writeFileSync(file(dir),randomBytes(32),{flag:'wx',mode:0o600});
}
function fingerprint(id:string,user:string,hash:string){
  return createHash('sha256').update(JSON.stringify([id,user,hash])).digest('hex');
}
export function reader(d:DatabaseSync){
  if(!d.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='closing_grant'").get())return null;
  const r=d.prepare(`SELECT e.id,e.username,e.password_hash,g.binding FROM closing_grant g
    JOIN employees e ON e.id=g.employee WHERE e.role='ai_manager' AND e.is_active=1`).get();
  if(!r||r.binding!==fingerprint(String(r.id),String(r.username),String(r.password_hash)))return null;
  return {id:String(r.id),username:String(r.username)};
}
export function grant(d:DatabaseSync,username:string){
  const r=username?d.prepare("SELECT id,username,password_hash FROM employees WHERE username=? COLLATE NOCASE AND role='ai_manager' AND is_active=1").get(username):null;
  if(username&&!r)return false;
  d.exec('CREATE TABLE IF NOT EXISTS closing_grant(slot INTEGER PRIMARY KEY CHECK(slot=1),employee TEXT NOT NULL,binding TEXT NOT NULL)');
  if(!r)d.exec('DELETE FROM closing_grant');
  else d.prepare('INSERT OR REPLACE INTO closing_grant VALUES(1,?,?)').run(r.id,fingerprint(String(r.id),String(r.username),String(r.password_hash)));
  return true;
}
