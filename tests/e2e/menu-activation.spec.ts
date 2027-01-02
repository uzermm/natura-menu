import {test,expect} from '@playwright/test';
const origin='http://127.0.0.1:'+(process.env.E2E_PORT||'3124');
test('product activation is directly available on desktop/mobile and does not change QR visibility or prices',async({page})=>{
 const headers={Origin:origin};
 const password=process.env.E2E_PASSWORD;
 if(!password)throw Error('The browser test harness must provide E2E_PASSWORD.');
 expect((await page.request.post('/api/auth/login',{headers,data:{username:'beyoglumutfagi@gmail.com',password}})).ok()).toBeTruthy();
 const initial=await(await page.request.get('/api/admin/state')).json();
 const category=initial.categories.find((c:any)=>c.is_active&&c.qr_visible!==false);
 expect(category).toBeTruthy();
 const product={category_id:category.id,name:'Durum Kontrol '+crypto.randomUUID().slice(0,8),description:'Aktif/pasif test ürünü',price:12500,image_url:'',image_generated:false,display_order:9999,is_active:true,qr_visible:true,sold_out:false,featured:false,allergens:[],allergens_verified:false,tags:[],variants:[],original_price:null};
 const saved=await page.request.post('/api/admin/items',{headers,data:product});expect(saved.ok(),await saved.text()).toBeTruthy();const {id}=await saved.json();
 const read=async()=>{const data=await(await page.request.get('/api/admin/state')).json();return data.categories.flatMap((c:any)=>c.items).find((i:any)=>i.id===id);};
 try{
  await page.goto('/admin?section=menu');
  await page.getByRole('textbox',{name:'Kategori veya ürün ara',exact:true}).fill(product.name);
  const row=page.locator('article').filter({has:page.getByRole('heading',{name:product.name,exact:true})});
  for(const width of [1440,390,320]){
   await page.setViewportSize({width,height:900});
   const off=row.getByRole('button',{name:product.name+' ürününü pasif yap',exact:true});
   await expect(off).toBeVisible();await expect(off).toHaveAttribute('aria-pressed','true');await expect(off).toHaveText('Aktif');
   await off.click();
   const on=row.getByRole('button',{name:product.name+' ürününü aktif yap',exact:true});
   await expect(on).toHaveAttribute('aria-pressed','false');await expect(on).toHaveText('Pasif');
   expect(await read()).toMatchObject({is_active:false,qr_visible:true,price:12500,description:product.description});
   await on.click();await expect(off).toHaveAttribute('aria-pressed','true');
   expect(await read()).toMatchObject({is_active:true,qr_visible:true,price:12500});
   expect(await row.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBeTruthy();
   expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
  }
  // Full activation and QR-only visibility must remain independent settings.
  await row.getByRole('button',{name:product.name+' QR menüde gizle',exact:true}).click();
  await expect(row.getByRole('button',{name:product.name+' QR menüde göster',exact:true})).toBeVisible();
  expect(await read()).toMatchObject({is_active:true,qr_visible:false});
  await row.getByRole('button',{name:product.name+' ürününü pasif yap',exact:true}).click();
  await expect(row.getByRole('button',{name:product.name+' ürününü aktif yap',exact:true})).toBeVisible();
  expect(await read()).toMatchObject({is_active:false,qr_visible:false});
  await row.getByRole('button',{name:product.name+' ürününü aktif yap',exact:true}).click();
  await expect(row.getByRole('button',{name:product.name+' ürününü pasif yap',exact:true})).toBeVisible();
  expect(await read()).toMatchObject({is_active:true,qr_visible:false,price:12500,description:product.description});
 }finally{
  const item=await read();
  if(item)expect((await page.request.delete('/api/admin/items',{headers,data:{id,version:item.version}})).ok()).toBeTruthy();
 }
});
