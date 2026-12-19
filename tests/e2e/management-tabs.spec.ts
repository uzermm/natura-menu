import {test,expect} from '@playwright/test';
const origin='http://127.0.0.1:'+(process.env.E2E_PORT||'3124');
test('management tools share the admin shell',async({page,context})=>{
  const response=await page.request.post('/api/auth/login',{headers:{Origin:origin},data:{username:'beyoglumutfagi@gmail.com',password:process.env.E2E_PASSWORD||'natura-e2e-local-12345'}});expect(response.ok()).toBeTruthy();
 await page.goto('/admin');
 const menu=page.getByRole('navigation',{name:'Ana menü'}).filter({visible:true});
 await expect(menu).toBeVisible();
 await page.evaluate(()=>{document.body.dataset.shell='active';});
 await menu.getByRole('button',{name:'AI Manager'}).click();
 await expect(page.locator('.ai-report')).toBeVisible();
 await page.locator('.ai-nav').getByText('Veri Kapsamı',{exact:true}).click();
 await expect(page.locator('.ai-nav [aria-current="page"]')).toHaveText('Veri Kapsamı');
 await menu.getByRole('button',{name:'Yönetim Merkezi'}).click();
 await expect(page.locator('.closebook h1').first()).toHaveText('Yönetim Merkezi');
 await expect(page).toHaveURL(/\/admin\?section=management/);
 await expect(page.locator('body')).toHaveAttribute('data-shell','active');
 expect(context.pages()).toHaveLength(1);
});