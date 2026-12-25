/* Gaya dashboard Kaca Embun + Gambar Dalam Aplikasi (v1.5.63).

   Permintaan pemilik: dashboard bergaya kaca buram; halaman Masuk memakai gambar pertama, di
   dalam aplikasi memakai gambar kedua. Kedua gambar milik guru, hanya tersimpan di perangkatnya
   (IndexedDB) - tidak pernah ada gambar pihak lain di berkas aplikasi. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FOLDER_GAYA_DASHBOARD, GAYA_DASHBOARD, NAMA_GAYA_DASHBOARD } from '../src/services/theme.js';

const read=p=>readFileSync(new URL(`../${p}`,import.meta.url),'utf8');
const css=read('src/styles/kaca-embun.css');
const tanpaKomentar=css.replace(/\/\*[\s\S]*?\*\//g,'');

test('A. Kaca Embun terdaftar di folder Kaca dan punya nama, pratinjau, keterangan', ()=>{
  assert.ok(GAYA_DASHBOARD.includes('kaca-embun'));
  assert.deepEqual(FOLDER_GAYA_DASHBOARD.find(f=>f.id==='kaca').isi,['kaca-embun']);
  assert.equal(NAMA_GAYA_DASHBOARD['kaca-embun'],'Kaca Embun');
  const picker=read('src/ui/theme-picker.js');
  assert.match(picker,/'kaca-embun':'<i/);assert.match(picker,/'kaca-embun':'Panel kaca/);
});

test('B. CSS hanya layar, hanya di dalam aplikasi, tidak menyentuh halaman Masuk & cetak', ()=>{
  assert.ok(tanpaKomentar.trim().startsWith('@media screen{'));
  assert.doesNotMatch(tanpaKomentar,/@media print|animation|@keyframes|url\(/);
  for(const p of tanpaKomentar.match(/^[^{}@\n][^{}]*\{/gm)||[]){
    if(p.includes('data-gaya-dashboard="kaca-embun"'))assert.match(p,/html\[data-di-aplikasi\]\[data-gaya-dashboard="kaca-embun"\]/,p);
    if(p.includes('.app-shell')||p.includes('.sidebar')||p.includes('.content'))assert.match(p,/:not\(\[data-route="print"\]\)|document-a4/,p);
  }
  assert.match(tanpaKomentar,/:is\(\.document-a4,\.letter-a4,\.report-a4,\.surat-pindah\)\{-webkit-backdrop-filter:none!important;backdrop-filter:none!important\}/);
});

test('C. gambar kedua hanya di dalam aplikasi; halaman Masuk tetap gambar pertama', ()=>{
  assert.match(tanpaKomentar,/html\[data-di-aplikasi\]\[data-gambar-dalam\]:not\(\[data-route="login"\]\)\{--t-gambar:var\(--t-gambar-dalam\)!important/);
});

test('D. layanan tema: gambar kedua disimpan di IndexedDB, dibersihkan bersama Gambar Sendiri', ()=>{
  const kode=read('src/services/theme.js');
  assert.match(kode,/const KUNCI_DALAM=`\$\{TEMA_SENDIRI\}-dalam`/);
  assert.match(kode,/export async function simpanGambarDalam\(file\)/);
  assert.match(kode,/export async function hapusGambarDalam\(\)/);
  assert.match(kode,/store\.delete\(KUNCI_DALAM\);return store\.delete\(TEMA_SENDIRI\)/,'Hapus Gambar ikut menghapus gambar kedua');
  /* Hanya berlaku untuk tema Gambar Sendiri. */
  assert.match(kode,/if\(pref\.id===TEMA_SENDIRI&&urlGambarDalam\)/);
  assert.match(kode,/'--t-gambar-dalam'/);
});

test('E. pasangTema: tanpa gambar kedua tidak ada penanda; tema bawaan tidak memakainya', async ()=>{
  const gaya={};const data={};
  globalThis.localStorage={getItem:()=>null,setItem(){},removeItem(){}};
  globalThis.document={baseURI:'http://x/',documentElement:{dataset:data,style:{setProperty:(k,v)=>{gaya[k]=v;},removeProperty:k=>{delete gaya[k];}}}};
  const {pasangTema}=await import('../src/services/theme.js');
  pasangTema({id:'hutan',kecerahan:0,posisiX:50,posisiY:50,gayaMasuk:'kaca',gayaDashboard:'kaca-embun'});
  assert.equal(data.gayaDashboard,'kaca-embun');
  assert.ok(!('gambarDalam' in data));assert.ok(!('--t-gambar-dalam' in gaya));
  delete globalThis.document;
});

test('F. terpasang: index.html, service worker, tombol di jendela Tema', ()=>{
  assert.match(read('index.html'),/href="\.\/src\/styles\/kaca-embun\.css"/);
  assert.ok(read('sw.js').includes("'./src/styles/kaca-embun.css'"));
  const picker=read('src/ui/theme-picker.js');
  assert.match(picker,/data-pilih-dalam/);assert.match(picker,/data-hapus-dalam/);assert.match(picker,/accept="image\/\*" hidden data-berkas-dalam/);
});

test('G. dirapikan (v1.5.64): satu warna aksen dari tema, kartu tanpa buram per kartu, latar dilembutkan sekali', ()=>{
  assert.match(tanpaKomentar,/--k-aksen:var\(--t-utama,/);
  assert.doesNotMatch(tanpaKomentar,/rgb\(84,120,230\)\)!important|--k-biru/,'tidak ada warna biru mati yang bertabrakan dengan warna tema');
  assert.match(tanpaKomentar,/\.content :is\(\.card,\.dash-panel,\.dash-stat,\.dash-hero,\.panduan-menu,\.langkah-alur\)\{\n  background:var\(--k-kaca\)!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important/);
  assert.match(tanpaKomentar,/\.app-shell::before\{content:"";position:fixed;inset:-24px;z-index:-1;pointer-events:none/);
});

test('H. jendela Tema dibagi 4 bagian bertab; semua tombol lama tetap ada (v1.5.65)', ()=>{
  const picker=read('src/ui/theme-picker.js');
  for(const b of ['tema','masuk','dashboard','gambar']){assert.ok(picker.includes(`data-buka-bagian="${b}"`),b);assert.ok(picker.includes(`data-bagian-tema="${b}"`),b);}
  for(const k of ['data-baris-folder','data-daftar-tema','data-kecerahan-tema','data-pilih-gaya="kaca"','data-folder-dashboard','data-daftar-gaya-dashboard','data-pilih-gambar','data-atur-potongan','data-hapus-gambar','data-pilih-dalam','data-hapus-dalam','data-tema-bawaan','data-tema-selesai'])assert.ok(picker.includes(k),k);
  assert.ok(read('src/styles/tema.css').includes('.bagian-tema[hidden]{display:none!important}'),'bagian tersembunyi benar-benar tersembunyi');
});
test('I. Kaca Embun: isi segaris dengan bilah atas, Alur sama tinggi, kaki ringkas (v1.5.65)', ()=>{
  assert.match(tanpaKomentar,/\.content\{padding:4px 0 16px!important\}/);
  assert.match(tanpaKomentar,/\.alur-daftar\{grid-template-rows:repeat\(var\(--baris,6\),1fr\)!important/);
  assert.match(tanpaKomentar,/\.footer\{width:max-content!important/);
});
