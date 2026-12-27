import {createHash} from 'node:crypto';

export const headers=[["Gösterge","Değer"],["Gün","Kanal","Şube","Sipariş","Brüt TL","İndirim TL","İndirim sonrası TL","İade TL","Net TL"],["Gün","Saat","Kanal","Şube","Sipariş","Brüt TL","İndirim TL","İndirim sonrası TL","İade TL","Net TL"],["Dönem başı","Dönem sonu","Kanal","Şube","Ürün","Seçenek","Adet","Brüt TL","Net TL"],["Kategori","Ürün","Seçenek","Fiyat TL","Aktif","Tükendi"],["Gün","Durum","Nakit TL","Kart TL","Online yatan TL","Yemek kartı TL","Açılış TL","Nakit ödeme TL","Diğer net giriş TL","Beklenen TL","Sayılan TL","Sayım farkı TL","POS farkı TL"],["Gün","Kategori","Ödeme","Tutar TL"],["Gün","Personel kodu","Ödeme","Tutar TL"],["Kayıt","Tür","Alış günü","Vade","Başlangıç TL","Ödenen TL","Kalan TL"],["Gün","Kayıt","Ödeme","Tutar TL"],["Gün","Başlangıç","Bitiş","Durum","Çocuk","Yetişkin"]];
headers[1].push('Tahmini online hakediş TL (%62)','Panel indirimi TL','Hesap kaynağı');
headers[2].push('Tahmini online hakediş TL (%62)','Panel indirimi TL','Hesap kaynağı');
function estimateCells(r){
 if(!r.channel?.startsWith('ONLINE:'))return [null,null,null];
 if(payout(r)!=null)return [payout(r),tl(r.discount),'Kampanya sonrası'];
 if(!Number.isSafeInteger(r.panelDiscount)||!Number.isSafeInteger(r.gross)||r.gross<r.panelDiscount)return [null,null,'Eksik bilgi'];
 return [payout({...r,discount:r.panelDiscount,after_discount:r.gross-r.panelDiscount}),tl(r.panelDiscount),'Panel tahmini · indirim detayı eksik'];
}
export function payout(r){
 if(!r.channel?.startsWith('ONLINE:')||!Number.isSafeInteger(r.after_discount)||!Number.isSafeInteger(r.discount)||r.after_discount<0)return null;
 return Math.round(r.after_discount*62/100)/100;
}
const hash=value=>createHash('sha256').update(value).digest('hex');
export const expectedClient=id=>typeof id==='string'&&hash(id)==='f86e45e3a5de699d8890ce933bc3b726183167d66971d9b68d937e407a5c583e';
export function privateOnly(acl,email){
 const p=acl.permissions;
 return !acl.nextPageToken&&p?.length===2&&p.every(r=>r.type==='user'&&!r.deleted&&r.emailAddress)
  &&p.some(r=>r.role==='owner'&&hash(r.emailAddress.toLowerCase())==='8fab0848b24ec9dc5b70ca99e11eab007fcde3f55c6c6e5df42d0839ef37d58d')
  &&p.some(r=>r.role==='writer'&&r.emailAddress===email);
}
const tl=n=>Number.isSafeInteger(n)?n/100:null;
const channel=r=>[r.channel?.startsWith('ONLINE:')?'Online':r.channel,r.branch_name];
const totals=r=>[...channel(r),r.count,...[r.gross,r.discount,r.after_discount,r.refund,r.net].map(tl)];
export function tables({daily,hourly,products,menu,from,to,entries,book,events,flow}){
 const c=daily.coverage.online;
 const staff=new Map();
 const pay=[];
 for(const l of book.lines){
  if(!['Günlük ücret','Ücret','Avans'].includes(l.kind))continue;
  const key=l.name.trim().toLocaleLowerCase('tr');
  if(!staff.has(key))staff.set(key,'P'+(staff.size+1));
  if(!l.voided)pay.push([l.day,staff.get(key),l.method,tl(l.amount)]);
 }
 const days=[...new Set([...entries,...book.expenses,...book.payments,...book.lines.filter(l=>['Günlük ücret','Ücret','Avans','Giriş','Çıkış','Sayım'].includes(l.kind))].filter(r=>!r.voided).map(r=>r.day))].sort().reverse();
 const cash=days.map(day=>{
  const e=entries.find(r=>r.day===day),s=flow(book,entries,day);
  const expected=e?.opening!=null&&!s.unknown&&s.drawer!=null?e.opening+s.drawer:null;
  const pos=e?.sourceCash!=null&&e.sourceCard!=null?e.cash+e.card-e.sourceCash-e.sourceCard:null;
  return [day,!e?'Tahsilat girilmedi':e.open?'Açık':'Kapalı',...[e?.cash,e?.card,e?.online,e?.meal,e?.opening,s.cashOut,s.moves,expected,s.count,expected!=null&&s.count!=null?s.count-expected:null,pos].map(tl)];
 });
 return [
  [['Bağlantı','Aktarıldı'],['Son veri (İstanbul)',new Date().toLocaleString('tr-TR',{timeZone:'Europe/Istanbul'})],
   ['Satış dönemi',from+' – '+to],['Online kaynak',c.available?'Erişilebilir':'Veri yok'],['Online son güncelleme',c.last_success],
   ['Online ilk kayıt',c.earliest],['Online son kayıt',c.latest],['Kafe ilk kayıt',daily.coverage.cafe.earliest],
   ['Hakediş','Online kampanya sonrası tutarın %62’si. İndirim detayı eksikse paneldeki bilinen indirim kullanılır. Bilinmeyen tutar boş kalır. Tahsilata eklenmez.'],['Kapsam','Finans geçmişi ve yaklaşan etkinlikler. Boş tutarlar bilinmiyor.'],
   ['Uyarı','Online satış ile bankaya yatan parayı toplamayın. 22 Aralık 2026’dan itibaren son 7 finans kaydında güncel POS farkı, diğerlerinde kayıt anındaki fark gösterilir.'],
   ...daily.warnings.map(w=>['Satış notu',w])],
  daily.rows.map(r=>[r.date,...totals(r),...estimateCells(r)]),
  hourly.rows.map(r=>[r.date,r.hour,...totals(r),...estimateCells(r)]),
  products.rows.map(r=>[from,to,...channel(r),r.name,r.variant,r.quantity,tl(r.gross),tl(r.net)]),
  menu.rows.flatMap(r=>[{name:'',price:r.price},...r.variants].map(v=>[r.category_name,r.name,v.name,tl(v.price),r.active?'Evet':'Hayır',r.sold_out?'Evet':'Hayır'])),
  cash,book.expenses.filter(r=>!r.voided).map(r=>[r.day,r.category,r.method,tl(r.amount)]),pay,
  book.rows.flatMap((r,i)=>r.voided?[]:[['B'+(i+1),r.day?'Vadeli':'Devreden',r.day,r.due,tl(r.amount),tl(r.paid),tl(r.amount-r.paid)]]),
  book.payments.filter(r=>!r.voided).map(r=>[r.day,'B'+(r.index+1),r.method,tl(r.amount)]),
  events.map(r=>[r.date,r.start,r.end,r.status,r.children,r.adults])
 ];
}

