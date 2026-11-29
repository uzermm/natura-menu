import {test,expect} from '@playwright/test';
test('health events refresh branch status without reading orders; real changes still refresh orders',async({page})=>{
 const origin='http://127.0.0.1:'+(process.env.E2E_PORT||'3124');await page.request.post('/api/auth/login',{headers:{Origin:origin},data:{username:'beyoglumutfagi@gmail.com',password:process.env.E2E_PASSWORD||'natura-e2e-local-12345'}});
 await page.addInitScript(()=>{class Feed{static OPEN=1;static CONNECTING=0;readyState=1;onopen:any;onmessage:any;constructor(url:string){if(url.endsWith('/api/online-events'))(window as any).__feed=this;queueMicrotask(()=>this.onopen?.());}addEventListener(){}close(){this.readyState=2;}};(window as any).EventSource=Feed;});
 let reads=0;await page.route('**/online/api/state',route=>{reads++;return route.fulfill({json:{user:{role:'admin'},accounts:[{id:'a',label:'Test',stores:[{id:'1',name:'Test'}],status:{state:'ok',lastSuccess:Date.now()}}],orders:[],interval:15}});});
 await page.goto('/admin?section=onlineOrders');const frame=page.frameLocator('iframe[title="Online sipariş yönetimi"]');await expect(frame.locator('#sidebarConnectionCount')).toHaveText('1/1');const before=reads;
 await frame.locator('body').evaluate(()=>{(window as any).__feed.onmessage({data:JSON.stringify({type:'health',statuses:{a:{state:'error',message:'Test connection',lastSuccess:Date.now()}}})});});
 await expect(frame.locator('#sidebarConnectionCount')).toHaveText('0/1');expect(reads).toBe(before);
 await frame.locator('body').evaluate(()=>{for(let i=0;i<3;i++)(window as any).__feed.onmessage({data:'{}'});});await expect.poll(()=>reads).toBe(before+1);await expect(frame.locator('#sidebarConnectionCount')).toHaveText('1/1');await page.unrouteAll({behavior:'wait'});
});
