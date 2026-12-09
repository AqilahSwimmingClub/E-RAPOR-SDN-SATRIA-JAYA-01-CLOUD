/* Gaya halaman Masuk "Panel Gambar" (v1.4.38): pilihan ketiga, hanya CSS, berlaku hanya saat
   tema aktif dan hanya di halaman Masuk. Fungsi formulir Masuk tidak disentuh. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DAFTAR_TEMA } from '../src/data/themes.js';
import { GAYA_MASUK, KUNCI_TEMA, bacaPreferensiTema, campur, parseWarna, rasioKontras, turunkanWarnaSendiri } from '../src/services/theme.js';

const read=p=>readFileSync(new URL(`../${p}`,import.meta.url),'utf8');
const P='html[data-tema][data-route="login"][data-gaya-masuk="panel"]';
const css=()=>read('src/styles/tema.css');

test('A. preferensi "panel" diterima dan disimpan apa adanya',()=>{
  const isi=new Map();globalThis.localStorage={getItem:k=>isi.get(k)??null,setItem:(k,v)=>isi.set(k,String(v)),removeItem:k=>isi.delete(k)};
  assert.ok(GAYA_MASUK.includes('panel'));
  isi.set(KUNCI_TEMA,JSON.stringify({id:'hutan',gayaMasuk:'panel'}));assert.equal(bacaPreferensiTema().gayaMasuk,'panel');
  isi.set(KUNCI_TEMA,JSON.stringify({id:'hutan',gayaMasuk:'Panel'}));assert.equal(bacaPreferensiTema().gayaMasuk,'kaca');
});
test('B. semua aturan Panel hanya untuk halaman Masuk bertema dengan gaya panel',()=>{
  const isi=css().replace(/\/\*[\s\S]*?\*\//g,'');
  const sel=isi.split('}').map(b=>b.split('{').slice(-2,-1)[0]||'').filter(x=>x.includes('data-gaya-masuk="panel"'));
  assert.ok(sel.length>20);
  for(const s of sel)for(const bagian of s.split(','))assert.ok(bagian.trim().startsWith(P),bagian);
  /* Setiap aturan Panel berada di dalam @media screen, jadi cetak tetap putih. */
  const tumpuk=[];let kepala='';
  for(let i=0;i<isi.length;i++){const c=isi[i];
    if(c==='{'){tumpuk.push(kepala.trim());kepala='';}
    else if(c==='}'){tumpuk.pop();kepala='';}
    else{kepala+=c;if(c===';')kepala='';}
    if(c==='{'&&tumpuk.at(-1).startsWith(P))assert.ok(tumpuk.some(h=>h==='@media screen'),tumpuk.at(-1));}
});
test('C. jendela gambar bening: warna kartu dari bayangan, sehingga foto/video tetap terlihat',()=>{
  const c=css();
  assert.ok(c.includes(`${P} .login-layout::before{content:"";position:absolute;z-index:-1;`));
  assert.match(c,/box-shadow:0 0 0 3000px var\(--t-isian\);/);
  assert.ok(c.includes(`${P} .login-layout{position:relative;isolation:isolate;margin:auto;`));
  assert.match(c,/border-radius:34px;overflow:hidden;/);
});
test('D. formulir di kertas pekat: teks tema lulus kontras; nama sekolah putih di papan warna tema',()=>{
  const putih={r:255,g:255,b:255,a:1},hitam={r:0,g:0,b:0,a:1};
  const daftar=[...DAFTAR_TEMA.filter(t=>t.warna).map(t=>t.warna),...[[200,40,40],[30,30,30],[40,120,60]].map(([r,g,b])=>turunkanWarnaSendiri({r,g,b,a:1}))];
  for(const w of daftar){
    const kertas=parseWarna(w.isian);
    for(const t of ['tinta','redup','aksen'])assert.ok(rasioKontras(parseWarna(w[t]),kertas)>=4.5,`${t} di kertas`);
    const kolom=campur(parseWarna(w.kartu2),kertas);
    for(const t of ['tinta','redup'])assert.ok(rasioKontras(parseWarna(w[t]),kolom)>=4.5,`${t} di kolom`);
  }
  for(const w of daftar)for(const k of ['utama','utamaHover'])assert.ok(rasioKontras(putih,parseWarna(w[k]))>=4.5,`putih di ${k}`);
  const c=css(),esc=P.replace(/[[\]]/g,'\\$&');
  assert.match(c,new RegExp(`${esc} \\.login-brand\\{[^}]*background:none;border:0;`));
  assert.match(c,new RegExp(`${esc} \\.login-credit\\{[^}]*background:none;border:0;`));
  assert.ok(c.includes(`${P} .login-shell .role-btn:not(.active),`),'tombol peran aktif tidak ditimpa warna redup');
});
test('E. layar sempit: satu kolom, jendela gambar di atas, pengembang di kaki kartu',()=>{
  const c=css();
  assert.match(c,/grid-template-rows:var\(--jendela\) auto auto;grid-template-areas:"brand" "kartu" "kredit"/);
  assert.ok(c.includes(`${P} .login-stage::before{display:none}`));
});
test('F. pemilih tema punya tombol "Panel Gambar"; Kaca tidak dihitung di gaya ini',()=>{
  const ui=read('src/ui/theme-picker.js');
  assert.match(ui,/data-pilih-gaya="panel" aria-pressed="false">Panel Gambar<\/button>/);
  assert.match(read('src/services/theme.js'),/if\(pref\.gayaMasuk!=='kaca'\)return false;/);
});
test('G. v1.4.39: nama sekolah di kiri atas; gambar tampil UTUH (contain) di atas isian buram',()=>{
  const c=css();
  assert.match(c,/\.login-brand\{grid-area:brand;align-self:start;justify-self:start;flex-direction:row;text-align:left;/);
  assert.ok(c.includes(`${P} .login-layout::before{content:"";`));
  assert.match(c,/background-size:cover,contain;background-position:center,center;/);
  assert.ok(c.includes(`${P} .login-layout::after{content:"";position:absolute;z-index:-2;`));
  assert.match(c,/filter:blur\(22px\) brightness\(\.82\)\}/);
  assert.ok(c.includes(`${P} .login-layout>.latar-gerak{position:absolute;`));
});
test('H. video di gaya Panel: bagian pilihan guru tampil utuh di tengah, sisa video dipangkas',async()=>{
  const { kotakLatarGerak }=await import('../src/services/theme.js');
  /* Video 1000x500 utuh di kotak 500x500: diperkecil 0,5, di tengah tegak, tidak dipangkas. */
  const a=kotakLatarGerak(null,1000,500,500,500,0,0,{utuh:true});
  assert.deepEqual([a.kiri,a.atas,a.lebar,a.tinggi],[0,125,500,250]);
  assert.equal(a.potong,'inset(0px 0px 0px 0px)');
  /* Potongan tengah 50% lebar: bagian itu (500x500 asli) memenuhi kotak 400x400, sisi dipangkas. */
  const b=kotakLatarGerak({x:.25,y:0,w:.5,h:1},1000,500,400,400,50,50,{utuh:true});
  assert.deepEqual([b.kiri,b.atas,b.lebar,b.tinggi],[-200,0,800,400]);
  assert.equal(b.potong,'inset(0px 200px 0px 200px)');
  /* Mode biasa (gaya lain) tidak berubah dan tidak memangkas. */
  assert.equal(kotakLatarGerak(null,1000,500,500,500).potong,undefined);
});
test('I. video Panel dipasang di dalam kartu, gaya lain tetap di panggung',()=>{
  const svc=read('src/services/theme.js');
  assert.match(svc,/const utuh=pref\.gayaMasuk==='panel';/);
  /* v1.4.98: gaya Panel Miring juga memutar video di jendela gambar kartu. */
  assert.match(svc,/const diKartu=utuh\|\|pref\.gayaMasuk==='sapa'\|\|pref\.gayaMasuk==='miring';/);
  assert.match(svc,/const tempat=diKartu&&panggung\.querySelector\('\.login-layout'\)\|\|panggung;/);
  assert.match(svc,/tempat\.prepend\(wadah\);/);
});
test('J. v1.4.40: papan nama tidak hitam lagi dan tulisannya tidak terlalu besar (Panel & Bingkai)',()=>{
  const c=css();
  assert.ok(!c.includes('rgba(0,0,0,.62)'),'tidak ada papan hitam');
  for(const g of ['panel','bingkai']){
    const X=`html[data-tema][data-route="login"][data-gaya-masuk="${g}"]`;
    const aturan=c.slice(c.indexOf(`${X} .login-brand-text strong{`)).split('}')[0];
    const maks=Number(aturan.match(/font-size:clamp\(\d+px,[\d.]+vw,(\d+)px\)/)[1]);
    assert.ok(maks<=19,`${g}: nama sekolah maksimal 19px (sebelumnya 24-36px)`);
    assert.ok(!/opacity/.test(c.slice(c.indexOf(`${X} .login-brand-app{`)).split('}')[0]),'teks kecil putih penuh');
  }
});
test('K. v1.4.42: tanpa papan di Panel & Bingkai (semua tema & foto); teks putih bergaris tepi gelap',()=>{
  const c=css();
  const blok=c.slice(c.indexOf('/* ======================================================= Tanpa papan (v1.4.42)'));
  for(const g of ['panel','bingkai']){
    const X=`html[data-tema][data-route="login"][data-gaya-masuk="${g}"]`;
    assert.ok(blok.includes(`${X} .login-brand{background:none;border:0;box-shadow:none;-webkit-backdrop-filter:none;backdrop-filter:none;padding:0}`),g);
    /* Setiap teks nama sekolah: putih + garis tepi 1px ke 8 arah + bayangan lembut. */
    const aturan=blok.slice(blok.indexOf(`${X} .login-brand-app,`)).split('}')[0];
    assert.match(aturan,/color:#fff;font-weight:800;text-shadow:1px 0 0 rgba\(0,0,0,\.9\),-1px 0 0 rgba\(0,0,0,\.9\),0 1px 0 rgba\(0,0,0,\.9\),0 -1px 0 rgba\(0,0,0,\.9\)/);
    for(const k of ['login-brand-text strong','login-brand-tagline'])assert.ok(aturan.includes(`${X} .${k}`),k);
  }
  /* Pengembang di Panel (layar lebar) juga tanpa papan; di layar sempit tetap di atas kertas. */
  assert.match(blok,/@media \(min-width:861px\)\{\s*html\[data-tema\]\[data-route="login"\]\[data-gaya-masuk="panel"\] \.login-credit\{background:none;border:0;/);
  /* Kotak Masuk (formulir) tidak tersentuh blok ini. */
  assert.ok(!blok.split('/* ======================================================= Jendela Atur Potongan')[0].includes('.login-shell'));
});
