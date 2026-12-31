import {test,expect} from '@playwright/test';
const origin='http://127.0.0.1:'+(process.env.E2E_PORT||'3124'),password=process.env.E2E_PASSWORD||'natura-e2e-local-12345';
test('store closing options require explicit confirmation and manual opening cancels the timer',async({page})=>{
 expect((await page.request.post('/api/auth/login',{headers:{Origin:origin},data:{username:'beyoglumutfagi@gmail.com',password}})).status()).toBe(200);await page.setViewportSize({width:390,height:844});let status='OPEN',closure:any=null,sends=0;
 await page.route('**/online/api/state',async route=>{const response=await route.fetch(),data=await response.json();data.accounts=[{id:'status',label:'Beyoğlu',stores:[{id:'1',name:'Beyoğlu Mutfağı'}],environment:'prod',status:{state:'ok',lastSuccess:Date.now()},closures:closure?{'status:1':closure}:{},restaurantInfo:{checkedAt:Date.now(),error:'',stores:[{id:'1',name:'Beyoğlu Mutfağı',workingStatus:status,workingHours:[]}]}}];data.orders=[];await route.fulfill({response,json:data});});
 await page.route('**/api/admin/restaurant-status**',async route=>{if(route.request().method()==='GET')return route.fulfill({json:{workingStatus:status,version:'a'.repeat(64),closure}});const body=route.request().postDataJSON();sends++;expect(body.confirm).toBe(true);expect(body.branchId).toBe('status:1');if(sends===1){expect(body.status).toBe('CLOSED');expect(body.minutes).toBe(30);closure={state:'closed',until:Date.now()+1800000,error:''};}else{expect(body.status).toBe('OPEN');expect(body.minutes).toBeNull();closure={state:'completed',until:null,error:''};}status=body.status;await route.fulfill({json:{workingStatus:status,version:'b'.repeat(64),closure,verified:true,message:status==='CLOSED'?'30 dakika kapatıldı.':'Mağaza Trendyol’da açıldı.'}});});
 await page.goto('/admin?section=onlineOrders');await page.getByRole('button',{name:'Beyoğlu Mutfağı bağlantı ayrıntıları',exact:true}).click();await page.getByRole('button',{name:'Mağazayı Kapat',exact:true}).click();await expect(page.getByRole('radio')).toHaveCount(4);await expect(page.getByRole('radio',{name:'15 dakika kapat',exact:true})).toBeChecked();await page.getByRole('radio',{name:'30 dakika kapat',exact:true}).check();expect(sends).toBe(0);await page.getByRole('button',{name:'Onayla ve Kapat',exact:true}).click();await expect(page.getByRole('status')).toContainText('30 dakika kapatıldı.');await expect(page.getByRole('button',{name:'Mağazayı Aç',exact:true})).toBeVisible();expect(sends).toBe(1);await page.getByRole('button',{name:'Mağazayı Aç',exact:true}).click();await page.getByRole('button',{name:'Onayla ve Aç',exact:true}).click();await expect(page.getByRole('status')).toContainText('Mağaza Trendyol’da açıldı.');expect(sends).toBe(2);await page.unrouteAll({behavior:'wait'});
});
test('cashier can open and close stores with confirmation while schedule settings stay admin-only',async({page,browser})=>{
 const headers={Origin:origin},username='status.cashier.'+crypto.randomUUID().slice(0,8),pass='status-test-12345';
 expect((await page.request.post('/api/auth/login',{headers,data:{username:'beyoglumutfagi@gmail.com',password}})).status()).toBe(200);
 expect((await page.request.post('/api/admin/users',{headers,data:{name:'Status cashier',username,role:'cashier',password:pass,is_active:true}})).ok()).toBe(true);
 const users=await(await page.request.get('/api/admin/users')).json(),user=users.find((u:{username:string})=>u.username===username);
 const context=await browser.newContext({baseURL:origin});
 try{
  expect((await context.request.post('/api/auth/login',{headers,data:{username,password:pass}})).status()).toBe(200);
  // Missing branches stop before any Trendyol request; 404 proves the real route admitted the cashier.
  const missing='permission-check-missing:987654321';
  expect((await context.request.get('/api/admin/restaurant-status?branchId='+missing)).status()).toBe(404);
  const command={branchId:missing,status:'CLOSED',minutes:15,confirm:true,requestId:crypto.randomUUID(),version:'a'.repeat(64)};
  expect((await context.request.post('/api/admin/restaurant-status',{headers,data:command})).status()).toBe(404);
  expect((await context.request.post('/api/admin/restaurant-status',{headers:{Origin:'https://untrusted.example'},data:command})).status()).toBe(403);
  expect((await context.request.get('/api/admin/restaurant-hours?branchId='+missing)).status()).toBe(403);
  expect((await context.request.post('/api/admin/restaurant-hours',{headers,data:{branchId:missing,hours:[],confirm:true}})).status()).toBe(403);
  const p=await context.newPage();let status='OPEN',sends=0,closure:any=null;
  await p.route('**/online/api/state',async route=>{
   const response=await route.fetch(),data=await response.json();
   data.accounts=[{id:'status',label:'Beyoğlu',stores:[{id:'1',name:'Beyoğlu Mutfağı'}],environment:'prod',status:{state:'ok',lastSuccess:Date.now()},closures:closure?{'status:1':closure}:{},restaurantInfo:{checkedAt:Date.now(),error:'',stores:[{id:'1',name:'Beyoğlu Mutfağı',workingStatus:status,workingHours:[]}]}}];data.orders=[];
   await route.fulfill({response,json:data});
  });
  await p.route('**/api/admin/restaurant-status**',async route=>{
   if(route.request().method()==='GET')return route.fulfill({json:{workingStatus:status,version:'a'.repeat(64),closure}});
   const body=route.request().postDataJSON();expect(body.confirm).toBe(true);expect(body.branchId).toBe('status:1');expect(body.requestId).toBeTruthy();sends++;
   if(body.status==='CLOSED'){expect(body.minutes).toBe(15);closure={state:'closed',until:Date.now()+900000,error:''};}
   else{expect(body.status).toBe('OPEN');expect(body.minutes).toBeNull();closure={state:'completed',until:null,error:''};}
   status=body.status;
   await route.fulfill({json:{workingStatus:status,version:'b'.repeat(64),closure,verified:true,message:status==='CLOSED'?'15 dakika kapatıldı.':'Mağaza Trendyol’da açıldı.'}});
  });
  await p.goto('/admin?section=onlineOrders');
  for(const width of [1440,390]){
   await p.setViewportSize({width,height:900});
   await p.getByRole('button',{name:'Beyoğlu Mutfağı bağlantı ayrıntıları',exact:true}).click();
   const dialog=p.getByRole('dialog',{name:'Beyoğlu Mutfağı',exact:true});
   await expect(dialog.getByRole('button',{name:'Saatleri Düzenle',exact:true})).toHaveCount(0);
   const before=sends;
   await dialog.getByRole('button',{name:'Mağazayı Kapat',exact:true}).click();
   await expect(dialog.getByRole('radio',{name:'15 dakika kapat',exact:true})).toBeChecked();
   expect(sends).toBe(before);
   await dialog.getByRole('button',{name:'Onayla ve Kapat',exact:true}).click();
   await expect(dialog.getByRole('status')).toContainText('15 dakika kapatıldı.');
   await expect(dialog.getByRole('button',{name:'Mağazayı Aç',exact:true})).toBeVisible();
   expect(sends).toBe(before+1);
   await dialog.getByRole('button',{name:'Mağazayı Aç',exact:true}).click();
   expect(sends).toBe(before+1);
   await dialog.getByRole('button',{name:'Onayla ve Aç',exact:true}).click();
   await expect(dialog.getByRole('status')).toContainText('Mağaza Trendyol’da açıldı.');
   await expect(dialog.getByRole('button',{name:'Mağazayı Kapat',exact:true})).toBeVisible();
   expect(sends).toBe(before+2);
   expect(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
   await dialog.getByRole('button',{name:'Kapat',exact:true}).click();
  }
  await p.unrouteAll({behavior:'wait'});
 }finally{
  await context.close();
  expect((await page.request.delete('/api/admin/users',{headers,data:{id:user.id}})).ok()).toBe(true);
 }
});
test('unauthenticated users, waiters, kitchen and AI accounts cannot change store availability',async({page,browser})=>{
 const headers={Origin:origin},command={branchId:'permission-check-missing:987654321',status:'OPEN',minutes:null,confirm:true};
 expect((await page.request.post('/api/auth/login',{headers,data:{username:'beyoglumutfagi@gmail.com',password}})).status()).toBe(200);
 const guest=await browser.newContext({baseURL:origin});
 try{
  expect((await guest.request.get('/api/admin/restaurant-status?branchId='+command.branchId)).status()).toBe(401);
  expect((await guest.request.post('/api/admin/restaurant-status',{headers,data:command})).status()).toBe(401);
 }finally{await guest.close();}
 for(const role of ['waiter','kitchen','ai_manager']){
  const username='status.denied.'+role+'.'+crypto.randomUUID().slice(0,8),pass='status-test-12345';
  expect((await page.request.post('/api/admin/users',{headers,data:{name:'Status denied',username,role,password:pass,is_active:true}})).ok()).toBe(true);
  const users=await(await page.request.get('/api/admin/users')).json(),user=users.find((u:{username:string})=>u.username===username);
  const context=await browser.newContext({baseURL:origin});
  try{
   expect((await context.request.post('/api/auth/login',{headers,data:{username,password:pass}})).status()).toBe(200);
   expect((await context.request.get('/api/admin/restaurant-status?branchId='+command.branchId)).status()).toBe(403);
   expect((await context.request.post('/api/admin/restaurant-status',{headers,data:command})).status()).toBe(403);
  }finally{
   await context.close();
   expect((await page.request.delete('/api/admin/users',{headers,data:{id:user.id}})).ok()).toBe(true);
  }
 }
});
