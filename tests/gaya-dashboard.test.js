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

test('C. pasangTema: gaya dipasang dengan tema; tanpa tema hanya bila bukan Standar (v1.4.61)',()=>{
  const src=read('src/services/theme.js');
  assert.match(src,/root\.dataset\.gayaDashboard=GAYA_DASHBOARD\.includes\(pref\.gayaDashboard\)/);
  assert.match(src,/if\(GAYA_DASHBOARD\.includes\(pref\.gayaDashboard\)&&pref\.gayaDashboard!=='standar'\)root\.dataset\.gayaDashboard=pref\.gayaDashboard;\s*else delete root\.dataset\.gayaDashboard;/);
});

test('D. dashboard: setiap bagian punya penanda, pita tema tetap ada, sapaan memakai salamWaktu',()=>{
  const src=read('src/pages/dashboard.js');
  for(const b of ['sampul','hero','alur','angka','grafik','samping'])assert.match(src,new RegExp(`dash-bagian-${b}\\b`),b);
  assert.match(src,/<div class="tema-pita" aria-hidden="true"><\/div>/);
  assert.match(src,/escapeHtml\(salamWaktu\(\)\)/);
  assert.doesNotMatch(src,/setInterval/,'tanpa pewaktu di dashboard supaya ringan');
});

