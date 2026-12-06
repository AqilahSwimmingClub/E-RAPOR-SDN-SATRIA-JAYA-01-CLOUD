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
  assert.match(layanan,/export function printCurrentDocument\([^)]*\)\{\s*\/\*[^*]*\*\/\s*try\{aturKakiRapor\(\);\}catch/);
  assert.match(layanan,/pasangKakiRaporSaatCetak\(\);/);
  const gaya=read('src/styles/app.css');
  const cetak=gaya.indexOf('.report-a4 .document-foot.kaki-dasar{');
  assert.ok(cetak>0);
  assert.match(gaya.slice(cetak,cetak+120),/margin-top:var\(--kaki-rapor,20px\);break-before:auto/);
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
