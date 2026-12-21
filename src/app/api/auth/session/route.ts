import {cookies} from 'next/headers';
import {currentOperator} from '@/lib/operator';import {db} from '@/lib/db';import {makeSession} from '@/lib/auth';import {makeEmployeeSession} from '@/lib/employee-session';import {SESSION_SECONDS,sameOrigin,fixedSession} from '@/lib/security';import {onlineRuntime} from '@/lib/online-runtime';
export async function POST(req:Request){if(!sameOrigin(req))return new Response(null,{status:403});const op=await currentOperator();if(!op)return Response.json({error:'Oturum sona erdi.'},{status:401});const c=await cookies(),options={httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'strict' as const,path:'/',maxAge:SESSION_SECONDS};
const fixed=op.id.startsWith('portal:')
  ? c.get('__Host-om_session')?.value.startsWith('r')
  : fixedSession(c.get(op.id==='admin'?'natura_session':'natura_staff')?.value);
if(fixed)return Response.json({ok:true},{headers:{'Cache-Control':'no-store'}});
if(op.id==='admin')c.set('natura_session',makeSession(),options);else if(op.id.startsWith('portal:')){const cookie=await(await onlineRuntime()).renewLegacy(req);c.set('__Host-om_session',cookie.split(';')[0].slice('__Host-om_session='.length),{...options,secure:true});}else{const row=db().prepare('SELECT id,username,name,role,password_hash,is_active FROM employees WHERE id=?').get(op.id) as Parameters<typeof makeEmployeeSession>[0];c.set('natura_staff',makeEmployeeSession(row),options);}return Response.json({ok:true},{headers:{'Cache-Control':'no-store'}});}
