import {cookies} from 'next/headers';
import {validSession} from './auth';
import {adminUsername} from './usernames';
import {employeeSession} from './employee-session';
import {db} from './db';
import {access} from './daily-close';

export async function closingAccess(){
  const jar=await cookies();
  const primary=validSession(jar.get('natura_session')?.value);
  const op=primary
    ?{id:'admin',role:'admin',username:adminUsername(db())}
    :employeeSession(db(),jar.get('natura_staff')?.value);
  if(op?.role==='admin'&&!primary)return null;
  return access(op,process.env.NATURA_OWNER_USERNAME,process.env.NATURA_FINANCE_READER_ID);
}
