import {test,expect} from '@playwright/test';
const origin='http://127.0.0.1:'+(process.env.E2E_PORT||'3124');
test('management tools share the admin shell',async({page,context})=>{
  const response=await page.request.post('/api/auth/login',{headers:{Origin:origin},data:{username:'beyoglumutfagi@gmail.com',password:process.env.E2E_PASSWORD||'natura-e2e-local-12345'}});expect(response.ok()).toBeTruthy();
 await page.goto('/admin');
 const menu=page.getByRole('navigation',{name:'Ana menü'}).filter({visible:true});
 await expect(menu).toBeVisible();
 await page.evaluate(()=>{document.body.dataset.shell='active';});
 await menu.getByRole('button',{name:'AI Manager'}).click();
 await expect(page.locator('.closebook h1').first()).toHaveText('Finans');
 await page.locator('.ai-nav').getByText('Veri Kapsamı',{exact:true}).click();
 await expect(page.locator('.ai-nav [aria-current="page"]')).toHaveText('Veri Kapsamı');
 await expect(menu.getByRole('button',{name:'Yönetim Merkezi'})).toHaveCount(0);
 await page.getByRole('link',{name:'Finans',exact:true}).click();
 await expect(page.locator('.closebook h1').first()).toHaveText('Finans');
 await expect(page).toHaveURL(/\/admin\?section=management/);
 await expect(page.locator('body')).toHaveAttribute('data-shell','active');
 await expect(page.locator('.ai-nav [aria-current="page"]')).toHaveText('Finans');
 await page.locator('.ai-nav').getByText('Günlük Ciro',{exact:true}).click();
 await expect(page.locator('.ai-report')).toBeVisible();
 await page.goto('/admin?section=management');
 await expect(page.locator('.closebook h1').first()).toHaveText('Finans');
 await expect(page.locator('.ai-nav a')).toHaveCount(6);
 await page.goto('/ai-manager');
 await page.locator('.ai-nav').evaluate(el=>el.setAttribute('data-stable','yes'));
 await page.locator('.ai-nav').getByText('Finans',{exact:true}).click();
 await expect(page.locator('.closebook h1').first()).toHaveText('Finans');
 await expect(page.locator('.ai-nav')).toHaveAttribute('data-stable','yes');
 await page.locator('.ai-nav').getByText('Veri Kapsamı',{exact:true}).click();
 await expect(page.locator('.ai-report')).toBeVisible();
 await expect(page.locator('.ai-nav')).toHaveAttribute('data-stable','yes');
 await page.locator('.ai-nav').getByText('Finans',{exact:true}).click();
 await expect(page.locator('.closebook h1').first()).toHaveText('Finans');
 const activate=page.getByRole('button',{name:'Özel kapanışı etkinleştir'});
 if(await activate.isVisible())await activate.click();
 await expect(page.getByRole('button',{name:'Hareket ekle'})).toBeVisible();
 const headers={Origin:origin};
 const password=crypto.randomUUID();
 const user={name:'Kasa',username:'kasa',role:'cashier',is_active:true,password};
 expect((await page.request.post('/api/admin/users',{headers,data:user})).ok()).toBeTruthy();
 const book=await (await page.request.get('/api/ai-manager/debts')).json();
 const day=(await (await page.request.get('/api/quick-entry')).json()).day;
 expect((await page.request.post('/api/ai-manager/debts',{headers,data:{action:'staff',revision:book.revision,day,note:'PuantajDemo'}})).ok()).toBeTruthy();
 const till=await context.browser()!.newContext({baseURL:origin});
 try{
  const kiosk=await till.newPage();
  expect((await kiosk.request.post('/api/auth/login',{headers,data:{username:user.username,password}})).ok()).toBeTruthy();
  expect((await kiosk.request.get('/api/ai-manager/debts')).status()).toBe(403);
  expect((await kiosk.request.post('/api/ai-manager/debts',{headers,data:{action:'undo',index:0}})).status()).toBe(403);
  expect((await kiosk.request.get('/api/quick-entry')).status()).toBe(403);
  for(const action of ['staff','removeStaff'])
   expect((await kiosk.request.post('/api/quick-entry',{headers,data:{action,name:'PuantajDemo',revision:book.revision}})).status()).toBe(403);
    const data={type:'pay',id:crypto.randomUUID(),method:'Nakit',choice:'PuantajDemo',day,note:'',amount:'650'};
  expect((await kiosk.request.post('/api/quick-entry',{headers,data})).status()).toBe(403);
  expect((await kiosk.request.post('/api/quick-entry',{headers,data:{...data,type:'expense',choice:'Gıda'}})).status()).toBe(403);
  await kiosk.goto('/admin');
  await expect(kiosk.getByRole('button',{name:'Masalar'}).first()).toBeVisible();
  await expect(kiosk.getByRole('button',{name:'Hızlı Giriş',exact:true})).toHaveCount(0);
  await expect(kiosk.getByRole('button',{name:'AI Manager'})).toHaveCount(0);
  const manager=await context.newPage();
  manager.on('dialog',d=>d.accept());
  for(const [item,amount] of [['Gıda','86,25'],['PuantajDemo','650']]){
   await manager.goto(item==='Gıda'?'/admin?section=management':'/admin?section=spending');
   await expect(manager).toHaveURL(/section=management/);
   await expect(manager.getByRole('navigation',{name:'Ana menü'}).getByRole('button',{name:'Hızlı Giriş',exact:true})).toHaveCount(0);
   await expect(manager.getByRole('region',{name:'Harcama ve Personel',exact:true})).toBeVisible();
   if(item==='PuantajDemo')await manager.getByRole('button',{name:'Personel ücreti'}).click();
   else await expect(manager.getByRole('button',{name:'Banka',exact:true})).toHaveCount(0);
   await expect(manager.getByPlaceholder(/Firma veya fiş no/)).toHaveCount(0);
   const entry=manager.getByRole('region',{name:'Harcama ve Personel',exact:true});
   await entry.getByRole('button',{name:item,exact:true}).click();
   await entry.getByLabel('Tutar (TL)',{exact:true}).fill(amount);
   const saved=manager.waitForResponse(r=>r.url().endsWith('/api/quick-entry')&&r.request().method()==='POST');
   await manager.getByRole('button',{name:/^(Harcamayı|Ücreti) kaydet/}).click();
   expect((await saved).status()).toBe(200);
   await expect(entry.getByRole('status')).toContainText('Kaydedildi');
   await expect(entry.getByLabel('Tutar (TL)',{exact:true})).toHaveValue('');
  }
  const staffPanel=manager.getByRole('region',{name:'Harcama ve Personel',exact:true});
  await staffPanel.getByRole('button',{name:'Personel ekle',exact:true}).click();
  await staffPanel.getByLabel('Personel adı',{exact:true}).fill('Yardımcı E2E');
  await staffPanel.getByRole('button',{name:'Personeli kaydet',exact:true}).click();
  await expect(staffPanel.getByRole('button',{name:'Yardımcı E2E',exact:true})).toBeVisible();
  await staffPanel.getByRole('button',{name:'Yardımcı E2E personelini sil',exact:true}).click();
  await expect(staffPanel.getByRole('button',{name:'Yardımcı E2E',exact:true})).toHaveCount(0);
  await staffPanel.getByRole('button',{name:'PuantajDemo personelini sil',exact:true}).click();
  await expect(staffPanel.getByRole('button',{name:'PuantajDemo',exact:true})).toHaveCount(0);
  const retained=await(await manager.request.get('/api/ai-manager/debts')).json();
  expect(retained.lines.filter((l:any)=>l.name==='PuantajDemo'&&l.kind==='Ücret'&&!l.voided)).toHaveLength(1);
  expect(retained.lines.find((l:any)=>l.name==='PuantajDemo'&&l.kind==='Ücret').amount).toBe(65000);
  await manager.reload();
  await staffPanel.getByRole('button',{name:'Personel ücreti',exact:true}).click();
  await expect(staffPanel.getByRole('button',{name:'PuantajDemo',exact:true})).toHaveCount(0);
  await staffPanel.getByRole('button',{name:'Personel ekle',exact:true}).click();
  await staffPanel.getByLabel('Personel adı',{exact:true}).fill('PuantajDemo');
  await staffPanel.getByRole('button',{name:'Personeli kaydet',exact:true}).click();
  await expect(staffPanel.getByRole('button',{name:'PuantajDemo',exact:true})).toHaveCount(1);
  for(const width of [390,320,1440]){
   await manager.setViewportSize({width,height:1000});
   await expect(manager.getByRole('region',{name:'Harcama ve Personel',exact:true})).toBeVisible();
   expect(await manager.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
   const entry=manager.getByRole('region',{name:'Harcama ve Personel',exact:true});
   expect(await entry.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBeTruthy();
  }
  // The embedded payment form must not leak into read-only report tabs.
  await manager.getByRole('button',{name:'Kasa hareketleri',exact:true}).click();
  await expect(manager.getByRole('region',{name:'Harcama ve Personel',exact:true})).not.toBeVisible();
  await manager.getByRole('button',{name:'Kasa girişi',exact:true}).click();
  await expect(manager.getByRole('region',{name:'Harcama ve Personel',exact:true})).toBeVisible();
  await manager.close();
  const updated=await (await page.request.get('/api/ai-manager/debts')).json();
  expect(updated.expenses.at(-1)).toMatchObject({enteredBy:'beyoglumutfagi@gmail.com',amount:8625});
  expect(updated.lines.filter((l:any)=>l.kind==='Ücret').at(-1)).toMatchObject({kind:'Ücret',amount:65000});
 }finally{await till.close()}
 const add=page.getByRole('button',{name:'Hareket ekle'});
 await expect(add).toBeVisible();
 await page.getByLabel('Online (TL)',{exact:true}).fill('123,45');
 await add.click();
 await expect(page.getByText('Gün açık',{exact:false}).first()).toBeVisible();
 await expect(page.locator('.fin-summary').first()).toContainText('123,45');
 await page.getByLabel('Yemek Kartı (TL)',{exact:true}).fill('100');
 await add.click();
 await expect(page.locator('.cb-total').first()).toContainText('223,45');
 page.once('dialog',dialog=>dialog.accept());
 await page.getByRole('button',{name:'Günü kapat'}).click();
 await expect(page.getByText(/Gün kapalı/).first()).toBeVisible();
 await expect(add).toHaveCount(0);
 await page.getByRole('button',{name:'Kasa hareketleri'}).click();
 await expect(page.getByText('Beklenen kasa',{exact:false}).first()).toBeVisible();
 await expect(page.locator('summary').filter({hasText:'Personel ekle'})).toHaveCount(0);
 const report=page.getByRole('region',{name:'Ödeme dökümü'});
 await expect(report.getByLabel('Başlangıç tarihi')).toHaveValue(day);
 await expect(report.getByLabel('Bitiş tarihi')).toHaveValue(day);
 await expect(report).toContainText('PuantajDemo');
 await expect(report).toContainText('Gıda');
 await report.getByLabel('Başlangıç tarihi').fill('2000-01-01');
 await report.getByLabel('Bitiş tarihi').fill('2000-01-01');
 await expect(report).toContainText('Bu aralıkta kayıt yok');
 await report.getByRole('button',{name:'Bugün'}).click();
 await expect(report).toContainText('PuantajDemo');
 await expect(page.getByRole('button',{name:'Vadeli alışlar'})).toHaveCount(0);
 const addDebt={action:'add',text:'100 TestSupplierA\n200 TestSupplierB'};
 for(const action of ['add','excludeOpening','restoreOpening']){
   expect((await page.request.post('/api/ai-manager/debts',{headers,data:{...addDebt,action}})).status()).toBe(403);
 }
 // Existing balances are read-only fixtures because creation is disabled.
 await page.route('**/api/ai-manager/debts?day=*',async route=>{
   const response=await route.fetch();
   const ledger=await response.json();
   await route.fulfill({response,json:{...ledger,order:[1,0],rows:[
     {name:'TestSupplierA',amount:10000,paid:10000},
     {name:'TestSupplierB',amount:20000,paid:5000,color:'red'}
   ]}});
 });
 await page.getByRole('button',{name:'Devreden borçlar'}).click();
 await expect(page.locator('summary').filter({hasText:'TestSupplierB'})).toContainText('Acil');
 await expect(page.getByText(/Takip dışı kayıtlar|Borç ekle/)).toHaveCount(0);
 await expect(page.locator('summary').filter({hasText:'TestSupplierB'})).toContainText('150');
 await expect(page.getByText(/TestSupplierA/)).toHaveCount(0);
 expect(context.pages()).toHaveLength(1);
});
