import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdtempSync,mkdirSync,writeFileSync,existsSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import ExcelJS from 'exceljs';
const require=createRequire(import.meta.url),excelRequire=createRequire(require.resolve('exceljs'));
function clean(dir:string){assert.equal(path.dirname(path.resolve(dir)),path.resolve(tmpdir()));assert.ok(path.basename(dir).startsWith('natura-excel-'));rmSync(dir,{recursive:true,force:true});}
test('Excel export and workbook roundtrip remain compatible with patched ZIP dependencies',async()=>{
 const book=new ExcelJS.Workbook(),sheet=book.addWorksheet('Kontrol');sheet.addRow(['Ürün','Fiyat']);sheet.addRow(['Çocuk Menüsü',300]);const buffer=await book.xlsx.writeBuffer();
 // NaturApp exports XLSX and verifies workbooks through xlsx.load; it does not import streaming workbooks.
 const reader=new ExcelJS.Workbook();await reader.xlsx.load(buffer);assert.equal(reader.getWorksheet('Kontrol')!.getCell('A2').value,'Çocuk Menüsü');assert.equal(reader.getWorksheet('Kontrol')!.getCell('B2').value,300);
});
test('archiver synchronous pattern expansion remains compatible with patched glob and literal brace paths',()=>{
 const dir=mkdtempSync(path.join(tmpdir(),'natura-excel-'));try{const cwd=path.join(dir,'menu{1,2}');mkdirSync(cwd);writeFileSync(path.join(cwd,'menu.txt'),'menu');writeFileSync(path.join(cwd,'skip.txt'),'skip');const archiveRequire=createRequire(excelRequire.resolve('archiver')),utils=archiveRequire('archiver-utils');assert.deepEqual(utils.file.expand({cwd},['*.txt','!skip.txt']),['menu.txt']);const glob=createRequire(archiveRequire.resolve('archiver-utils'))('glob');assert.deepEqual(glob.sync('/*.txt',{root:cwd,ignore:['/skip.txt']}).map((f:string)=>path.basename(f)),['menu.txt']);}finally{clean(dir);}
});
test('patched unzipper cannot extract into a sibling path sharing the destination prefix',async()=>{
 const dir=mkdtempSync(path.join(tmpdir(),'natura-excel-'));try{const JSZip=excelRequire('jszip'),zip=new JSZip();zip.file('../dest-evil/escaped.txt','must not escape');const data=await zip.generateAsync({type:'nodebuffer'}),unzipper=excelRequire('unzipper');await pipeline(Readable.from([data]),unzipper.Extract({path:path.join(dir,'dest')})).catch(()=>{});assert.equal(existsSync(path.join(dir,'dest-evil','escaped.txt')),false);}finally{clean(dir);}
});
