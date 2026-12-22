export const categories=['Gıda','İçecek','Ambalaj','Temizlik','Kira','Faturalar','Vergi ve SGK','Bakım','Diğer'];
export const methods=['Nakit','Kart','Banka'];
export function tillAccess(op:{id:string;role:string;username?:string}|null){
 return op?.role==='cashier'&&!op.id.startsWith('portal:')&&op.username?.trim().toLowerCase()==='kasa';
}
