/* Notifikasi kaca / Liquid Glass (v1.5.42): warna kaca dan tulisan ikut tema, tetap terbaca di
   atas gambar apa pun (diuji di atas hitam DAN putih), dan ikon hijau/kuning/merah tidak berubah. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DAFTAR_TEMA } from '../src/data/themes.js';
import { VARIABEL_NOTIFIKASI, campur, parseWarna, rasioKontras, turunkanWarnaSendiri, warnaNotifikasi } from '../src/services/theme.js';

const read=p=>readFileSync(new URL(`../${p}`,import.meta.url),'utf8');
const HITAM={r:0,g:0,b:0,a:1},PUTIH={r:255,g:255,b:255,a:1};
const daftar=[
  ...DAFTAR_TEMA.filter(t=>t.warna).map(t=>[t.nama,t.warna,t.gelap===true]),
  ...[[200,40,40],[30,30,30],[240,240,240],[40,120,60],[20,60,160]].map(([r,g,b])=>[`foto ${r},${g},${b}`,turunkanWarnaSendiri({r,g,b,a:1}),false])
];

test('A. Semua tema (dan Gambar Sendiri) punya warna notifikasi lengkap',()=>{
  assert.ok(daftar.length>=26); /* 21 tema berwarna + 5 contoh foto Gambar Sendiri */
  for(const [nama,warna,gelap] of daftar){
    const v=warnaNotifikasi(warna,gelap);
    for(const k of VARIABEL_NOTIFIKASI)assert.ok(v[k],`${nama}: ${k} kosong`);
  }
});

test('B. Tulisan notifikasi terbaca di atas gambar tergelap maupun terterang pada setiap tema',()=>{
  for(const [nama,warna,gelap] of daftar){
    const v=warnaNotifikasi(warna,gelap);
    const kaca=parseWarna(v['--t-notif-kaca']);
    for(const bawah of [HITAM,PUTIH]){
      const latar=campur(kaca,bawah);
      assert.ok(rasioKontras(parseWarna(v['--t-notif-tinta']),latar)>=7,`${nama}: judul kurang kontras`);
      assert.ok(rasioKontras(parseWarna(v['--t-notif-redup']),latar)>=4.5,`${nama}: pesan kurang kontras`);
      assert.ok(rasioKontras(parseWarna(v['--t-notif-aksen']),latar)>=3,`${nama}: label kurang kontras`);
    }
  }
});

test('C. Tema gelap memakai kaca gelap, tema terang memakai kaca terang (sinkron dengan tema)',()=>{
  for(const t of DAFTAR_TEMA.filter(x=>x.warna)){
    const kaca=parseWarna(warnaNotifikasi(t.warna,t.gelap===true)['--t-notif-kaca']);
    const terang=(kaca.r+kaca.g+kaca.b)/3>128;
    assert.equal(terang,t.gelap!==true,`${t.nama}`);
  }
});

test('D. Tema dipasang dan dilepas bersama variabel notifikasi; ikon status tidak ikut tema',()=>{
  const tema=read('src/services/theme.js');
  assert.match(tema,/\.\.\.VARIABEL_TURUNAN,\.\.\.VARIABEL_NOTIFIKASI,'--t-gambar'/);
  assert.match(tema,/warnaNotifikasi\(warna,tema\.gelap===true\)/);
  const css=read('src/styles/app.css');
  assert.match(css,/\.toast\{--n-utama:#1fbf7a;--n-terang:#5ef0b0;/);
  assert.match(css,/\.toast-warning\{--n-utama:#f2a516;--n-terang:#ffd76a\}\.toast-error\{--n-utama:#ef4558;--n-terang:#ff8a96\}/);
  assert.doesNotMatch(css,/--n-utama:var\(--t-/);
  assert.match(css,/background:var\(--t-notif-kaca,rgba\(255,255,255,\.9\)\)/);
  assert.match(css,/@media\(prefers-reduced-motion:reduce\)\{\.toast,\.toast-keluar\{animation:none\}\}/);
  assert.match(css,/\.sidebar,\.topbar,\.footer,\.no-print,\.toast-host\{display:none!important\}/);
});

test('E. toast(): judul Berhasil/Perhatian/Gagal, pesan di-escape, maksimal 4 tampil, bisa ditutup',()=>{
  const dom=read('src/ui/dom.js');
  assert.match(dom,/success:\['Berhasil'/);assert.match(dom,/warning:\['Perhatian'/);assert.match(dom,/error:\['Gagal'/);
  assert.match(dom,/const jenis=JENIS_TOAST\[type\]\?type:'success'/);
  assert.match(dom,/<span class="toast-pesan">\$\{escapeHtml\(message\)\}<\/span>/);
  assert.match(dom,/export const MAKS_TOAST=4;/);
  assert.match(dom,/class="toast-tutup" aria-label="Tutup notifikasi"/);
  assert.match(dom,/role="\$\{jenis==='error'\?'alert':'status'\}"/);
});

test('F. Langit Biru (tanpa variabel tema) memakai cadangan CSS yang juga lulus kontras',()=>{
  const kaca={r:255,g:255,b:255,a:0.9};
  for(const bawah of [HITAM,PUTIH]){
    const latar=campur(kaca,bawah);
    assert.ok(rasioKontras(parseWarna('#14212b'),latar)>=7);
    assert.ok(rasioKontras(parseWarna('#4a5a66'),latar)>=4.5);
    assert.ok(rasioKontras(parseWarna('#7b1526'),latar)>=3);
  }
});
