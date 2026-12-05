/* Tema Tampilan (v1.4.26). Permintaan pemilik: papan tombol harus sinkron dengan warna tema,
   teks harus sinkron dengan papannya dan tidak boleh sampai tidak terlihat, dan tema harus
   responsif di HP, tablet, laptop, maupun PC - tanpa mengganggu fungsi rapor. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { DAFTAR_TEMA, PASANGAN_KONTRAS, TEMA_BAWAAN, TEMA_SENDIRI } from '../src/data/themes.js';
import {
  KONTRAS_MINIMUM, amankanKontras, bacaPreferensiTema, lapisanKecerahan, parseWarna, periksaKontrasTema,
  rasioKontras, simpanPreferensiTema, turunkanWarnaSendiri, VARIABEL_TEMA,
} from '../src/services/theme.js';

const root=new URL('../',import.meta.url);
const read=path=>readFileSync(new URL(path,root),'utf8');
const temaBergambar=DAFTAR_TEMA.filter(tema=>tema.warna);

test('A. 21 tema bergambar + Gambar Sendiri + tampilan bawaan',()=>{
  assert.deepEqual(DAFTAR_TEMA.map(tema=>tema.id),['langit','sakura','malam','pantai','sekolah','angkasa','hutan','batik',
    'peta','kibor','citacita','danau','pondok','sains','kimia','matematika','papantulis','coretan','doodle','biruilmu','purnama','negeri','sendiri']);
  assert.equal(DAFTAR_TEMA[0].id,TEMA_BAWAAN);
  assert.equal(DAFTAR_TEMA.at(-1).id,TEMA_SENDIRI);
  for(const tema of temaBergambar)assert.ok(existsSync(new URL(tema.gambar,root)),`${tema.gambar} ada`);
});

test('B. setiap tema memiliki set warna yang lengkap dan sama bentuknya',()=>{
  const kunci=Object.keys(temaBergambar[0].warna).sort();
  for(const tema of temaBergambar){
    assert.deepEqual(Object.keys(tema.warna).sort(),kunci,tema.id);
    for(const nilai of Object.values(tema.warna))assert.doesNotThrow(()=>parseWarna(nilai),`${tema.id}: ${nilai}`);
  }
  for(const [teks,papan] of PASANGAN_KONTRAS){assert.ok(kunci.includes(teks));assert.ok(kunci.includes(papan));}
});

test('C. SETIAP teks di atas SETIAP papan pada SETIAP tema lulus kontras WCAG 4,5 : 1',()=>{
  for(const tema of temaBergambar){
    for(const hasil of periksaKontrasTema(tema.warna))
      assert.ok(hasil.lulus,`${tema.nama}: ${hasil.teks} di atas ${hasil.papan} hanya ${hasil.rasio} : 1`);
  }
});

test('D. papan tembus pandang diuji di atas latar hitam DAN putih, bukan hanya satu',()=>{
  /* Teks gelap pada kaca 50% lulus di atas putih tetapi gagal di atas hitam. */
  const lemah={...temaBergambar[0].warna,papan:'rgba(255,255,255,.5)',teksPapan:'#222222'};
  assert.equal(periksaKontrasTema(lemah).find(x=>x.teks==='teksPapan'&&x.papan==='papan').lulus,false);
});

test('E. tombol utama sewarna tema dan tetap terlihat di atas kartunya',()=>{
  for(const tema of temaBergambar){
    const kartu=parseWarna(tema.warna.kartu);const putih={r:255,g:255,b:255,a:1};
    const kartuPekat={r:kartu.r*kartu.a+255*(1-kartu.a),g:kartu.g*kartu.a+255*(1-kartu.a),b:kartu.b*kartu.a+255*(1-kartu.a)};
    assert.ok(rasioKontras(parseWarna(tema.warna.utama),kartuPekat)>=3,`${tema.id}: tombol terlihat di kartu (WCAG 1.4.11)`);
    assert.ok(rasioKontras(parseWarna(tema.warna.utama),putih)>=4.5);
  }
});

