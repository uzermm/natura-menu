import {readFile} from 'node:fs/promises';
import {JWT} from 'google-auth-library';
import {HEADERS} from './export.mjs';

export async function googleClient(env=process.env){
 let credentials;try{credentials=JSON.parse(env.AI_BRIDGE_GOOGLE_CREDENTIALS_BASE64?Buffer.from(env.AI_BRIDGE_GOOGLE_CREDENTIALS_BASE64,'base64').toString('utf8'):await readFile(env.AI_BRIDGE_GOOGLE_CREDENTIALS_FILE,'utf8'));}catch{throw Error('CREDENTIALS');}
 if(credentials.type!=='service_account'||!credentials.client_email?.endsWith('.gserviceaccount.com')||!credentials.private_key?.includes('PRIVATE KEY'))throw Error('CREDENTIALS');
 const auth=new JWT({email:credentials.client_email,key:credentials.private_key,scopes:['https://www.googleapis.com/auth/spreadsheets']});
 return async(method,path,body)=>{
  try{return (await auth.request({url:'https://sheets.googleapis.com/v4/spreadsheets/'+path,method,data:body,timeout:25000,retryConfig:{retry:2,httpMethodsToRetry:['GET','POST'],statusCodesToRetry:[[429,429],[500,599]]}})).data;}
  catch(error){const status=error?.response?.status;throw Error(status===403?'GOOGLE_FORBIDDEN':status===404?'GOOGLE_NOT_FOUND':status===429?'GOOGLE_QUOTA':'GOOGLE_CONNECTION');}
 };
}
const cell=v=>({userEnteredValue:typeof v==='number'?{numberValue:v}:typeof v==='boolean'?{boolValue:v}:{stringValue:String(v??'')}});
export function valueRows(rows){return rows.map(row=>({values:row.map(cell)}));}
export async function publish(api,id,datasets,heartbeat=()=>{}){
 const metadata=await api('GET',id+'?fields=sheets.properties');
 const sheets=new Map(metadata.sheets.map(s=>[s.properties.title,s.properties]));
 const required=[...Object.keys(HEADERS),...Object.keys(datasets).map(n=>'_AI_STAGE_'+n)];
 const missing=required.filter(n=>!sheets.has(n));
 if(missing.length){const result=await api('POST',id+':batchUpdate',{requests:missing.map(title=>({addSheet:{properties:{title,hidden:title.startsWith('_AI_STAGE_'),gridProperties:{rowCount:1000,columnCount:16,frozenRowCount:1}}}}))});result.replies.forEach(r=>{const p=r.addSheet.properties;sheets.set(p.title,p);});}
 // Never overwrite a populated unrelated tab with a coincidentally matching name.
 const probes=Object.keys(HEADERS).map(n=>'ranges='+encodeURIComponent("'"+n+"'!A1:"+String.fromCharCode(64+HEADERS[n].length)+"2")).join('&');
 const existing=await api('GET',id+'/values:batchGet?'+probes);
 for(const [i,name]of Object.keys(HEADERS).entries()){const values=existing.valueRanges?.[i]?.values;if(values?.length&&HEADERS[name].some((h,j)=>values[0]?.[j]!==h))throw Error('SHEET_HEADERS');}
 const final=[];
 for(const [name,data]of Object.entries(datasets)){
  const rows=[HEADERS[name],...data],stage=sheets.get('_AI_STAGE_'+name),dest=sheets.get(name),count=rows.length,columns=HEADERS[name].length;
  if(count>200000)throw Error('EXPORT_TOO_LARGE');
  const resize=[];for(const p of [stage,dest])if(p.gridProperties.rowCount<count||p.gridProperties.columnCount<columns)resize.push({updateSheetProperties:{properties:{sheetId:p.sheetId,gridProperties:{rowCount:Math.max(count,p.gridProperties.rowCount),columnCount:Math.max(columns,p.gridProperties.columnCount)}},fields:'gridProperties.rowCount,gridProperties.columnCount'}});
  if(resize.length)await api('POST',id+':batchUpdate',{requests:resize});
  for(let start=0;start<rows.length;start+=200){heartbeat();await api('POST',id+':batchUpdate',{requests:[{updateCells:{start:{sheetId:stage.sheetId,rowIndex:start,columnIndex:0},rows:valueRows(rows.slice(start,start+200)),fields:'userEnteredValue'}}]});await new Promise(resolve=>setTimeout(resolve,1100));}
  final.push({updateCells:{range:{sheetId:dest.sheetId},fields:'userEnteredValue'}},{copyPaste:{source:{sheetId:stage.sheetId,startRowIndex:0,endRowIndex:count,startColumnIndex:0,endColumnIndex:columns},destination:{sheetId:dest.sheetId,startRowIndex:0,startColumnIndex:0},pasteType:'PASTE_VALUES'}},{updateSheetProperties:{properties:{sheetId:dest.sheetId,gridProperties:{frozenRowCount:1}},fields:'gridProperties.frozenRowCount'}},{repeatCell:{range:{sheetId:dest.sheetId,startRowIndex:0,endRowIndex:1,startColumnIndex:0,endColumnIndex:columns},cell:{userEnteredFormat:{backgroundColor:{red:.1,green:.24,blue:.18},textFormat:{bold:true,foregroundColor:{red:1,green:1,blue:1}},wrapStrategy:'WRAP'}},fields:'userEnteredFormat'}});
 }
 // The visible datasets and success marker switch together, only after all uploads.
 heartbeat();await api('POST',id+':batchUpdate',{requests:final});
}
export async function reportFailure(api,id,message){
 const row=await api('GET',id+'/values/'+encodeURIComponent("'DATA_STATUS'!A1:I1"));
 if(HEADERS.DATA_STATUS.some((h,i)=>row.values?.[0]?.[i]!==h))return;
 await api('POST',id+'/values:batchUpdate',{valueInputOption:'RAW',data:[{range:"'DATA_STATUS'!F2:G5",values:Array.from({length:4},()=>['ERROR',message])}]});
}
