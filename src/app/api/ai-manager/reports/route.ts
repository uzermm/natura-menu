import {existsSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {closingAccess} from '@/lib/closing-access';
import {dataDir} from '@/lib/db';
import {requireOrigin,noStore} from '@/lib/api';

const path=(name:string)=>join(dataDir,'.reports-'+name);
const reply=(data:object,status=200)=>Response.json(data,{status,headers:noStore});
function info(){
 let email='';
 try{
  const key=JSON.parse(readFileSync(process.env.NATURA_CALENDAR_KEY_FILE||'','utf8'));
  if(key.client_id==='113374109948194317883'&&/^[a-z0-9-]+@naturapp-518210\.iam\.gserviceaccount\.com$/.test(key.client_email))email=key.client_email;
 }catch{}
 const {status,time}=existsSync(path('status'))?JSON.parse(readFileSync(path('status'),'utf8')):{};
 return reply({email,status,time,paused:existsSync(path('paused'))});
}
export async function GET(){
 try{
  if(await closingAccess()!=='owner')return reply({},403);
  return info();
 }catch{return reply({},503)}
}
export async function POST(req:Request){
 try{
  requireOrigin(req);
  if(await closingAccess()!=='owner')return reply({},403);
  const {action}=await req.json();
  if(action==='pause')writeFileSync(path('paused'),'1',{mode:0o600});
  else if(action==='sync'){
   rmSync(path('paused'),{force:true});
   writeFileSync(path('sync'),'1',{mode:0o600});
  }else return reply({},400);
  return info();
 }catch{return reply({},400)}
}
