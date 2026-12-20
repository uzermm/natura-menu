import {cents} from './closing-money.ts';
export function parseRows(text:string){
  const rows=text.trim().split(/\r?\n/).map(line=>{
    const match=/^(\S+)\s+(.{1,120})$/.exec(line.trim());
    const amount=match&&cents(match[1]);
    if(!match||!amount)throw Error('Her satıra tutar ve açıklama girin.');
    return {amount,name:match[2].trim()};
  });
  if(rows.length>200||new Set(rows.map(r=>r.name.toLocaleLowerCase('tr'))).size!==rows.length)
    throw Error('Açıklamalar farklı olmalı. En fazla 200 satır girin.');
  return rows;
}
