import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

test('order notifications keep web push and exclude retired messaging routes',()=>{
 const source=(path:string)=>readFileSync(path,'utf8');
 const runtime=source('online/runtime.mjs');
 assert.match(runtime,/PUSH\.enqueue\(/);
 assert.match(runtime,/PUSH\.drain\(/);
 assert.match(runtime,/PUSH\.send\(/);
 for(const file of ['online/runtime.mjs','online/portal/worker.mjs','src/app/api/admin/operations/route.ts','compose.yaml','.env.example']){
  assert.doesNotMatch(source(file),/telegram|pollCallbacks/i,file);
 }
});
