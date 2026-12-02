import {test,expect} from '@playwright/test';
test('daily cash separates remaining open tables and fits compact mobile and desktop cards',async({page})=>{
 const origin='http://127.0.0.1:'+(process.env.E2E_PORT||'3124');await page.request.post('/api/auth/login',{headers:{Origin:origin},data:{username:'beyoglumutfagi@gmail.com',password:process.env.E2E_PASSWORD||'natura-e2e-local-12345'}});
 const catalog=await(await page.request.get('/api/pos/catalog')).json(),item=catalog.categories.flatMap((c:any)=>c.items).find((i:any)=>i.is_active&&!i.sold_out&&!i.variants.length&&i.price>0);
 const post=async(command:unknown)=>{const r=await page.request.post('/api/pos',{headers:{Origin:origin},data:{request_id:crypto.randomUUID(),command}});expect(r.ok(),await r.text()).toBeTruthy();return r.json();};
 let ticket=await post({action:'open_order',table:33,lines:[{item_id:item.id,quantity:4,variant:'',note:''}]});ticket=await post({action:'pay',ticket_id:ticket.id,version:ticket.version,method:'cash',amount:item.price,reference:'',close:false});
 const day=(await(await page.request.get('/api/pos/day')).json()).day;expect(day.open_tables_total).toBe(item.price*3);expect(day.open_tables_count).toBe(1);
 const money=(v:number)=>new Intl.NumberFormat('tr-TR',{style:'currency',currency:'TRY',maximumFractionDigits:v%100?2:0}).format(v/100);
 for(const width of [1440,390,320]){await page.setViewportSize({width,height:900});await page.goto('/admin?section=summary');const cards=page.getByLabel('Günlük kasa özeti',{exact:true});await expect(cards).toBeVisible();await expect(page.getByLabel('Açık masalar toplamı',{exact:true})).toContainText(money(item.price*3));await expect(page.getByLabel('Genel toplam toplamı',{exact:true})).toContainText(money(day.cash+day.card+day.meal_card+day.account+day.open_tables_total));expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();await page.screenshot({path:'test-results/daily-cash-'+width+'.png'});}
 await post({action:'pay',ticket_id:ticket.id,version:ticket.version,method:'cash',amount:ticket.remaining,reference:'',close:true});
});
