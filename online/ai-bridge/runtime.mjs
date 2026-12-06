import {Worker} from 'node:worker_threads';
import {bridgeStatus,settings} from './job.mjs';
export {bridgeStatus};
let pending=null,timer,started=false,lastManual=0;
export function syncBridge(manual=false){
 if(pending)return pending;
 if(!settings().enabled||!settings().configured)return Promise.resolve({ok:false,error:'Google bağlantı ayarları henüz etkin değil.'});
 if(manual&&Date.now()-lastManual<30000)return Promise.resolve({ok:false,error:'Yeniden denemeden önce 30 saniye bekleyin.'});
 if(manual)lastManual=Date.now();
 pending=new Promise(resolve=>{let done=false;const finish=value=>{if(done)return;done=true;resolve(value);};const worker=new Worker(new URL('./worker.mjs',import.meta.url),{execArgv:[]});worker.once('message',finish);worker.once('error',()=>finish({ok:false,error:'Aktarım çalışanı tamamlanamadı.'}));worker.once('exit',code=>finish({ok:false,error:'Aktarım çalışanı sonlandı ('+code+').'}));}).finally(()=>{pending=null;});
 return pending;
}
export function startBridge(){if(started||!settings().enabled||!settings().configured)return;started=true;const poll=async()=>{try{await syncBridge();}catch{console.warn('AI Bridge sonraki döngüde yeniden denenecek.');}finally{if(started){timer=setTimeout(poll,300000);timer.unref();}}};timer=setTimeout(poll,15000);timer.unref();}
export function stopBridge(){started=false;clearTimeout(timer);}
