/* Halaman Masuk Kartu Belah & Sorot Gambar, Bentuk Tombol, tombol mata Robot (v1.5.66).

   Permintaan pemilik (contoh gambar yang disetujui): dua gaya Masuk baru (Kartu Belah; Sorot
   Gambar dalam tiga varian: penuh, papan terang, papan gelap), menu "Bentuk Tombol" di jendela
   Tema yang berlaku di tema apa pun, dan tombol mata password berbentuk robot yang tetap lurus.
   Gaya Retro TIDAK boleh berubah. Semuanya murni tampilan: formulir Masuk tetap sama. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BENTUK_TOMBOL, GAYA_MASUK, KUNCI_TEMA, bacaPreferensiTema, pasangBentukTombol, simpanPreferensiTema } from '../src/services/theme.js';

const read=p=>readFileSync(new URL(`../${p}`,import.meta.url),'utf8');
const tanpaKomentar=s=>s.replace(/\/\*[\s\S]*?\*\//g,'');
const cssMasuk=tanpaKomentar(read('src/styles/masuk-belah-sorot.css'));
const cssTombol=tanpaKomentar(read('src/styles/bentuk-tombol.css'));
const picker=read('src/ui/theme-picker.js');
const login=read('src/pages/login.js');

function pasangPenyimpanan(isi={}){
  const data={...isi};
  globalThis.localStorage={getItem:k=>k in data?data[k]:null,setItem:(k,v)=>{data[k]=String(v);},removeItem:k=>{delete data[k];}};
  return data;
}

test('A. gaya Masuk baru terdaftar, lama tetap ada, dan bisa dipilih di jendela Tema',()=>{
  for(const g of ['kaca','bingkai','panel','sapa','miring','belah','sorot','sorot-terang','sorot-gelap'])assert.ok(GAYA_MASUK.includes(g),g);
  for(const [g,nama] of [['belah','Kartu Belah'],['sorot','Sorot Gambar'],['sorot-terang','Sorot Terang'],['sorot-gelap','Sorot Gelap']])
    assert.ok(picker.includes(`data-pilih-gaya="${g}" aria-pressed="false">${nama}</button>`),g);
  pasangPenyimpanan({[KUNCI_TEMA]:JSON.stringify({id:'pantai',gayaMasuk:'sorot-gelap'})});
  assert.equal(bacaPreferensiTema().gayaMasuk,'sorot-gelap');
  pasangPenyimpanan({[KUNCI_TEMA]:JSON.stringify({id:'pantai',gayaMasuk:'tidak-ada'})});
  assert.equal(bacaPreferensiTema().gayaMasuk,'kaca');
});

test('B. CSS gaya Masuk hanya untuk layar & halaman Masuk bertema, memakai gambar tema',()=>{
  assert.ok(cssMasuk.trim().startsWith('@media screen{'));
  assert.doesNotMatch(cssMasuk,/@media print|url\(/);
  for(const p of cssMasuk.match(/^[^{}@\n][^{}]*\{/gm)||[])
    if(p.includes('data-gaya-masuk'))assert.match(p,/html\[data-tema\]\[data-route="login"\](\[data-gaya-masuk(="belah"|\^="sorot"|="sorot"|="sorot-terang")\]|:is\(\[data-gaya-masuk="belah"\],\[data-gaya-masuk\^="sorot"\]\))/,p);
  assert.match(cssMasuk,/var\(--t-gambar\)/,'gambar tema / Gambar Sendiri');
  /* Sorot Gambar (penuh) hanya menampilkan kendali Masuk: logo, judul, petunjuk, kotak bantuan disembunyikan. */
  assert.match(cssMasuk,/\[data-gaya-masuk="sorot"\] :is\(\.login-shell-head h2,\.login-shell-head p,\.login-help\)\{display:none!important\}/);
  /* v1.5.68: logo Tut Wuri, daerah, sekolah tetap tampil di atas tombol Admin/Guru. */
  assert.match(cssMasuk,/\[data-gaya-masuk="sorot"\] \.login-crest-row\{display:flex!important/);
  assert.match(cssMasuk,/\[data-gaya-masuk="sorot"\] \.login-layout::after\{display:none\}/,'tanpa papan hitam/putih');
  assert.match(cssMasuk,/\[data-gaya-masuk="sorot-terang"\]\{--s-tinta/,'varian papan terang');
});

test('C. Bentuk Tombol: pilihan tersimpan per perangkat, dipasang di <html>, dikosongkan oleh Tampilan Bawaan',()=>{
  assert.deepEqual([...BENTUK_TOMBOL],['lembut','tebal']);
  pasangPenyimpanan();
  assert.equal(bacaPreferensiTema().bentukTombol,'');
  simpanPreferensiTema({bentukTombol:'tebal'});
  assert.equal(bacaPreferensiTema().bentukTombol,'tebal');
  pasangPenyimpanan({[KUNCI_TEMA]:JSON.stringify({id:'langit',bentukTombol:'aneh'})});
  assert.equal(bacaPreferensiTema().bentukTombol,'');
  const root={dataset:{}};
  pasangBentukTombol('lembut',root);assert.equal(root.dataset.bentukTombol,'lembut');
  pasangBentukTombol('',root);assert.equal('bentukTombol' in root.dataset,false);
  assert.match(read('src/services/theme.js'),/pasangBentukTombol\(pref\.bentukTombol,root\);\n  if\(!tema\|\|!warna\|\|!gambar\)\{/,'berlaku juga di Langit Biru');
  assert.match(picker,/data-buka-bagian="tombol"/);
  for(const b of ['""','"lembut"','"tebal"'])assert.ok(picker.includes(`data-pilih-bentuk=${b}`),b);
  assert.match(picker,/gayaDashboard:'standar',bentukTombol:''\}\)/);
  assert.match(read('index.html'),/setAttribute\('data-bentuk-tombol',p\.bentukTombol\)/,'dipasang sebelum CSS supaya tidak berkedip');
});

