/* Gaya dashboard Retro Pastel & Retro Klasik (v1.5.59).

   Permintaan pemilik: menu Berkas/Edit/Lihat/Rapor/Alat/Bantuan, tombol bilah alat, dan kotak
   "Cari siswa atau mapel" pada gaya retro HARUS berfungsi. Test ini menjaga bahwa:
   - isi menu hanya jalan pintas ke halaman milik peran itu (tidak membuka akses baru);
   - pencarian hanya membaca, dan menemukan siswa/mapel/menu;
   - tombol Simpan hanya menekan tombol Simpan halaman bila jelas satu;
   - tampilan retro tidak menyentuh halaman Masuk, lembar cetak, atau huruf dokumen rapor. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { flattenNavigation } from '../src/data/navigation.js';
import { cariRetro, ruteDataSiswa, susunAlatRetro, susunMenuRetro, tombolSimpanHalaman } from '../src/ui/menu-retro.js';

const read=p=>readFileSync(new URL(`../${p}`,import.meta.url),'utf8');
const guru={role:'teacher',classId:'5B',semester:'Genap 2026/2027'};
const admin={role:'admin',semester:'Genap 2026/2027'};
const guruMapel={role:'teacher',guruMapel:true,classId:'5B',semester:'Genap 2026/2027'};
const ruteMenu=menus=>menus.flatMap(m=>m.isi).filter(x=>x.jenis==='rute').map(x=>x.route);

test('A. menu atas hanya berisi halaman milik peran itu', ()=>{
  for(const [sesi,peran] of [[guru,'teacher'],[admin,'admin'],[guruMapel,'guruMapel']]){
    const milik=new Set(flattenNavigation(peran).map(x=>x.route));
    const menus=susunMenuRetro(sesi);
    for(const r of ruteMenu(menus))assert.ok(milik.has(r),`${peran}: ${r} bukan menu peran ini`);
    for(const r of susunAlatRetro(sesi).map(x=>x.route))assert.ok(milik.has(r),`${peran}: alat ${r}`);
    /* Tidak ada menu kosong, dan tidak ada garis pemisah di ujung. */
    for(const m of menus){
      assert.ok(m.isi.some(x=>x.jenis==='rute'||x.jenis==='aksi'),m.id);
      assert.notEqual(m.isi[0].jenis,'garis');assert.notEqual(m.isi.at(-1).jenis,'garis');
    }
  }
});

test('B. guru: Berkas memuat cetak rapor & Keluar; menu Rapor memuat semua langkah kerja bernomor', ()=>{
  const menus=susunMenuRetro(guru);
  assert.deepEqual(menus.map(m=>m.label),['Berkas','Edit','Lihat','Rapor','Alat','Bantuan']);
  const berkas=menus.find(m=>m.id==='berkas').isi;
  assert.ok(berkas.some(x=>x.route==='print-report'));
  assert.ok(berkas.some(x=>x.aksi==='keluar'));
  const rapor=ruteMenu([menus.find(m=>m.id==='rapor')]);
  for(const r of ['student-update','objectives','weights','assessment','attendance','report-input','homeroom-note','promotion-input','print-report','print-ledger'])assert.ok(rapor.includes(r),r);
  assert.ok(!ruteMenu(menus).includes('dapodik-push'),'Kirim Dapodik hanya milik Admin');
  const alat=susunAlatRetro(guru).map(x=>x.label);
  assert.deepEqual(alat.slice(0,2),['Cetak Rapor','Leger']);
  assert.ok(alat.length<=4);
});

test('C. admin: Alat memuat Dapodik; tidak ada menu cetak rapor milik guru', ()=>{
  const menus=susunMenuRetro(admin);
  const alat=ruteMenu([menus.find(m=>m.id==='alat')]);
  assert.ok(alat.includes('dapodik-push'));assert.ok(alat.includes('backup'));
  assert.ok(!ruteMenu(menus).includes('print-report'));
  assert.ok(susunAlatRetro(admin).some(x=>x.route==='dapodik-push'));
});

