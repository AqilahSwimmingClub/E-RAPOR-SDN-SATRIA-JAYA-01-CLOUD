/* Gaya Dashboard (v1.4.60): pilihan susunan dashboard dalam folder (Klasik / Bergambar /
   Fokus Kerja), sinkron dengan tema dan foto sendiri, disimpan per perangkat. Permintaan
   pemilik: gambar/video bergerak HANYA di halaman masuk, dan aplikasi tetap ringan. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FOLDER_GAYA_DASHBOARD, GAYA_DASHBOARD, NAMA_GAYA_DASHBOARD } from '../src/services/theme.js';

const read=p=>readFileSync(new URL(`../${p}`,import.meta.url),'utf8');
const css=read('src/styles/tema.css');
const bagianGaya=css.slice(css.indexOf('Gaya Dashboard (v1.4.60)'),css.indexOf('Pratinjau mini gaya dashboard'));

test('A. setiap gaya masuk tepat satu folder, dan setiap gaya punya nama',()=>{
  const isi=FOLDER_GAYA_DASHBOARD.flatMap(f=>f.isi);
  assert.equal(new Set(isi).size,isi.length);
  assert.deepEqual([...isi].sort(),[...GAYA_DASHBOARD].sort());
  assert.deepEqual(FOLDER_GAYA_DASHBOARD.map(f=>f.nama),['Klasik','Bergambar','Fokus Kerja']);
  for(const g of GAYA_DASHBOARD)assert.ok(NAMA_GAYA_DASHBOARD[g],g);
});

test('B. preferensi disimpan per perangkat (localStorage) dan nilai asing kembali ke standar',async()=>{
  const simpan={};
  globalThis.localStorage={getItem:k=>simpan[k]??null,setItem:(k,v)=>{simpan[k]=String(v);},removeItem:k=>{delete simpan[k];}};
  const {bacaPreferensiTema,simpanPreferensiTema}=await import('../src/services/theme.js');
  assert.equal(bacaPreferensiTema().gayaDashboard,'standar');
  simpanPreferensiTema({id:'hutan',gayaDashboard:'sapa'});
  assert.equal(JSON.parse(simpan['erapor:tema-tampilan']).gayaDashboard,'sapa');
  assert.equal(bacaPreferensiTema().gayaDashboard,'sapa');
  simpan['erapor:tema-tampilan']=JSON.stringify({id:'hutan',gayaDashboard:'<script>'});
  assert.equal(bacaPreferensiTema().gayaDashboard,'standar');
  simpanPreferensiTema({gayaMasuk:'panel'});
  assert.equal(bacaPreferensiTema().gayaMasuk,'panel','gaya halaman Masuk tetap terpisah');
  delete globalThis.localStorage;
});

test('C. pasangTema memasang data-gaya-dashboard hanya saat tema aktif',()=>{
  const src=read('src/services/theme.js');
  assert.match(src,/delete root\.dataset\.gayaDashboard/);
  assert.match(src,/root\.dataset\.gayaDashboard=GAYA_DASHBOARD\.includes\(pref\.gayaDashboard\)/);
});

test('D. dashboard: setiap bagian punya penanda, pita tema tetap ada, sapaan memakai salamWaktu',()=>{
  const src=read('src/pages/dashboard.js');
  for(const b of ['sampul','hero','alur','angka','grafik','samping'])assert.match(src,new RegExp(`dash-bagian-${b}\\b`),b);
  assert.match(src,/<div class="tema-pita" aria-hidden="true"><\/div>/);
  assert.match(src,/escapeHtml\(salamWaktu\(\)\)/);
  assert.doesNotMatch(src,/setInterval/,'tanpa pewaktu di dashboard supaya ringan');
});

test('E. CSS gaya dashboard: setiap gaya punya aturan, hanya berlaku saat tema aktif',()=>{
  for(const g of GAYA_DASHBOARD.filter(g=>g!=='standar'))assert.match(bagianGaya,new RegExp(`html\\[data-tema\\]\\[data-di-aplikasi\\]\\[data-gaya-dashboard="${g}"\\]`),g);
  const pemilih=bagianGaya.match(/^[^{}@/\n][^{}]*\{/gm)||[];
  for(const p of pemilih.filter(p=>p.includes('data-gaya-dashboard')))
    assert.match(p,/html\[data-tema\]\[data-di-aplikasi\]\[data-gaya-dashboard=/,p);
  assert.match(bagianGaya,/\.dash-sampul\{display:contents\}/,'tanpa tema susunan tidak berubah');
  assert.match(bagianGaya,/\.dash-sapa\{display:none\}/);
});

test('F. dashboard tetap diam dan ringan: tanpa animasi, video, gambar baru, atau warna hex',()=>{
  assert.doesNotMatch(bagianGaya,/animation|@keyframes|transition|<video|url\(/i);
  assert.doesNotMatch(bagianGaya,/(?:^|[;{])\s*(?:color|background)\s*:\s*#/m);
  assert.doesNotMatch(read('src/pages/dashboard.js'),/latar-gerak|<video|pasangLatarGerak/);
});

test('G. jendela Tema: folder dan pilihan gaya dashboard, nonaktif pada Langit Biru',()=>{
  const src=read('src/ui/theme-picker.js');
  assert.match(src,/data-folder-gaya-dashboard/);
  assert.match(src,/data-pilih-gaya-dashboard/);
  assert.match(src,/terapkan\(\{gayaDashboard:gaya\}\)/);
  assert.match(src,/pref\.id===TEMA_BAWAAN\?' disabled':''/);
});
