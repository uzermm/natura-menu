import type {DatabaseSync} from 'node:sqlite';
import {openingPreset} from './cash-opening.ts';
import {cashTotal} from './cash-breakdown.ts';
export function openingFor(d:DatabaseSync,day:string){
  const row=d.prepare("SELECT opening_cash FROM pos_day WHERE id=1 AND date(opened_at,'+3 hours')=?").get(day);
  return row?.opening_cash==null?cashTotal(openingPreset(d).breakdown):Number(row.opening_cash);
}
