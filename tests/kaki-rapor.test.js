/* GARIS KAKI RAPOR DI DASAR KERTAS + KERTAS A4 DI ANDROID (v1.4.49).

   Keluhan pemilik: garis kaki "Kelas | Nama | NIS" menggantung di tengah kertas tepat di bawah
   tanda tangan. Permintaan: turunkan ke dasar halaman terakhir rapor tiap siswa, dan dialog
   cetak Android langsung memakai kertas A4 (sebelumnya Letter). Pengukuran tata letak cetak
   sendiri diuji di browser (PDF 39 siswa: garis kaki di dasar halaman 2, 4, 6, ...); test ini
   menjaga perhitungan ukuran halaman, peniruan media cetak, dan sambungannya. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { berlakuSaatCetak, ukuranHalamanCetak, aturKakiRapor } from '../src/services/kaki-rapor.js';

const read=f=>readFileSync(new URL(`../${f}`,import.meta.url),'utf8');
const dekat=(a,b)=>assert.ok(Math.abs(a-b)<0.01,`${a} != ${b}`);

test('A. Ukuran area cetak dibaca dari @page Halaman Cetak',()=>{
  let h=ukuranHalamanCetak('@media print{@page{size:A4 portrait;margin:10mm 0}}');
  dekat(h.lebarIsi,210);dekat(h.tinggiIsi,277);
  h=ukuranHalamanCetak('@media print{@page{size:A4 portrait;margin:20mm 0 15mm 0}}');
  dekat(h.tinggiIsi,262);dekat(h.lebarIsi,210);
  h=ukuranHalamanCetak('@media print{@page{size:A4 landscape;margin:8mm}}');
  dekat(h.lebarIsi,281);dekat(h.tinggiIsi,194);
  /* Tanpa gaya halaman: @page app.css (A4, 10mm). */
  h=ukuranHalamanCetak('');dekat(h.lebarIsi,190);dekat(h.tinggiIsi,277);
});

test('B. Media query ditimbang seperti saat dicetak, bukan seperti layar perangkat',()=>{
  const lebar=794,tinggi=1047,perangkat=()=>false;
  assert.equal(berlakuSaatCetak('print',lebar,tinggi,perangkat),true);
  assert.equal(berlakuSaatCetak('screen',lebar,tinggi,perangkat),false);
  assert.equal(berlakuSaatCetak('screen and (max-width:767px)',lebar,tinggi,perangkat),false);
  assert.equal(berlakuSaatCetak('(max-width:767px)',lebar,tinggi,perangkat),false,'HP sempit tidak boleh memakai aturan HP saat mencetak A4');
  assert.equal(berlakuSaatCetak('(max-width:767px)',718,tinggi,perangkat),true);
  assert.equal(berlakuSaatCetak('(min-width:768px) and (max-width:1024px) and (orientation:portrait)',lebar,tinggi,perangkat),true);
  assert.equal(berlakuSaatCetak('(max-height:560px) and (orientation:landscape)',lebar,tinggi,perangkat),false);
  assert.equal(berlakuSaatCetak('(prefers-color-scheme:dark)',lebar,tinggi,q=>q.includes('dark')),true);
  assert.equal(berlakuSaatCetak('not print',lebar,tinggi,perangkat),false);
});

test('C. Tanpa lembar rapor atau tanpa dokumen, tidak ada yang diubah',()=>{
  assert.equal(aturKakiRapor(undefined),0);
  assert.equal(aturKakiRapor({querySelectorAll:()=>[]}),0);
});

test('D. Dihitung sebelum setiap cetak dan pada Ctrl+P; aturannya hanya untuk cetak',()=>{
  const layanan=read('src/services/print-service.js');
  assert.match(layanan,/export function printCurrentDocument\([^)]*\)\{\s*\/\*[^*]*\*\/\s*\/\*[^*]*\*\/\s*try\{if\(globalThis\.NativePrint\)aturKakiRaporAndroid\(\);else aturKakiRapor\(\);\}catch/);
  assert.match(layanan,/pasangKakiRaporSaatCetak\(\);/);
  const gaya=read('src/styles/app.css');
  const cetak=gaya.indexOf('.report-a4 .document-foot.kaki-dasar{');
  assert.ok(cetak>0);
  assert.match(gaya.slice(cetak,cetak+120),/^\.report-a4 \.document-foot\.kaki-dasar\{margin-top:var\(--kaki-rapor,20px\)\}/);
  /* v1.4.51: garis kaki tetap terikat ke tanda tangan (break-before:avoid dari aturan dasar tidak
     dibatalkan), jadi bila jaraknya ternyata tidak muat, tanda tangan ikut pindah bersama garis
     kaki - garis kaki tidak pernah sendirian di halaman baru. */
  assert.doesNotMatch(gaya.slice(cetak,cetak+120),/break-before:auto/);
  assert.match(gaya,/\.report-a4 \.document-foot\{break-before:avoid\}/);
  /* Aturan itu berada di dalam @media print, jadi pratinjau layar tidak berubah. */
  const awalBlok=gaya.lastIndexOf('@media print{',cetak);
  assert.ok(awalBlok>0&&!gaya.slice(awalBlok,cetak).includes('\n}\n'),'kaki-dasar harus di dalam @media print');
  /* Isi dan huruf miring garis kaki tidak berubah. */
  assert.match(read('src/pages/print.js'),/<div class="document-foot">\$\{escapeHtml\(doc\.classLabel\)\} \| \$\{escapeHtml\(student\.name\)\} \| \$\{escapeHtml\(student\.nis\)\}<\/div>/);
  assert.match(read('sw.js'),/'\.\/src\/services\/kaki-rapor\.js'/);
});

