import {Worker} from 'node:worker_threads';
const cache=new Map(),inflight=new Map();let queue=Promise.resolve(),waiting=0;
export function managerReport(query){
 const key=JSON.stringify(query),saved=cache.get(key);if(saved&&saved.until>Date.now())return Promise.resolve(saved.data);if(inflight.has(key))return inflight.get(key);
 if(waiting>=8)return Promise.reject(Error('REPORT_BUSY'));waiting++;
 const task=queue.catch(()=>{}).then(()=>new Promise((resolve,reject)=>{
  const worker=new Worker(new URL('./worker.mjs',import.meta.url),{workerData:query,execArgv:[]});let done=false;
  const finish=(error,data)=>{if(done)return;done=true;clearTimeout(timer);void worker.terminate();if(error)reject(error);else resolve(data);};
  const timer=setTimeout(()=>finish(Error('REPORT_TIMEOUT')),20000);
  worker.once('message',r=>r.ok?finish(null,r.data):finish(Error(r.code)));worker.once('error',()=>finish(Error('REPORT_UNAVAILABLE')));worker.once('exit',()=>finish(Error('REPORT_UNAVAILABLE')));
 })).then(data=>{if(cache.size>=12)cache.delete(cache.keys().next().value);cache.set(key,{data,until:Date.now()+15000});return data;}).finally(()=>{waiting--;inflight.delete(key);});
 queue=task.then(()=>{},()=>{});inflight.set(key,task);return task;
}
