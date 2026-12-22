'use client';
import {useState} from 'react';
export function Reports(){
 const [state,set]=useState<{email:string;status?:string;time?:string;paused:boolean}>();
 const [notice,show]=useState('');
 async function update(action?:string){
  try{
   const response=await fetch('/api/ai-manager/reports',{cache:'no-store',...(action?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action})}:{})});
   if(!response.ok)throw Error();
   set(await response.json());
   show(action==='sync'?'Aktarım istendi. Biraz sonra durumu yenileyin.':'');
  }catch{show('Durum doğrulanamadı.')}
 }
 return <details onToggle={e=>{if(e.currentTarget.open)void update()}}>
  <summary>Google E-Tablolar · Yönetim raporu</summary>
  <p>Beş dakikada bir güncellenir. Paylaşım değişirse yeni aktarım durur. Önceki veriler tabloda kalır.</p>
  {state&&<>
   <p>Hizmet hesabı · {state.email||'Doğrulanamadı'}</p>
   <p>{state.paused?'Durduruldu':state.status||'Henüz aktarılmadı'} {state.time&&new Date(state.time).toLocaleString('tr-TR',{timeZone:'Europe/Istanbul'})}</p>
   <button type="button" onClick={()=>update('sync')}>{state.paused?'Aktarımı başlat':'Şimdi aktar'}</button>
   {!state.paused&&<button type="button" onClick={()=>update('pause')}>Aktarımı durdur</button>}
  </>}
  <button type="button" onClick={()=>update()}>Durumu yenile</button>
  <p role="status">{notice}</p>
 </details>;
}
