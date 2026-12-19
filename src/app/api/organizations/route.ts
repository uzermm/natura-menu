import 'google-auth-library'; // Include the calendar worker's auth dependency in Next standalone builds.
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {db,dataDir} from '@/lib/db';
import {requireCashier} from '@/lib/operator';
import {requireAdmin,errorResponse,HttpError,jsonBody,noStore} from '@/lib/api';
import {OrganizationError,upcomingOrganizations,listOrganizations,saveOrganization,simpleOrganizationInput} from '@/lib/organizations';
import {organizationFinance,organizationFinanceCommand} from '@/lib/organization-finance';
import {PosError} from '@/lib/pos-core';
import {z} from 'zod';
export const dynamic='force-dynamic';
export async function GET(req:Request){try{await requireCashier(req);const p=new URL(req.url).searchParams;if(p.has('calendarStatus')){
  await requireAdmin();
  if(process.env.NATURA_CALENDAR_ENABLED!=='1')return Response.json({state:'off'},{headers:noStore});
  try{
    const {state,at}=JSON.parse(await readFile(join(dataDir,'.google-calendar-status.json'),'utf8'));
    if(!["ok","partial","error","keyMissing","keyAccess","keyInvalid","calendarId","permission","notFound","credentials","database"].includes(state)||!Number.isFinite(Date.parse(at)))throw Error();
    return Response.json({state:Date.now()-Date.parse(at)>660000?'stale':state,at},{headers:noStore});
  }catch{return Response.json({state:'pending'},{headers:noStore});}
}if(p.has('id'))return Response.json(organizationFinance(db(),z.string().uuid().parse(p.get('id'))),{headers:noStore});const day=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Istanbul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());if(p.get('upcoming')==='1')return Response.json({events:upcomingOrganizations(db(),day)},{headers:noStore});const month=p.get('month')||day.slice(0,7);if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month))throw new HttpError(400,'Geçerli ay seçin.');const rows=listOrganizations(db(),month+'-01',month+'-31');return Response.json({events:rows.slice(0,1000),truncated:rows.length>1000},{headers:noStore});}catch(e){return errorResponse(e instanceof OrganizationError?new HttpError(e.status,e.message):e);}}
export async function POST(req:Request){try{const op=await requireCashier(req),body=await jsonBody(req);if(body.action==='cancelReservation'){
  await requireAdmin(req);
  const id=z.string().uuid().parse(body.id);
  const version=z.number().int().positive().parse(body.version);
  const row=db().prepare("SELECT data FROM organizations WHERE id=? AND version=? AND status IN ('confirmed','offered')").get(id,version);
  if(!row)throw new HttpError(409,'Rezervasyonu yenileyip tekrar deneyin.');
  return Response.json(saveOrganization(db(),{...JSON.parse(String(row.data)),status:'cancelled'},op.actor,true),{headers:noStore});
}if(['open_ticket','deposit'].includes(body.action))return Response.json(organizationFinanceCommand(db(),body,op.id,op.actor),{headers:noStore});if(body.action==='pricing'){await requireAdmin(req);throw new HttpError(410,'Fiyat şablonları şimdilik kaldırıldı.');}return Response.json(saveOrganization(db(),simpleOrganizationInput(db(),body.organization,op.role==='admin'),op.id,op.role==='admin'),{headers:noStore});}catch(e){return errorResponse(e instanceof OrganizationError||e instanceof PosError?new HttpError(e.status,e.message):e);}}
