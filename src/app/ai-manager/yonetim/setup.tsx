'use client';
import {useState} from 'react';
export function Setup({initial,username,onSaved}:{onSaved?:()=>void;initial:boolean;username?:string}){
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const [value,setValue]=useState('');
 async function submit(action:'activate'|'grant'|'revoke'){
   setBusy(true);
   try{
     const res=await fetch('/api/ai-manager/closing',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,username:value.trim()})});
     if(res.ok){if(onSaved)onSaved();else window.location.reload();return;}
     setError((await res.json()).error||'İşlem yapılamadı.');
   }catch{setError('İşlem doğrulanamadı. Sayfayı yenileyin.');}
   setBusy(false);
 }
 return <section>
   {initial?<><h2>Özel günlük kapanış</h2>
    <p>Yalnızca ana yönetici hesabı giriş yapabilir. İlk açılışta hiçbir okuyucuya izin verilmez. Hesabın kişisel olduğundan emin ol.</p>
    <p>Tutarlar sunucuda şifrelenir. Sunucuyu yöneten kişiler anahtara erişebilir. Veritabanı yedeğinden ayrı olarak kapanış anahtarını da güvenli bir yerde yedekle.</p>
    <button type="button" disabled={busy} onClick={()=>submit('activate')}>Özel kapanışı etkinleştir</button></>:
    <><h2>Okuma izni</h2>
    {username?<><p>Yetkili AI Manager hesabı · {username}</p><button disabled={busy} onClick={()=>submit('revoke')}>İzni kaldır</button></>:
      <><p>Şu an yalnızca sana açık. İstersen yalnız YZ Genel Müdür için ayırdığın hesabın kullanıcı adını gir. Bu hesabı kullanan herkes geçmiş tutarları okuyabilir.</p>
      <label>AI Manager kullanıcı adı <input autoComplete="off" value={value} maxLength={120} onChange={e=>setValue(e.target.value)}/></label>{' '}
      <button disabled={busy||!value.trim()} onClick={()=>submit('grant')}>Okuma izni ver</button></>}
    </>}
   {error&&<p role="alert">{error}</p>}
 </section>;
}
