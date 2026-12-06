import 'google-auth-library'; // Keep the native bridge dependency in standalone tracing.
import path from 'node:path';
import {pathToFileURL} from 'node:url';
export type BridgeStatus={enabled:boolean;configured:boolean;running:boolean;commands_enabled:boolean;spreadsheet_id:string;interval_seconds:number;last_success_at?:string|null;last_attempt_at?:string;error?:string|null;counts?:Record<string,number>;coverage_start?:string|null;coverage_end?:string|null};
type Runtime={bridgeStatus:()=>BridgeStatus;syncBridge:(manual:boolean)=>Promise<{ok?:boolean;busy?:boolean;error?:string}>};
let loaded:Promise<Runtime>|undefined;
export function aiBridge(){loaded??=(new Function('url','return import(url)') as (url:string)=>Promise<Runtime>)(pathToFileURL(path.join(process.cwd(),'online/ai-bridge/runtime.mjs')).href);return loaded;}
