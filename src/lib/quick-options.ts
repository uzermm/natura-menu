export const categories=['Gıda','İçecek','Ambalaj','Temizlik','Kira','Faturalar','Vergi ve SGK','Bakım','Diğer'];
export const methods=['Nakit','Kart'];
export function canUseQuickEntry(op:{id:string;role:string}|null){
 return op?.id==='admin'&&op.role==='admin';
}
