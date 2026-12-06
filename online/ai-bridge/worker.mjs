import {parentPort} from 'node:worker_threads';
import {runJob,messages} from './job.mjs';
try{parentPort.postMessage(await runJob());}catch(e){parentPort.postMessage({ok:false,error:messages[e.message]||'Aktarım başlatılamadı.'});}
