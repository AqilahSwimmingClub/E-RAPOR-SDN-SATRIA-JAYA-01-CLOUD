/* Gaya halaman Masuk "Panel Miring" (v1.4.98) - permintaan pemilik dari contoh gambar: kartu
   terang, jendela gambar tema bertepi miring di kiri (nama sekolah di atas, pengembang berfoto
   bulat di bawah), salam besar dan formulir Masuk di kanan. Sinkron dengan tema, foto sendiri,
   dan gambar bergerak/video. Hanya CSS: formulir Masuk tidak berubah. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GAYA_MASUK, KUNCI_TEMA, bacaPreferensiTema, kotakLatarGerak } from '../src/services/theme.js';

const read=p=>readFileSync(new URL(`../${p}`,import.meta.url),'utf8');
const M='html[data-tema][data-route="login"][data-gaya-masuk="miring"]';

test('A. "miring" adalah gaya yang sah, tersimpan, dan gaya lama tetap utuh',()=>{
  const isi=new Map();globalThis.localStorage={getItem:k=>isi.get(k)??null,setItem:(k,v)=>isi.set(k,String(v)),removeItem:k=>isi.delete(k)};
  assert.ok(GAYA_MASUK.includes('miring'));
  for(const g of ['kaca','bingkai','panel','sapa'])assert.ok(GAYA_MASUK.includes(g),g);
  isi.set(KUNCI_TEMA,JSON.stringify({id:'sakura',gayaMasuk:'miring'}));assert.equal(bacaPreferensiTema().gayaMasuk,'miring');
  isi.set(KUNCI_TEMA,JSON.stringify({id:'sendiri',gayaMasuk:'miring',bergerak:'video'}));
  assert.equal(bacaPreferensiTema().gayaMasuk,'miring');assert.equal(bacaPreferensiTema().bergerak,'video');
  isi.set(KUNCI_TEMA,JSON.stringify({id:'sakura',gayaMasuk:'tidak-ada'}));assert.equal(bacaPreferensiTema().gayaMasuk,'kaca','nilai asing kembali ke Kaca');
});

test('B. pilihan "Panel Miring" ada di jendela Tema beserta keterangannya',()=>{
  const picker=read('src/ui/theme-picker.js');
  assert.match(picker,/data-pilih-gaya="miring" aria-pressed="false">Panel Miring<\/button>/);
  assert.match(picker,/Panel Miring: kartu terang dengan jendela gambar bertepi miring/);
});

test('C. semua aturan Panel Miring hanya untuk halaman Masuk bertema, di dalam @media screen, tanpa warna hex',()=>{
  const isi=read('src/styles/tema.css').replace(/\/\*[\s\S]*?\*\//g,'');
  const sel=isi.split('}').map(b=>b.split('{').slice(-2,-1)[0]||'').filter(x=>x.includes('data-gaya-masuk="miring"'));
  assert.ok(sel.length>25);
  for(const s of sel)for(const bagian of s.split(','))assert.ok(bagian.trim().startsWith(M),bagian);
  const tumpuk=[];let kepala='';
  for(let i=0;i<isi.length;i++){const c=isi[i];
    if(c==='{'){tumpuk.push(kepala.trim());kepala='';}
    else if(c==='}'){tumpuk.pop();kepala='';}
    else{kepala+=c;if(c===';')kepala='';}
    if(c==='{'&&tumpuk.at(-1).startsWith(M))assert.ok(tumpuk.some(h=>h==='@media screen'),tumpuk.at(-1));}
  const blok=isi.slice(isi.indexOf(`${M} .login-stage{`));
  assert.doesNotMatch(blok,/(?:color|background(?:-color)?)\s*:\s*#/);
});

test('D. jendela gambar bertepi miring memakai gambar tema; foto sendiri & video ikut di jendela itu',()=>{
  const css=read('src/styles/tema.css');
  assert.ok(css.includes(`${M} .login-layout::before,\n${M} .login-layout>.latar-gerak{`));
  assert.match(css,/clip-path:polygon\(0 0,100% 0,calc\(100% - var\(--miring\)\) 100%,0 100%\)/);
  assert.match(css,/var\(--t-lapis\),var\(--t-gambar\);\s*background-size:cover,cover,cover/);
  const svc=read('src/services/theme.js');
  assert.match(svc,/const diKartu=utuh\|\|pref\.gayaMasuk==='sapa'\|\|pref\.gayaMasuk==='miring';/);
  /* Video dipangkas mengisi jendela seperti latar (bukan "utuh" seperti Panel Gambar). */
  assert.match(svc,/const utuh=pref\.gayaMasuk==='panel';/);
  const k=kotakLatarGerak(null,1920,1080,500,600,50,50);
  assert.ok(k.lebar>=500&&k.tinggi>=600,'video menutup penuh jendela');
});

test('E. salam besar tampil di kanan; warna kertas, teks, dan tombol mengikuti pasangan warna tema',()=>{
  const css=read('src/styles/tema.css');
  assert.ok(css.includes(`${M} .login-sapa{grid-area:sapa;display:block;`));
  assert.match(css,new RegExp(`login-sapa-salam\\{[^}]*color:var\\(--t-tinta\\)`));
  assert.ok(css.includes('background:var(--t-isian);border-radius:34px'));
  assert.match(css,/html\[data-tema\]\[data-route="login"\] \.login-submit\{background:var\(--t-utama\);color:var\(--t-teks-utama\)/);
});

test('F. formulir Masuk tidak diubah: gaya ini hanya CSS (halaman Masuk tidak menyebut "miring")',()=>{
  const login=read('src/pages/login.js');
  assert.doesNotMatch(login,/miring/);
  for(const pola of [/data-login-form|login-form/,/login-submit/,/role-btn/])assert.match(login,pola);
});

test('G. kartu utuh di layar laptop: jarak & ukuran ikut tinggi layar, tidak terpotong di bawah (v1.4.99)',()=>{
  const css=read('src/styles/tema.css');
  const blok=css.slice(css.indexOf('/* Kartu utuh di layar laptop'),css.indexOf('/* Layar sempit',css.indexOf('/* Kartu utuh di layar laptop')));
  assert.ok(blok.length>100,'ada aturan laptop khusus Panel Miring');
  for(const pola of [/\.login-stage\{padding:clamp\([^}]*vh/,/\.login-sapa\{margin-top:clamp\([^}]*vh/,/\.login-field\{min-height:clamp\([^}]*vh/,/\.login-submit\{min-height:clamp\([^}]*vh/])assert.match(blok,pola);
  assert.match(blok,/@media \(min-width:861px\) and \(max-height:740px\)/,'layar pendek dipadatkan');
  assert.match(blok,/@media \(min-width:861px\) and \(max-height:620px\)/,'layar sangat pendek dipadatkan');
  for(const sel of blok.match(/[^{}]+\{/g).filter(s=>s.includes('.login'))) assert.match(sel,/data-gaya-masuk="miring"/,'gaya lain tidak tersentuh: '+sel);
});
