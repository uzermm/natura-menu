import {DatabaseSync} from 'node:sqlite';
import {existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {createUnifiedBackups} from '../dokploy/unified-backup.mjs';
export async function prepareAiManagerUpgrade(env=process.env,makeBackup=createUnifiedBackups){
 const cafeDir=resolve(env.DATA_DIR||'data'),onlineDir=resolve(env.ONLINE_DATA_DIR||resolve(cafeDir,'online')),file=resolve(cafeDir,'natura.sqlite');
 if(!existsSync(file))return {needed:false};
 const d=new DatabaseSync(file,{readOnly:true});let sql,employees;try{sql=d.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='user_access'").get()?.sql;employees=String(d.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='employees'").get()?.sql||'');}finally{d.close();}
 const employeeUpgrade=/CHECK\s*\(\s*role\s+IN/i.test(employees)&&!employees.includes("'ai_manager'");
 if((!sql||String(sql).includes("'ai_manager'"))&&!employeeUpgrade)return {needed:false};
 // A verified whole-file backup precedes the role-map schema upgrade. Failure
 // leaves existing POS roles available, but prevents new AI Manager accounts.
 try{await makeBackup({cafeDir,onlineDir}).run();return {needed:true,backedUp:true};}
 catch{env.AI_MANAGER_ROLE_MIGRATION='0';return {needed:true,backedUp:false};}
}
