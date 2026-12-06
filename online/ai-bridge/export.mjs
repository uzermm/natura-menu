import {createHash} from 'node:crypto';

export const HEADERS={
 MENU:['product_id','category_id','name','description','price_try','is_active','sale_status','image_url','qr_visible','version'],
 CATEGORIES:['category_id','name','display_order','qr_visible'],
 PRODUCT_VARIANTS:['product_id','variant_id','variant_name','price_try'],
 PRODUCT_SALES:['date','product_id','product_name','sales_channel','quantity','gross_sales_try','discount_try','refund_try','net_sales_try','variant_name','calculation_status','record_key'],
 DATA_STATUS:['dataset','last_success_at','coverage_start','coverage_end','row_count','status','error','notes','export_batch_id'],
 MANAGEMENT_COMMANDS:['command_id','action','target_id','old_value','new_value','reason','created_at'],
 COMMAND_RESULTS:['command_id','status','approved_by','completed_at','result','rollback_info']
};
const hash=s=>createHash('sha256').update(s).digest('hex').slice(0,24);
const day=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Istanbul',year:'numeric',month:'2-digit',day:'2-digit'});
const date=value=>{const d=new Date(value);return value!=null&&Number.isFinite(d.getTime())?day.format(d):null;};
const cents=v=>typeof v==='number'&&Number.isFinite(v)?Math.round(v*100):null;
function json(value){try{return JSON.parse(value);}catch{throw Error('SOURCE_FORMAT');}}
export function catalog(d,menuUrl){
 const origin=new URL(menuUrl).origin;
 const products=d.prepare('SELECT id,category_id,name,description,menu_note,service_note,price,is_active,sold_out,image_url,qr_visible,version,variants FROM items ORDER BY display_order,id').all();
 const categories=d.prepare('SELECT id,name,display_order,qr_visible FROM categories ORDER BY display_order,id').all();
 return {
  MENU:products.map(p=>[p.id,p.category_id,p.name,[p.description,p.menu_note,p.service_note].filter(Boolean).join('\n'),p.price/100,!!p.is_active,!p.is_active?'INACTIVE':p.sold_out?'SOLD_OUT':'AVAILABLE',/^\/(media|menu)\//.test(p.image_url)?new URL(p.image_url,origin).href:'',!!p.qr_visible,p.version]),
  CATEGORIES:categories.map(c=>[c.id,c.name,c.display_order,!!c.qr_visible]),
  PRODUCT_VARIANTS:products.flatMap(p=>json(p.variants).map(v=>[p.id,hash(JSON.stringify([p.id,v.name])),v.name,v.price/100]))
 };
}
// Largest-remainder allocation keeps ticket discounts exact to one kuruş.
export function allocate(total,weights){const sum=weights.reduce((a,b)=>a+b,0);if(!sum)return weights.map(()=>0);const raw=weights.map(w=>total*w/sum),out=raw.map(Math.floor);let left=total-out.reduce((a,b)=>a+b,0);const order=raw.map((v,i)=>({i,r:v-out[i]})).sort((a,b)=>b.r-a.r||a.i-b.i);for(let i=0;i<left;i++)out[order[i%order.length].i]++;return out;}
export function cafeSales(d){
 const groups=[];
 const lines=d.prepare('SELECT ticket_id,id,item_id,name,variant,unit_price,quantity FROM pos_lines WHERE voided_at IS NULL ORDER BY ticket_id,id').all();
 const byTicket=new Map();for(const l of lines){if(!byTicket.has(l.ticket_id))byTicket.set(l.ticket_id,[]);byTicket.get(l.ticket_id).push(l);}
 const refunds=new Map(d.prepare("SELECT p.ticket_id,SUM(a.amount) AS amount FROM pos_payment_adjustments a JOIN pos_payments p ON p.id=a.payment_id WHERE a.kind='refund' GROUP BY p.ticket_id").all().map(r=>[r.ticket_id,Number(r.amount)]));
 const allocationRows=d.prepare('SELECT p.ticket_id,i.line_id,SUM(r.amount) AS amount FROM pos_refund_items r JOIN pos_payment_items i ON i.id=r.allocation_id JOIN pos_payments p ON p.id=i.payment_id GROUP BY p.ticket_id,i.line_id').all();
 const allocated=new Map();for(const r of allocationRows){if(!allocated.has(r.ticket_id))allocated.set(r.ticket_id,new Map());allocated.get(r.ticket_id).set(r.line_id,Number(r.amount));}
 for(const t of d.prepare('SELECT id,status,merged_into,closed_at,service_type,discount FROM pos_tickets').iterate()){
  const rows=byTicket.get(t.id)||[],when=date(t.closed_at),valid=t.status==='closed'&&!t.merged_into&&when;
  if(!valid){groups.push({id:'cafe:'+t.id,rows:[]});continue;}
  const gross=rows.map(l=>Number(l.unit_price)*Number(l.quantity)),discount=Number(t.discount),total=gross.reduce((a,b)=>a+b,0);
  const discountValid=Number.isSafeInteger(discount)&&discount>=0&&discount<=total;
  const discounts=discountValid?allocate(discount,gross):gross.map(()=>null),refunded=refunds.get(t.id)||0,known=allocated.get(t.id)||new Map();
  const complete=[...known.values()].reduce((a,b)=>a+b,0)===refunded;
  groups.push({id:'cafe:'+t.id,rows:rows.map((l,i)=>{const refund=complete?(known.get(l.id)||0):null;return {date:when,product_id:l.item_id,name:l.name,channel:'CAFE_'+String(t.service_type).toUpperCase(),quantity:Number(l.quantity),gross:gross[i],discount:discounts[i],refund,net:discounts[i]===null||refund===null?null:gross[i]-discounts[i]-refund,variant:l.variant||'',quality:!discountValid?'INVALID_DISCOUNT':!complete?'REFUND_NOT_ALLOCATED':discount>0&&rows.length>1?'DISCOUNT_PROPORTIONAL':'EXACT'};})});
 }
 return groups;
}
export function onlineSales(orders){
 const unique=new Map(orders.filter(o=>o&&typeof o.id==='string').map(o=>[o.id,o]));
 return [...unique.values()].map(o=>({id:'online:'+o.id,rows:o.test||o.status!=='Delivered'||!date(o.createdAt)?[]:(o.items||[]).map(l=>{
  const qty=Number.isSafeInteger(l.quantity)&&l.quantity>=0?l.quantity:null;
  const price=typeof l.unitPrice==='string'&&l.unitPrice.trim()!==''?Number(l.unitPrice):l.unitPrice;
  const extra=!!(l.modifiers?.length||l.extras?.length||l.options?.length),unit=cents(price),gross=qty===null||unit===null||extra?null:unit*qty;
  // Normalized online records lack stable product IDs and exact per-product
  // discount/refund allocation. Never invent a match or turn missing values into 0.
  return {date:date(o.createdAt),product_id:'',name:String(l.name||'Ürün'),channel:'ONLINE:'+String(o.accountId||'')+':'+String(o.storeId||''),quantity:qty,gross,discount:null,refund:null,net:null,variant:'',quality:'ONLINE_PRODUCT_ID_AND_NET_UNAVAILABLE'};
 })}));
}
export function aggregate(groups){
 const out=new Map();for(const group of groups)for(const r of group.rows){const key=JSON.stringify([r.date,r.product_id,r.name,r.channel,r.variant,r.quality]);let row=out.get(key);if(!row){row={...r};out.set(key,row);}else for(const field of ['quantity','gross','discount','refund','net'])row[field]=row[field]===null||r[field]===null?null:row[field]+r[field];}
 return [...out.entries()].sort(([a],[b])=>a.localeCompare(b)).map(([key,r])=>[r.date,r.product_id,r.name,r.channel,r.quantity,...['gross','discount','refund','net'].map(k=>r[k]===null?'':r[k]/100),r.variant,r.quality,hash(key)]);
}
