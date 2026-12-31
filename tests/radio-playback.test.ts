import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRadioPlayback,type RadioPlaybackState} from '../src/lib/radio-playback.ts';

class Clock{
 time=0;id=0;jobs=new Map<number,{at:number;run:()=>void}>();
 set=(run:()=>void,delay:number)=>{const id=++this.id;this.jobs.set(id,{at:this.time+delay,run});return id as unknown as ReturnType<typeof setTimeout>;};
 clear=(id:ReturnType<typeof setTimeout>)=>{this.jobs.delete(id as unknown as number);};
 advance(ms:number){
  const target=this.time+ms;let limit=1000;
  while(true){
   const next=[...this.jobs.entries()].sort((a,b)=>a[1].at-b[1].at)[0];
   if(!next||next[1].at>target)break;
   if(!--limit)throw Error('Timer loop');
   this.time=next[1].at;this.jobs.delete(next[0]);next[1].run();
  }
  this.time=target;
 }
}
type Handler=(()=>void)|null;
class AudioStub{
 currentTime=0;readyState=4;paused=true;ended=false;src='';plays=0;
 onplaying:Handler=null;onwaiting:Handler=null;onstalled:Handler=null;onerror:Handler=null;onended:Handler=null;onpause:Handler=null;ontimeupdate:Handler=null;
 autoPlay:boolean;rejection?:{name:string};
 constructor(autoPlay=true,rejection?:{name:string}){this.autoPlay=autoPlay;this.rejection=rejection;}
 play(){this.plays++;if(this.rejection)return Promise.reject(this.rejection);this.paused=false;if(this.autoPlay)this.onplaying?.();return Promise.resolve();}
 pause(){this.paused=true;this.onpause?.();}
 removeAttribute(){this.src='';}
 load(){}
 progress(seconds=1){this.currentTime+=seconds;this.ontimeupdate?.();}
}
function fixture({online=true,autoPlay=true,rejection}: {online?:boolean;autoPlay?:boolean;rejection?:{name:string}}={}){
 const clock=new Clock(),audios:AudioStub[]=[],states:RadioPlaybackState[]=[];
 let connected=online,attached:HTMLAudioElement|null=null;
 const player=createRadioPlayback({
  url:'https://radio.example/stream',
  createAudio:()=>{const a=new AudioStub(autoPlay,rejection);audios.push(a);return a as unknown as HTMLAudioElement;},
  onAudio:a=>{attached=a;},onState:s=>states.push(s),
  online:()=>connected,now:()=>clock.time,setTimer:clock.set,clearTimer:clock.clear
 });
 return {player,clock,audios,states,a:()=>audios.at(-1)!,attached:()=>attached,setOnline:(v:boolean)=>{connected=v;},phase:()=>states.at(-1)?.phase};
}
test('recovery continues beyond two failures with capped delays and only one decoder',()=>{
 const f=fixture();f.player.start();
 for(const delay of [2000,5000,10000,20000,30000,30000]){
  const old=f.a(),before=f.audios.length;old.onerror?.();
  assert.equal(f.phase(),'reconnecting');assert.equal(old.src,'');assert.equal(old.paused,true);
  assert.equal(f.states.at(-1)?.delay,delay);
  f.clock.advance(delay-1);assert.equal(f.audios.length,before);
  f.clock.advance(1);assert.equal(f.audios.length,before+1);assert.equal(f.phase(),'playing');
  assert.equal(f.audios.filter(a=>!!a.src&&!a.paused).length,1);
 }
 f.player.stop();assert.equal(f.clock.jobs.size,0);
});
test('stable playback resets backoff without restarting healthy audio',()=>{
 const f=fixture();f.player.start();
 for(const delay of [2000,5000,10000]){f.a().onerror?.();f.clock.advance(delay);}
 const count=f.audios.length;
 for(let i=0;i<35;i++){f.clock.advance(1000);f.a().progress();}
 f.player.wake();assert.equal(f.audios.length,count);
 f.a().onerror?.();assert.equal(f.states.at(-1)?.delay,2000);
 f.player.stop();
});
test('a silent frozen stream and repeated buffering events trigger recovery',()=>{
 const f=fixture();f.player.start();f.clock.advance(20000);assert.equal(f.phase(),'reconnecting');
 f.clock.advance(2000);assert.equal(f.audios.length,2);
 f.a().onwaiting?.();f.clock.advance(10000);f.a().onwaiting?.();f.clock.advance(10000);
 assert.equal(f.phase(),'reconnecting');assert.equal(f.states.at(-1)?.delay,5000);
 f.player.stop();
});
test('buffered audio is retained while offline and recovery parks until connectivity returns',()=>{
 const f=fixture();f.player.start();const first=f.a();
 f.setOnline(false);f.player.offline();assert.equal(f.attached(),first as unknown as HTMLAudioElement);
 first.onerror?.();assert.equal(f.phase(),'offline');assert.equal(f.clock.jobs.size,0);
 f.clock.advance(600000);assert.equal(f.audios.length,1);
 f.setOnline(true);f.player.wake();assert.equal(f.audios.length,2);assert.equal(f.phase(),'playing');
 f.player.stop();
 const g=fixture({online:false});g.player.start();assert.equal(g.audios.length,0);assert.equal(g.phase(),'offline');
 g.setOnline(true);g.player.wake();assert.equal(g.audios.length,1);g.player.stop();
});
test('manual stop cancels retry timers and future wake events never resume playback',()=>{
 const f=fixture();f.player.start();const old=f.a(),lateError=old.onerror;
 old.onerror?.();f.player.stop();lateError?.();f.clock.advance(3600000);
 f.player.wake();f.player.offline();assert.equal(f.audios.length,1);
 assert.equal(f.attached(),null);assert.equal(f.clock.jobs.size,0);
});
test('a paused player resumes on wake, while a late failure from a released player is ignored',()=>{
 const f=fixture();f.player.start();const old=f.a(),lateError=old.onerror;
 old.paused=true;f.player.wake();assert.equal(f.audios.length,2);
 lateError?.();assert.equal(f.phase(),'playing');assert.equal(f.attached(),f.a() as unknown as HTMLAudioElement);
 f.player.stop();
});
test('a permission-blocked play waits for a user gesture instead of repeatedly retrying',async()=>{
 const f=fixture({rejection:{name:'NotAllowedError'}});f.player.start();await Promise.resolve();
 assert.equal(f.phase(),'blocked');assert.equal(f.attached(),null);
 f.setOnline(false);f.player.offline();f.setOnline(true);
 f.clock.advance(3600000);f.player.wake();assert.equal(f.audios.length,1);assert.equal(f.clock.jobs.size,0);
 f.player.stop();
});
test('a late rejected play promise cannot restart a manually stopped player',async()=>{
 let reject!:(error:Error)=>void;const clock=new Clock();let attached:HTMLAudioElement|null=null;
 const a=new AudioStub(false);a.play=()=>new Promise<void>((_,r)=>{reject=r;});
 const states:RadioPlaybackState[]=[];
 const p=createRadioPlayback({url:'https://radio.example/stream',createAudio:()=>a as unknown as HTMLAudioElement,onAudio:value=>{attached=value;},onState:s=>states.push(s),now:()=>clock.time,setTimer:clock.set,clearTimer:clock.clear});
 p.start();p.stop();reject(Error('late failure'));await Promise.resolve();clock.advance(60000);
 assert.equal(attached,null);assert.equal(states.length,1);assert.equal(clock.jobs.size,0);
});

test('simultaneous wake events do not interrupt a connection that is still starting',()=>{
 const f=fixture({autoPlay:false});f.clock.time=1000000;f.player.start();
 for(let i=0;i<5;i++)f.player.wake();
 assert.equal(f.audios.length,1);assert.equal(f.phase(),'connecting');
 f.clock.advance(19999);assert.equal(f.audios.length,1);
 f.clock.advance(1);assert.equal(f.phase(),'reconnecting');
 f.player.stop();
});
