/* GARIS KAKI RAPOR SEBAGAI FOOTER HALAMAN + KERTAS A4 DI ANDROID (v1.4.49, footer v1.4.53).

   Permintaan pemilik: garis kaki "Kelas | Nama | NIS" berada di dasar kertas "seperti footer di
   Word". Sejak v1.4.53 garis kaki dicetak di area margin bawah halaman (@page margin box) pada
   setiap halaman rapor siswa itu, sehingga selalu tepat di dasar kertas dan tidak pernah menggeser
   tanda tangan. Hasil cetak diuji di browser (PDF 39 siswa: footer di setiap halaman, nama sesuai
   siswa); test ini menjaga CSS yang dibuat, deteksi dukungan, dan sambungannya. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cssKakiHalaman, dukungKotakMargin, pasangKakiHalaman, ukuranHalamanCetak, ID_GAYA_KAKI, KELAS_KAKI_HALAMAN } from '../src/services/kaki-rapor.js';

const read=f=>readFileSync(new URL(`../${f}`,import.meta.url),'utf8');
const dekat=(a,b)=>assert.ok(Math.abs(a-b)<0.01,`${a} != ${b}`);
const CHROME_BARU='Mozilla/5.0 (Linux; Android 14; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/140.0.0.0 Safari/537.36';
const CHROME_LAMA='Mozilla/5.0 (Linux; Android 10; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.0.0 Safari/537.36';

/* Dokumen tiruan secukupnya untuk pasangKakiHalaman. */
function elemen(){
  const attr=new Map(),kelas=new Set();
  return {attr,
    classList:{add:k=>kelas.add(k),remove:k=>kelas.delete(k),contains:k=>kelas.has(k)},
    setAttribute:(k,v)=>attr.set(k,v),removeAttribute:k=>attr.delete(k),getAttribute:k=>attr.has(k)?attr.get(k):null};
}
function dokumenTiruan(namaSiswa,teksHalaman='@media print{@page{size:A4 portrait;margin:20mm 0 20mm 0}}'){
  const html=elemen(),anak=[];
  const lembar=namaSiswa.map(n=>{const el=elemen();const kaki={textContent:` Kelas 5B | ${n} | 123 `};el.querySelector=()=>kaki;return el;});
  const head={appendChild:x=>{anak.push(x);x.remove=()=>anak.splice(anak.indexOf(x),1);}};
  return {lembar,anak,documentElement:html,head,
    querySelectorAll:sel=>sel==='.report-a4'?lembar:lembar.filter(el=>el.attr.has('data-kaki-halaman')),
    getElementById:id=>id==='erapor-print-page-size'?{textContent:teksHalaman}:anak.find(x=>x.id===id)||null,
    createElement:()=>({id:'',textContent:''})};
}

test('A. Ukuran halaman dibaca dari @page Halaman Cetak',()=>{
  let h=ukuranHalamanCetak('@media print{@page{size:A4 portrait;margin:10mm 0}}');
  dekat(h.lebarIsi,210);dekat(h.bawah,10);
  h=ukuranHalamanCetak('@media print{@page{size:A4 portrait;margin:20mm 0 15mm 0}}');
  dekat(h.bawah,15);dekat(h.lebarIsi,210);
  h=ukuranHalamanCetak('@media print{@page{size:F4 portrait;margin:20mm 0 20mm 0}}');
  dekat(h.lebarIsi,215);
  /* Tanpa gaya halaman: @page app.css (A4, 10mm). */
  h=ukuranHalamanCetak('');dekat(h.lebarIsi,190);dekat(h.bawah,10);
});

