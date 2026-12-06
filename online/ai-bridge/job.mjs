import {DatabaseSync} from 'node:sqlite';
import {mkdirSync,existsSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {catalog,cafeSales,onlineSales,aggregate} from './export.mjs';
import {googleClient,publish,reportFailure} from './google.mjs';

export const messages={CREDENTIALS:'Google hizmet hesabı anahtarı okunamadı veya geçersiz.',GOOGLE_FORBIDDEN:'Google dosyasını hizmet hesabıyla Düzenleyici olarak paylaşın ve Sheets API’yi etkinleştirin.',GOOGLE_NOT_FOUND:'Google dosyası bulunamadı veya erişilemiyor.',GOOGLE_QUOTA:'Google istek sınırı; sonraki döngüde tekrar denenecek.',GOOGLE_CONNECTION:'Google bağlantısı tamamlanamadı; son başarılı tablo korunuyor.',SHEET_HEADERS:'Hedef sekmelerin başlıkları beklenen biçimde değil. Mevcut içerik değiştirilmedi.',SOURCE_FORMAT:'Kaynak kayıt biçimi doğrulanamadı.',SOURCE_MISSING:'Mevcut veritabanları henüz hazır değil.',EXPORT_TOO_LARGE:'Aktarım güvenli boyut sınırını aştı. Sayfalama/arşiv ayarı gerekli.',CONFIG:'AI Bridge bağlantı ayarları eksik veya geçersiz.'};
export const bridgePath=(env=process.env)=>resolve(env.DATA_DIR||'data','ai-bridge.sqlite');
export function settings(env=process.env){return {enabled:env.AI_BRIDGE_ENABLED==='1',configured:/^[\w-]{20,150}$/.test(env.AI_BRIDGE_SPREADSHEET_ID||'')&&!!(env.AI_BRIDGE_GOOGLE_CREDENTIALS_FILE||env.AI_BRIDGE_GOOGLE_CREDENTIALS_BASE64),spreadsheet_id:env.AI_BRIDGE_SPREADSHEET_ID||'',interval_seconds:300,commands_enabled:false};}
function readState(d){const row=d.prepare("SELECT value FROM bridge_meta WHERE key='state'").get();return row?JSON.parse(row.value):{};}
export function bridgeStatus(env=process.env){const base=settings(env),file=bridgePath(env);if(!existsSync(file))return {...base,running:false,last_success_at:null,error:null};let d;try{d=new DatabaseSync(file,{readOnly:true});d.exec('PRAGMA busy_timeout=1000');const state=readState(d),lease=d.prepare("SELECT expires_at FROM bridge_lease WHERE id=1").get();return {...base,...state,running:Number(lease?.expires_at)>Date.now()};}catch{return {...base,running:false,error:'Aktarım durumu henüz okunamadı.'};}finally{d?.close();}}
function openArchive(env){mkdirSync(resolve(env.DATA_DIR||'data'),{recursive:true});const d=new DatabaseSync(bridgePath(env));d.exec("PRAGMA journal_mode=WAL;PRAGMA busy_timeout=3000;CREATE TABLE IF NOT EXISTS bridge_lease(id INTEGER PRIMARY KEY CHECK(id=1),owner TEXT NOT NULL,expires_at INTEGER NOT NULL);CREATE TABLE IF NOT EXISTS bridge_meta(key TEXT PRIMARY KEY,value TEXT NOT NULL);CREATE TABLE IF NOT EXISTS bridge_sales(source_id TEXT PRIMARY KEY,payload TEXT NOT NULL);");return d;}
function portalOrders(d){const row=d.prepare("SELECT value FROM portal_records WHERE key='orders'").get();if(!row)return [];const head=JSON.parse(row.value);if(!head?.__portalChunks){if(!Array.isArray(head))throw Error('SOURCE_FORMAT');return head;}if(!Number.isSafeInteger(head.__portalChunks)||head.__portalChunks>10000)throw Error('SOURCE_FORMAT');let raw='';for(let i=0;i<head.__portalChunks;i++){const chunk=d.prepare('SELECT value FROM portal_records WHERE key=?').get('orders::chunk::'+String(i).padStart(6,'0'));if(!chunk)throw Error('SOURCE_FORMAT');raw+=chunk.value;}const rows=JSON.parse(raw);if(!Array.isArray(rows))throw Error('SOURCE_FORMAT');return rows;}
export async function runJob(env=process.env,makeClient=googleClient,publisher=publish){
 const config=settings(env);if(!config.enabled||!config.configured)throw Error('CONFIG');
 const archive=openArchive(env),owner=randomUUID(),now=Date.now();
 const acquired=archive.prepare('INSERT INTO bridge_lease VALUES(1,?,?) ON CONFLICT(id) DO UPDATE SET owner=excluded.owner,expires_at=excluded.expires_at WHERE bridge_lease.expires_at<? RETURNING owner').get(owner,now+600000,now);
 if(!acquired){archive.close();return {busy:true};}
 const save=patch=>archive.prepare("INSERT INTO bridge_meta VALUES('state',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").run(JSON.stringify({...readState(archive),...patch}));
 const heartbeat=()=>{if(!archive.prepare('UPDATE bridge_lease SET expires_at=? WHERE id=1 AND owner=?').run(Date.now()+600000,owner).changes)throw Error('LEASE_LOST');};
 save({last_attempt_at:new Date(now).toISOString(),error:null});
 let cafe,online,client;
 try{
  const cafeFile=resolve(env.DATA_DIR||'data','natura.sqlite'),onlineFile=resolve(env.ONLINE_DATA_DIR||join(env.DATA_DIR||'data','online'),'sites.sqlite');
  if(!existsSync(cafeFile)||!existsSync(onlineFile))throw Error('SOURCE_MISSING');
  cafe=new DatabaseSync(cafeFile,{readOnly:true});online=new DatabaseSync(onlineFile,{readOnly:true});
  cafe.exec('PRAGMA busy_timeout=2000;BEGIN');online.exec('PRAGMA busy_timeout=2000;BEGIN');
  const tables=catalog(cafe,env.MENU_URL||env.APP_URL||'https://natura.beyoglumutfagi.com');
  const groups=[...cafeSales(cafe),...onlineSales(portalOrders(online))];
  cafe.exec('COMMIT');online.exec('COMMIT');cafe.close();cafe=null;online.close();online=null;
  // Only de-identified product facts enter our durable archive. Upsert source
  // snapshots, not counters: retries, amended tickets and reopened tabs are safe.
  archive.exec('BEGIN IMMEDIATE');try{const upsert=archive.prepare('INSERT INTO bridge_sales VALUES(?,?) ON CONFLICT(source_id) DO UPDATE SET payload=excluded.payload'),remove=archive.prepare('DELETE FROM bridge_sales WHERE source_id=?');for(const group of groups){if(group.rows.length)upsert.run(group.id,JSON.stringify(group.rows));else remove.run(group.id);}archive.exec('COMMIT');}catch(e){archive.exec('ROLLBACK');throw e;}
  tables.PRODUCT_SALES=aggregate(archive.prepare('SELECT payload FROM bridge_sales ORDER BY source_id').all().map(r=>({rows:JSON.parse(r.payload)})));
  const dates=tables.PRODUCT_SALES.map(r=>r[0]).sort(),at=new Date().toISOString(),batch=randomUUID();
  const notes='TRY; Europe/Istanbul. Yalnız kapanmış kafe adisyonları ve teslim edilmiş online siparişler. Tarih: kafe kapanış / online sipariş oluşumu. Açık, birleşmiş ve test kayıtlar hariç. Brüt adet iade adedi değildir. DISCOUNT_PROPORTIONAL: indirim kuruşa kadar oransal dağıtılmıştır. Boş tutar/kimlik bilinmiyor, sıfır değildir. Online ek ürün bedelleri ve ürün bazlı net tutar her zaman mevcut değil. Kaynakta daha önce silinen kayıtlar geri getirilemez; ilk aktarım öncesi kapsamın tam olduğu garanti edilmez. Köprü arşivi ilk başarılı kaynak okumasından itibaren kayıtları korur.';
  const statusRows=Object.entries(tables).map(([name,rows])=>[name,at,name==='PRODUCT_SALES'?(dates[0]||''):'',name==='PRODUCT_SALES'?(dates.at(-1)||''):'',rows.length,rows.length?'READY':'NO_RECORDS','',name==='PRODUCT_SALES'?notes:'Mevcut SQLite görünümü; veri kaynağı NaturApp.',batch]);
  tables.DATA_STATUS=[...statusRows,['MANAGEMENT_COMMANDS','','','',0,'DISABLED','','Talimat okunmaz ve uygulanmaz.',batch],['COMMAND_RESULTS','','','',0,'DISABLED','','Onay ve uygulama sistemi bu sürümde yoktur.',batch]];
  heartbeat();client=await makeClient(env);await publisher(client,config.spreadsheet_id,tables,heartbeat);
  save({last_success_at:at,error:null,counts:Object.fromEntries(Object.entries(tables).map(([name,rows])=>[name,rows.length])),coverage_start:dates[0]||null,coverage_end:dates.at(-1)||null,batch_id:batch});
  return {ok:true,...bridgeStatus(env)};
 }catch(error){const message=messages[error.message]||'Aktarım tamamlanamadı. Kaynak veriler değişmedi; önceki başarılı Google verisi korunuyor.';save({error:message});if(client&&error.message!=='SHEET_HEADERS')try{await reportFailure(client,config.spreadsheet_id,message);}catch{}return {ok:false,error:message};}
 finally{cafe?.close();online?.close();archive.prepare('DELETE FROM bridge_lease WHERE id=1 AND owner=?').run(owner);archive.close();}
}
