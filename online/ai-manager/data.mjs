import {cafeDay,cafeStart,cafeEnd} from '../../src/lib/cafe-day.ts';
import {DatabaseSync} from 'node:sqlite';
import {existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {allocate} from './allocate.mjs';
import {orderTotals} from '../portal/public/product-pricing.js';

const calendar=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Istanbul',year:'numeric',month:'2-digit',day:'2-digit'});
const clock=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Istanbul',hour:'2-digit',hourCycle:'h23'});
const day=value=>{const d=new Date(value);return value!=null&&Number.isFinite(d.getTime())?calendar.format(d):null;};
const hour=value=>clock.format(new Date(value));
const integer=value=>Number.isSafeInteger(value)&&value>=0?value:null;
const cents=value=>typeof value==='number'&&Number.isFinite(value)&&value>=0?Math.round(value*100):null;
function json(value){try{return JSON.parse(String(value));}catch{throw Error('SOURCE_FORMAT');}}
function record(d,key,fallback){const row=d.prepare('SELECT value FROM portal_records WHERE key=?').get(key);if(!row)return fallback;const head=json(row.value);if(!head?.__portalChunks)return head;if(!Number.isSafeInteger(head.__portalChunks)||head.__portalChunks>1024)throw Error('SOURCE_SIZE');let raw='';for(let i=0;i<head.__portalChunks;i++){const part=d.prepare('SELECT value FROM portal_records WHERE key=?').get(key+'::chunk::'+String(i).padStart(6,'0'));if(!part)throw Error('SOURCE_FORMAT');raw+=part.value;if(raw.length>32*1024*1024)throw Error('SOURCE_SIZE');}return json(raw);}
function open(file){if(!existsSync(file))return null;const d=new DatabaseSync(file,{readOnly:true});d.exec('PRAGMA query_only=ON;PRAGMA busy_timeout=1500;BEGIN');return d;}
const safeImage=value=>typeof value==='string'&&/^\/(media|menu)\/[a-zA-Z0-9_-]+\.webp$/.test(value)?value:'';
export function menuPage(d,q){
 d.function('ai_menu_fold',{deterministic:true},value=>String(value||'').normalize('NFKC').toLocaleLowerCase('tr-TR'));
 const terms=[],args=[];if(q.category){terms.push('i.category_id=?');args.push(q.category);}if(q.q){terms.push("(ai_menu_fold(i.name) LIKE ? ESCAPE '\\' OR ai_menu_fold(i.description) LIKE ? ESCAPE '\\')");const escaped=q.q.normalize('NFKC').toLocaleLowerCase('tr-TR').replace(/[\\%_]/g,'\\$&');args.push('%'+escaped+'%','%'+escaped+'%');}
 const where=terms.length?' WHERE '+terms.join(' AND '):'';
 const total=Number(d.prepare('SELECT COUNT(*) AS n FROM items i'+where).get(...args).n);
 const rows=d.prepare('SELECT i.id,i.category_id,c.name AS category_name,c.is_active AS category_active,c.qr_visible AS category_visible,i.name,i.description,i.menu_note,i.service_note,i.price,i.original_price,i.is_active,i.qr_visible,i.sold_out,i.image_url,i.variants FROM items i JOIN categories c ON c.id=i.category_id'+where+' ORDER BY c.display_order,c.id,i.display_order,i.id LIMIT ? OFFSET ?').all(...args,q.limit,(q.page-1)*q.limit).map(r=>({id:String(r.id),category_id:String(r.category_id),category_name:String(r.category_name),name:String(r.name),description:String(r.description),menu_note:String(r.menu_note||''),service_note:String(r.service_note||''),price:Number(r.price),original_price:r.original_price==null?null:Number(r.original_price),active:!!r.is_active,qr_visible:!!(r.qr_visible&&r.category_active&&r.category_visible&&r.is_active),sold_out:!!r.sold_out,image_url:safeImage(r.image_url),variants:json(r.variants).map(v=>({name:String(v.name),price:Number(v.price)}))}));
 const categories=d.prepare('SELECT id,name,display_order,is_active,qr_visible FROM categories ORDER BY display_order,id').all().map(r=>({id:String(r.id),name:String(r.name),display_order:Number(r.display_order),active:!!r.is_active,qr_visible:!!r.is_active&&!!r.qr_visible}));
 return {rows,total,categories};
}
const blank=()=>({count:0,quantity:0,gross:0,discount:0,after_discount:0,refund:0,net:0});
const amountKeys=['quantity','gross','discount','after_discount','refund','net'];
function sum(target,row){
 if('panelDiscount' in target){
  target.panelDiscount=target.panelDiscount==null||row.panelDiscount==null?null:target.panelDiscount+row.panelDiscount;
 }
 target.count+=row.count;for(const key of amountKeys)target[key]=target[key]===null||row[key]===null?null:target[key]+row[key];return target;}
export function cafeFacts(d,start,end,onLine){
 const has=(table,col)=>d.prepare('PRAGMA table_info('+table+')').all().some(r=>r.name===col);
 const linked=has('pos_tickets','linked_account_id')?'t.linked_account_id IS NOT NULL':'0';
 const transferred=has('pos_payments','method')?"EXISTS(SELECT 1 FROM pos_payments cp WHERE cp.ticket_id=t.id AND cp.method='account')":"0";
 const credit=has('pos_lines','created_at')?'('+linked+' OR '+transferred+')':'0';
 const stamp=credit==='0'?'t.closed_at':'COALESCE(x.created_at,t.closed_at)';
 const params=[start,end,start,end],scope=`t.merged_into IS NULL AND (
 (t.status='closed' AND t.closed_at>=? AND t.closed_at<? AND NOT ${credit})
 OR (t.status IN ('open','closed') AND ${credit} AND EXISTS(
 SELECT 1 FROM pos_lines x WHERE x.ticket_id=t.id AND x.voided_at IS NULL AND ${stamp}>=? AND ${stamp}<?)))`;
 const count=Number(d.prepare('SELECT COUNT(*) AS n FROM pos_tickets t WHERE '+scope).get(...params).n);if(count>50000)throw Error('RANGE_TOO_LARGE');
 const lines=d.prepare('SELECT '+(credit==='0'?'t.closed_at':'l.created_at')+' AS sold_at,l.ticket_id,l.id,l.item_id,l.name,l.variant,l.unit_price,l.quantity FROM pos_lines l JOIN pos_tickets t ON t.id=l.ticket_id WHERE l.voided_at IS NULL AND '+scope+' ORDER BY l.ticket_id,l.id LIMIT 100001').all(...params);if(lines.length>100000)throw Error('RANGE_TOO_LARGE');
 const byTicket=new Map();for(const l of lines){if(!byTicket.has(l.ticket_id))byTicket.set(l.ticket_id,[]);byTicket.get(l.ticket_id).push(l);}
 const refundMap=new Map(d.prepare("SELECT p.ticket_id,SUM(a.amount) AS amount FROM pos_payment_adjustments a JOIN pos_payments p ON p.id=a.payment_id JOIN pos_tickets t ON t.id=p.ticket_id WHERE a.kind='refund' AND "+scope+' GROUP BY p.ticket_id').all(...params).map(r=>[r.ticket_id,Number(r.amount)]));
 const allocations=d.prepare('SELECT p.ticket_id,i.line_id,SUM(r.amount) AS amount FROM pos_refund_items r JOIN pos_payment_items i ON i.id=r.allocation_id JOIN pos_payments p ON p.id=i.payment_id JOIN pos_tickets t ON t.id=p.ticket_id WHERE '+scope+' GROUP BY p.ticket_id,i.line_id').all(...params),allocated=new Map();for(const r of allocations){if(!allocated.has(r.ticket_id))allocated.set(r.ticket_id,new Map());allocated.get(r.ticket_id).set(r.line_id,Number(r.amount));}
 const tickets=[],products=[];
 for(const t of d.prepare('SELECT t.id,t.closed_at,t.service_type,t.discount,'+credit+' AS credit FROM pos_tickets t WHERE '+scope+' ORDER BY t.closed_at,t.id').iterate(...params)){
  const rows=byTicket.get(t.id)||[],weights=rows.map(l=>Number(l.unit_price)*Number(l.quantity)),gross=weights.reduce((a,b)=>a+b,0),discount=integer(Number(t.discount)),valid=discount!==null&&discount<=gross,refund=refundMap.get(t.id)||0,known=allocated.get(t.id)||new Map(),complete=[...known.values()].reduce((a,b)=>a+b,0)===refund;
  const channel='CAFE_'+String(t.service_type).toUpperCase(),net=valid?gross-discount-refund:null;
  const date=t.credit?null:cafeDay(new Date(t.closed_at)),h=t.credit?null:hour(t.closed_at);
  if(!t.credit)tickets.push({date,hour:h,channel,count:1,quantity:rows.reduce((a,l)=>a+Number(l.quantity),0),gross,discount:valid?discount:null,after_discount:valid?gross-discount:null,refund,net});
  const discounts=valid?allocate(discount,weights):rows.map(()=>null);
  const hours=new Map();

  rows.forEach((l,i)=>{
   const at=t.credit?(l.sold_at||t.closed_at):t.closed_at;
   if(t.credit&&(!at||at<start||at>=end))return;
   const date=cafeDay(new Date(at)),h=hour(at);
   if(t.credit){
    const key=date+'-'+h;
    const slot=hours.get(key)||{date,hour:h,channel,count:1,quantity:0,gross:0,discount:valid?0:null,after_discount:valid?0:null,refund:0,net:valid?0:null};
    slot.quantity+=Number(l.quantity);slot.gross+=weights[i];
    if(complete)slot.refund+=known.get(l.id)||0;else slot.refund=null;
    if(valid){slot.discount+=discounts[i];slot.after_discount=slot.gross-slot.discount;slot.net=complete?slot.after_discount-slot.refund:null;}
    hours.set(key,slot);
   }
   const returned=complete?(known.get(l.id)||0):null;products.push({product_id:String(l.item_id),name:String(l.name),variant:String(l.variant||''),channel,quantity:Number(l.quantity),gross:weights[i],discount:discounts[i],after_discount:discounts[i]===null?null:weights[i]-discounts[i],refund:returned,net:discounts[i]===null||returned===null?null:weights[i]-discounts[i]-returned,count:1,quality:!valid?'INVALID_DISCOUNT':!complete?'REFUND_NOT_ALLOCATED':discount>0&&rows.length>1?'DISCOUNT_PROPORTIONAL':'EXACT'});onLine?.({...products.at(-1),date,hour:h,key:t.id});});
  for(const slot of hours.values())tickets.push(slot);
 }
 return {tickets,products};
}
export function onlineFacts(orders,start,end,estimate=false,onLine){
 const tickets=[],products=[];for(const o of new Map(orders.filter(o=>o&&typeof o.id==='string').map(o=>[o.id,o])).values()){
  if(o.test||o.status!=='Delivered'||!day(o.createdAt))continue;const at=new Date(o.createdAt).toISOString();if(at<start||at>=end)continue;
  const raw=orderTotals(o),discountKnown=o.discounts?.version===1&&!raw.partial&&!raw.invalid,channel='ONLINE:'+String(o.accountId||'')+':'+String(o.storeId||''),branch_name=String(o.restaurant||'Restoran bilgisi yok'),gross=cents(raw.gross),discount=discountKnown?cents(raw.discount):null;
  const quantities=(o.items||[]).map(l=>integer(l.quantity)),quantity=!quantities.length||quantities.some(q=>q===null)?null:quantities.reduce((a,b)=>a+b,0);
  tickets.push({...(estimate?{panelDiscount:!raw.invalid&&Array.isArray(o.discounts?.entries)&&o.discounts.entries.every(e=>[e.total,e.seller,e.trendyol].some(v=>v!=null&&v!==''&&Number.isFinite(Number(v))))?cents(raw.discount):null}:{}),date:day(o.createdAt),hour:hour(o.createdAt),channel,branch_name,count:1,quantity,gross,discount,after_discount:discountKnown?cents(raw.net):null,refund:null,net:null});
  for(const l of o.items||[]){const qty=integer(l.quantity),price=typeof l.unitPrice==='string'&&l.unitPrice.trim()?Number(l.unitPrice):l.unitPrice,unit=cents(price),extra=!!(l.modifiers?.length||l.options?.length||l.extras?.length),value=qty===null||unit===null||extra?null:qty*unit;products.push({product_id:null,name:String(l.name||'Ürün'),variant:'',channel,branch_name,quantity:qty,gross:value,discount:null,after_discount:null,refund:null,net:null,count:1,quality:'ONLINE_PRODUCT_ID_AND_NET_UNAVAILABLE'});onLine?.({...products.at(-1),date:day(o.createdAt),hour:hour(o.createdAt),key:o.id});}
 }
 return {tickets,products};
}
export function groupFacts(facts,view){
 const out=new Map();for(const r of facts){const key=JSON.stringify(view==='products'?[r.product_id,r.name,r.variant,r.channel]:view==='hourly'?[r.date,r.hour,r.channel]:[r.date,r.channel]);const existing=out.get(key);if(existing){sum(existing,r);if(view==='products')existing.quality=[...new Set([...existing.quality.split('|'),r.quality])].sort().join('|');}else out.set(key,{...r});}
 return [...out.values()].sort((a,b)=>view==='products'?(b.quantity??-1)-(a.quantity??-1)||String(a.product_id).localeCompare(String(b.product_id))||a.name.localeCompare(b.name)||a.channel.localeCompare(b.channel)||a.variant.localeCompare(b.variant)||a.quality.localeCompare(b.quality):b.date.localeCompare(a.date)||String(b.hour||'').localeCompare(String(a.hour||''))||a.channel.localeCompare(b.channel));
}
export function dailyTotals(tickets){
 const byDay=new Map();
 for(const ticket of tickets){
  if(!byDay.has(ticket.date))byDay.set(ticket.date,{date:ticket.date,channel:'Gün toplamı',...blank()});
  sum(byDay.get(ticket.date),ticket);
 }
 return [...byDay.values()].sort((a,b)=>b.date.localeCompare(a.date));
}
export function readReport(q,env=process.env,combineDays=false,onLine){
 const generated_at=new Date().toISOString(),warnings=[];let cafe,online;
 try{
  cafe=open(resolve(env.DATA_DIR||'data','natura.sqlite'));if(!cafe)throw Error('SOURCE_MISSING');
  online=open(resolve(env.ONLINE_DATA_DIR||resolve(env.DATA_DIR||'data','online'),'sites.sqlite'));
  const c=cafe.prepare("SELECT MIN(closed_at) AS earliest,MAX(closed_at) AS latest,COUNT(*) AS count FROM pos_tickets WHERE status='closed' AND merged_into IS NULL").get();
  const lastEvent=cafe.prepare('SELECT created_at AS latest FROM pos_events ORDER BY rowid DESC LIMIT 1').get()?.latest||null;
  let onlineOrders=[],states={},onlineAvailable=!!online;
  if(online)try{onlineOrders=record(online,'orders',[]);states=record(online,'statuses',{});if(!Array.isArray(onlineOrders)||!states||typeof states!=='object'||Array.isArray(states))throw Error('SOURCE_FORMAT');}catch{onlineAvailable=false;onlineOrders=[];states={};warnings.push('Online kayıtlar şu anda doğrulanamıyor; kafe ve menü verileri ayrı görüntülenebilir.');}
  onlineOrders=[...new Map(onlineOrders.filter(o=>o&&typeof o.id==='string').map(o=>[o.id,o])).values()];
  const retained=onlineOrders.filter(o=>!o.test&&day(o.createdAt)),delivered=retained.filter(o=>o.status==='Delivered'),dates=delivered.map(o=>Number(o.createdAt)).sort((a,b)=>a-b),successes=Object.values(states).map(s=>Number(s?.lastSuccess)).filter(s=>Number.isFinite(s)&&s>0);
  const coverage={cafe:{earliest:c.earliest||null,latest:c.latest||null,retained_sales:Number(c.count),last_activity:lastEvent},online:{available:onlineAvailable,earliest:dates.length?new Date(dates[0]).toISOString():null,latest:dates.length?new Date(dates.at(-1)).toISOString():null,retained_orders:retained.length,retained_delivered:delivered.length,last_success:successes.length?new Date(Math.min(...successes)).toISOString():null,failures:Object.values(states).filter(s=>s?.state!=='ok').length}};
  warnings.push('Kaynakta saklanan veriler raporlanır; ilk ve son tarih aradaki kayıtların eksiksiz olduğunu kanıtlamaz. Cari satış tarihi ürün girişidir. Diğer kafe satışlarında tarih kapanış, online tarihi sipariş oluşum günüdür. Saat dilimi Europe/Istanbul. 23.12.2026 itibarıyla 05.00 öncesi kafe adisyonları önceki güne yazılır. Saatler gerçek işlem saatidir. Online tarihler takvim günüdür. Para birimi TRY; API tutarları kuruştur.');
  warnings.push('Cari hesaplar hariç açık adisyonlar, birleştirilen kaynak adisyonlar, iptal satırları ve teslim edilmemiş/test online siparişler satış toplamına dahil değildir. Satış tahsilat veya kâr değildir.');
  if(!onlineAvailable)warnings.push('Online veri kaynağı erişilebilir değil. Online toplamı sıfır olarak yorumlamayın.');
  if(!coverage.online.last_success)warnings.push('Online son başarılı güncelleme zamanı mevcut değil.');
  warnings.push('Online geçmiş yaklaşık son 30 günle sınırlı olabilir. Online ürün kimliği ve ürün bazlı indirim/iade/net tutar bilinmiyorsa alan boş kalır. Online günlük/saatlik indirim sonrası tutar hakediş veya iade sonrası net ciro değildir.');
  let result;
  if(q.view==='menu')result=menuPage(cafe,q);
  else if(q.view==='status')result={rows:[],total:0};
  else{
   const start=new Date(q.from+'T00:00:00+03:00').toISOString(),end=new Date(Date.parse(q.to+'T00:00:00+03:00')+86400000).toISOString();
   if(q.source==='online'&&!onlineAvailable)throw Error('ONLINE_MISSING');
   const cafeData=q.source==='online'?{tickets:[],products:[]}:cafeFacts(cafe,cafeStart(q.from),cafeEnd(q.to),onLine),onlineData=q.source==='cafe'?{tickets:[],products:[]}:onlineFacts(onlineOrders,start,end,q.estimate===true,onLine);
   const tickets=[...cafeData.tickets,...onlineData.tickets],products=[...cafeData.products,...onlineData.products];
   const rows=combineDays&&q.view==='daily'?dailyTotals(tickets):groupFacts(q.view==='products'?products:tickets,q.view),summary=tickets.length?tickets.reduce(sum,blank()):null;
   if(q.source==='all'&&!onlineAvailable&&summary){
    for(const k of ['count',...amountKeys]){
     summary[k]=null;
     if(combineDays&&q.view==='daily')for(const row of rows)row[k]=null;
    }
   }
   result={rows:rows.slice((q.page-1)*q.limit,q.page*q.limit),total:rows.length,summary};
   warnings.push('Çok ürünlü kafe indirimleri kuruşa kadar oransal dağıtılır. Ürün iadesi dağıtılamıyorsa ürün neti bilinmiyor olarak gösterilir; adisyon düzeyindeki tutar ayrı hesaplanır. Adetler brüt satış adedidir.');
  }
  return {generated_at,read_only:true,query:q,coverage,warnings,...result};
 }finally{cafe?.close();online?.close();}
}
