export type RadioPhase='connecting'|'playing'|'waiting'|'reconnecting'|'offline'|'blocked';
export type RadioPlaybackState={phase:RadioPhase;attempt:number;delay:number};
type Options={
 url:string;
 createAudio:()=>HTMLAudioElement;
 onAudio:(audio:HTMLAudioElement|null)=>void;
 onState:(state:RadioPlaybackState)=>void;
 online?:()=>boolean;
 now?:()=>number;
 setTimer?:(fn:()=>void,delay:number)=>ReturnType<typeof setTimeout>;
 clearTimer?:(timer:ReturnType<typeof setTimeout>)=>void;
};
export type RadioPlayback=ReturnType<typeof createRadioPlayback>;
const retryDelays=[2000,5000,10000,20000,30000];
const loadingTimeout=20000,stallTimeout=20000,monitorInterval=10000,stablePeriod=30000;

// Browser-only recovery: at most one native decoder and no application-server requests.
export function createRadioPlayback(options:Options){
 const online=options.online??(()=>true),now=options.now??Date.now;
 const later=options.setTimer??setTimeout,cancel=options.clearTimer??clearTimeout;
 let current:HTMLAudioElement|null=null,disposed=false,started=false,attempt=0;
 let phase:RadioPhase='connecting',retryTimer:ReturnType<typeof setTimeout>|undefined;
 let deadlineTimer:ReturnType<typeof setTimeout>|undefined,monitorTimer:ReturnType<typeof setTimeout>|undefined;
 let mediaTime=0,lastProgress=0,stableSince=0;
 function clear(which:'retry'|'deadline'|'monitor'){
  const timer=which==='retry'?retryTimer:which==='deadline'?deadlineTimer:monitorTimer;
  if(timer!==undefined)cancel(timer);
  if(which==='retry')retryTimer=undefined;else if(which==='deadline')deadlineTimer=undefined;else monitorTimer=undefined;
 }
 function emit(next:RadioPhase,delay=0){
  if(disposed)return;
  phase=next;options.onState({phase,attempt,delay});
 }
 function release(){
  clear('deadline');clear('monitor');
  const a=current;if(!a)return;
  current=null;
  a.onplaying=a.onwaiting=a.onstalled=a.onerror=a.onended=a.onpause=a.ontimeupdate=null;
  options.onAudio(null);
  a.pause();a.removeAttribute('src');a.load();
 }
 function recover(a:HTMLAudioElement,blocked=false){
  if(disposed||current!==a)return;
  release();clear('retry');
  if(blocked){emit('blocked');return;}
  if(!online()){emit('offline');return;}
  const delay=retryDelays[Math.min(attempt,retryDelays.length-1)];
  attempt++;emit('reconnecting',delay);
  retryTimer=later(()=>{retryTimer=undefined;connect();},delay);
 }
 function armDeadline(a:HTMLAudioElement,delay:number){
  if(deadlineTimer!==undefined)return;
  deadlineTimer=later(()=>{deadlineTimer=undefined;recover(a);},delay);
 }
 function progress(a:HTMLAudioElement){
  if(disposed||current!==a)return false;
  const position=a.currentTime;
  if(!Number.isFinite(position)||position<=mediaTime+.01)return false;
  mediaTime=position;lastProgress=now();
  if(phase==='waiting'&&a.readyState>=3)playing(a);
  if(phase==='playing'&&now()-stableSince>=stablePeriod)attempt=0;
  return true;
 }
 function monitor(a:HTMLAudioElement){
  clear('monitor');
  monitorTimer=later(()=>{
   monitorTimer=undefined;
   if(disposed||current!==a)return;
   progress(a);
   if(a.paused||a.ended||(Number.isFinite(a.currentTime)&&now()-lastProgress>=stallTimeout)){
    recover(a);return;
   }
   monitor(a);
  },monitorInterval);
 }
 function playing(a:HTMLAudioElement){
  if(disposed||current!==a)return;
  clear('deadline');
  mediaTime=Number.isFinite(a.currentTime)?a.currentTime:0;
  lastProgress=now();stableSince=now();
  emit('playing');monitor(a);
 }
 function connect(){
  if(disposed||!started)return;
  clear('retry');release();
  if(!online()){emit('offline');return;}
  const a=options.createAudio();current=a;
  options.onAudio(a);emit('connecting');
  a.onplaying=()=>playing(a);
  const wait=()=>{
   if(disposed||current!==a)return;
   if(phase!=='waiting')emit('waiting');
   armDeadline(a,stallTimeout);
  };
  a.onwaiting=wait;
  a.onstalled=()=>{if(a.readyState<3)wait();};
  a.ontimeupdate=()=>{progress(a);};
  a.onerror=a.onended=()=>recover(a);
  a.onpause=()=>{if(phase==='playing'||phase==='waiting')recover(a);};
  armDeadline(a,loadingTimeout);
  try{
   a.src=options.url;
   void Promise.resolve(a.play()).catch(error=>recover(a,error?.name==='NotAllowedError'));
  }catch(error){recover(a,(error as {name?:string})?.name==='NotAllowedError');}
 }
 return {
  start(){if(disposed||started)return;started=true;connect();},
  wake(){
   if(disposed||!started||!online()||phase==='blocked')return;
   if(phase==='offline'||phase==='reconnecting'){connect();return;}
   if(phase==='connecting')return;
   const a=current;if(!a)return;
   progress(a);
   if(a.paused||a.ended||phase==='waiting'||(Number.isFinite(a.currentTime)&&now()-lastProgress>=stallTimeout))connect();
  },
  offline(){
   if(disposed||!started||online())return;
   // Buffered audio can continue; a later stall parks recovery until the online event.
   if(phase==='playing'||phase==='blocked')return;
   clear('retry');release();emit('offline');
  },
  stop(){if(disposed)return;disposed=true;started=false;clear('retry');release();}
 };
}
