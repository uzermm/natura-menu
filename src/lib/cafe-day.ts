// Istanbul is UTC+3. Preserve earlier books. Dec 22 includes the first overnight extension.
const transition=Date.parse('2026-12-23T00:00:00+03:00');
export function cafeDay(at:Date=new Date()){
 const ms=at.getTime();
 return new Date(ms+(ms<transition?3:-2)*3600000).toISOString().slice(0,10);
}
export function cafeStart(day:string){
 return new Date(day+(day<'2026-12-23'?'T00:00:00+03:00':'T05:00:00+03:00')).toISOString();
}
export function cafeEnd(day:string){
 return cafeStart(new Date(Date.parse(day+'T00:00:00Z')+86400000).toISOString().slice(0,10));
}
