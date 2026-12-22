import {JWT} from 'google-auth-library';
import {DatabaseSync} from 'node:sqlite';
import {existsSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {parentPort} from 'node:worker_threads';
import {readReport} from '../ai-manager/data.mjs';
import {readBook} from '../../src/lib/debts.ts';
import {latestClosings,todayTR,requireKey} from '../../src/lib/daily-close.ts';
import {flow} from '../../src/lib/finance-flow.ts';
import {expectedClient,privateOnly,tables,requests} from './model.mjs';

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
 function report(view){
  const r=readReport({from,to,view,source:'all',page:1,limit:50000,q:'',category:''});
  if(r.rows.length!==r.total)throw Error();
  return r;
 }
 const d=new DatabaseSync(join(dir,'natura.sqlite'),{readOnly:true});
 let data;
 try{
  d.exec('PRAGMA query_only=ON;PRAGMA busy_timeout=1500;BEGIN');
  const entries=latestClosings(d),book=readBook(d);
  const events=d.prepare("SELECT date,start,end,status,json_extract(data,'$.children') children,json_extract(data,'$.adults') adults FROM organizations WHERE date>=? AND status IN ('offered','confirmed') ORDER BY date,start").all(to);
  data={entries,book,events};
 }finally{d.close()}
 const body={requests:requests(tables({...data,from,to,flow,daily:report('daily'),hourly:report('hourly'),products:report('products'),menu:report('menu')}))};
 await check();
 if(paused())return;
 stage='Sheets API veya rapor sekmeleri doğrulanamadı';
 await auth.request({method:'POST',timeout:40000,url:'https://sheets.googleapis.com/v4/spreadsheets/'+id+':batchUpdate',data:body,retry:false});
 parentPort.postMessage('Tamamlandı');
}
run().catch(()=>parentPort.postMessage(stage));
