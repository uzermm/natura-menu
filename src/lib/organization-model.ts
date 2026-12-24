import {z} from 'zod';

const money=z.number().int().min(0).max(100_000_000);
export const organizationSchema=z.object({
 id:z.string().uuid(),version:z.number().int().min(0),
 customer:z.string().trim().min(2,'Müşteri adını girin.').max(120),
 phone:z.string().trim().max(30).refine(s=>!s||/^\+?[\d\s()-]+$/.test(s)&&s.replace(/\D/g,'').length>=10,'Geçerli telefon numarası girin.'),
 kind:z.string().trim().min(1).max(60),title:z.string().trim().max(120),
 date:z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(s=>{const d=new Date(s+'T00:00:00Z');return Number.isFinite(+d)&&d.toISOString().slice(0,10)===s;},'Geçerli tarih girin.'),
 start:z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),end:z.string().regex(/^(([01]\d|2[0-3]):[0-5]\d|24:00)$/),
 children:z.number().int().min(0).max(1000),adults:z.number().int().min(0).max(1000),
 status:z.enum(['draft','offered','confirmed','completed','cancelled']),
 fee:money,lines:z.array(z.object({id:z.string().min(1).max(80),name:z.string().trim().min(1).max(150),quantity:z.number().int().min(1).max(999),price:money,productId:z.string().min(1).max(80).optional(),variant:z.string().max(120).optional()})).max(40),
 discountKind:z.enum(['amount','percent']),discount:z.number().min(0).max(100_000_000),
 extras:z.string().trim().max(1000),customerProvides:z.string().trim().max(1000),notes:z.string().trim().max(3000)
}).superRefine((v,c)=>{
 if(v.start>=v.end)c.addIssue({code:'custom',message:'Bitiş saati başlangıçtan sonra olmalı.',path:['end']});
 const subtotal=v.fee+v.lines.reduce((s,l)=>s+l.quantity*l.price,0);
 if(subtotal>100_000_000)c.addIssue({code:'custom',message:'Teklif tutarı sınırı aşıldı.',path:['fee']});
 if(v.discountKind==='percent'&&v.discount>100||v.discountKind==='amount'&&(!Number.isInteger(v.discount)||v.discount>subtotal))c.addIssue({code:'custom',message:'İndirim teklif tutarını aşamaz.',path:['discount']});
});
export type Organization=z.infer<typeof organizationSchema>;
export type OrganizationRecord=Organization&{createdAt:string;updatedAt:string};
export const pricingSchema=z.object({version:z.number().int().min(0),rules:z.array(z.object({id:z.string().min(1).max(80),name:z.string().trim().min(1).max(100),kind:z.string().trim().min(1).max(60),basis:z.enum(['total','children','adults']),bands:z.array(z.object({min:z.number().int().min(0).max(2000),max:z.number().int().min(1).max(2000),fee:money})).min(1).max(20)})).max(30)}).superRefine((v,c)=>{
 if(new Set(v.rules.map(r=>r.id)).size!==v.rules.length)c.addIssue({code:'custom',message:'Fiyat şablonları benzersiz olmalı.'});
 for(const r of v.rules){const bands=[...r.bands].sort((a,b)=>a.min-b.min);if(bands.some((b,i)=>b.min>b.max||i>0&&b.min<=bands[i-1].max))c.addIssue({code:'custom',message:'Kişi aralıkları çakışamaz; alt sınır üst sınırı aşamaz.'});}
});
export type OrganizationPricing=z.infer<typeof pricingSchema>;
export function organizationTotals(v:Pick<Organization,'fee'|'lines'|'discountKind'|'discount'>){const subtotal=v.fee+v.lines.reduce((s,l)=>s+l.quantity*l.price,0),discount=v.discountKind==='percent'?Math.round(subtotal*v.discount/100):v.discount;return {subtotal,discount,total:subtotal-discount};}
export function bandFee(rule:OrganizationPricing['rules'][number],v:Pick<Organization,'children'|'adults'>){const count=rule.basis==='children'?v.children:rule.basis==='adults'?v.adults:v.children+v.adults;return rule.bands.find(b=>count>=b.min&&count<=b.max)?.fee??null;}

export function organizationEnd(start:string){
 if(!start)return '';
 const hour=Number(start.slice(0,2))+3;
 return hour>=24?'24:00':String(hour).padStart(2,'0')+start.slice(2);
}
