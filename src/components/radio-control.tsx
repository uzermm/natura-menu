'use client';
import {useEffect,useRef,useState} from 'react';
import {Play,Square,SkipBack,SkipForward,Volume2} from 'lucide-react';
import {radioStations,turkishStations,stations as list,scheduledStation,type RadioStation} from '@/lib/radio-stations';

// One native audio decoder, created only by a play gesture. No polling or analyser.
export function RadioControl(){
 const [selected,setSelected]=useState('akustik'),[volume,setVolume]=useState(50),[status,setStatus]=useState('Kapalı'),[active,setActive]=useState(false),[error,setError]=useState('');
 const [failedIds,setFailedIds]=useState<string[]>([]);
 const [auto,setAuto]=useState(false),[ready,setReady]=useState(false);
 const audio=useRef<HTMLAudioElement|null>(null),duckUntil=useRef(0),restoreTimer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined),level=useRef(volume);level.current=volume;
 useEffect(()=>{const alert=(event:Event)=>{const duration=Number((event as CustomEvent).detail?.duration);if(!Number.isFinite(duration))return;duckUntil.current=Math.max(duckUntil.current,Date.now()+Math.max(500,Math.min(30000,duration)));if(audio.current)audio.current.muted=true;clearTimeout(restoreTimer.current);restoreTimer.current=setTimeout(()=>{duckUntil.current=0;if(audio.current){audio.current.muted=false;audio.current.volume=level.current/100;}},duckUntil.current-Date.now());};window.addEventListener('natura:alert-sound',alert);return()=>{clearTimeout(restoreTimer.current);window.removeEventListener('natura:alert-sound',alert);};},[]);

 useEffect(()=>{
  try{
   const saved=JSON.parse(localStorage.getItem('natura-radio')||'{}');
   if(saved.auto===true){setAuto(true);setSelected(scheduledStation().id);}
   else if(list.some(s=>s.id===saved.station))setSelected(saved.station);
   if(Number.isFinite(saved.volume))setVolume(Math.max(0,Math.min(100,saved.volume)));
  }catch{}
  setReady(true);
 },[]);
 useEffect(()=>{
  if(!ready)return;
  try{localStorage.setItem('natura-radio',JSON.stringify({station:selected,volume,auto}));}catch{}
 },[selected,volume,auto,ready]);
 useEffect(()=>{
  if(!auto)return;
  const sync=()=>setSelected(scheduledStation().id);
  const timer=setInterval(sync,30000);
  document.addEventListener('visibilitychange',sync);
  return()=>{clearInterval(timer);document.removeEventListener('visibilitychange',sync);};
 },[auto]);
 function stop(){setActive(false);setStatus('Kapalı');setError('');}
 function start(){if(auto)setSelected(scheduledStation().id);setError('');setActive(true);}
 useEffect(()=>{
  if(!active)return;
  const station=list.find(s=>s.id===selected)!;
  let disposed=false,retries=0;
  let timer:ReturnType<typeof setTimeout>|undefined;
  function release(){
   clearTimeout(timer);
   const a=audio.current;if(!a)return;
   audio.current=null;
   a.onplaying=a.onwaiting=a.onstalled=a.onerror=a.onended=null;
   a.pause();a.removeAttribute('src');a.load();
  }
  function connect(){
   if(disposed)return;
   const a=new Audio();audio.current=a;a.preload='none';
   a.volume=level.current/100;a.muted=duckUntil.current>Date.now();
   setStatus('Bağlanıyor…');
   function fail(blocked=false){
    if(disposed||audio.current!==a)return;
    release();
    if(!blocked&&retries<2){
     setStatus('Yeniden bağlanıyor…');
     timer=setTimeout(connect,++retries*2500);return;
    }
    if(!blocked)setFailedIds(ids=>[...new Set([...ids,selected])]);
    stop();setError(blocked?'Oynatmak için başlat düğmesine dokunun.':station.name+' açılamadı. Tekrar deneyin veya başka kanal seçin.');
   }
   function wait(){
    if(disposed||audio.current!==a||timer!==undefined)return;
    setStatus('Yayın bekleniyor…');timer=setTimeout(()=>fail(),15000);
   }
   a.onplaying=()=>{
    if(disposed||audio.current!==a)return;
    clearTimeout(timer);timer=undefined;retries=0;
    setFailedIds(ids=>ids.filter(id=>id!==selected));setStatus('Çalıyor');
   };
   a.onwaiting=wait;a.onstalled=()=>{if(a.readyState<3)wait();};
   a.onerror=a.onended=()=>fail();
   timer=setTimeout(()=>fail(),15000);
   a.src=station.url;
   void a.play().catch(e=>fail(e?.name==='NotAllowedError'));
  }
  connect();
  return()=>{disposed=true;release();};
 },[active,selected]);
 function choose(station:RadioStation){setAuto(false);setError('');setSelected(station.id);}
 function step(delta:number){const index=list.findIndex(s=>s.id===selected);choose(list[(index+delta+list.length)%list.length]);}
 const option=(s:RadioStation)=><option key={s.id} value={s.id}>{failedIds.includes(s.id)?'⚠ ':''}{s.name}</option>;
 return <div className="header-radio" aria-label="Kafe radyosu">
  <div className="header-radio-controls">
   <button type="button" className="flex h-6 w-7 items-center justify-center rounded-md hover:bg-[#f5e7c7] focus-visible:outline-2" aria-label="Önceki kanal" onClick={()=>step(-1)}><SkipBack size={14}/></button>
   <button type="button" className="flex h-6 w-7 items-center justify-center rounded-md hover:bg-[#f5e7c7] focus-visible:outline-2" aria-label={active?'Radyoyu durdur':'Radyoyu başlat'} title={status} aria-pressed={!!active} onClick={()=>active?stop():start()}>{active?<Square size={13} fill="currentColor"/>:<Play size={14} fill="currentColor"/>}</button>
   <button type="button" className="flex h-6 w-7 items-center justify-center rounded-md hover:bg-[#f5e7c7] focus-visible:outline-2" aria-label="Sonraki kanal" onClick={()=>step(1)}><SkipForward size={14}/></button>
   <Volume2 size={12} className="shrink-0" aria-hidden="true"/>
   <input className="h-6 w-10 min-w-0 accent-[#a8781b]" aria-label="Radyo sesi" title={'Radyo sesi %'+volume} type="range" min="0" max="100" value={volume} onChange={e=>{const v=Number(e.target.value);setVolume(v);if(audio.current)audio.current.volume=v/100;}}/>
  </div>
  <select aria-label="Radyo kanalı" title={status} className="header-radio-station" value={auto?'auto':selected} onChange={e=>{
    if(e.target.value==='auto'){setAuto(true);setError('');setSelected(scheduledStation().id);}
    else choose(list.find(s=>s.id===e.target.value)!);
   }}>
   <option value="auto">{auto?'Oto · '+list.find(s=>s.id===selected)?.name:'Otomatik · Saat programı'}</option>
   <optgroup label="Türkçe">{turkishStations.map(option)}</optgroup>
   <optgroup label="Yabancı">{radioStations.map(option)}</optgroup>
  </select>
  <span className="sr-only" role="status">{status}</span>
  {error&&<p role="alert" className="absolute right-0 top-full z-50 mt-1 w-60 rounded-lg border bg-white p-2 text-xs text-red-700 shadow-md">{error}</p>}
 </div>;
}
