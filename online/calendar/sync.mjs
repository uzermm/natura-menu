import { DatabaseSync } from 'node:sqlite';
import { readFile, writeFile, rename } from 'node:fs/promises';
import { join } from 'node:path';
import { createHash } from 'node:crypto';

const zone = 'Europe/Istanbul';
const source = 'naturapp-org-v1';
const colors = new Map(Object.entries({
  'Doğum Günü':'3', 'Çocuk Etkinliği':'6', 'Canlı Müzik':'11',
  'Kadınlar Matinesi':'4', 'Gençlik Etkinliği':'9', Workshop:'10',
  'Toplu Yemek':'5', Gün:'2', Diğer:'8'
}));

export function bookings(file) {
  const db = new DatabaseSync(file, {readOnly:true});
  try {
    return db.prepare(`SELECT id,version,date,start,end,status,
      json_extract(data,'$.kind') kind, json_extract(data,'$.children') children,
      json_extract(data,'$.adults') adults FROM organizations
      WHERE status IN ('confirmed','cancelled')`).all();
  } finally { db.close(); }
}

export function payload(row) {
  const kind = colors.has(row.kind) ? row.kind : 'Diğer';
  const at = time => ({dateTime:row.date+'T'+time+':00+03:00',timeZone:zone});
  return {
    summary:'Natura Bistro · '+kind, colorId:colors.get(kind),
    description:row.adults+row.children?'Katılımcı sayısı: '+(row.adults+row.children):kind,
    start:at(row.start), end:row.end==='24:00'?{dateTime:new Date(row.date+'T24:00:00+03:00').toISOString(),timeZone:zone}:at(row.end), visibility:'default',
    reminders:{useDefault:false,overrides:[10080,4320,1440,180].map(minutes=>({method:'popup',minutes}))},
    extendedProperties:{private:{source,booking:row.id}}
  };
}

export async function sync(rows, request, now=Date.now()) {
  const remote = new Map();
  let page;
  do {
    const params = new URLSearchParams({privateExtendedProperty:'source='+source,
      fields:'nextPageToken,items(id,etag,extendedProperties,summary,description,start,end,colorId,visibility,status)'});
    if(page) params.set('pageToken',page);
    const data = await request('GET','?'+params);
    for(const event of data.items??[]) {
      const tag = event.extendedProperties?.private;
      if(tag?.source===source && tag.booking && event.status!=='cancelled') remote.set(tag.booking,event);
    }
    page=data.nextPageToken;
  } while(page);
  const counts={created:0,updated:0,cancelled:0,failed:0};
  for(const row of rows) {
    const old=remote.get(row.id);
    const path=old && '/'+encodeURIComponent(old.id)+'?sendUpdates=none';
    try {
      if(row.status==='cancelled') {
        if(old) {
          await request('DELETE',path,undefined,old.etag);
          counts.cancelled++;
        }
        continue;
      }
      if(row.status!=='confirmed') continue;
      const body=payload(row);
      if(Date.parse(body.end.dateTime)<=now && !old) continue;
      if(!old) {
        const id=createHash('sha256').update(source+':'+row.id+':'+row.version).digest('hex');
        await request('POST','?sendUpdates=none',{id,...body});
        counts.created++;
      } else if(['summary','description','colorId','visibility'].some(k=>body[k]!== (k==='visibility' ? old[k]??'default' : old[k])) ||
        ['start','end'].some(k=>Date.parse(body[k].dateTime)!==Date.parse(old[k]?.dateTime))) {
        // Preserve the calendar user's own reminder preferences on edits.
        const {reminders,...changes}=body;
        await request('PATCH',path,changes,old.etag);
        counts.updated++;
      }
    } catch(error) {
      counts.failed++;
      if([401,403,429].includes(error.response?.status)) throw error;
    }
  }
  return counts;
}

async function client(env) {
  const id=env.NATURA_CALENDAR_ID?.trim();
  if(!id?.endsWith('@group.calendar.google.com')) throw Error('CALENDAR_ID');
  const key=JSON.parse(await readFile(env.NATURA_CALENDAR_KEY_FILE,'utf8'));
  if(key.type!=='service_account'||!key.client_email?.endsWith('.gserviceaccount.com')||!key.private_key)
    throw Error('CALENDAR_KEY');
  const {JWT}=await import('google-auth-library');
  const auth=new JWT({email:key.client_email,key:key.private_key,
    scopes:['https://www.googleapis.com/auth/calendar.events']});
  const base='https://www.googleapis.com/calendar/v3/calendars/'+encodeURIComponent(id)+'/events';
  return async(method,path,data,etag)=>(await auth.request({
    method,url:base+path,data,timeout:20000,headers:etag?{'If-Match':etag}:{}
  })).data;
}

export function calendarFailure(error){
  const status=error?.response?.status;
  if(status===401||error?.response?.data?.error==='invalid_grant')return 'credentials';
  if(status===403)return 'permission';
  if(status===404)return 'notFound';
  if(error?.message==='CALENDAR_ID')return 'calendarId';
  if(error?.message==='CALENDAR_KEY'||error instanceof SyntaxError)return 'keyInvalid';
  if(error?.code==='ENOENT')return 'keyMissing';
  if(error?.code==='EACCES')return 'keyAccess';
  if(error?.code?.startsWith?.('ERR_SQLITE'))return 'database';
  return 'error';
}

export function startCalendar(env=process.env) {
  const statusFile=join(env.DATA_DIR||'/app/data','.google-calendar-status.json');
  async function record(state){
    try{
      await writeFile(statusFile+'.tmp',JSON.stringify({state,at:new Date().toISOString()}),{mode:0o600});
      await rename(statusFile+'.tmp',statusFile);
    }catch{console.warn('Natura Calendar: durum kaydedilemedi');}
  }
  let request;
  async function run() {
    try {
      request??=await client(env);
      const rows=bookings(join(env.DATA_DIR||'/app/data','natura.sqlite'));
      const counts=await sync(rows,request);
      console.info('Natura Calendar',counts);
      await record(counts.failed?'partial':'ok');
    } catch(error) {
      await record(calendarFailure(error));
      request=undefined;
      console.warn('Natura Calendar: aktarım bekliyor',error.response?.status??'config/db/network');
    } finally { setTimeout(run,300000).unref(); }
  }
  setTimeout(run,15000).unref();
}
