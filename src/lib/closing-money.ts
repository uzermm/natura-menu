export function cents(input:string){
  const match=/^(\d{1,8}|\d{1,3}(?:\.\d{3}){1,2})(?:,(\d{1,2}))?$/.exec(input.trim());
  if(!match)return null;
  return Number(match[1].replaceAll('.',''))*100+Number((match[2]??'').padEnd(2,'0'));
}
