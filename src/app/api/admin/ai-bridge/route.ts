import {requireAdmin,errorResponse,noStore,HttpError,jsonBody} from '@/lib/api';
import {aiBridge} from '@/lib/ai-bridge';
export const dynamic='force-dynamic';
export async function GET(){try{await requireAdmin();return Response.json((await aiBridge()).bridgeStatus(),{headers:noStore});}catch(e){return errorResponse(e);}}
export async function POST(req:Request){try{await requireAdmin(req);const input=await jsonBody(req);if(input.action!=='sync')throw new HttpError(400,'Geçersiz işlem.');const result=await(await aiBridge()).syncBridge(true);return Response.json(result,{status:result.busy?409:result.ok?200:503,headers:noStore});}catch(e){return errorResponse(e);}}
