import {JWT} from 'google-auth-library';
import {DatabaseSync} from 'node:sqlite';
import {existsSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {parentPort} from 'node:worker_threads';
import {readReport} from '../ai-manager/data.mjs';
import {readBook} from '../../src/lib/debts.ts';
import {latestClosings,posForDay,todayTR,requireKey} from '../../src/lib/daily-close.ts';
import {flow} from '../../src/lib/finance-flow.ts';
import {expectedClient,privateOnly,tables,requests,productTables,newTabs} from './model.mjs';

const id='16XrcLHNvdFwTIrAvMneqhyLXBxwUMM1kwrbIFqeXSBw';
const dir=process.env.DATA_DIR||'data';
const paused=()=>existsSync(join(dir,'.reports-paused'));
let stage='Hizmet hesabı doğrulanamadı';
async function run(){
 if(paused())return;
 const key=JSON.parse(readFileSync(process.env.NATURA_CALENDAR_KEY_FILE,'utf8'));
 if(key.type!=='service_account'||!expectedClient(key.client_id)||key.project_id!=='naturapp-518210'||!key.client_email.endsWith('@naturapp-518210.iam.gserviceaccount.com'))throw Error();
 const auth=new JWT({email:key.client_email,key:key.private_key,scopes:['https://www.googleapis.com/auth/spreadsheets','https://www.googleapis.com/auth/drive.metadata.readonly']});
 const check=async()=>{
  stage='Drive API veya tablo paylaşımı doğrulanamadı';
  const {data}=await auth.request({timeout:15000,url:'https://www.googleapis.com/drive/v3/files/'+id+'/permissions?fields=nextPageToken,permissions(type,role,emailAddress,deleted)'});
  stage='Paylaşım uygun değil. Yalnızca işletme sahibi ve takvim hizmet hesabı olmalı.';
  if(!privateOnly(data,key.client_email))throw Error();
 };
 await check();
 stage='Kaynak kayıtlar okunamadı';
 requireKey();
 const to=todayTR(),from=new Date(Date.parse(to)-29*86400000).toISOString().slice(0,10);
 function report(view,onLine){
  const r=readReport({estimate:true,from,to,view,source:'all',page:1,limit:50000,q:'',category:''},process.env,false,onLine);
  if(r.rows.length!==r.total)throw Error();
  return r;
 }
 const d=new DatabaseSync(join(dir,'natura.sqlite'),{readOnly:true});
 let data;
 try{
  d.exec('PRAGMA query_only=ON;PRAGMA busy_timeout=1500;BEGIN');
  const entries=latestClosings(d),book=readBook(d);
  for(const e of entries.slice(0,7)){
   if(e.day<'2026-12-22')continue;
   const {pos}=posForDay(d,e.day);
   e.sourceCash=pos?.cash??null;
   e.sourceCard=pos?.card??null;
  }
  const events=d.prepare("SELECT date,start,end,status,json_extract(data,'$.children') children,json_extract(data,'$.adults') adults FROM organizations WHERE date>=? AND status IN ('offered','confirmed') ORDER BY date,start").all(to);
  data={entries,book,events};
 }finally{d.close()}
 const lines=[];
 const main=tables({...data,from,to,flow,daily:report('daily'),hourly:report('hourly'),products:report('products',line=>lines.push(line)),menu:report('menu')});
 const body={requests:requests([...main,...productTables(lines)])};
 await check();
 if(paused())return;
 stage='Sheets API veya rapor sekmeleri doğrulanamadı';
 const meta=await auth.request({timeout:15000,url:'https://sheets.googleapis.com/v4/spreadsheets/'+id+'?fields=sheets(properties(sheetId,title))'});
 body.requests.unshift(...newTabs(meta.data.sheets));
 if(paused())return;
 await auth.request({method:'POST',timeout:40000,url:'https://sheets.googleapis.com/v4/spreadsheets/'+id+':batchUpdate',data:body,retry:false});
 parentPort.postMessage('Tamamlandı');
}
run().catch(err=>{
 const api=stage.startsWith('Drive API')?'Google Drive API':stage.startsWith('Sheets API')?'Google Sheets API':null;
 const error=err?.response?.data?.error;
 const status=err?.response?.status;
 if(api){
  if(error?.details?.some?.(v=>v.reason==='SERVICE_DISABLED')||error?.errors?.some?.(v=>v.reason==='accessNotConfigured'))
   stage=api+' devre dışı. naturapp-518210 projesinde etkinleştirin.';
  else if(status===401||error==='invalid_grant')stage='Google hizmet hesabı doğrulanamadı.';
  else if(status===404)stage=api+' tabloyu bulamadı. Hizmet hesabı paylaşımını kontrol edin.';
  else if(status===403)stage=api+' erişimi reddetti (403). API izinlerini ve dosya paylaşımını kontrol edin.';
  else if(status===429)stage=api+' istek sınırına ulaşıldı. Otomatik yeniden denenecek.';
  else if(Number.isInteger(status))stage=api+' yanıtı · '+status;
 }
 parentPort.postMessage(stage);
});
