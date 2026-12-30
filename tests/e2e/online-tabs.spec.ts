import {test,expect} from '@playwright/test';
const origin='http://127.0.0.1:'+(process.env.E2E_PORT||'3124');
const headers={Origin:origin};

test('Online groups orders and reviews without replacing the live order frame',async({page})=>{
 expect((await page.request.post('/api/auth/login',{headers,data:{username:'beyoglumutfagi@gmail.com',password:process.env.E2E_PASSWORD||'natura-e2e-local-12345'}})).ok()).toBeTruthy();
 await page.route('**/online/api/reviews**',route=>route.fulfill({json:{branches:[],pending:{}}}));
 try{
  await page.goto('/admin?section=onlineOrders');
  const tabs=page.getByRole('navigation',{name:'Online bölümleri',exact:true});
  const frameElement=page.locator('iframe[title="Online sipariş yönetimi"]');
  const frame=page.frameLocator('iframe[title="Online sipariş yönetimi"]');
  await expect(tabs.getByRole('button',{name:'Siparişler',exact:true})).toHaveAttribute('aria-pressed','true');
  await expect(page.locator('#admin-sidebar nav').getByRole('button',{name:'Yorumlar',exact:true})).toHaveCount(0);
  await expect(frame.locator('#ordersView')).toBeVisible();
  await frameElement.evaluate(el=>el.setAttribute('data-session-check','preserved'));
  await frame.locator('body').evaluate(el=>el.setAttribute('data-session-check','preserved'));
  for(const width of [1440,390,320]){
   await page.setViewportSize({width,height:900});
   await tabs.getByRole('button',{name:'Yorumlar',exact:true}).click();
   await expect(tabs.getByRole('button',{name:'Yorumlar',exact:true})).toHaveAttribute('aria-pressed','true');
   await expect(page).toHaveURL(/section=onlineReviews/);
   await expect(page.locator('#admin-sidebar nav button[title="Online"]')).toHaveAttribute('aria-current','page');
   await expect(frame.locator('#reviewsView')).toBeVisible();
   await expect(page.getByRole('button',{name:'Yazdırma seçenekleri',exact:true})).toHaveCount(0);
   await expect(frameElement).toHaveAttribute('data-session-check','preserved');
   await expect(frame.locator('body')).toHaveAttribute('data-session-check','preserved');
   expect(await tabs.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBeTruthy();
   expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
   await tabs.getByRole('button',{name:'Siparişler',exact:true}).click();
   await expect(frame.locator('#ordersView')).toBeVisible();
   await expect(frameElement).toHaveAttribute('data-session-check','preserved');
  }
  await page.goto('/admin?section=onlineReviews');
  await expect(frame.locator('#reviewsView')).toBeVisible();
  await expect(tabs.getByRole('button',{name:'Yorumlar',exact:true})).toHaveAttribute('aria-pressed','true');
 }finally{await page.unrouteAll({behavior:'wait'});}
});

test('cashiers keep review access while kitchen users remain restricted to orders',async({request,browser})=>{
 expect((await request.post('/api/auth/login',{headers,data:{username:'beyoglumutfagi@gmail.com',password:process.env.E2E_PASSWORD||'natura-e2e-local-12345'}})).ok()).toBeTruthy();
 for(const role of ['cashier','kitchen']){
  const username='online.tabs.'+role+'.'+crypto.randomUUID().slice(0,8),password=crypto.randomUUID();
  expect((await request.post('/api/admin/users',{headers,data:{username,name:'Online Sekme Testi',password,role,is_active:true}})).ok()).toBeTruthy();
  const users=await(await request.get('/api/admin/users')).json(),user=users.find((u:{username:string})=>u.username===username);
  const context=await browser.newContext({baseURL:origin});
  try{
   expect((await context.request.post('/api/auth/login',{headers,data:{username,password}})).ok()).toBeTruthy();
   if(role==='kitchen')expect((await context.request.get('/online/api/reviews')).status()).toBe(403);
   const page=await context.newPage();
   await page.route('**/online/api/reviews**',route=>route.fulfill({json:{branches:[],pending:{}}}));
   await page.goto('/admin?section=onlineReviews');
   const tabs=page.getByRole('navigation',{name:'Online bölümleri',exact:true});
   const frame=page.frameLocator('iframe[title="Online sipariş yönetimi"]');
   if(role==='cashier'){
    await expect(tabs.getByRole('button',{name:'Yorumlar',exact:true})).toBeVisible();
    await expect(frame.locator('#reviewsView')).toBeVisible();
    await tabs.getByRole('button',{name:'Siparişler',exact:true}).click();
    await expect(frame.locator('#ordersView')).toBeVisible();
   }else{
    await expect(tabs).toHaveCount(0);
    await expect(page.locator('#admin-sidebar')).toHaveCount(0);
    await expect(frame.locator('#ordersView')).toBeVisible();
    await expect(frame.locator('#reviewsView')).toBeHidden();
   }
   await page.unrouteAll({behavior:'wait'});
  }finally{
   await context.close();
   expect((await request.delete('/api/admin/users',{headers,data:{id:user.id}})).ok()).toBeTruthy();
  }
 }
});
