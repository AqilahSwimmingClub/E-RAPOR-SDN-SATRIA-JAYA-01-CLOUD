/* Leger Rapor dicetak LANDSCAPE di semua perangkat (v1.4.28). Browser/Windows mematuhi @page,
   tetapi dialog cetak Android tidak membacanya, jadi orientasi diteruskan ke NativePrint. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ID_GAYA_HALAMAN_CETAK, orientasiCetak, printCurrentDocument } from '../src/services/print-service.js';

const read=p=>readFileSync(new URL(`../${p}`,import.meta.url),'utf8');
function dokumenDengan(teks){
  globalThis.document={getElementById:id=>id===ID_GAYA_HALAMAN_CETAK&&teks!==null?{textContent:teks}:null};
}

test('A. orientasi dibaca dari @page yang dipasang halaman Cetak',()=>{
  dokumenDengan('@media print{@page{size:A4 landscape;margin:8mm}}');assert.equal(orientasiCetak(),'landscape');
  dokumenDengan('@media print{@page{size:A4 portrait;margin:10mm 0}}');assert.equal(orientasiCetak(),'portrait');
  dokumenDengan(null);assert.equal(orientasiCetak(),'portrait','tanpa aturan khusus: potret seperti sebelumnya');
  delete globalThis.document;
});

test('B. Android (APK baru) menerima orientasi landscape untuk Leger',async()=>{
  let diterima=null;
  dokumenDengan('@media print{@page{size:A4 landscape;margin:8mm}}');
  globalThis.NativePrint={printDocument:(judul,orientasi)=>{diterima=[judul,orientasi];},printCurrentDocument(){throw new Error('jalur lama tidak dipakai');}};
  const hasil=await printCurrentDocument({title:'Leger 5B'});
  assert.deepEqual(diterima,['Leger 5B','landscape']);
  assert.equal(hasil.orientation,'landscape');
  delete globalThis.NativePrint;delete globalThis.document;
});

test('C. APK lama tanpa printDocument tetap bisa mencetak lewat jalur lama',async()=>{
  let judul=null;
  dokumenDengan('@media print{@page{size:A4 landscape}}');
  globalThis.NativePrint={printCurrentDocument:t=>{judul=t;}};
  await printCurrentDocument({title:'Leger 5B'});
  assert.equal(judul,'Leger 5B');
  delete globalThis.NativePrint;delete globalThis.document;
});

test('D. MainActivity memakai A4 landscape hanya bila diminta; dokumen lain tetap bawaan',()=>{
  const java=read('android/app/src/main/java/id/sch/sdn/satriajaya01/erapor/MainActivity.java');
  assert.match(java,/@JavascriptInterface public void printDocument\(String title, String orientation\)/);
  assert.match(java,/if \("landscape"\.equals\(orientation\)\) \{\s*attributes = new PrintAttributes\.Builder\(\)\s*\.setMediaSize\(PrintAttributes\.MediaSize\.ISO_A4\.asLandscape\(\)\)/);
  assert.match(java,/PrintAttributes attributes = null;/,'Rapor/Cover tetap memakai atribut bawaan');
  assert.match(java,/private void printCurrentDocument\(String title\) \{\s*printDocument\(title, "portrait"\);/);
});

test('E. halaman Leger memasang @page A4 landscape, Rapor tetap portrait',()=>{
  const page=read('src/pages/print.js');
  assert.match(page,/if\(tab==='leger'\)setPrintPageSize\('landscape',marginRule\('leger'\)\)/);
  assert.match(page,/else if\(tab==='report'\)setPrintPageSize\('portrait',marginRule\('report'\)\)/);
  assert.match(page,/const PAGE_SIZE_STYLE_ID=ID_GAYA_HALAMAN_CETAK;/,'satu nama gaya untuk halaman dan layanan cetak');
});
