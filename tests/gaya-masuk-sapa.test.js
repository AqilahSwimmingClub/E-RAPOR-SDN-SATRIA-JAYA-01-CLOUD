/* Gaya halaman Masuk "Kartu Sapaan" (v1.4.55): kartu terang bersalam sesuai jam + gambar tema,
   formulir di panel gelap yang menjorok keluar tepi kanan kartu. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GAYA_MASUK, KUNCI_TEMA, bacaPreferensiTema, salamWaktu } from '../src/services/theme.js';

const read=p=>readFileSync(new URL(`../${p}`,import.meta.url),'utf8');
const S='html[data-tema][data-route="login"][data-gaya-masuk="sapa"]';

test('A. "sapa" adalah gaya yang sah dan tersimpan',()=>{
  const isi=new Map();globalThis.localStorage={getItem:k=>isi.get(k)??null,setItem:(k,v)=>isi.set(k,String(v)),removeItem:k=>isi.delete(k)};
  assert.ok(GAYA_MASUK.includes('sapa'));
  isi.set(KUNCI_TEMA,JSON.stringify({id:'sakura',gayaMasuk:'sapa'}));assert.equal(bacaPreferensiTema().gayaMasuk,'sapa');
  isi.set(KUNCI_TEMA,JSON.stringify({id:'sendiri',gayaMasuk:'sapa',bergerak:'video'}));assert.equal(bacaPreferensiTema().gayaMasuk,'sapa');
});

test('B. salam mengikuti jam setempat',()=>{
  const harap={0:'Malam',3:'Malam',4:'Pagi',10:'Pagi',11:'Siang',14:'Siang',15:'Sore',17:'Sore',18:'Malam',23:'Malam'};
  for(const [jam,kata] of Object.entries(harap))assert.equal(salamWaktu(Number(jam)),`Selamat ${kata}`,`jam ${jam}`);
  assert.match(salamWaktu(),/^Selamat (Pagi|Siang|Sore|Malam)$/);
});

test('C. halaman Masuk memuat salam; tanpa gaya Sapaan salam disembunyikan',()=>{
  const login=read('src/pages/login.js');
  assert.match(login,/<h1 class="login-sapa-salam" data-sapa>\$\{escapeHtml\(salamWaktu\(\)\)\}<\/h1>/);
  assert.match(read('src/styles/app.css'),/\.login-sapa\{display:none\}/);
  assert.ok(read('src/styles/tema.css').includes(`${S} .login-sapa{grid-area:sapa;display:block;`));
});

test('D. semua aturan Sapaan hanya untuk halaman Masuk bertema, di dalam @media screen, tanpa warna hex',()=>{
  const isi=read('src/styles/tema.css').replace(/\/\*[\s\S]*?\*\//g,'');
  const sel=isi.split('}').map(b=>b.split('{').slice(-2,-1)[0]||'').filter(x=>x.includes('data-gaya-masuk="sapa"'));
  assert.ok(sel.length>20);
  for(const s of sel)for(const bagian of s.split(','))assert.ok(bagian.trim().startsWith(S),bagian);
  const tumpuk=[];let kepala='';
  for(let i=0;i<isi.length;i++){const c=isi[i];
    if(c==='{'){tumpuk.push(kepala.trim());kepala='';}
    else if(c==='}'){tumpuk.pop();kepala='';}
    else{kepala+=c;if(c===';')kepala='';}
    if(c==='{'&&tumpuk.at(-1).startsWith(S))assert.ok(tumpuk.some(h=>h==='@media screen'),tumpuk.at(-1));}
  const blok=isi.slice(isi.indexOf(`${S} .login-stage{`),isi.lastIndexOf(`${S} .login-credit-name{`));
  assert.doesNotMatch(blok,/(?:color|background)\s*:\s*#/);
});

test('E. gambar tema / foto sendiri / video sama-sama tampil di jendela gambar kartu',()=>{
  const css=read('src/styles/tema.css');
  assert.ok(css.includes(`${S} .login-layout::before,\n${S} .login-layout>.latar-gerak{grid-row:3;grid-column:1/-1;`));
  assert.match(css,new RegExp(`${S.replace(/[[\]()."=-]/g,'\\$&')} \\.login-layout::before\\{content:"";pointer-events:none;\\s*background-image:var\\(--t-lapis\\),var\\(--t-gambar\\)`));
  const svc=read('src/services/theme.js');
  /* v1.4.98: gaya Panel Miring juga memutar video di jendela gambar kartu. */
  assert.match(svc,/const diKartu=utuh\|\|pref\.gayaMasuk==='sapa'\|\|pref\.gayaMasuk==='miring';/);
  /* Video tetap dipangkas seperti latar (bukan utuh) di gaya Sapaan. */
  assert.match(svc,/const utuh=pref\.gayaMasuk==='panel';/);
});

test('F. kertas kartu memakai pasangan tema yang lulus kontras; tombol Masuk warna utama tema',()=>{
  const css=read('src/styles/tema.css');
  assert.ok(css.includes('background:var(--t-isian);border-radius:32px'));
  assert.ok(css.includes(`${S} .login-sapa-salam{`)&&/login-sapa-salam\{[^}]*color:var\(--t-tinta\)/.test(css));
  assert.match(css,/html\[data-tema\]\[data-route="login"\] \.login-submit\{background:var\(--t-utama\);color:var\(--t-teks-utama\)/);
});

test('G. pemilih tema punya tombol "Kartu Sapaan"',()=>{
  assert.match(read('src/ui/theme-picker.js'),/data-pilih-gaya="sapa" aria-pressed="false">Kartu Sapaan<\/button>/);
});

test('H. v1.4.56: tanpa plakat - pengembang langsung di atas gambar, logo tanpa pil putih',()=>{
  const css=read('src/styles/tema.css');
  const blok=css.slice(css.indexOf('/* ======================================================= Gaya halaman Masuk "Kartu Sapaan"'),css.indexOf('/* ======================================================= Tanpa papan (v1.4.42)'));
  assert.ok(blok.includes(`${S} .login-credit{grid-area:gambar;`));
  assert.match(blok.slice(blok.indexOf(`${S} .login-credit{`)).split('}')[0],/background:none;border:0;box-shadow:none;-webkit-backdrop-filter:none;backdrop-filter:none;/);
  assert.ok(!blok.includes('rgba(10,14,28,.62)'),'pil gelap pengembang sudah dibuang');
  assert.ok(!/login-crest-row\{[^}]*background/.test(blok),'baris logo tanpa pil');
  /* Teks putih bergaris tepi gelap hanya di layar lebar (di atas gambar). */
  assert.match(blok,/@media \(min-width:861px\)\{[\s\S]*?\.login-credit-name,[\s\S]*?color:rgba\(255,255,255,1\);font-weight:800;text-shadow:1px 0 0 rgba\(0,0,0,\.9\)/);
});

test('I. salam diperbarui tiap menit selama halaman Masuk terbuka',()=>{
  const login=read('src/pages/login.js');
  assert.match(login,/const jamSalam=setInterval\(\(\)=>\{\s*if\(!root\.isConnected\)\{clearInterval\(jamSalam\);return;\}/);
  assert.match(login,/const baru=salamWaktu\(\);/);
  assert.match(login,/\},60000\);/);
});
