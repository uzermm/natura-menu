'use client';
import {useEffect,useRef,useState} from 'react';
import {Play,Square,SkipBack,SkipForward,Volume2} from 'lucide-react';
import {Button} from './ui/button';
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription} from './ui/dialog';
import {radioStations,turkishStations,type RadioStation} from '@/lib/radio-stations';

// One native audio decoder, created only by a play gesture. No polling or analyser.
export function RadioControl(){
 const [selected,setSelected]=useState(radioStations[0].id),[volume,setVolume]=useState(50),[status,setStatus]=useState('Kapalı'),[active,setActive]=useState<RadioStation|null>(null),[error,setError]=useState('');
 const audio=useRef<HTMLAudioElement|null>(null),generation=useRef(0),duckUntil=useRef(0),restoreTimer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined),level=useRef(volume);level.current=volume;
 useEffect(()=>{const alert=(event:Event)=>{const duration=Number((event as CustomEvent).detail?.duration);if(!Number.isFinite(duration))return;duckUntil.current=Math.max(duckUntil.current,Date.now()+Math.max(500,Math.min(30000,duration)));if(audio.current)audio.current.muted=true;clearTimeout(restoreTimer.current);restoreTimer.current=setTimeout(()=>{duckUntil.current=0;if(audio.current){audio.current.muted=false;audio.current.volume=level.current/100;}},duckUntil.current-Date.now());};window.addEventListener('natura:alert-sound',alert);return()=>{clearTimeout(restoreTimer.current);window.removeEventListener('natura:alert-sound',alert);};},[]);
 useEffect(()=>{try{const saved=JSON.parse(localStorage.getItem('natura-radio')||'{}');if([...radioStations,...turkishStations].some(s=>s.id===saved.station)){setSelected(saved.station);}if(Number.isFinite(saved.volume))setVolume(Math.max(0,Math.min(100,saved.volume)));}catch{}return()=>{generation.current++;const a=audio.current;if(a){a.pause();a.removeAttribute('src');a.load();}};},[]);
 function stop(){generation.current++;const a=audio.current;if(a){a.pause();a.removeAttribute('src');a.load();}setActive(null);setStatus('Kapalı');setError('');}
 async function play(station:RadioStation){
  if(!station.url.startsWith('https://'))return;
  const token=++generation.current;setError('');setActive(station);setStatus('Bağlanıyor…');
  const a=audio.current??new Audio();audio.current=a;a.preload='none';a.volume=volume/100;a.muted=duckUntil.current>Date.now();
  a.onplaying=()=>{if(token===generation.current)setStatus('Çalıyor');};
  a.onwaiting=()=>{if(token===generation.current)setStatus('Yayın bekleniyor…');};
  const failed=()=>{if(token!==generation.current)return;generation.current++;a.pause();a.removeAttribute('src');a.load();setActive(null);setStatus('Kapalı');setError('Yayın açılamadı veya bağlantı kesildi. Yeniden oynatabilir ya da başka kanal seçebilirsiniz.');};
  a.onerror=failed;a.onended=failed;a.src=station.url;
  try{localStorage.setItem('natura-radio',JSON.stringify({station:station.id,volume}));}catch{}
  try{await a.play();}catch{failed();}
 }
 const list=[...radioStations,...turkishStations];
 function choose(station:RadioStation){setSelected(station.id);try{localStorage.setItem('natura-radio',JSON.stringify({station:station.id,volume}));}catch{}if(active)void play(station);}
 function step(delta:number){const index=list.findIndex(s=>s.id===selected);choose(list[(index+delta+list.length)%list.length]);}
 return <div className="relative flex h-10 w-[154px] shrink-0 flex-col justify-center rounded-xl border border-[#ecd59c] bg-[#fff9ea] px-1.5 text-[#946713]" aria-label="Kafe radyosu">
  <div className="flex h-6 items-center justify-between gap-0.5">
   <button type="button" className="flex h-6 w-7 items-center justify-center rounded-md hover:bg-[#f5e7c7] focus-visible:outline-2" aria-label="Önceki kanal" onClick={()=>step(-1)}><SkipBack size={14}/></button>
   <button type="button" className="flex h-6 w-7 items-center justify-center rounded-md hover:bg-[#f5e7c7] focus-visible:outline-2" aria-label={active?'Radyoyu durdur':'Radyoyu başlat'} title={status} aria-pressed={!!active} onClick={()=>active?stop():void play(list.find(s=>s.id===selected)!)}>{active?<Square size={13} fill="currentColor"/>:<Play size={14} fill="currentColor"/>}</button>
   <button type="button" className="flex h-6 w-7 items-center justify-center rounded-md hover:bg-[#f5e7c7] focus-visible:outline-2" aria-label="Sonraki kanal" onClick={()=>step(1)}><SkipForward size={14}/></button>
   <Volume2 size={12} className="shrink-0" aria-hidden="true"/>
   <input className="h-6 w-10 min-w-0 accent-[#a8781b]" aria-label="Radyo sesi" title={'Radyo sesi %'+volume} type="range" min="0" max="100" value={volume} onChange={e=>{const v=Number(e.target.value);setVolume(v);if(audio.current)audio.current.volume=v/100;try{localStorage.setItem('natura-radio',JSON.stringify({station:selected,volume:v}));}catch{}}}/>
  </div>
  <select aria-label="Radyo kanalı" className="h-3.5 w-full min-w-0 truncate border-0 bg-transparent p-0 text-center text-[10px] font-semibold text-[#946713] outline-offset-1" value={selected} onChange={e=>choose(list.find(s=>s.id===e.target.value)!)}><optgroup label="Kafe kanalları">{radioStations.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</optgroup><optgroup label="Türkçe / Pop">{turkishStations.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</optgroup></select>
  <span className="sr-only" role="status">{status}</span>
  {error&&<p role="alert" className="absolute right-0 top-full z-50 mt-1 w-60 rounded-lg border bg-white p-2 text-xs text-red-700 shadow-md">{error}</p>}
 </div>;
}
