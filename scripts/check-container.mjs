// CI-only smoke test. Creates and removes its own disposable Docker resources.
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import assert from 'node:assert/strict';
import { checkPos } from './check-pos.mjs';
const suffix=randomBytes(6).toString('hex'),name=`natura-ci-${suffix}`,volume=`${name}-data`;
const password=randomBytes(24).toString('base64url'),secret=randomBytes(32).toString('hex');
const origin='https://natura.example',base='http://127.0.0.1:3000';let cookie='';
const docker=(...args)=>execFileSync('docker',args,{encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
async function ready(){for(let attempt=0;attempt<45;attempt++){try{if((await fetch(`${base}/api/health`)).ok)return;}catch{}await new Promise(r=>setTimeout(r,1000));}throw new Error('Container did not become healthy.');}
async function request(url,body,method=body?'POST':'GET'){
 if(body&&method==='POST'&&cookie){if(url==='/api/admin/settings'){const latest=await request('/api/admin/state');body={...body,version:latest.data.settings.version};}if(url==='/api/admin/items'&&body.id){const latest=await request('/api/admin/state');const item=latest.data.categories.flatMap(c=>c.items).find(i=>i.id===body.id);body={...body,version:item?.version};}}
 const response=await fetch(base+url,{method,headers:{Origin:origin,...(cookie?{Cookie:cookie}:{}),...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined,redirect:'manual'});
 const text=await response.text();let data;try{data=JSON.parse(text);}catch{data=text;}return {status:response.status,data,headers:response.headers};
}
try {
 docker('volume','create',volume);
 const common=['-p','127.0.0.1:3000:3000','--mount',`type=volume,source=${volume},target=/app/data`,'-e','ONLINE_DATA_DIR=/app/data/online','-e','ONLINE_BACKGROUND=0','-e',`APP_URL=${origin}`,'-e',`ADMIN_PASSWORD=${password}`,'-e',`SESSION_SECRET=${secret}`];
 // Production must reject an empty volume. Bootstrap only this disposable fixture,
 // then run all checks and the restart with the normal existing-data guard enabled.
 assert.throws(()=>docker('run','--rm',...common,'natura-menu:ci'),/Mevcut veri dosyası bulunamadı/);
 docker('run','-d','--name',name,...common,'-e','REQUIRE_EXISTING_DATA=0','natura-menu:ci');
 await ready();docker('rm','-f',name);
 docker('run','-d','--name',name,...common,'natura-menu:ci');
 await ready();
 const menu=await request('/');assert.equal(menu.status,200);assert.doesNotMatch(menu.data,/WhatsApp|Sepetim|Siparişini oluştur|sepete ekle/);
 assert.equal((await request('/api/order',{lines:[]})).status,404);
 assert.equal((await request('/api/admin/state')).status,401);
 assert.equal((await request('/api/admin/ai-bridge')).status,401);
 const login=await request('/api/auth/login',{username:'beyoglumutfagi@gmail.com',password});assert.equal(login.status,200);cookie=login.headers.getSetCookie().find(c=>c.startsWith('natura_session=')).split(';')[0];
 const state=(await request('/api/admin/state')).data;
 const bridge=await request('/api/admin/ai-bridge');assert.equal(bridge.status,200);assert.equal(bridge.data.enabled,false);assert.equal(bridge.data.commands_enabled,false);
 // Exercise the native report worker from the actual standalone Docker image.
 const ownerCookie=cookie,aiPassword=randomBytes(18).toString('base64url');
 assert.equal((await request('/api/admin/users',{name:'AI Smoke',username:'ci.ai.manager',role:'ai_manager',is_active:true,password:aiPassword})).status,200);
 const aiLogin=await request('/api/auth/login',{username:'ci.ai.manager',password:aiPassword});assert.equal(aiLogin.status,200);cookie=aiLogin.headers.getSetCookie().find(c=>c.startsWith('natura_staff=')).split(';')[0];
 const report=await request('/api/ai-manager?view=menu');assert.equal(report.status,200);assert.equal(report.data.read_only,true);assert.ok(report.data.rows.length>0);
 assert.equal((await request('/api/pos')).status,403);assert.equal((await request('/online/api/state')).status,403);assert.equal((await request('/api/admin/items',{})).status,403);
 cookie=ownerCookie;
 const aiFixture=(await request('/api/admin/users')).data.find(user=>user.username==='ci.ai.manager');
 assert.ok(aiFixture);assert.equal((await request('/api/admin/users',{id:aiFixture.id},'DELETE')).status,200);
 assert.ok(state.categories.length>0);assert.ok(state.categories.flatMap(c=>c.items).length>0);
 const categoryButtons=[...menu.data.matchAll(/<button\b[^>]*aria-controls="category-products-[^"]+"[^>]*>/g)];
 assert.equal(categoryButtons.length,state.categories.filter(c=>c.is_active).length);
 assert.ok(categoryButtons.every(match=>match[0].includes('aria-expanded="false"')),'Every category must be collapsed on first load.');
 const generated=state.categories.flatMap(c=>c.items).filter(i=>i.image_url.startsWith('/menu/ai-'));
 assert.ok(generated.length>0);
 for(const item of generated){assert.equal(item.image_generated,true);for(const url of [item.image_url,item.image_url.replace('.webp','-sm.webp')]){const response=await fetch(base+url);assert.equal(response.status,200);assert.match(response.headers.get('content-type'),/image\/webp/);}}
 assert.equal(state.settings.campaign,null);assert.doesNotMatch(menu.data,/Her molanın|NATURA’YA HOŞ GELDİNİZ|aria-label="Kampanya"/);
 const business={...state.settings,table_count:30};
 assert.equal((await request('/api/admin/settings',business)).status,200);
 const product=state.categories.filter(c=>c.is_active).flatMap(c=>c.items).find(i=>i.is_active&&!i.sold_out&&i.image_url&&!i.variants.length&&i.price>1);
 const campaign={item_id:product.id,variant:'',price:Math.floor(product.price*.75),title:'Haftanın fırsatı'};
 assert.equal((await request('/api/admin/settings',{...business,campaign})).status,200);
 const promoted=(await request('/')).data;assert.match(promoted,/aria-label="Kampanya"/);assert.match(promoted,/Haftanın fırsatı/);assert.match(promoted,/<del aria-label="Menü fiyatı"/);assert.match(promoted,/<strong aria-label="Kampanya fiyatı"/);
 assert.equal((await request('/api/admin/settings',{...business,campaign:{...campaign,price:product.price}})).status,400);
 assert.equal((await request('/api/admin/items',{...product,sold_out:true})).status,200);
 assert.doesNotMatch((await request('/')).data,/aria-label="Kampanya"/);
 assert.equal((await request('/api/admin/items',product)).status,200);
 assert.equal((await request('/api/admin/settings',{...business,campaign:null})).status,200);
 assert.doesNotMatch((await request('/')).data,/aria-label="Kampanya"/);
 assert.equal((await request('/api/admin/settings',{...business,campaign})).status,200);
 for(const table of [0,-1,1.5,31])assert.equal((await request('/api/waiter',{table})).status,400);
 assert.equal((await request('/api/waiter',{table:1})).status,200);
 assert.equal((await request('/api/waiter',{table:1})).status,200); // Duplicate requests create only one call.
 assert.equal((await request('/api/admin/calls')).data.filter(c=>!c.resolved_at&&c.table_number===1).length,1);
 assert.equal((await request('/admin')).status,200); // Server -> Client serialization with a call present.
 assert.equal((await request('/admin/qr')).status,404);assert.equal((await request('/api/admin/qr?table=1')).status,404);
 const image=state.categories[0].items.find(i=>i.image_url).image_url;assert.equal((await fetch(base+image)).status,200);
 await request('/api/admin/settings',{...business,campaign:null});
 const posCheck=await checkPos({base,origin,adminCookie:cookie});
 await request('/api/admin/settings',{...business,campaign});
 assert.doesNotMatch(menu.data,/Yalnızca mevcut ürünleri göster/);
 const newPassword=randomBytes(6).toString('base64url'); // Exactly 8 characters.
 assert.equal((await request('/api/admin/password',{currentPassword:'incorrect',newPassword,confirmPassword:newPassword})).status,400);
 assert.equal((await request('/api/admin/password',{currentPassword:password,newPassword,confirmPassword:'mismatch'})).status,400);
 const changed=await request('/api/admin/password',{currentPassword:password,newPassword,confirmPassword:newPassword});assert.equal(changed.status,200);
 assert.equal((await request('/api/admin/state')).status,401,'Old sessions must be revoked.');
 cookie=changed.headers.getSetCookie().find(c=>c.startsWith('natura_session=')).split(';')[0];
 assert.equal((await request('/api/admin/state')).status,200);
 assert.equal((await request('/api/auth/login',{username:'beyoglumutfagi@gmail.com',password})).status,401);
 docker('restart',name);await ready();
 assert.equal((await request('/api/auth/login',{username:'beyoglumutfagi@gmail.com',password:newPassword})).status,200,'New password must survive restart.');
 assert.equal((await request(`/api/pos?ticket=${posCheck.ticketId}`)).data.status,'closed','Adisyon history must survive restart.');
 const after=(await request('/api/admin/state')).data;
 assert.equal(after.settings.table_count,30);assert.equal(after.calls.filter(c=>!c.resolved_at).length,1);assert.deepEqual(after.settings.campaign,campaign);
 console.log('PASS: Linux container, non-root volume writes, menu, login, removed QR screens, waiter call, restart persistence.');
} catch(error) {
 try {console.error(docker('logs',name));}catch{}
 throw error;
} finally {
 try{docker('rm','-f',name);}catch{}
 try{docker('volume','rm',volume);}catch{}
}
