/* Gaya Dashboard (v1.4.60): pilihan susunan dashboard dalam folder (Klasik / Bergambar /
   Fokus Kerja), sinkron dengan tema dan foto sendiri, disimpan per perangkat. Permintaan
   pemilik: gambar/video bergerak HANYA di halaman masuk, dan aplikasi tetap ringan. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FOLDER_GAYA_DASHBOARD, GAYA_DASHBOARD, NAMA_GAYA_DASHBOARD, VARIABEL_TURUNAN, warnaTurunan } from '../src/services/theme.js';
import { DAFTAR_TEMA } from '../src/data/themes.js';

const read=p=>readFileSync(new URL(`../${p}`,import.meta.url),'utf8');
const css=read('src/styles/tema.css');
const bagianGaya=css.slice(css.indexOf('Gaya Dashboard (v1.4.60)'),css.indexOf('Pratinjau mini gaya dashboard'));

test('A. setiap gaya masuk tepat satu folder, dan setiap gaya punya nama',()=>{
  const isi=FOLDER_GAYA_DASHBOARD.flatMap(f=>f.isi);
  assert.equal(new Set(isi).size,isi.length);
  assert.deepEqual([...isi].sort(),[...GAYA_DASHBOARD].sort());
  assert.deepEqual(FOLDER_GAYA_DASHBOARD.map(f=>f.nama),['Klasik','Bergambar','Fokus Kerja','Retro','Kaca']);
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
  /* Gaya Retro (v1.5.59) & Kaca Embun (v1.5.63) punya berkas sendiri (diuji di gaya-retro / gaya-kaca-embun.test.js). */
  for(const g of GAYA_DASHBOARD.filter(g=>g!=='standar'&&!g.startsWith('retro-')&&g!=='kaca-embun'))assert.match(bagianGaya,new RegExp(`html\\[data-di-aplikasi\\]\\[data-gaya-dashboard="${g}"\\]`),g);
  const pemilih=bagianGaya.match(/^[^{}@/\n][^{}]*\{/gm)||[];
  for(const p of pemilih.filter(p=>p.includes('data-gaya-dashboard')))
    assert.match(p,/html\[data-di-aplikasi\]\[data-gaya-dashboard/,p);
  assert.match(bagianGaya,/\.dash-sampul,\.dash-isi\{display:contents\}/,'gaya Standar: susunan tidak berubah');
  assert.match(bagianGaya,/\.dash-sapa,\.dash-kutip\{display:none\}/);
});

