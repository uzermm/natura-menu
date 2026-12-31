import {test,expect} from '@playwright/test';
const origin='http://127.0.0.1:'+(process.env.E2E_PORT||'3124');
test('radio is idle until played, survives panel navigation, disconnects on stop and only appears for admin/cashier',async({page,browser})=>{
 await page.request.post('/api/auth/login',{headers:{Origin:origin},data:{username:'beyoglumutfagi@gmail.com',password:process.env.E2E_PASSWORD||'natura-e2e-local-12345'}});
 await page.addInitScript(()=>{(window as any).__radio={created:0,plays:0,src:''};(window as any).Audio=class{volume=1;preload='';onplaying:any;onwaiting:any;onerror:any;onended:any;constructor(){(window as any).__radio.created++;(window as any).__radio.audio=this;}set src(v:string){(window as any).__radio.src=v;}play(){(window as any).__radio.plays++;this.onplaying?.();return Promise.resolve();}pause(){}removeAttribute(){(window as any).__radio.src='';}load(){}};});
 await page.goto('/admin?section=onlineOrders');await expect(page.getByRole('button',{name:'Radyoyu başlat',exact:true})).toBeVisible();expect(await page.evaluate(()=>(window as any).__radio.created)).toBe(0);await page.locator('.header-radio').screenshot({path:'test-results/radio-panel.png'});
 await page.getByRole('button',{name:'Radyoyu başlat',exact:true}).click();await expect(page.locator('.header-radio').getByRole('status')).toContainText('Çalıyor');expect(await page.evaluate(()=>(window as any).__radio.plays)).toBe(1);
 await page.frameLocator('iframe[title="Online sipariş yönetimi"]').locator('body').evaluate(()=>parent.postMessage({type:'online:alert-sound',duration:1000},location.origin));await expect.poll(()=>page.evaluate(()=>(window as any).__radio.audio.muted)).toBe(true);await expect.poll(()=>page.evaluate(()=>(window as any).__radio.audio.muted)).toBe(false);
 if(await page.getByRole('button',{name:'Menüyü aç',exact:true}).isVisible())await page.getByRole('button',{name:'Menüyü aç',exact:true}).click();await page.locator('#admin-sidebar nav').getByRole('button',{name:'Hızlı Sipariş',exact:true}).click();expect(await page.evaluate(()=>(window as any).__radio.plays)).toBe(1);
 await page.getByRole('button',{name:'Radyoyu durdur',exact:true}).click();expect(await page.evaluate(()=>(window as any).__radio.src)).toBe('');await expect(page.locator('.header-radio').getByRole('status')).toHaveText('Kapalı');await page.keyboard.press('Escape');
 for(const role of ['cashier','waiter','kitchen']){const username='radio.'+role;const saved=await page.request.post('/api/admin/users',{headers:{Origin:origin},data:{name:username,username,role,password:'1234',is_active:true}});expect(saved.ok()).toBeTruthy();const ctx=await browser.newContext({baseURL:origin});try{await ctx.request.post('/api/auth/login',{headers:{Origin:origin},data:{username,password:'1234'}});const p=await ctx.newPage();await p.goto('/admin');await expect(p.getByRole('button',{name:'Radyoyu başlat',exact:true})).toHaveCount(role==='cashier'?1:0);}finally{await ctx.close();}}
});

test('radio recovers after repeated dropouts and network restoration without overriding stop or alert muting',async({page})=>{
 test.setTimeout(60000);
 expect((await page.request.post('/api/auth/login',{headers:{Origin:origin},data:{username:'beyoglumutfagi@gmail.com',password:process.env.E2E_PASSWORD||'natura-e2e-local-12345'}})).ok()).toBeTruthy();
 await page.addInitScript(()=>{
  const state={created:0,plays:0,online:true,src:'',audio:null as any};
  (window as any).__radioRecovery=state;
  Object.defineProperty(navigator,'onLine',{configurable:true,get:()=>state.online});
  (window as any).Audio=class{
   volume=1;muted=false;preload='';paused=true;readyState=4;
   onplaying:any;onwaiting:any;onstalled:any;onerror:any;onended:any;onpause:any;ontimeupdate:any;
   constructor(){state.created++;state.audio=this;}
   set src(value:string){state.src=value;}
   play(){state.plays++;this.paused=false;this.onplaying?.();return Promise.resolve();}
   pause(){this.paused=true;this.onpause?.();}
   removeAttribute(){state.src='';}
   load(){}
  };
 });
 await page.goto('/admin?section=onlineOrders');
 const radio=page.getByLabel('Kafe radyosu',{exact:true});
 await page.getByRole('button',{name:'Radyoyu başlat',exact:true}).click();
 await expect(radio.getByRole('status')).toHaveText('Çalıyor');
 for(const expected of [2,3,4]){
  await page.evaluate(()=>{window.dispatchEvent(new CustomEvent('natura:alert-sound',{detail:{duration:30000}}));(window as any).__radioRecovery.audio.onerror?.();});
  await expect(radio.getByRole('status')).toHaveText('Yeniden bağlanıyor…');
  await expect.poll(()=>page.evaluate(()=>(window as any).__radioRecovery.created),{timeout:15000}).toBe(expected);
  await expect(radio.getByRole('status')).toHaveText('Çalıyor');
  expect(await page.evaluate(()=>(window as any).__radioRecovery.audio.muted)).toBe(true);
  await expect(page.getByRole('button',{name:'Radyoyu durdur',exact:true})).toBeVisible();
 }
 await page.evaluate(()=>{
  const s=(window as any).__radioRecovery;s.online=false;
  window.dispatchEvent(new Event('offline'));s.audio.onerror?.();
 });
 await expect(radio.getByRole('status')).toHaveText('İnternet bağlantısı bekleniyor…');
 const before=await page.evaluate(()=>(window as any).__radioRecovery.created);
 await page.evaluate(()=>{(window as any).__radioRecovery.online=true;window.dispatchEvent(new Event('online'));});
 await expect.poll(()=>page.evaluate(()=>(window as any).__radioRecovery.created)).toBe(before+1);
 await expect(radio.getByRole('status')).toHaveText('Çalıyor');
 await page.getByRole('button',{name:'Radyoyu durdur',exact:true}).click();
 const stopped=await page.evaluate(()=>(window as any).__radioRecovery.created);
 await page.evaluate(()=>{window.dispatchEvent(new Event('online'));window.dispatchEvent(new Event('focus'));document.dispatchEvent(new Event('visibilitychange'));});
 await expect(radio.getByRole('status')).toHaveText('Kapalı');
 expect(await page.evaluate(()=>(window as any).__radioRecovery.created)).toBe(stopped);
 expect(await page.evaluate(()=>(window as any).__radioRecovery.src)).toBe('');
});