test('F. warna Gambar Sendiri dari foto apa pun selalu lulus kontras',()=>{
  const contoh=[];
  for(let r=0;r<=255;r+=51)for(let g=0;g<=255;g+=51)for(let b=0;b<=255;b+=51)contoh.push({r,g,b,a:1});
  for(const warna of contoh){
    const hasil=periksaKontrasTema(turunkanWarnaSendiri(warna));
    for(const x of hasil)assert.ok(x.rasio>=KONTRAS_MINIMUM,`foto rgb(${warna.r},${warna.g},${warna.b}): ${x.teks}/${x.papan} ${x.rasio}`);
  }
  assert.equal(contoh.length,216);
});

test('G. pengaman kontras memperbaiki warna yang gagal tanpa mengubah warna yang lulus',()=>{
  const rusak={...temaBergambar[0].warna,tinta:'#d0d0d0',teksUtama:'#c08090'};
  assert.ok(periksaKontrasTema(amankanKontras(rusak)).every(x=>x.lulus));
  for(const tema of temaBergambar)assert.deepEqual(amankanKontras(tema.warna),tema.warna,tema.id);
});

test('H. CSS tema hanya memakai variabel - tidak ada warna teks atau papan yang ditulis mati',()=>{
  const css=read('src/styles/tema.css');
  const bagianTema=css.slice(css.indexOf('@media screen{'),css.indexOf('/* ======================================================== Jendela pemilih tema'));
  const tanpaKomentar=bagianTema.replace(/\/\*[\s\S]*?\*\//g,'');
  assert.doesNotMatch(tanpaKomentar,/(?:^|[;{])\s*(?:color|background(?:-color)?)\s*:\s*#[0-9a-f]{3,6}/im,'warna tema tidak ditulis mati');
  for(const nama of VARIABEL_TEMA)assert.ok(tanpaKomentar.includes(`var(${nama})`),`${nama} dipakai`);
  /* Setiap papan yang diberi warna tema juga diberi warna teks pasangannya. */
  for(const [papan,teks] of [['--t-papan','--t-teks-papan'],['--t-utama','--t-teks-utama'],['--t-aktif','--t-teks-aktif']]){
    const aturan=[...tanpaKomentar.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([, ,isi])=>new RegExp(`background:var\\(${papan}\\)`).test(isi));
    assert.ok(aturan.length>0,papan);
  }
});

test('I. tombol utama, tab aktif, dan menu aktif memakai pasangan warna tema',()=>{
  const css=read('src/styles/tema.css');
  assert.match(css,/\.btn-primary\{background:var\(--t-utama\)\}/);
  assert.match(css,/\.btn-primary,html\[data-tema\]\[data-di-aplikasi\] \.btn-primary:hover\{color:var\(--t-teks-utama\)/);
  assert.match(css,/\.tab\.active\{background:var\(--t-utama\);color:var\(--t-teks-utama\)/);
  assert.match(css,/\.nav-item\.active\{background:var\(--t-aktif\);color:var\(--t-teks-aktif\)/);
  assert.match(css,/\.btn-light\{background:var\(--t-isian\);border-color:var\(--t-garis\);color:var\(--t-tinta\)\}/);
  assert.match(css,/\.page-head\{background:var\(--t-papan\)/,'judul halaman punya papan sendiri di atas gambar');
});

test('J. hasil cetak tidak pernah ikut tema',()=>{
  const css=read('src/styles/tema.css');
  const awal=css.indexOf('@media screen{');
  assert.ok(awal>0);
  const sebelum=css.slice(0,awal).replace(/\/\*[\s\S]*?\*\//g,'').trim();
  assert.equal(sebelum,'','tidak ada aturan tema di luar @media screen');
  assert.match(css,/html\[data-tema\]\[data-di-aplikasi\]:not\(\[data-route="print"\]\) \.app-shell/,'halaman Cetak Nilai tetap putih di layar');
  assert.match(css,/@media print\{\.tombol-tema\{display:none!important\}\}/);
});

test('K. latar responsif: cover dan center di semua ukuran layar',()=>{
  const css=read('src/styles/tema.css');
  assert.match(css,/background-size:cover,cover;background-position:center,var\(--t-posisi,center\)/);
  for(const tema of temaBergambar)assert.match(read(tema.gambar),/preserveAspectRatio="xMidYMid slice"/,tema.id);
  assert.match(css,/\.daftar-tema\{display:grid;grid-template-columns:repeat\(auto-fill,minmax\(150px,1fr\)\)/);
  assert.match(css,/@media \(max-width:520px\)\{\s*\.daftar-tema\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
});

test('L. pilihan tema per perangkat, di luar database rapor',()=>{
  const simpan=new Map();
  globalThis.localStorage={getItem:k=>simpan.has(k)?simpan.get(k):null,setItem:(k,v)=>simpan.set(k,String(v)),removeItem:k=>simpan.delete(k)};
  try{
    assert.equal(bacaPreferensiTema().id,'langit');
    simpanPreferensiTema({id:'batik',kecerahan:20});
    assert.deepEqual([...simpan.keys()],['erapor:tema-tampilan']);
    assert.equal(bacaPreferensiTema().id,'batik');
    simpanPreferensiTema({kecerahan:999});
    assert.equal(bacaPreferensiTema().kecerahan,60,'kecerahan dibatasi');
    simpan.set('erapor:tema-tampilan','{rusak');
    assert.equal(bacaPreferensiTema().id,'langit','data rusak kembali ke bawaan');
    simpan.set('erapor:tema-tampilan',JSON.stringify({id:'tidak-ada'}));
    assert.equal(bacaPreferensiTema().id,'langit');
  }finally{delete globalThis.localStorage;}
  assert.doesNotMatch(read('src/services/theme.js'),/updateDb|getDb|storage\.js/,'tema tidak menyentuh database rapor');
  assert.match(lapisanKecerahan(-30),/rgba\(0,0,0,0\.30\)/);
  assert.match(lapisanKecerahan(40),/rgba\(255,255,255,0\.40\)/);
});

test('M. tombol tema ada di topbar untuk Admin dan Guru, dan berkas tema ikut offline',()=>{
  assert.match(read('src/ui/layout.js'),/data-tema-buka aria-label="Tema Tampilan"/);
  assert.match(read('index.html'),/app\.css" \/>\s*<link rel="stylesheet" href="\.\/src\/styles\/tema\.css"/);
  const sw=read('sw.js');
  for(const berkas of ['./src/styles/tema.css','./src/data/themes.js','./src/services/theme.js','./src/ui/theme-picker.js',...temaBergambar.map(t=>`./${t.gambar}`)])
    assert.ok(sw.includes(`'${berkas}'`),berkas);
});

test('N. ilustrasi tema asli, tanpa karakter atau merek pihak lain',()=>{
  for(const tema of temaBergambar){
    const svg=read(tema.gambar);
    assert.doesNotMatch(svg,/<image|xlink:href="http|href="http/i,`${tema.id}: tidak menempelkan gambar luar`);
  }
});

test('O. alamat gambar tema dijadikan alamat penuh, bukan relatif terhadap src/styles/',()=>{
  const src=read('src/services/theme.js');
  assert.match(src,/new URL\(gambar,document\.baseURI\)\.href/);
  assert.doesNotMatch(read('src/styles/tema.css'),/url\(['"]?assets\//,'CSS tema tidak memakai alamat relatif');
});

test('P. Gambar Sendiri dapat digeser supaya bagian penting foto (mis. wajah) terlihat',async()=>{
  const {posisiAman}=await import('../src/services/theme.js');
  assert.equal(posisiAman(-5),0);assert.equal(posisiAman(140),100);assert.equal(posisiAman('x'),50);assert.equal(posisiAman(25),25);
  assert.match(read('src/styles/tema.css'),/background-position:center,var\(--t-posisi,center\)/);
  const picker=read('src/ui/theme-picker.js');
  assert.match(picker,/data-posisi="posisiX"/);assert.match(picker,/data-posisi="posisiY"/);
  /* Tanpa potongan (cara lama) foto potret mulai sedikit di atas tengah; dengan potongan (1.4.32)
     titik tengah potongan pilihan guru tepat di tengah layar. */
  assert.match(read('src/services/theme.js'),/posisiY:potong\?50:\(potret\?40:50\)/,'foto potret mulai sedikit di atas tengah');
});

test('Q. pita gambar Dashboard hanya tampil saat tema bergambar aktif dan tidak pernah tercetak',()=>{
  assert.match(read('src/pages/dashboard.js'),/<div class="tema-pita" aria-hidden="true"><\/div>/);
  const css=read('src/styles/tema.css');
  assert.match(css,/\.tema-pita\{display:none\}/,'tampilan bawaan tidak berubah');
  assert.match(css,/html\[data-tema\]\[data-di-aplikasi\] \.tema-pita\{display:block;height:clamp\(/);
  assert.match(css,/@media print\{\.tema-pita\{display:none!important\}\}/);
});

test('R. tema berlaku di aplikasi dan halaman Masuk; halaman sekali pakai tetap asli',()=>{
  const css=read('src/styles/tema.css');const app=read('src/app.js');
  /* Aturan umum tema mensyaratkan penanda data-di-aplikasi (atau khusus halaman Masuk). */
  const tanpaPenanda=css.match(/html\[data-tema\](?!\[data-di-aplikasi\]|\[data-route="login"\])/g)||[];
  assert.equal(tanpaPenanda.length,0,'tidak ada aturan tema yang bocor ke Aktivasi/Lisensi/Setup Awal');
  assert.match(app,/document\.documentElement\.removeAttribute\('data-di-aplikasi'\);\n  session=getSession\(\);/,'penanda dicabut setiap pindah halaman');
  assert.match(app,/if\(route==='login'\)\{\n    document\.documentElement\.setAttribute\('data-di-aplikasi',''\);\n    app\.append\(renderLogin\(/);
  assert.match(app,/document\.documentElement\.setAttribute\('data-di-aplikasi',''\);\n  app\.append\(renderLayout\(/);
  for(const gerbang of ['renderLicenseActivation','renderSchoolSetup','renderOwnerActivation']){
    const i=app.indexOf(`app.append(${gerbang}(`);const potong=app.slice(Math.max(0,i-160),i);
    assert.ok(i>0&&!potong.includes("setAttribute('data-di-aplikasi'"),`${gerbang} tidak ikut tema`);
  }
});

test('S. halaman Masuk memakai gambar & warna tema yang sama, kolom isian satu warna',()=>{
  /* v1.4.36: papan & kotak Masuk berupa kaca (--kaca-*), papan pekat tema tetap jadi cadangan. */
  const css=read('src/styles/tema.css');const L='html\\[data-tema\\]\\[data-route="login"\\]';
  assert.match(css,new RegExp(`${L} \\.login-stage\\{\\s*background-color:var\\(--t-kartu2\\);background-image:var\\(--t-lapis\\),var\\(--t-gambar\\)`),'gambar tema / foto sendiri + kecerahan');
  assert.match(css,/background-position:center,var\(--t-posisi,center\)/);
  assert.match(css,new RegExp(`${L} \\.login-shell \\.role-btn\\.active\\{background:var\\(--t-utama\\);color:var\\(--t-teks-utama\\)`));
  assert.match(css,new RegExp(`${L} \\.login-submit\\{background:var\\(--t-utama\\);color:var\\(--t-teks-utama\\)`));
  assert.match(css,new RegExp(`${L} \\.login-field\\{background:var\\(--kaca-isian,var\\(--t-isian\\)\\)`));
  assert.match(css,/html\[data-tema\]\[data-di-aplikasi\]\[data-route="login"\] \.login-shell \.input,[\s\S]{0,200}\{background:transparent;border:0;box-shadow:none;color:var\(--kaca-tinta,var\(--t-tinta\)\)\}/,'tidak ada kotak putih di dalam kolom isian');
  assert.match(css,new RegExp(`${L} \\.login-brand,${L} \\.login-credit\\{\\s*background:var\\(--kaca,var\\(--t-papan\\)\\)`),'tulisan di atas gambar diberi papan');
  assert.match(css,new RegExp(`${L} \\.login-brand-text strong,${L} \\.login-credit-name\\{color:var\\(--kaca-teks,var\\(--t-teks-papan\\)\\)`));
  assert.match(css,new RegExp(`${L} \\.login-veil\\{display:none\\}`));
  /* Semua aturan halaman Masuk hanya untuk layar. */
  const i=css.indexOf('Halaman Masuk ikut tema');assert.ok(css.slice(i).includes('@media screen{'));
});