test('E. Android membuka dialog cetak dengan kertas A4',()=>{
  const java=read('android/app/src/main/java/id/sch/sdn/satriajaya01/erapor/MainActivity.java');
  assert.match(java,/ISO_A4\.asPortrait\(\)/);
  assert.doesNotMatch(java,/PrintAttributes attributes = null;/);
});

/* v1.4.50-1.4.51: dialog cetak Android mengirim ukuran kertas dan margin printer. Karena tinggi
   area cetak sebenarnya tetap tidak pasti, dipakai rentang terpendek-terpanjang. */
test('F. Area cetak Android: rentang dari margin printer saja sampai ditambah @page dan cadangan',async()=>{
  const { halamanAndroid, CADANGAN_ANDROID_MM }=await import('../src/services/kaki-rapor.js');
  assert.equal(CADANGAN_ANDROID_MM,20);
  const h=halamanAndroid({lebar:210,tinggi:297,atas:10,bawah:10,kiri:0,kanan:0},'@media print{@page{size:A4 portrait;margin:10mm 0}}');
  /* terpendek: 297 - (10+10) - (10+10) - 20 ; terpanjang: 297 - (10+10) */
  dekat(h.tinggiIsi,237);dekat(h.lebarIsi,210);dekat(h.tinggiTerpanjang,277);
  /* Margin printer kosong/tidak sah dianggap 0, ukuran kertas jatuh ke @page. */
  const k=halamanAndroid({atas:'x',bawah:-5},'@media print{@page{size:A4 portrait;margin:10mm 0}}');
  dekat(k.tinggiIsi,257);dekat(k.lebar,210);dekat(k.tinggiTerpanjang,297);
});

/* v1.4.51: tiga penyebab garis kaki sendirian di tablet pemilik pada v1.4.49-1.4.50. */
test('F2. Pengukuran meniru cetak: judul tabel berulang, tata letak akhir, tidak ditimpa beforeprint',()=>{
  const kaki=read('src/services/kaki-rapor.js');
  /* Judul tabel diulang di tiap halaman saat dicetak; kolom tiruan tidak, jadi ditiru. */
  assert.match(kaki,/salinan\.style\.setProperty\('break-before','column','important'\)/);
  /* Diukur tanpa break-before:avoid supaya tanda tangan tidak terseret saat diukur. */
  assert.match(kaki,/kaki\?\.style\.setProperty\('break-before','auto','important'\)/);
  assert.match(kaki,/kaki\.style\.removeProperty\('break-before'\);kaki\.style\.removeProperty\('margin-top'\)/);
  /* Rapor perbatasan: tidak pernah lebih jauh dari jarak bawaan, dan tidak dipasang bila tidak muat. */
  assert.match(kaki,/jarak=Math\.min\(JARAK_BAWAAN_PX,jarak,jarakLain\);/);
  assert.match(kaki,/if\(!\(jarak>=0\)\)return;/);
  /* beforeprint tidak menimpa hitungan Android atau hitungan tombol Cetak yang baru saja dibuat. */
  assert.match(kaki,/addEventListener\('beforeprint',\(\)=>\{\s*if\(globalThis\.NativePrint\)return;\s*if\(Date\.now\(\)-terakhirDihitung<JEDA_HITUNG_ULANG_MS\)return;/);
});

test('G. Dialog cetak Android menghitung ulang garis kaki sebelum halaman disusun',()=>{
  const java=read('android/app/src/main/java/id/sch/sdn/satriajaya01/erapor/MainActivity.java');
  assert.match(java,/new AdaptorCetakRapor\(webView, webView\.createPrintDocumentAdapter\(jobName\)\)/);
  assert.match(java,/public void onLayout\([^)]*\)\s*\{[\s\S]*getMinMargins\(\)[\s\S]*eRaporAturKakiRapor[\s\S]*evaluateJavascript\(js, hasil -> lanjut\.run\(\)\)/);
  /* Dialog tidak boleh tertahan bila halaman tidak menjawab. */
  assert.match(java,/webView\.postDelayed\(lanjut, 3000\)/);
  assert.match(java,/asli\.onLayout\(oldAttributes, newAttributes, cancellationSignal, callback, extras\)/);
  assert.match(java,/asli\.onWrite\(pages, destination, cancellationSignal, callback\)/);
  const kaki=read('src/services/kaki-rapor.js');
  assert.match(kaki,/globalThis\.eRaporAturKakiRapor=printer=>aturKakiRaporAndroid\(printer\)/);
  assert.match(read('src/services/print-service.js'),/if\(globalThis\.NativePrint\)aturKakiRaporAndroid\(\);else aturKakiRapor\(\);/);
});