test('F. dashboard tetap diam dan ringan: tanpa animasi, video, gambar baru, atau warna hex',()=>{
  const aturan=bagianGaya.replace(/\/\*[\s\S]*?\*\//g,'');
  assert.doesNotMatch(aturan,/animation|@keyframes|transition|<video|backdrop-filter:(?!none)/i,'backdrop-filter hanya boleh dimatikan (lebih ringan)');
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
  assert.match(src,/terapkan\(\{id:TEMA_BAWAAN,kecerahan:0,gayaDashboard:'standar',bentukTombol:''\}\)/,'Kembalikan Tampilan Bawaan = Standar');
});

test('H. Langit Biru memakai gambar & warna halaman Masuk bawaan (senada dengan halaman Masuk)',()=>{
  assert.match(bagianGaya,/html\[data-di-aplikasi\]\[data-gaya-dashboard\]:where\(:not\(\[data-tema\]\)\)\{\s*--t-gambar:url\('\.\.\/\.\.\/assets\/login-background\.webp'\)/);
  assert.match(read('src/styles/app.css'),/url\('\.\.\/\.\.\/assets\/login-background\.webp'\)/,'berkas yang sama dengan halaman Masuk');
});

test('I. Panggung Kaca: bingkai gelap dari warna tinta tema, tepi warna aktif, kutipan hias',()=>{
  assert.ok(GAYA_DASHBOARD.includes('panggung'));
  assert.ok(FOLDER_GAYA_DASHBOARD.find(f=>f.id==='bergambar').isi.includes('panggung'));
  assert.match(bagianGaya,/--panggung:var\(--t-panggung\)/);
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
  /* v1.4.67: panel menu mengisi tinggi area isi (sejajar atas-bawah), lihat sejajar-menu.test.js. */
  assert.match(aturan,/\[data-gaya-dashboard="lukis"\] \.nav\{flex:1 1 auto/);
  assert.match(aturan,/--lukis-panel:var\(--t-lukis-panel\)/);
  assert.match(aturan,/\.dash-stat:nth-child\(2\)\{--rona-rgb:var\(--t-aktif-rgb\)\}/);
  assert.match(aturan,/left bottom\/100% 42px no-repeat/,'bukit hanya di jalur bawah, tidak di belakang tulisan');
  assert.match(read('src/ui/layout.js'),/<div class="sidebar-kutip" aria-hidden="true">/);
});

test('L. Pastel Ceria (v1.4.63): panel menu pastel melayang, spanduk sapaan dengan tombol Lanjutkan',()=>{
  assert.ok(GAYA_DASHBOARD.includes('ceria'));
  assert.ok(FOLDER_GAYA_DASHBOARD.find(f=>f.id==='bergambar').isi.includes('ceria'));
  assert.equal(NAMA_GAYA_DASHBOARD.ceria,'Pastel Ceria');
  const aturan=bagianGaya.replace(/\/\*[\s\S]*?\*\//g,'');
  assert.match(aturan,/\.brand-sapa,\.sidebar-kartu,\.dash-sapa-aksi\{display:none\}/,'gaya lain tidak berubah');
  assert.match(aturan,/\[data-gaya-dashboard="ceria"\] \.sidebar\{align-self:start;top:0;max-height:none;\s*height:calc\(100vh - var\(--isi-atas/,'melayang, setinggi area isi');
  assert.match(aturan,/--ceria-panel:var\(--t-ceria-panel\)/,'warna dari tema');
  assert.match(aturan,/\[data-gaya-dashboard="ceria"\] \.btn\{border-radius:14px\}/,'tombol rapi seragam');
  const layout=read('src/ui/layout.js');
  assert.match(layout,/<div class="brand-sapa">Hai, \$\{escapeHtml\(profile\.name\)\} 👋<\/div>/);
  assert.match(layout,/data-ke-alur/);
  const dash=read('src/pages/dashboard.js');
  assert.match(dash,/const lanjut=langkah\.find\(item=>item\.berikutnya\)\|\|null;/);
  assert.match(dash,/class="btn btn-primary dash-sapa-aksi" data-alur-route="\$\{escapeHtml\(lanjut\.route\)\}"/);
});

test('M. v1.4.64 sinkron tema di SEMUA HP: tanpa color-mix (baru ada di WebView 111+)',()=>{
  /* HP Android lama mengabaikan color-mix() sehingga semua tema tampil dengan warna cadangan
     yang sama. Campuran warna kini dihitung di theme.js (warnaTurunan). */
  assert.doesNotMatch(css.replace(/\/\*[\s\S]*?\*\//g,''),/color-mix/);
  for(const tema of DAFTAR_TEMA.filter(t=>t.warna)){
    const w=warnaTurunan(tema.warna);
    assert.deepEqual(Object.keys(w).sort(),[...VARIABEL_TURUNAN].sort(),tema.id);
    for(const [k,v] of Object.entries(w))assert.match(v,/^(\d{1,3},\d{1,3},\d{1,3}|rgba?\([\d.,]+\))$/,`${tema.id} ${k}`);
  }
  /* Setiap tema menghasilkan panel yang berbeda (bukan satu warna cadangan). */
  const panel=new Set(DAFTAR_TEMA.filter(t=>t.warna).map(t=>warnaTurunan(t.warna)['--t-ceria-panel']));
  assert.ok(panel.size>=DAFTAR_TEMA.filter(t=>t.warna).length-2);
  /* Langit Biru: semua variabel turunan punya nilai di CSS. */
  const langit=bagianGaya.slice(bagianGaya.indexOf(':where(:not([data-tema])){'));
  for(const v of VARIABEL_TURUNAN)assert.match(langit.slice(0,2500),new RegExp(`${v}:`),v);
  assert.match(read('src/services/theme.js'),/\[\.\.\.VARIABEL_TEMA,\.\.\.VARIABEL_TURUNAN,/,'dicabut saat kembali ke tampilan bawaan');
});

test('N. v1.4.64: kartu angka semua dari warna tema; tulisan Keluar hanya satu; tanpa plakat atas-bawah',()=>{
  const aturan=bagianGaya.replace(/\/\*[\s\S]*?\*\//g,'');
  for(const g of ['ceria','lukis','panggung'])
    for(const m of aturan.matchAll(new RegExp(`\\[data-gaya-dashboard="${g}"\\] \\.dash-stat:nth-child\\(\\d\\)\\{([^}]*)\\}`,'g')))
      assert.match(m[1],/var\(--t-/,`${g}: ${m[1]}`);
  const layout=read('src/ui/layout.js');
  assert.equal((layout.match(/>KELUAR</g)||[]).length,0,'judul KELUAR ganda dihapus');
  assert.match(layout,/<span>Keluar<\/span>/);
  assert.match(aturan,/\[data-gaya-dashboard="lukis"\] \.topbar,html\[data-di-aplikasi\]\[data-gaya-dashboard="ceria"\] \.topbar,\s*html\[data-di-aplikasi\]\[data-gaya-dashboard="lukis"\] \.footer,html\[data-di-aplikasi\]\[data-gaya-dashboard="ceria"\] \.footer\{\s*background:transparent/);
});

test('O. v1.4.65: tulisan bilah atas/kaki mengikuti terang-gelap tema pada kedua gaya melayang',()=>{
  const aturan=bagianGaya.replace(/\/\*[\s\S]*?\*\//g,'');
  for(const g of ['lukis','ceria']){
    assert.match(aturan,new RegExp(`\\[data-gaya-dashboard="${g}"\\] \\.footer[,{]`),g);
    assert.match(aturan,new RegExp(`\\[data-gaya-dashboard="${g}"\\]\\[data-tema-gelap\\] \\.footer`),g+' gelap');
  }
});

test('P. v1.4.68: tata letak teks Pastel Ceria tidak monoton (tanggal, pil info, kartu ikon besar, ringkasan bersebelahan)',()=>{
  const dash=read('src/pages/dashboard.js');
  assert.match(dash,/<span class="dash-sapa-tanggal">/);
  assert.match(dash,/<span class="dash-sapa-info"><span class="dash-sapa-chip">/);
  assert.match(dash,/<div class="dash-ringkas"><h2>Ringkasan Hari Ini<\/h2>/);
  const aturan=css.replace(/\/\*[\s\S]*?\*\//g,'');
  assert.match(aturan,/\.dash-sapa-tanggal,\.dash-sapa-info,\.dash-ringkas\{display:none\}/,'gaya lain tidak berubah');
  assert.match(aturan,/\[data-gaya-dashboard="ceria"\] \.dash-stat\{display:grid;grid-template-columns:auto minmax\(0,1fr\);\s*grid-template-areas:"ikon label" "ikon nilai" "kaki kaki"/);
  assert.match(aturan,/@media \(min-width:1200px\)\{\nhtml\[data-di-aplikasi\]\[data-gaya-dashboard="ceria"\] \.dash\{display:grid;grid-template-columns:minmax\(0,1\.6fr\) minmax\(0,1fr\)/);
  assert.match(aturan,/\.dash-isi>\.dash-bagian-angka\{grid-column:1;/);
  assert.match(aturan,/\.dash-isi>\.dash-bagian-hero\{grid-column:2;/);
});

test('Q. v1.4.69: judul "Dashboard" kiri atas dihilangkan HANYA di halaman Dashboard gaya Pastel Ceria & Lukisan Alam',()=>{
  const aturan=css.replace(/\/\*[\s\S]*?\*\//g,'');
  for(const gaya of ['ceria','lukis'])for(const kelas of ['page-title','page-sub'])
    assert.ok(aturan.includes(`html[data-di-aplikasi][data-gaya-dashboard="${gaya}"][data-route="dashboard"] .topbar-left .${kelas}`),`${gaya} ${kelas}`);
  for(const p of aturan.match(/[^{}]*\.topbar-left \.page-title[^{]*\{display:none\}/g)||[])
    assert.match(p,/data-route="dashboard"/,'halaman lain tetap berjudul');
});
