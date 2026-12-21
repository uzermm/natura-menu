const encoder=new TextEncoder(),SESSION='__Host-om_session',TTL=12*3600000;
export const normalize=value=>String(value||'').normalize('NFKC').trim().toLocaleLowerCase('tr');
const error=(message,status=400)=>Object.assign(new Error(message),{status});
const hex=bytes=>Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
const digest=async value=>hex(await crypto.subtle.digest('SHA-256',encoder.encode(value)));
const cookie=(token,age=TTL/1000)=>`${SESSION}=${token}; Secure; HttpOnly; SameSite=Strict; Path=/; Max-Age=${age}`;
const tokenOf=request=>(request.headers.get('cookie')||'').split(';').map(v=>v.trim()).find(v=>v.startsWith(SESSION+'='))?.slice(SESSION.length+1)||'';
export function publicUser(user){return user?{id:user.id,username:user.username,role:user.role,enabled:!!user.enabled}:null;}
export function validUsername(value){const v=normalize(value);if(!/^[\p{L}\p{N}][\p{L}\p{N}._@+-]{0,253}$/u.test(v))throw error('Kullanıcı adı harf, rakam, nokta, alt çizgi veya tire içermelidir.');return v;}
async function derive(password,salt){const key=await crypto.subtle.importKey('raw',encoder.encode(password),'PBKDF2',false,['deriveBits']);return hex(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:encoder.encode(salt),iterations:100000},key,256));}
export async function credential(password,admin=false){if(typeof password!=='string'||password.trim().length<(admin?8:4)||password.length>128)throw error('Şifre '+(admin?8:4)+' ile 128 karakter arasında olmalıdır.');const salt=hex(crypto.getRandomValues(new Uint8Array(16)));return {algorithm:'PBKDF2-SHA256',salt,hash:await derive(password,salt)};}
async function matches(password,value){if(typeof password!=='string'||password.length>128)return false;const computed=await derive(password,value.salt);let difference=computed.length^value.hash.length;for(let i=0;i<computed.length;i++)difference|=computed.charCodeAt(i)^(value.hash.charCodeAt(i)||0);return difference===0;}
export function auth(env){const db=env.DB,prepare=(sql,...args)=>db.prepare(sql).bind(...args),first=(sql,...args)=>prepare(sql,...args).first(),run=(sql,...args)=>prepare(sql,...args).run();
 async function session(user,remember=false){const duration=remember?30*86400000:TTL;const token=(remember?'r':'')+hex(crypto.getRandomValues(new Uint8Array(32)));await run('INSERT INTO auth_sessions(id,user_id,version,expires_at) VALUES(?,?,?,?)',await digest(token),user.id,user.version,Date.now()+duration);return cookie(token,duration/1000);}
 async function current(request){const token=tokenOf(request);if(!/^r?[a-f0-9]{64}$/.test(token))return null;const row=await first('SELECT u.* FROM auth_sessions s JOIN auth_users u ON u.id=s.user_id WHERE s.id=? AND s.expires_at>? AND s.version=u.version AND u.enabled=1',await digest(token),Date.now());return row&&['admin','viewer'].includes(row.role)?row:null;}
 async function limit(key,max){const now=Date.now();const row=await first('INSERT INTO auth_attempts(key,count,expires_at) VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET count=CASE WHEN expires_at<=? THEN 1 ELSE count+1 END,expires_at=CASE WHEN expires_at<=? THEN excluded.expires_at ELSE expires_at END RETURNING count',await digest(key),now+900000,now,now);if(row.count>max)throw error('Çok fazla deneme. 15 dakika sonra tekrar deneyin.',429);}
 return {current,publicUser,async configured(){return !!await first("SELECT id FROM auth_users WHERE role='admin' LIMIT 1");},
 async setup(request,input){if(!request.headers.get('oai-authenticated-user-id')||request.headers.get('oai-authenticated-user-email')?.toLowerCase()!==env.OWNER_EMAIL?.toLowerCase())throw error('İlk yönetici hesabını yalnızca site sahibi oluşturabilir.',403);if(await this.configured())throw error('Yönetici hesabı zaten oluşturuldu.',409);const user={id:'owner',username:validUsername(input.username??input.email),role:'admin',credential:JSON.stringify(await credential(input.password,true)),enabled:1,version:1};try{await run('INSERT INTO auth_users(id,username,role,credential,enabled,version) VALUES(?,?,?,?,1,1)',user.id,user.username,user.role,user.credential);}catch{throw error('Yönetici hesabı zaten oluşturuldu.',409);}return session(user);},
 async login(request,input){const username=normalize(input.username),ip=request.headers.get('cf-connecting-ip')||'unknown';await limit('login-ip:'+ip,30);await limit('login-user:'+username,5);const row=await first('SELECT * FROM auth_users WHERE username=?',username);const c=row?JSON.parse(row.credential):{salt:'invalid-user-salt',hash:'0'.repeat(64)};const correct=await matches(input.password,c);if(!correct||!row?.enabled||!['admin','viewer'].includes(row.role))throw error('Kullanıcı adı veya şifre hatalı.',401);await run('DELETE FROM auth_attempts WHERE key=?',await digest('login-user:'+username));await db.batch([prepare('DELETE FROM auth_sessions WHERE expires_at<=?',Date.now()),prepare('DELETE FROM auth_attempts WHERE expires_at<=?',Date.now())]);return session(row,input.remember===true);},
 async renew(request){
  const token=tokenOf(request);
  const user=await current(request);
  if(!user)throw error('Oturum sona erdi.',401);
  if(token.startsWith('r')){
   const row=await first('SELECT expires_at FROM auth_sessions WHERE id=?',await digest(token));
   if(!row)throw error('Oturum sona erdi.',401);
   return cookie(token,Math.max(0,Math.floor((row.expires_at-Date.now())/1000)));
  }
  const now=Date.now();
  await run('UPDATE auth_sessions SET expires_at=? WHERE id=? AND expires_at>? AND version=?',now+TTL,await digest(token),now,user.version);
  return cookie(token);
 },
 async logout(request){await run('DELETE FROM auth_sessions WHERE id=?',await digest(tokenOf(request)));return cookie('',0);},
 async list(){return (await prepare('SELECT id,username,role,enabled FROM auth_users ORDER BY role,username').all()).results.map(publicUser);},
 async add(input){const name=validUsername(input.username),hash=await credential(input.password),user={id:crypto.randomUUID(),username:name,role:'viewer',enabled:1,version:1};try{await run('INSERT INTO auth_users(id,username,role,credential,enabled,version) VALUES(?,?,?,?,1,1)',user.id,name,'viewer',JSON.stringify(hash));}catch{throw error('Bu kullanıcı adı zaten kayıtlı.',409);}return publicUser(user);},
 async remove(id){const result=await run("DELETE FROM auth_users WHERE id=? AND role='viewer'",id);if(!result.meta?.changes)throw error('Yalnızca eklenen kullanıcılar silinebilir.');await run('DELETE FROM auth_sessions WHERE user_id=?',id);},
 async enabled(id,enabled){if(typeof enabled!=='boolean')throw error('Geçersiz kullanıcı durumu.');const result=await run("UPDATE auth_users SET enabled=?,version=version+1 WHERE id=? AND role='viewer'",enabled?1:0,id);if(!result.meta?.changes)throw error('Yalnızca eklenen kullanıcılar değiştirilebilir.');await run('DELETE FROM auth_sessions WHERE user_id=?',id);},
 async password(request,input){const user=await current(request);if(user?.role!=='admin')throw error('Yönetici girişi gerekir.',403);await limit('password:'+user.id,5);if(!await matches(input.currentPassword,JSON.parse(user.credential)))throw error('Mevcut şifre hatalı.',401);const hash=await credential(input.password,true);const result=await run('UPDATE auth_users SET credential=?,version=version+1 WHERE id=? AND version=?',JSON.stringify(hash),user.id,user.version);if(!result.meta?.changes)throw error('Hesap değişti. Yeniden giriş yapın.',409);await run('DELETE FROM auth_sessions WHERE user_id=?',user.id);return session({...user,version:user.version+1});}
 };}
