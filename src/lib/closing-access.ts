import {cookies} from 'next/headers';
import {validSession} from './auth';
import {adminUsername} from './usernames';
import {employeeSession} from './employee-session';
import {db,dataDir} from './db';
import {access,configuredKey} from './daily-close';
import {reader,localKey} from './closing-key';

export function ownerMatches(){
  return !process.env.NATURA_OWNER_USERNAME||process.env.NATURA_OWNER_USERNAME===adminUsername(db());
}
export async function closingAccess(){
  const jar=await cookies();
  const primary=validSession(jar.get('natura_session')?.value);
  const owner=adminUsername(db());
  if(!ownerMatches())return null;
  try{
    if(process.env.NATURA_CLOSING_KEY && !configuredKey())return null;
    if(!configuredKey()&&!localKey(dataDir))return primary?'setup':null;
    if(primary)return 'owner';
    const op=employeeSession(db(),jar.get('natura_staff')?.value);
    if(op?.role!=='ai_manager')return null;
    return access(op,owner,reader(db())?.id);
  }catch{return null;}
}