test('E. CSS gaya dashboard: setiap gaya punya aturan, hanya di dalam aplikasi',()=>{
  for(const g of GAYA_DASHBOARD.filter(g=>g!=='standar'))assert.match(bagianGaya,new RegExp(`html\\[data-di-aplikasi\\]\\[data-gaya-dashboard="${g}"\\]`),g);
  const pemilih=bagianGaya.match(/^[^{}@/\n][^{}]*\{/gm)||[];
  for(const p of pemilih.filter(p=>p.includes('data-gaya-dashboard')))
    assert.match(p,/html\[data-di-aplikasi\]\[data-gaya-dashboard/,p);
  assert.match(bagianGaya,/\.dash-sampul,\.dash-isi\{display:contents\}/,'gaya Standar: susunan tidak berubah');
  assert.match(bagianGaya,/\.dash-sapa,\.dash-kutip\{display:none\}/);
});

test('F. dashboard tetap diam dan ringan: tanpa animasi, video, gambar baru, atau warna hex',()=>{
  const aturan=bagianGaya.replace(/\/\*[\s\S]*?\*\//g,'');
  assert.doesNotMatch(aturan,/animation|@keyframes|transition|<video|backdrop-filter/i);
  /* Satu-satunya url(): gambar halaman Masuk bawaan untuk Langit Biru (sudah ada, tidak menambah unduhan). */
  assert.deepEqual(bagianGaya.match(/url\([^)]*\)/g),["url('../../assets/login-background.webp')"]);
  assert.doesNotMatch(bagianGaya,/(?:^|[;{])\s*(?:color|background)\s*:\s*#/m);
  assert.doesNotMatch(read('src/pages/dashboard.js'),/latar-gerak|<video|pasangLatarGerak/);
});

test('G. jendela Tema: folder dan pilihan gaya dashboard, nonaktif pada Langit Biru',()=>{
  const src=read('src/ui/theme-picker.js');
  assert.match(src,/data-folder-gaya-dashboard/);
  assert.match(src,/data-pilih-gaya-dashboard/);
  assert.match(src,/terapkan\(\{gayaDashboard:gaya\}\)/);
  assert.doesNotMatch(src,/data-pilih-gaya-dashboard[^`]*disabled/,'v1.4.61: aktif juga pada Langit Biru');
  assert.match(src,/terapkan\(\{id:TEMA_BAWAAN,kecerahan:0,gayaDashboard:'standar'\}\)/,'Kembalikan Tampilan Bawaan = Standar');
});

test('H. Langit Biru memakai gambar & warna halaman Masuk bawaan (senada dengan halaman Masuk)',()=>{
  assert.match(bagianGaya,/html\[data-di-aplikasi\]\[data-gaya-dashboard\]:where\(:not\(\[data-tema\]\)\)\{\s*--t-gambar:url\('\.\.\/\.\.\/assets\/login-background\.webp'\)/);
  assert.match(read('src/styles/app.css'),/url\('\.\.\/\.\.\/assets\/login-background\.webp'\)/,'berkas yang sama dengan halaman Masuk');
});

test('I. Panggung Kaca: bingkai gelap dari warna tinta tema, tepi warna aktif, kutipan hias',()=>{
  assert.ok(GAYA_DASHBOARD.includes('panggung'));
  assert.ok(FOLDER_GAYA_DASHBOARD.find(f=>f.id==='bergambar').isi.includes('panggung'));
  assert.match(bagianGaya,/--panggung:color-mix\(in srgb,var\(--t-tinta\)/);
  assert.match(bagianGaya,/\[data-gaya-dashboard="panggung"\] \.dash-isi\{display:flex/);
  assert.match(bagianGaya,/\[data-gaya-dashboard="panggung"\] \.dash-kutip\{display:block/);
  assert.match(read('src/pages/dashboard.js'),/<div class="dash-isi">/);
});

test('J. HP/tablet mendatar: gambar dipendekkan',()=>{
  assert.match(bagianGaya,/@media screen and \(orientation:landscape\) and \(max-height:560px\)/);
});

test('K. Lukisan Alam (v1.4.62): papan menu melayang hanya pada gaya ini, kartu berhias bukit warna tema',()=>{
  assert.ok(GAYA_DASHBOARD.includes('lukis'));
  assert.ok(FOLDER_GAYA_DASHBOARD.find(f=>f.id==='bergambar').isi.includes('lukis'));
  assert.equal(NAMA_GAYA_DASHBOARD.lukis,'Lukisan Alam');
  const aturan=bagianGaya.replace(/\/\*[\s\S]*?\*\//g,'');
  /* Papan menu bawaan (setinggi layar) tidak diubah: setiap aturan .sidebar di bagian ini
     terikat pada gaya lukis. */
  for(const p of aturan.match(/[^{}]*\.sidebar[^{]*\{/g)||[])
    assert.match(p,/data-gaya-dashboard="(?:lukis|ceria)"|^\s*\.sidebar-kutip\{$|\.sidebar-kartu,/,p);
  assert.match(aturan,/\[data-gaya-dashboard="lukis"\] \.sidebar-spacer\{display:none\}/,'panel tidak memanjang sampai bawah');
  assert.match(aturan,/\[data-gaya-dashboard="lukis"\] \.nav\{flex:0 1 auto/);
  assert.match(aturan,/--lukis-panel:color-mix\(in srgb,color-mix\(in srgb,var\(--t-tinta\)/);
  assert.match(aturan,/\.dash-stat:nth-child\(2\)\{--rona-kartu:var\(--t-aktif\)\}/);
  assert.match(aturan,/left bottom\/100% 42px no-repeat/,'bukit hanya di jalur bawah, tidak di belakang tulisan');
  assert.match(read('src/ui/layout.js'),/<div class="sidebar-kutip" aria-hidden="true">/);
});

test('L. Pastel Ceria (v1.4.63): panel menu pastel melayang, spanduk sapaan dengan tombol Lanjutkan',()=>{
  assert.ok(GAYA_DASHBOARD.includes('ceria'));
  assert.ok(FOLDER_GAYA_DASHBOARD.find(f=>f.id==='bergambar').isi.includes('ceria'));
  assert.equal(NAMA_GAYA_DASHBOARD.ceria,'Pastel Ceria');
  const aturan=bagianGaya.replace(/\/\*[\s\S]*?\*\//g,'');
  assert.match(aturan,/\.brand-sapa,\.sidebar-kartu,\.dash-sapa-aksi\{display:none\}/,'gaya lain tidak berubah');
  assert.match(aturan,/\[data-gaya-dashboard="ceria"\] \.sidebar\{height:auto;max-height:calc\(100dvh - 28px\)/,'tidak sampai bawah');
  assert.match(aturan,/--ceria-panel:color-mix\(in srgb,var\(--t-utama\)/,'warna dari tema');
  assert.match(aturan,/\[data-gaya-dashboard="ceria"\] \.btn\{border-radius:14px\}/,'tombol rapi seragam');
  const layout=read('src/ui/layout.js');
  assert.match(layout,/<div class="brand-sapa">Hai, \$\{escapeHtml\(profile\.name\)\} 👋<\/div>/);
  assert.match(layout,/data-ke-alur/);
  const dash=read('src/pages/dashboard.js');
  assert.match(dash,/const lanjut=langkah\.find\(item=>item\.berikutnya\)\|\|null;/);
  assert.match(dash,/class="btn btn-primary dash-sapa-aksi" data-alur-route="\$\{escapeHtml\(lanjut\.route\)\}"/);
});
