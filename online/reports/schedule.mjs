import {Worker} from 'node:worker_threads';
import {existsSync,writeFileSync,renameSync,unlinkSync} from 'node:fs';
import {join} from 'node:path';

export function startReports(){
 const path=name=>join(process.env.DATA_DIR||'data','.reports-'+name);
 let busy=false,next=0;
 function tick(){
  if(busy||existsSync(path('paused')))return;
  try{
   if(existsSync(path('sync')))unlinkSync(path('sync'));
   else if(Date.now()<next)return;
   next=Date.now()+300000;
   const worker=new Worker(new URL('./worker.mjs',import.meta.url),{resourceLimits:{maxOldGenerationSizeMb:192}});
   busy=true;
   const timer=setTimeout(()=>worker.terminate(),120000);
   let status='Aktarım tamamlanamadı';
   worker.on('message',s=>{status=s});
   worker.on('error',()=>{status='Aktarım başlatılamadı'});
   worker.on('exit',()=>{
    clearTimeout(timer);
    busy=false;
    try{
     writeFileSync(path('tmp'),JSON.stringify({status,time:new Date().toISOString()}),{mode:0o600});
     renameSync(path('tmp'),path('status'));
    }catch{console.warn('Rapor durumu yazılamadı')}
   });
  }catch{console.warn('Rapor zamanlayıcısı başlatılamadı')}
 }
 setInterval(tick,10000).unref();
}
