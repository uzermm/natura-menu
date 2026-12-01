'use client';
import {useEffect,useRef,useState} from 'react';
import {Radio,Play,Square} from 'lucide-react';
import {Button} from './ui/button';
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription} from './ui/dialog';
import {radioStations,turkishStations,type RadioStation} from '@/lib/radio-stations';

// One native audio decoder, created only by a play gesture. No polling or analyser.
export function RadioControl(){
 const [open,setOpen]=useState(false),[tab,setTab]=useState('cafe'),[selected,setSelected]=useState(radioStations[0].id),[volume,setVolume]=useState(50),[status,setStatus]=useState('Kapalı'),[active,setActive]=useState<RadioStation|null>(null),[error,setError]=useState('');
 const audio=useRef<HTMLAudioElement|null>(null),generation=useRef(0),duckUntil=useRef(0),restoreTimer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined),level=useRef(volume);level.current=volume;
 useEffect(()=>{const alert=(event:Event)=>{const duration=Number((event as CustomEvent).detail?.duration);if(!Number.isFinite(duration))return;duckUntil.current=Math.max(duckUntil.current,Date.now()+Math.max(500,Math.min(30000,duration)));if(audio.current)audio.current.muted=true;clearTimeout(restoreTimer.current);restoreTimer.current=setTimeout(()=>{duckUntil.current=0;if(audio.current){audio.current.muted=false;audio.current.volume=level.current/100;}},duckUntil.current-Date.now());};window.addEventListener('natura:alert-sound',alert);return()=>{clearTimeout(restoreTimer.current);window.removeEventListener('natura:alert-sound',alert);};},[]);
 useEffect(()=>{try{const saved=JSON.parse(localStorage.getItem('natura-radio')||'{}');if([...radioStations,...turkishStations].some(s=>s.id===saved.station)){setSelected(saved.station);setTab(turkishStations.some(s=>s.id===saved.station)?'turkish':'cafe');}if(Number.isFinite(saved.volume))setVolume(Math.max(0,Math.min(100,saved.volume)));}catch{}return()=>{generation.current++;const a=audio.current;if(a){a.pause();a.removeAttribute('src');a.load();}};},[]);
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
 const list=tab==='cafe'?radioStations:turkishStations;
 return <><Button type="button" variant="outline" size="icon" className="notification-control h-10 w-10" aria-label="Kafe radyosu" title={active?active.name+' · '+status:'Kafe radyosu'} aria-pressed={!!active} onClick={()=>setOpen(true)}><Radio size={18} className={active?'text-green-700':undefined}/></Button><Dialog open={open} onOpenChange={setOpen}><DialogContent className="sm:max-w-sm"><DialogHeader><DialogTitle>Kafe Radyosu</DialogTitle><DialogDescription>Yalnızca bu cihazda çalar.</DialogDescription></DialogHeader><div className="flex gap-2"><Button size="sm" variant={tab==='cafe'?'default':'outline'} onClick={()=>{setTab('cafe');setSelected(radioStations[0].id);}}>Kafe kanalları</Button><Button size="sm" variant={tab==='turkish'?'default':'outline'} onClick={()=>{setTab('turkish');setSelected(turkishStations[0].id);}}>Türkçe / Pop</Button></div><label className="text-sm font-medium" htmlFor="radio-station">Kanal</label><select id="radio-station" className="h-11 w-full min-w-0 rounded-lg border bg-background px-2 text-sm" value={list.some(s=>s.id===selected)?selected:''} onChange={e=>setSelected(e.target.value)}><option value="" disabled>Kanal seçin</option>{list.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select><div className="flex gap-2"><Button className="flex-1" disabled={!list.some(s=>s.id===selected)} onClick={()=>void play(list.find(s=>s.id===selected)!)}><Play size={16}/>Oynat</Button><Button variant="outline" disabled={!active} onClick={stop}><Square size={16}/>Durdur</Button></div><p role="status" className="min-h-5 truncate text-sm font-medium">{active?active.name+' · '+status:status}</p><label htmlFor="radio-volume" className="flex items-center justify-between text-sm">Radyo sesi <span>%{volume}</span></label><input id="radio-volume" aria-label="Radyo sesi" type="range" min="0" max="100" value={volume} onChange={e=>{const v=Number(e.target.value);setVolume(v);if(audio.current)audio.current.volume=v/100;try{localStorage.setItem('natura-radio',JSON.stringify({station:selected,volume:v}));}catch{}}}/>{error&&<p role="alert" className="text-sm text-red-700">{error}</p>}</DialogContent></Dialog></>;
}