export function requests(data){
 return data.flatMap((table,i)=>{
  const sheetId=5290+i,rows=[headers[i],...table].map(row=>({values:row.map(v=>v==null?{}:{
   userEnteredValue:typeof v==='number'?{numberValue:v}:{stringValue:String(v)}
  })}));
  const rowCount=Math.max(100,rows.length);
  return [{updateSheetProperties:{properties:{sheetId,gridProperties:{rowCount,...(i===1||i===2?{columnCount:headers[i].length}:{})}},fields:i===1||i===2?'gridProperties.rowCount,gridProperties.columnCount':'gridProperties.rowCount'}},
   {updateCells:{range:{sheetId,startRowIndex:0,endRowIndex:rowCount,startColumnIndex:0,endColumnIndex:headers[i].length},rows,fields:'userEnteredValue'}}];
 });
}

const lineColumns=['Ürün','Seçenek','Adet','Brüt TL','İndirim TL','İade TL','Net TL'];
headers.push(['Gün','Kanal','Şube',...lineColumns],['Gün','Saat','Kanal','Şube','Adisyon kodu',...lineColumns,'Hesaplama']);
export function productTables(lines){
 const groups=new Map(),detail=[];
 const cells=r=>[r.name,r.variant,r.quantity,tl(r.gross),tl(r.discount),tl(r.refund),tl(r.net)];
 for(const r of [...lines].sort((a,b)=>b.date.localeCompare(a.date)||b.hour-a.hour)){
  const key=JSON.stringify([r.date,r.channel,r.branch_name,r.name,r.variant]);
  const code=createHash('sha256').update(JSON.stringify([r.date,r.channel,r.branch_name,r.key])).digest('hex').slice(0,16);
  detail.push([r.date,r.hour,...channel(r),code,...cells(r),r.quality]);
  const group=groups.get(key);
  if(!group)groups.set(key,{...r});
  else for(const k of ['quantity','gross','discount','refund','net'])
   group[k]=group[k]==null||r[k]==null?null:group[k]+r[k];
 }
 return [[...groups.values()].map(r=>[r.date,...channel(r),...cells(r)]),detail];
}
export function newTabs(sheets){
 return ['Günlük ürün satışı','Adisyon detayları'].flatMap((title,i)=>{
  const sheetId=5301+i;
  const match=sheets.find(s=>s.properties.sheetId===sheetId||s.properties.title===title);
  if(!match)return [{addSheet:{properties:{sheetId,title}}}];
  if(match.properties.sheetId!==sheetId||match.properties.title!==title)throw Error('Sekme çakışması');
  return [];
 });
}
