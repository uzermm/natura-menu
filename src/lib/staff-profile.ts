import {cents} from './closing-money.ts';
import {validDay} from './daily-close.ts';

export type StaffProfile={
 employment:'full_time'|'part_time';
 payBasis:'hourly'|'monthly';
 rate:number;
 startDate:string;
};
// The input amount is TL text; the saved rate is integer kuruş.
export function parseStaffProfile(raw:unknown,today:string):StaffProfile|null{
 if(!raw||typeof raw!=='object'||Array.isArray(raw))return null;
 const p=raw as Record<string,unknown>;
 if(Object.keys(p).some(k=>!['employment','payBasis','amount','startDate'].includes(k))||
   typeof p.employment!=='string'||!['full_time','part_time'].includes(p.employment)||
   typeof p.payBasis!=='string'||!['hourly','monthly'].includes(p.payBasis)||
   typeof p.amount!=='string'||typeof p.startDate!=='string'||
   !validDay(p.startDate)||p.startDate<'2000-01-01'||p.startDate>today)return null;
 const rate=cents(p.amount);
 if(!rate)return null;
 return {employment:p.employment as StaffProfile['employment'],payBasis:p.payBasis as StaffProfile['payBasis'],rate,startDate:p.startDate};
}