test('B. Footer per siswa di area margin bawah, sejajar isi, teks aman',()=>{
  const css=cssKakiHalaman(['Kelas 5B | Ani | 1','Kelas 5B | Bu"di \\ X | 2'],ukuranHalamanCetak('@media print{@page{size:A4 portrait;margin:20mm 0 20mm 0}}'));
  assert.ok(css.startsWith('@media print{'),'hanya saat dicetak');
  assert.match(css,/@page erapor-kaki-0\{@bottom-left\{content:"Kelas 5B \| Ani \| 1";width:184\.0mm;margin-left:13mm;vertical-align:top;margin-top:8\.0mm;/);
  assert.match(css,/@page erapor-kaki-1\{@bottom-left\{content:"Kelas 5B \| Bu\\"di \\\\ X \| 2";/);
  assert.match(css,/border-top:1px solid #333/);
  assert.match(css,/font-style:italic/);
  assert.match(css,/\.kaki-halaman \.report-a4\[data-kaki-halaman="1"\]\{page:erapor-kaki-1\}/);
  /* Elemen garis kaki lama disembunyikan hanya bila footer halaman dipasang. */
  assert.match(css,/\.kaki-halaman \.report-a4>\.document-foot\{display:none!important\}/);
});

test('C. Hanya mesin cetak yang mengenal margin box (Chromium 131+) yang dipasangi footer',()=>{
  assert.equal(dukungKotakMargin(CHROME_BARU),true);
  assert.equal(dukungKotakMargin('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) e-rapor/1.4.53 Chrome/146.0.0.0 Electron/43.3.0 Safari/537.36'),true);
  assert.equal(dukungKotakMargin(CHROME_LAMA),false);
  assert.equal(dukungKotakMargin('Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0'),false);
  assert.equal(dukungKotakMargin('Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Safari/605.1.15'),false);
  assert.equal(dukungKotakMargin(''),false);
});

test('D. Pemasangan: tiap lembar halaman bernama sendiri; aman diulang; jatuh ke posisi lama bila tidak didukung',()=>{
  assert.equal(pasangKakiHalaman(undefined),0);
  const doc=dokumenTiruan(['Ani','Budi']);
  assert.equal(pasangKakiHalaman(doc,{ua:CHROME_BARU}),2);
  assert.deepEqual(doc.lembar.map(el=>el.attr.get('data-kaki-halaman')),['0','1']);
  assert.ok(doc.documentElement.classList.contains(KELAS_KAKI_HALAMAN));
  assert.equal(doc.anak.length,1);assert.equal(doc.anak[0].id,ID_GAYA_KAKI);
  assert.match(doc.anak[0].textContent,/content:"Kelas 5B \| Budi \| 123"/);
  /* Dipanggil lagi (mis. beforeprint sesudah tombol Cetak): tidak menumpuk. */
  assert.equal(pasangKakiHalaman(doc,{ua:CHROME_BARU}),2);
  assert.equal(doc.anak.length,1);
  /* WebView lama: semua dibersihkan, garis kaki tetap di bawah tanda tangan. */
  assert.equal(pasangKakiHalaman(doc,{ua:CHROME_LAMA}),0);
  assert.equal(doc.anak.length,0);
  assert.ok(!doc.documentElement.classList.contains(KELAS_KAKI_HALAMAN));
  assert.ok(doc.lembar.every(el=>!el.attr.has('data-kaki-halaman')));
  /* Margin bawah terlalu sempit untuk footer: posisi lama. */
  assert.equal(pasangKakiHalaman(dokumenTiruan(['Ani'],'@media print{@page{size:A4 portrait;margin:20mm 0 5mm 0}}'),{ua:CHROME_BARU}),0);
});

test('E. Dipasang sebelum setiap cetak dan pada Ctrl+P; tidak ada lagi pengukuran tata letak',()=>{
  const layanan=read('src/services/print-service.js');
  assert.match(layanan,/export function printCurrentDocument\([^)]*\)\{\s*\/\*[^*]*\*\/\s*try\{pasangKakiHalaman\(\);\}catch/);
  assert.match(layanan,/pasangKakiRaporSaatCetak\(\);/);
  const kaki=read('src/services/kaki-rapor.js');
  assert.match(kaki,/addEventListener\('beforeprint',\(\)=>\{try\{pasangKakiHalaman\(\);\}/);
  assert.doesNotMatch(kaki,/getBoundingClientRect|column-count|kaki-dasar/);
  const gaya=read('src/styles/app.css');
  assert.doesNotMatch(gaya,/kaki-dasar|--kaki-rapor/);
  /* Isi dan huruf miring garis kaki tidak berubah. */
  assert.match(read('src/pages/print.js'),/<div class="document-foot">\$\{escapeHtml\(doc\.classLabel\)\} \| \$\{escapeHtml\(student\.name\)\} \| \$\{escapeHtml\(student\.nis\)\}<\/div>/);
  assert.match(read('sw.js'),/'\.\/src\/services\/kaki-rapor\.js'/);
});

test('F. Android membuka dialog cetak dengan kertas A4 lewat adaptor WebView langsung',()=>{
  const java=read('android/app/src/main/java/id/sch/sdn/satriajaya01/erapor/MainActivity.java');
  assert.match(java,/ISO_A4\.asPortrait\(\)/);
  assert.doesNotMatch(java,/PrintAttributes attributes = null;/);
  /* v1.4.52: penyambung khusus dialog cetak (v1.4.50-1.4.51) membuat pratinjau printer tidak muncul. */
  assert.match(java,/manager\.print\(jobName, getBridge\(\)\.getWebView\(\)\.createPrintDocumentAdapter\(jobName\), attributes\);/);
  assert.doesNotMatch(java,/AdaptorCetakRapor|evaluateJavascript|eRaporAturKakiRapor/);
});
