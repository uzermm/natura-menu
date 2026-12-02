import {audit} from '@/lib/audit-log';
import {recordDiagnostic} from '@/lib/diagnostics';
import {assertOrderPermission,assertWaiterTicket} from '@/lib/operator-policy';
import { db } from '@/lib/db';
import { requireOperator } from '@/lib/operator';
import { jsonBody,noStore,HttpError } from '@/lib/api';
import { executePos,posRevision,posSummary,ticket } from '@/lib/pos-core';
import { posRequestSchema } from '@/lib/pos-validation';
import { posErrorResponse } from '@/lib/pos-response';
export const dynamic='force-dynamic';
export async function GET(req:Request){try{
 const operator=await requireOperator(req);const d=db(),query=new URL(req.url).searchParams,id=query.get('ticket'),request=query.get('request');
 if(request){const saved=d.prepare('SELECT result FROM pos_requests WHERE id=?').get(request),exists=saved&&d.prepare('SELECT 1 FROM pos_tickets WHERE id=?').get(saved.result);const found=exists?ticket(d,String(saved!.result)):null;if(found&&operator.role==='waiter')assertWaiterTicket(found);return Response.json(found?{found:true,ticket:found}:{found:false,expired:!!d.prepare('SELECT 1 FROM pos_request_tombstones WHERE id=?').get(request)},{headers:noStore});}
 if(id){const t=ticket(d,id);if(operator.role==='waiter')assertWaiterTicket(t);return Response.json(t,{headers:noStore});}
 const requested=query.get('view')||'full',view=requested==='history'?'summary':['full','pos','quick','accounts','summary'].includes(requested)?requested:'pos';
 if(view==='summary'&&!['admin','cashier'].includes(operator.role))throw new HttpError(403,'Adisyonları görüntüleme yetkiniz yok.');
 if(operator.role==='waiter'&&!['pos','full'].includes(view))throw new HttpError(403,'Garson yalnız masa siparişlerini yönetebilir.');
 const etag=`"pos-${view}-${operator.role}-${posRevision(d)}-${new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Istanbul'}).format(new Date())}"`;
 if(req.headers.get('if-none-match')===etag)return new Response(null,{status:304,headers:{...noStore,ETag:etag}});
 const started=performance.now(),state=posSummary(d,operator.role!=='waiter',operator.role==='waiter'?'pos':view,operator.role==='admin');recordDiagnostic('pos.read',{duration_ms:Math.round(performance.now()-started)});
 return Response.json(state,{headers:{...noStore,ETag:etag}});
}catch(error){recordDiagnostic('pos.error',{status:(error as {status?:number}).status||500});return posErrorResponse(error);}}
export async function POST(req:Request){try{
 const operator=await requireOperator(req),{request_id,command,day_id}=posRequestSchema.parse(await jsonBody(req));
 const current='ticket_id' in command?ticket(db(),command.ticket_id):undefined;assertOrderPermission(operator.role,command,current);
 const reused=!!db().prepare('SELECT 1 FROM pos_requests WHERE id=?').get(request_id);
 const result=executePos(db(),request_id,command,operator.actor,operator.role==='waiter'?'waiter':'cashier',day_id);
 if(!reused)audit(db(),operator.username,'pos.'+command.action,String(result.number||result.id));
 return Response.json(result,{headers:noStore});
}catch(error){return posErrorResponse(error);}}
