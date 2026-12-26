import {parentPort,workerData} from 'node:worker_threads';
import {readReport} from './data.mjs';
try{parentPort.postMessage({ok:true,data:readReport(workerData,process.env,true)});}catch(e){parentPort.postMessage({ok:false,code:['RANGE_TOO_LARGE','SOURCE_MISSING','SOURCE_FORMAT','SOURCE_SIZE','ONLINE_MISSING'].includes(e.message)?e.message:'REPORT_UNAVAILABLE'});}
