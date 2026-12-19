import {test,expect} from '@playwright/test';
const origin='http://127.0.0.1:'+(process.env.E2E_PORT||'3124');
test('organization panel calculates example, saves, survives reload, and fits desktop/mobile',async({page,browser})=>{
 const login=await page.request.post('/api/auth/login',{headers:{Origin:origin},data:{username:'beyoglumutfagi@gmail.com',password:process.env.E2E_PASSWORD||'natura-e2e-local-12345'}});expect(login.ok()).toBeTruthy();
 const guest=await browser.newContext({baseURL:origin});try{expect((await guest.request.get('/api/organizations')).status()).toBe(401);}finally{await guest.close();}
 await page.setViewportSize({width:1440,height:900});await page.goto('/admin?section=organizations');await expect(page.getByRole('heading',{name:'Organizasyonlar',exact:true})).toBeVisible();
 await expect(page.getByText(/Google Takvim ·\s*Kurulum bekliyor/)).toBeVisible();
 await page.getByRole('button',{name:'Yeni Organizasyon'}).click();const dialog=page.getByRole('dialog');
 await expect(page.getByRole('button',{name:'Fiyat Şablonları',exact:true})).toHaveCount(0);await expect(dialog.getByLabel('Başlık / Organizasyon Adı')).toHaveCount(0);await expect(dialog.getByLabel('Müşterinin Getirecekleri')).toHaveCount(0);await expect(dialog.getByLabel('Kişi Baremine Göre Ücret')).toHaveCount(0);await expect(dialog.getByLabel('Durum',{exact:true})).toHaveCount(0);await expect(dialog.getByLabel('İndirim',{exact:true})).toHaveCount(0);await expect(dialog.getByLabel('İndirim Türü',{exact:true})).toHaveCount(0);await expect(dialog.getByLabel('Ekstra Tüketimler / Teklife Dahil Olmayanlar',{exact:true})).toHaveCount(0);
 for(const label of ['Çocuk','Yetişkin','Servis / Organizasyon Bedeli (TL)']){const input=dialog.getByLabel(label,{exact:true});await expect(input).toHaveValue('');await input.fill('25');await input.fill('');await expect(input).toHaveValue('');}
 await dialog.getByLabel('Müşteri Adı',{exact:true}).fill('Ahmet Bey E2E');await dialog.getByLabel('Telefon Numarası').fill('0555 555 55 55');await dialog.getByLabel('Çocuk',{exact:true}).fill('10');await dialog.getByLabel('Yetişkin',{exact:true}).fill('30');await dialog.getByLabel('Servis / Organizasyon Bedeli (TL)').fill('5000');
 await dialog.getByRole('button',{name:'Özel Menü / Ek Hizmet'}).click();await dialog.getByLabel('Menü / Paket',{exact:true}).fill('Çocuk Menüsü');await dialog.getByLabel('Adet',{exact:true}).fill('10');await dialog.getByLabel('Birim TL',{exact:true}).fill('300');
 for(const [label,value] of [['Adet','10'],['Birim TL','300']]){const input=dialog.getByLabel(label,{exact:true});await input.fill('');await expect(input).toHaveValue('');await input.pressSequentially(value);await expect(input).toHaveValue(value);}
 await expect(dialog.getByText(/Teklif.*8.000/)).toBeVisible();await dialog.getByRole('button',{name:'Organizasyonu Kaydet'}).click();await expect(dialog).not.toBeVisible();await expect(page.getByRole('button').filter({hasText:'Ahmet Bey E2E'}).first()).toBeVisible();
 await page.reload();await expect(page.getByRole('button').filter({hasText:'Ahmet Bey E2E'}).first()).toBeVisible();
 await page.setViewportSize({width:390,height:844});await expect(page.getByRole('heading',{name:'Organizasyonlar',exact:true})).toBeVisible();expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await page.getByRole('button',{name:'Yeni Organizasyon'}).click();expect(await page.getByRole('dialog').evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);await page.getByRole('dialog').getByLabel('Müşteri Adı',{exact:true}).fill('Mobil Test');await page.keyboard.press('Escape');
});
test('organization has no deposit controls; linked POS accepts extras and settles normally',async({page})=>{
 const headers={Origin:origin};expect((await page.request.post('/api/auth/login',{headers,data:{username:'beyoglumutfagi@gmail.com',password:process.env.E2E_PASSWORD||'natura-e2e-local-12345'}})).ok()).toBeTruthy();
 const date=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Istanbul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 const v={id:crypto.randomUUID(),version:0,customer:'Kapora E2E',phone:'05555555555',kind:'Doğum Günü',title:'',date,start:'14:00',end:'17:00',children:10,adults:30,status:'confirmed',fee:500000,lines:[{id:crypto.randomUUID(),name:'Çocuk Menüsü',quantity:10,price:30000}],discountKind:'amount',discount:0,extras:'İçecekler',customerProvides:'Pasta',notes:''};
 expect((await page.request.post('/api/organizations',{headers,data:{organization:v}})).ok()).toBeTruthy();await page.setViewportSize({width:1440,height:1000});await page.goto('/admin?section=organizations');await page.getByRole('button').filter({hasText:'Kapora E2E'}).first().click();
 await expect(page.getByRole('button',{name:'Kapora Tahsil Et',exact:true})).toHaveCount(0);await expect(page.getByLabel('Kapora Tutarı (TL)')).toHaveCount(0);
 const before=await(await page.request.get('/api/organizations?id='+v.id)).json();const denied=await page.request.post('/api/organizations',{headers,data:{action:'deposit',request_id:crypto.randomUUID(),id:v.id,version:1,ticketVersion:null,day_id:before.day_id,amount:200000,method:'cash'}});expect(denied.status()).toBe(410);
 await page.getByRole('button',{name:'Organizasyon Adisyonunu Oluştur',exact:true}).click();await expect(page.getByRole('button',{name:'Adisyonu Aç · Ek Tüketim / Ödeme'})).toBeVisible();
 let f=await(await page.request.get('/api/organizations?id='+v.id)).json();expect(f.ticket.payments).toHaveLength(0);expect(f.ticket.remaining).toBe(800000);
 await page.screenshot({path:'test-results/organization-finance-desktop.png',animations:'disabled'});await page.getByRole('button',{name:'Adisyonu Aç · Ek Tüketim / Ödeme'}).click();await expect(page.getByText('Organizasyon / Servis Bedeli',{exact:true})).toBeVisible();
 const cat=await(await page.request.get('/api/pos/catalog')).json(),product=cat.categories.flatMap((c:any)=>c.items).find((i:any)=>i.is_active&&!i.sold_out&&!i.variants.length&&i.price>0);
 await page.getByPlaceholder(/Ürün ara/).fill(product.name);await page.getByRole('button',{name:new RegExp('masaya ekle$')}).first().click();await page.getByRole('button',{name:/Siparişi onayla/}).click();await expect(page.getByRole('button',{name:/Siparişi onayla/})).toHaveCount(0);
 f=await(await page.request.get('/api/organizations?id='+v.id)).json();expect(f.ticket.total).toBe(800000+product.price);expect(f.ticket.payments).toHaveLength(0);
 const paid=await page.request.post('/api/pos',{headers,data:{request_id:crypto.randomUUID(),command:{action:'pay',ticket_id:f.ticket.id,version:f.ticket.version,amount:f.ticket.remaining,method:'card',reference:'Organizasyon kalan',close:true}}});expect(paid.ok(),await paid.text()).toBeTruthy();
 f=await(await page.request.get('/api/organizations?id='+v.id)).json();expect(f.ticket.status).toBe('closed');expect(f.ticket.remaining).toBe(0);expect(f.ticket.payments).toHaveLength(1);expect(f.depositPaid).toBe(0);
});
test('organization customer data is isolated from waiter, kitchen and AI accounts; cashier cannot configure pricing',async({request,browser})=>{
 const headers={Origin:origin};expect((await request.post('/api/auth/login',{headers,data:{username:'beyoglumutfagi@gmail.com',password:process.env.E2E_PASSWORD||'natura-e2e-local-12345'}})).ok()).toBeTruthy();
 for(const role of ['waiter','kitchen','ai_manager','cashier']){
  const username='org.'+role+'.'+Date.now(),password='org-test-account-12345';expect((await request.post('/api/admin/users',{headers,data:{name:'Ajanda Yetki Test',username,password,role,is_active:true}})).ok()).toBeTruthy();
  const users=await(await request.get('/api/admin/users')).json(),user=users.find((u:{username:string})=>u.username===username),context=await browser.newContext({baseURL:origin});
  try{expect((await context.request.post('/api/auth/login',{headers,data:{username,password}})).ok()).toBeTruthy();expect((await context.request.get('/api/organizations')).status()).toBe(role==='cashier'?200:403);expect((await context.request.get('/api/organizations?upcoming=1')).status()).toBe(role==='cashier'?200:403);expect((await context.request.post('/api/organizations',{headers,data:{action:'pricing',pricing:{version:0,rules:[]}}})).status()).toBe(403);expect((await context.request.post('/api/organizations',{headers:{Origin:'https://untrusted.example'},data:{}})).status()).toBe(403);}
  finally{await context.close();expect((await request.delete('/api/admin/users',{headers,data:{id:user.id}})).ok()).toBeTruthy();}
 }
});
