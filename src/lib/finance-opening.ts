import {cafeStart,cafeEnd} from './cafe-day.ts';
import type {DatabaseSync} from 'node:sqlite';
import {openingPreset} from './cash-opening.ts';
import {cashTotal} from './cash-breakdown.ts';
export function openingFor(d:DatabaseSync,day:string){
  const row=d.prepare("SELECT opening_cash FROM pos_day WHERE id=1 AND opened_at>=? AND opened_at<?").get(cafeStart(day),cafeEnd(day));
  return row?.opening_cash==null?cashTotal(openingPreset(d).breakdown):Number(row.opening_cash);
}
