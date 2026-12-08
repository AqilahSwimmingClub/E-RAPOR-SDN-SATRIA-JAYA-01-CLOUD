/* v1.4.77: bilah tarik tali + persen pada animasi verifikasi masuk (sinkron warna tema), dan
   aplikasi dibuka tanpa layar putih / tanpa tampilan bawaan sekejap. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import vm from 'node:vm';
import { KARAKTER_TARIK, PERSEN_PROSES_MAKS, persenProses, animasiVerifikasi } from '../src/ui/animasi-verifikasi.js';
import { KUNCI_AWAL, KUNCI_CUPLIKAN, KUNCI_TEMA, bacaCuplikan, bukaTiraiTema, pasangTema, turunkanWarnaSendiri } from '../src/services/theme.js';

const read=p=>readFileSync(new URL(`../${p}`,import.meta.url),'utf8');
const css=read('src/styles/app.css');
const bagianVerif=css.slice(css.indexOf('ANIMASI VERIFIKASI MASUK'),css.indexOf('LIHAT PASSWORD (v1.4.76)'));

test('sprite karakter ada, kecil, di-precache, dan dipakai CSS bilah tarik',()=>{
  const ukuran=statSync(new URL(`../${KARAKTER_TARIK}`,import.meta.url)).size;
  assert.ok(ukuran>10_000&&ukuran<200_000,`ukuran sprite wajar (${ukuran} byte)`);
  assert.match(read('sw.js'),/'\.\/assets\/animasi\/karakter-tarik\.webp'/);
  assert.match(bagianVerif,/\.verif-anak\{[^}]*url\('\.\.\/\.\.\/assets\/animasi\/karakter-tarik\.webp'\) 0 0\/1900% 100%/);
  assert.match(bagianVerif,/@keyframes verifLangkah\{from\{background-position:0 0\}to\{background-position:calc\(var\(--sel\) \* -19\) 0\}\}/);
});

test('bilah lama diganti bilah tarik; warna ikut tema, tanpa color-mix dan tanpa infinite',()=>{
  const js=read('src/ui/animasi-verifikasi.js');
  assert.equal(js.includes('verif-bilah'),false);
  assert.match(js,/class="verif-tarik" aria-hidden="true"><div class="verif-rel"><i class="verif-isi"><\/i><b class="verif-anak"><\/b><\/div><span class="verif-persen">0%<\/span>/);
  assert.equal(/verif-bilah|verifIsi/.test(css),false);
  assert.equal(/color-mix|infinite/.test(bagianVerif),false);
  assert.match(bagianVerif,/\.verif-lapis\{[^}]*var\(--t-kartu2/);
  assert.match(bagianVerif,/\.verif-rel\{[^}]*border:2\.5px solid var\(--t-utama/);
  assert.match(bagianVerif,/\.verif-isi\{[^}]*var\(--t-utama-rgb/);
  assert.match(bagianVerif,/\.verif-persen\{[^}]*color:var\(--t-tinta/);
  assert.match(bagianVerif,/@media\(prefers-reduced-motion:reduce\)\{[^}]*\n?\s*\.verif-lapis[\s\S]*\.verif-anak\{animation:none\}/);
});

test('persen proses naik terus, tidak pernah mencapai 100 sebelum berhasil',()=>{
  assert.equal(persenProses(0),0);assert.equal(persenProses(-5),0);assert.equal(persenProses('x'),0);
  let lalu=-1;
  for(const ms of [10,100,400,1200,3000,60000]){const p=persenProses(ms);assert.ok(p>lalu&&p<=PERSEN_PROSES_MAKS);lalu=p;}
  assert.ok(persenProses(1200)>80,'dalam waktu minimal animasi bilah sudah hampir penuh');
});

test('animasi tetap aman tanpa kotak masuk (tidak melempar, pengatur waktu berhenti)',async()=>{
  const a=animasiVerifikasi(null);
  assert.doesNotThrow(()=>a.mulai());
  await a.berhasil();await a.gagal('x');
  assert.doesNotThrow(()=>a.tutup());
});

function skripAwal(){return read('index.html').match(/<script>([\s\S]*?)<\/script>/)[1];}
function jalankan(simpan){
  const kelas=new Set();const style={};
  const doc={documentElement:{classList:{add:k=>kelas.add(k),remove:k=>kelas.delete(k),contains:k=>kelas.has(k)},style}};
  vm.runInNewContext(skripAwal(),{document:doc,localStorage:{getItem:k=>simpan[k]??null},setTimeout:()=>0,JSON});
  return {kelas,style};
}

test('skrip <head>: selama ditahan, latar halaman = gambar tema tersimpan (bukan putih)',()=>{
  const cup='data:image/jpeg;base64,AAAA';
  const {kelas,style}=jalankan({[KUNCI_TEMA]:JSON.stringify({id:'sendiri'}),[KUNCI_AWAL]:JSON.stringify({g:cup,w:'rgb(91,67,77)'})});
  assert.ok(kelas.has('tema-memuat'));
  assert.equal(style.background,`rgb(91,67,77) url("${cup}") center/cover no-repeat fixed`);
  /* Tema bawaan (tidak ditahan): latar tidak diubah sama sekali. */
  assert.equal(jalankan({[KUNCI_AWAL]:JSON.stringify({g:cup,w:'#000'})}).style.background,undefined);
  /* Nilai aneh/berbahaya diabaikan; warna yang tidak sah diganti warna aman. */
  for(const g of ['javascript:alert(1)','x") ; background:red','data:text/html;base64,AA',5]){
    assert.equal(jalankan({[KUNCI_TEMA]:JSON.stringify({id:'sakura'}),[KUNCI_AWAL]:JSON.stringify({g,w:'#000'})}).style.background,undefined,String(g));
  }
  const aneh=jalankan({[KUNCI_TEMA]:JSON.stringify({id:'sakura'}),[KUNCI_AWAL]:JSON.stringify({g:'https://localhost/assets/tema/sakura.svg',w:'red;x:1'})});
  assert.equal(aneh.style.background,'#1d2230 url("https://localhost/assets/tema/sakura.svg") center/cover no-repeat fixed');
  assert.equal(jalankan({[KUNCI_TEMA]:JSON.stringify({id:'sakura'}),[KUNCI_AWAL]:'{rusak'}).style.background,undefined);
});