test('D. kotak Cari menemukan menu, siswa (nama/NIS), dan mapel; minimal 2 huruf', ()=>{
  const siswa=[{name:'Siswa Contoh 01',nis:'1001',classId:'5B'},{name:'Siswa Contoh 02',nis:'1002',classId:'5B'}];
  const mapel=[{name:'Matematika'},{name:'Bahasa Indonesia'}];
  assert.deepEqual(cariRetro(guru,'m',{siswa,mapel}),[]);
  const h1=cariRetro(guru,'contoh 02',{siswa,mapel});
  assert.equal(h1.length,1);assert.equal(h1[0].jenis,'siswa');assert.equal(h1[0].route,'student-update');assert.equal(h1[0].cari,'Siswa Contoh 02');
  assert.equal(cariRetro(guru,'1001',{siswa,mapel})[0].label,'Siswa Contoh 01');
  const h2=cariRetro(guru,'matem',{siswa,mapel});
  assert.deepEqual(h2.map(x=>[x.jenis,x.route]),[['mapel','report-input']]);
  assert.equal(cariRetro(admin,'matem',{siswa,mapel})[0].route,'reference-subjects');
  assert.ok(cariRetro(guru,'absensi',{siswa,mapel}).some(x=>x.jenis==='menu'&&x.route==='attendance'));
  assert.equal(cariRetro(admin,'contoh',{siswa,mapel})[0].route,'reference-students');
  /* Hasil dibatasi supaya daftar tidak memanjang. */
  const banyak=Array.from({length:30},(_,i)=>({name:`Siswa Contoh ${i}`}));
  assert.equal(cariRetro(guru,'siswa contoh',{siswa:banyak,mapel:[]}).filter(x=>x.jenis==='siswa').length,8);
});

test('E. guru mapel tidak memegang data siswa: pencarian tidak menampilkan siswa', ()=>{
  assert.equal(ruteDataSiswa('guruMapel'),null);
  const hasil=cariRetro(guruMapel,'contoh',{siswa:[{name:'Siswa Contoh 01'}],mapel:[]});
  assert.ok(!hasil.some(x=>x.jenis==='siswa'));
});

test('F. tombol Simpan hanya menekan tombol Simpan halaman bila jelas satu', ()=>{
  const tombol=(teks,{disabled=false,tampil=true}={})=>({textContent:teks,disabled,offsetParent:tampil?{}:null,closest:()=>null});
  const konten=list=>({querySelectorAll:()=>list});
  assert.equal(tombolSimpanHalaman(null).jenis,'kosong');
  assert.equal(tombolSimpanHalaman(konten([tombol('Batal')])).jenis,'kosong');
  assert.equal(tombolSimpanHalaman(konten([tombol('Simpan Catatan'),tombol('Batal')])).jenis,'satu');
  assert.equal(tombolSimpanHalaman(konten([tombol('Simpan',{disabled:true})])).jenis,'kosong');
  assert.equal(tombolSimpanHalaman(konten([tombol('Simpan',{tampil:false})])).jenis,'kosong');
  const banyak=tombolSimpanHalaman(konten([tombol('Simpan'),tombol('Simpan')]));
  assert.equal(banyak.jenis,'banyak');assert.equal(banyak.tombol.length,2);
  const semua=tombolSimpanHalaman(konten([tombol('Simpan'),tombol('Simpan'),tombol('Simpan Semua')]));
  assert.equal(semua.jenis,'satu');assert.match(semua.tombol[0].textContent,/Simpan Semua/);
});