test('D. Bentuk Tombol & mata Robot tidak menyentuh Retro; tombol tidak digeser dari tempatnya',()=>{
  const pemilih=cssTombol.match(/^[^{}@\n][^{}]*\{/gm)||[];
  for(const p of pemilih)if(p.includes('data-bentuk-tombol'))assert.match(p,/^\s*html:not\(\[data-gaya-dashboard\^="retro"\]\)\[data-bentuk-tombol/,p);
  assert.match(cssTombol,/html:not\(\[data-gaya-dashboard\^="retro"\]\) \.login-shell \.password-toggle\.tombol-mata \.mata-robot\{display:block\}/);
  assert.match(cssTombol,/\.password-toggle \.mata-robot\{display:none\}/,'Retro tetap memakai mata lama');
  assert.doesNotMatch(cssTombol,/translateY\(-/,'tidak ada tombol yang diangkat (tetap sejajar)');
  assert.doesNotMatch(cssTombol,/rotate\(/,'mata robot tidak dimiringkan');
  assert.doesNotMatch(cssTombol,/url\(/);
});

test('E. mata Robot: tombol yang sama, fungsi lihat/sembunyikan password tetap',()=>{
  assert.match(login,/<button class="password-toggle tombol-mata" type="button" aria-label="Tampilkan password" aria-pressed="false" data-lihat="0"><span class="mata-emoji" aria-hidden="true">👁<\/span>\$\{MATA_ROBOT\}<\/button>/);
  assert.match(login,/password\.type=tampil\?'text':'password'/);
  assert.match(login,/tombol\.dataset\.lihat=tampil\?'1':'0'/);
  assert.match(login,/const MATA_ROBOT='<svg class="mata-robot"[^']*'/);
  assert.doesNotMatch(login.match(/const MATA_ROBOT='[^']*'/)[0],/#/,'tanpa warna hex (tidak mengganggu tema)');
});

test('F. berkas CSS baru dimuat halaman & ikut cache offline',()=>{
  for(const f of ['masuk-belah-sorot.css','bentuk-tombol.css']){
    assert.ok(read('index.html').includes(`<link rel="stylesheet" href="./src/styles/${f}" />`),f);
    assert.ok(read('sw.js').includes(`'./src/styles/${f}'`),f);
  }
});

test('G. v1.5.67: logo/nama sekolah & kredit pengembang tanpa latar, tetap terbaca',()=>{
  assert.match(cssMasuk,/:is\(\[data-gaya-masuk="belah"\],\[data-gaya-masuk\^="sorot"\]\) :is\(\.login-brand,\.login-credit\)\{\s*background:transparent!important;border-color:transparent!important;box-shadow:none!important/);
  assert.match(cssMasuk,/:is\(\.login-brand-text strong,\.login-credit-name\)\{color:rgb\(255,255,255\)!important;\s*text-shadow/);
});


test('H. v1.5.68: tombol jendela Retro _ □ X digambar (bukan huruf) dan sama besar',async()=>{
  const { IKON_JENDELA }=await import('../src/ui/ikon-jendela.js');
  for(const k of ['kecil','penuh','tutup'])assert.match(IKON_JENDELA[k],/^<svg viewBox="0 0 10 10"/,k);
  assert.match(login,/<span class="retro-jendela-masuk" aria-hidden="true"><i>\$\{IKON_JENDELA\.kecil\}<\/i><i>\$\{IKON_JENDELA\.penuh\}<\/i><i>\$\{IKON_JENDELA\.tutup\}<\/i><\/span>/);
  const retro=read('src/styles/retro.css');
  assert.doesNotMatch(retro,/content:"_ \\25A1/,'huruf garis bawah lama sudah diganti');
  assert.match(retro,/\.retro-jendela-masuk\{display:none\}/,'hanya tampil di gaya Retro');
  assert.match(retro,/\.retro-jendela-masuk>i\{width:22px;height:20px;display:grid;place-items:center/);
  const menu=read('src/ui/menu-retro.js');
  for(const k of ['kecil','penuh','tutup'])assert.ok(menu.includes(`\${IKON_JENDELA.${k}}</button>`),k);
});

test('I. v1.5.69: Kartu Belah - logo, judul, petunjuk di tengah',()=>{
  assert.match(cssMasuk,/\[data-gaya-masuk="belah"\] \.login-shell-head\{text-align:center\}/);
  assert.match(cssMasuk,/\[data-gaya-masuk="belah"\] \.login-crest-row\{justify-content:center\}/);
});