test('CSS: body transparan hanya selama ditahan/memudar, di layar saja',()=>{
  const tema=read('src/styles/tema.css');
  const pos=tema.indexOf('html.tema-memuat body,html.tema-muncul body{background:transparent}');
  assert.ok(pos>0);
  assert.ok(tema.startsWith('@media screen',tema.lastIndexOf('@media',pos)));
  assert.match(tema,/html\.tema-muncul #app\{animation:temaMuncul \.4s ease-out both\}/);
});

function dokumenPalsu(){
  const kelas=new Set(['tema-memuat']);const prop=new Map([['background','x']]);
  globalThis.document={documentElement:{classList:{add:k=>kelas.add(k),remove:k=>kelas.delete(k),contains:k=>kelas.has(k)},dataset:{},
    style:{setProperty:(k,v)=>prop.set(k,v),removeProperty:k=>prop.delete(k)}},baseURI:'https://localhost/'};
  return {kelas,prop};
}

test('bukaTiraiTema: aplikasi memudar masuk lalu latar awal dilepas',async(t)=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const {kelas,prop}=dokumenPalsu();
  try{
    bukaTiraiTema();
    assert.equal(kelas.has('tema-memuat'),false);assert.equal(kelas.has('tema-muncul'),true);
    t.mock.timers.tick(450);
    assert.equal(kelas.has('tema-muncul'),false);assert.equal(prop.has('background'),false);
  }finally{delete globalThis.document;}
});

test('foto sendiri belum terbaca: cuplikan dipakai, tema TIDAK kembali ke tampilan bawaan',()=>{
  const simpan=new Map();
  globalThis.localStorage={getItem:k=>simpan.has(k)?simpan.get(k):null,setItem:(k,v)=>simpan.set(k,String(v)),removeItem:k=>simpan.delete(k)};
  const {prop}=dokumenPalsu();
  try{
    const pref={id:'sendiri',gayaMasuk:'panel',warnaSendiri:turunkanWarnaSendiri({r:91,g:67,b:77,a:1}),kecerahan:0,posisiX:50,posisiY:50};
    /* Tanpa cuplikan: perilaku lama (tampilan bawaan), dan latar awal dihapus. */
    simpan.set(KUNCI_AWAL,'lama');
    pasangTema(pref,{gambarSendiri:null});
    assert.equal(document.documentElement.dataset.tema,undefined);assert.equal(simpan.has(KUNCI_AWAL),false);
    /* Dengan cuplikan: tema langsung terpasang, latar awal diingat untuk pembukaan berikutnya. */
    const cup='data:image/jpeg;base64,QUJD';
    simpan.set(KUNCI_CUPLIKAN,cup);
    assert.equal(bacaCuplikan(),cup);
    pasangTema(pref,{gambarSendiri:null});
    assert.equal(document.documentElement.dataset.tema,'sendiri');
    assert.equal(prop.get('--t-gambar'),`url("${cup}")`);
    assert.equal(JSON.parse(simpan.get(KUNCI_AWAL)).g,cup);
    /* Cuplikan rusak tidak pernah dipakai. */
    simpan.set(KUNCI_CUPLIKAN,'javascript:alert(1)');
    assert.equal(bacaCuplikan(),null);
  }finally{delete globalThis.localStorage;delete globalThis.document;}
});