test('G. menu retro tidak menulis data sendiri', ()=>{
  const kode=read('src/ui/menu-retro.js');
  assert.doesNotMatch(kode,/storage\.js|updateDb|saveDb|from '..\/services\/(?!students\.js|subjects\.js)/);
  assert.match(kode,/import \{ listStudents \} from '..\/services\/students\.js'/);
});

test('H. CSS retro: hanya layar, hanya di dalam aplikasi, huruf dokumen rapor tidak berubah', ()=>{
  const css=read('src/styles/retro.css');
  const tanpaKomentar=css.replace(/\/\*[\s\S]*?\*\//g,'');
  const awalMedia=tanpaKomentar.indexOf('@media screen{');
  assert.ok(awalMedia>0);
  /* Di luar @media screen hanya ada @font-face dan penyembunyi .retro-chrome. */
  const luar=tanpaKomentar.slice(0,awalMedia).replace(/@font-face\{[^}]*\}/,'').trim();
  assert.equal(luar,'.retro-chrome{display:none}');
  for(const pemilih of tanpaKomentar.match(/^[^{}@\n][^{}]*\{/gm)||[])
    if(pemilih.includes('data-gaya-dashboard^='))assert.match(pemilih,/\[data-di-aplikasi\]|\[data-route="login"\]/,pemilih);
  assert.match(css,/\.report-a4\{font-family:"Times New Roman"/);
  assert.match(css,/\.document-a4:not\(\.report-a4\)/);
  assert.doesNotMatch(tanpaKomentar,/@media print/);
  assert.ok(existsSync(new URL('../assets/fonts/vt323-latin.woff2',import.meta.url)),'huruf disimpan di aplikasi (offline)');
});

test('I. terpasang: layout, index.html, service worker, dan pilihan Tema', ()=>{
  assert.match(read('src/ui/layout.js'),/<div class="retro-chrome" data-retro><\/div>/);
  assert.match(read('src/ui/layout.js'),/pasangMenuRetro\(shell,/);
  assert.match(read('index.html'),/href="\.\/src\/styles\/retro\.css"/);
  const sw=read('sw.js');
  for(const f of ['./src/styles/retro.css','./src/ui/menu-retro.js','./assets/fonts/vt323-latin.woff2'])assert.ok(sw.includes(`'${f}'`),f);
  const picker=read('src/ui/theme-picker.js');
  assert.match(picker,/'retro-pastel':'/);assert.match(picker,/'retro-klasik':'/);
  /* Data Siswa menerima kata pencarian dari kotak Cari, sekali pakai. */
  const siswa=read('src/pages/students.js');
  assert.match(siswa,/sessionStorage\.getItem\('erapor:cari-siswa'\)/);
  assert.match(siswa,/sessionStorage\.removeItem\('erapor:cari-siswa'\)/);
});

test('J. halaman Masuk ikut retro (v1.5.60): hanya tampilan, kode login tidak berubah', ()=>{
  const css=read('src/styles/retro.css');
  for(const k of ['.login-stage','.login-shell','.login-brand','.login-credit','.role-btn','.login-submit'])
    assert.ok(css.includes(`html[data-gaya-dashboard^="retro-"][data-route="login"] ${k}`),k);
  /* Halaman Masuk retro tidak menyembunyikan isian, tombol, atau pesan apa pun dari login.js. */
  /* Aturan hiasan ::before/::after boleh dimatikan; elemennya sendiri tidak. */
  const sembunyi=[...css.matchAll(/\[data-route="login"\] ([^{]+)\{display:none/g)].map(m=>m[1]).filter(x=>!x.includes('::')).join(' ');
  for(const k of ['login-field','login-submit','login-error','login-link','login-ghost','login-help','role-switch','password-toggle'])
    assert.ok(!new RegExp(`\\.${k}(?![-\\w])(?!::)`).test(sembunyi),k);
});

test('K. latar retro ikut gambar tema (v1.5.62); tanpa tema tetap warna polos retro', ()=>{
  const css=read('src/styles/retro.css');
  const bagian=css.slice(css.indexOf('LATAR IKUT GAMBAR TEMA'));
  assert.ok(bagian.length>100);
  /* Gambar tema hanya dipakai bila tema benar-benar aktif (html[data-tema]). */
  for(const p of bagian.match(/^[^{}@/\n][^{}]*\{/gm)||[])
    if(p.includes('background-image')||/\.app-shell|\.login-stage/.test(p))assert.match(p,/html\[data-tema\]/,p);
  assert.match(bagian,/background-image:var\(--t-lapis\),var\(--t-gambar\)!important/);
  assert.match(bagian,/var\(--t-posisi,center\)/,'posisi potongan foto sendiri ikut dipakai');
  assert.match(bagian,/background-color:var\(--r-meja\)/,'warna retro tetap jadi dasar bila gambar belum termuat');
  /* Aturan polos lama tetap ada untuk tanpa tema. */
  assert.match(css,/html\[data-gaya-dashboard\^="retro-"\]\[data-di-aplikasi\]:not\(\[data-route="print"\]\) \.app-shell\{\n  background:var\(--r-meja\)/);
});
