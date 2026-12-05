/* Gaya halaman Masuk "Bingkai Sobek" (v1.4.37): pilihan kedua selain Kaca, hanya CSS, berlaku
   hanya saat tema aktif dan hanya di halaman Masuk. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DAFTAR_TEMA } from '../src/data/themes.js';
import { GAYA_MASUK, KUNCI_TEMA, bacaPreferensiTema, campur, parseWarna, rasioKontras, turunkanWarnaSendiri } from '../src/services/theme.js';

const read=p=>readFileSync(new URL(`../${p}`,import.meta.url),'utf8');
const B='html[data-tema][data-route="login"][data-gaya-masuk="bingkai"]';

test('A. preferensi: bawaan "kaca", hanya kaca/bingkai/panel yang diterima',()=>{
  const isi=new Map();globalThis.localStorage={getItem:k=>isi.get(k)??null,setItem:(k,v)=>isi.set(k,String(v)),removeItem:k=>isi.delete(k)};
  assert.deepEqual([...GAYA_MASUK],['kaca','bingkai','panel']);
  isi.set(KUNCI_TEMA,JSON.stringify({id:'sakura'}));assert.equal(bacaPreferensiTema().gayaMasuk,'kaca');
  isi.set(KUNCI_TEMA,JSON.stringify({id:'sakura',gayaMasuk:'bingkai'}));assert.equal(bacaPreferensiTema().gayaMasuk,'bingkai');
  isi.set(KUNCI_TEMA,JSON.stringify({id:'sakura',gayaMasuk:'x" onload'}));assert.equal(bacaPreferensiTema().gayaMasuk,'kaca');
});
test('B. penanda gaya hanya dipasang saat tema aktif; Kaca tidak dihitung di gaya Bingkai',()=>{
  const svc=read('src/services/theme.js');
  assert.match(svc,/delete root\.dataset\.tema;delete root\.dataset\.temaGelap;delete root\.dataset\.gayaMasuk;/);
  assert.match(svc,/root\.dataset\.gayaMasuk=GAYA_MASUK\.includes\(pref\.gayaMasuk\)\?pref\.gayaMasuk:'kaca';/);
  assert.match(svc,/const kaca=pref\.gayaMasuk==='kaca';/);
});
test('C. semua aturan Bingkai hanya untuk halaman Masuk bertema dengan gaya bingkai',()=>{
  const css=read('src/styles/tema.css').replace(/\/\*[\s\S]*?\*\//g,'');
  const sel=css.split('}').map(b=>b.split('{').slice(-2,-1)[0]||'').filter(x=>x.includes('data-gaya-masuk="bingkai"'));
  assert.ok(sel.length>20);
  for(const s of sel)for(const bagian of s.split(','))assert.ok(bagian.trim().startsWith(B),bagian);
});
test('D. kertas pekat & kolom memakai pasangan warna tema yang lulus kontras (semua tema & warna foto)',()=>{
  const putih={r:255,g:255,b:255,a:1},hitam={r:0,g:0,b:0,a:1};
  const daftar=[...DAFTAR_TEMA.filter(t=>t.warna).map(t=>t.warna),...[[200,40,40],[30,30,30],[40,120,60]].map(([r,g,b])=>turunkanWarnaSendiri({r,g,b,a:1}))];
  for(const w of daftar){
    const kertas=campur(parseWarna(w.kartu),parseWarna(w.isian));
    const kolom=campur(parseWarna(w.kartu2),kertas);
    for(const t of ['tinta','redup','aksen'])assert.ok(rasioKontras(parseWarna(w[t]),kertas)>=4.5,`${t} di kertas`);
    for(const t of ['tinta','redup'])assert.ok(rasioKontras(parseWarna(w[t]),kolom)>=4.5,`${t} di kolom`);
  }
  /* Nama sekolah (v1.4.40): papan pekat warna utama tema -> utamaHover, teks putih. */
  for(const w of daftar)for(const k of ['utama','utamaHover'])assert.ok(rasioKontras(putih,parseWarna(w[k]))>=4.5,`putih di ${k}`);
  const css=read('src/styles/tema.css');
  assert.match(css,new RegExp(`${B.replace(/[[\]]/g,'\\$&')} \\.login-brand\\{[^}]*background:var\\(--papan-tema,linear-gradient\\(135deg,var\\(--t-utama\\),var\\(--t-utama-hover\\)\\)\\)`));
});
test('E. tengah yang aman (bisa digulir) dan tombol peran aktif tidak ditimpa warna redup',()=>{
  const css=read('src/styles/tema.css');
  assert.ok(css.includes(`${B} .login-stage{display:flex;`));
  assert.match(css,/margin:auto;border-radius:22px;overflow:hidden;/);
  assert.ok(css.includes(`${B} .login-shell .role-btn:not(.active),`));
});
test('F. pemilih tema punya pilihan gaya; mati saat tampilan bawaan',()=>{
  const ui=read('src/ui/theme-picker.js');
  assert.match(ui,/data-pilih-gaya="kaca"/);assert.match(ui,/data-pilih-gaya="bingkai"/);
  assert.match(ui,/terapkan\(\{gayaMasuk:b\.dataset\.pilihGaya\}\)/);
  assert.match(ui,/b\.disabled=pref\.id===TEMA_BAWAAN/);
});
