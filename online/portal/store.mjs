export async function seal(value,secret){const key=await crypto.subtle.importKey('raw',Uint8Array.from(atob(secret),c=>c.charCodeAt(0)),{name:'AES-GCM'},false,['encrypt']);const iv=crypto.getRandomValues(new Uint8Array(12));const bytes=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,new TextEncoder().encode(JSON.stringify(value)));return {iv:btoa(String.fromCharCode(...iv)),body:btoa(String.fromCharCode(...new Uint8Array(bytes)))};}
export async function unseal(value,secret){const key=await crypto.subtle.importKey('raw',Uint8Array.from(atob(secret),c=>c.charCodeAt(0)),{name:'AES-GCM'},false,['decrypt']);return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:Uint8Array.from(atob(value.iv),c=>c.charCodeAt(0))},key,Uint8Array.from(atob(value.body),c=>c.charCodeAt(0)))));}
// A bounded, immutable read cache for the large order snapshot. Other records
// retain the existing mutable-copy contract. Cross-connection commits invalidate it.
const snapshots=new WeakMap();
function cacheFor(db){let cache=snapshots.get(db);const epoch=db.cacheVersion();if(!cache||cache.epoch!==epoch){cache={epoch,entries:new Map(),generation:0};snapshots.set(db,cache);}return cache;}
function freeze(value){if(value&&typeof value==='object'&&!Object.isFrozen(value)){Object.freeze(value);for(const child of Object.values(value))freeze(child);}return value;}
export function storage(env){return {
 async snapshot(key,fallback){
  if(key!=='orders'||typeof env.DB.cacheVersion!=='function')return this.get(key,fallback);
  const cache=cacheFor(env.DB),entry=cache.entries.get(key);if(entry&&entry.until>Date.now())return entry.value;
  const generation=cache.generation,value=await this.get(key,fallback);
  if(cacheFor(env.DB)!==cache||cache.generation!==generation)return this.get(key,fallback);
  // Keep at most one snapshot and do not retain unusually large histories.
  if(JSON.stringify(value).length<=8*1024*1024)cache.entries.set(key,{value:freeze(value),until:Date.now()+60000});
  return value;
 },
 async get(key,fallback){const row=await env.DB.prepare('SELECT value FROM portal_records WHERE key=?').bind(key).first();if(!row)return fallback;const value=JSON.parse(row.value);if(!value?.__portalChunks)return value;const chunks=[];for(let i=0;i<value.__portalChunks;i++){const part=await env.DB.prepare('SELECT value FROM portal_records WHERE key=?').bind(key+'::chunk::'+String(i).padStart(6,'0')).first();if(!part)throw Error('Eksik veri parçası.');chunks.push(part.value);}return JSON.parse(chunks.join(''));},
 async set(key,value){
  const invalidate=()=>{const cache=snapshots.get(env.DB);if(cache){cache.generation++;cache.entries.delete(key);}};
  invalidate();
  try{
   const raw=JSON.stringify(value),sql='INSERT INTO portal_records(key,value,updated_at) VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at',time=Date.now(),statement=(k,v)=>env.DB.prepare(sql).bind(k,v,time);
   if(raw.length<=64000){await env.DB.batch([statement(key,raw),env.DB.prepare('DELETE FROM portal_records WHERE key LIKE ?').bind(key+'::chunk::%')]);return;}
   const chunks=[];for(let i=0;i<raw.length;i+=64000)chunks.push(raw.slice(i,i+64000));
   await env.DB.batch([...chunks.map((part,i)=>statement(key+'::chunk::'+String(i).padStart(6,'0'),part)),statement(key,JSON.stringify({__portalChunks:chunks.length})),env.DB.prepare('DELETE FROM portal_records WHERE key LIKE ? AND key>=?').bind(key+'::chunk::%',key+'::chunk::'+String(chunks.length).padStart(6,'0'))]);
  }finally{invalidate();}
 },
 async lock(key='portal-v2'){const token=crypto.randomUUID(),now=Date.now();const row=await env.DB.prepare('INSERT INTO portal_leases(key,token,expires_at) VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET token=excluded.token,expires_at=excluded.expires_at WHERE portal_leases.expires_at<? RETURNING token').bind(key,token,now+120000,now).first();return row?.token===token?token:null;},
 async unlock(token,key='portal-v2'){await env.DB.prepare('DELETE FROM portal_leases WHERE key=? AND token=?').bind(key,token).run();}
};}
