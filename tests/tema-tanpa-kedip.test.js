/* Anti-kedip saat aplikasi dibuka (v1.4.43). Guru yang memakai tema selain Langit Biru tidak
   boleh melihat tampilan bawaan sekejap sebelum temanya terpasang. Isi #app ditahan tak terlihat
   sampai tema + gambarnya siap, dan SELALU dibuka kembali (pengaman waktu) apa pun yang terjadi. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { KUNCI_TEMA, TEMA_BAWAAN, BATAS_TIRAI_MS, bukaTiraiTema, muatTemaAwal } from '../src/services/theme.js';

const read=p=>readFileSync(new URL(`../${p}`,import.meta.url),'utf8');
const html=read('index.html');
const skripAwal=html.match(/<script>([\s\S]*?)<\/script>/)?.[1]||'';

function kelasPalsu(){const s=new Set();return {add:k=>s.add(k),remove:k=>s.delete(k),contains:k=>s.has(k),get size(){return s.size;}};}
function jalankanSkripAwal(nilai){
  const classList=kelasPalsu();const jam=[];
  const konteks={document:{documentElement:{classList}},localStorage:{getItem:k=>k===KUNCI_TEMA?nilai:null},
    setTimeout:(fn,ms)=>{jam.push({fn,ms});return jam.length;},JSON};
  vm.runInNewContext(skripAwal,konteks);
  return {classList,jam};
}

test('A. index.html memasang penanda di <head> sebelum CSS dan sebelum app.js',()=>{
  assert.ok(skripAwal,'skrip anti-kedip tidak ditemukan');
  const posSkrip=html.indexOf('<script>');
  assert.ok(posSkrip<html.indexOf('</head>'));
  assert.ok(posSkrip<html.indexOf('src/styles/app.css'));
  assert.ok(posSkrip<html.indexOf('src/app.js'));
  assert.ok(skripAwal.includes(`'${KUNCI_TEMA}'`),'kunci localStorage harus sama dengan KUNCI_TEMA');
  assert.ok(skripAwal.includes(`'${TEMA_BAWAAN}'`),'tema bawaan tidak boleh ditahan');
});

test('B. skrip awal: hanya tema selain Langit Biru yang ditahan, data rusak tidak pernah menahan',()=>{
  for(const nilai of [null,'',JSON.stringify({id:'langit'}),'{rusak',JSON.stringify({id:5}),'null',JSON.stringify({})]){
    const {classList,jam}=jalankanSkripAwal(nilai);
    assert.equal(classList.contains('tema-memuat'),false,`tidak boleh ditahan untuk ${nilai}`);
    assert.equal(jam.length,0);
  }
  for(const id of ['sakura','malam','peta','sendiri']){
    const {classList,jam}=jalankanSkripAwal(JSON.stringify({id,gayaMasuk:'panel'}));
    assert.equal(classList.contains('tema-memuat'),true,id);
    /* Pengaman bila aplikasi gagal dimuat: tirai dibuka paling lambat 3 detik. */
    assert.equal(jam.length,1);assert.ok(jam[0].ms<=3000);
    jam[0].fn();assert.equal(classList.contains('tema-memuat'),false);
  }
});

test('C. CSS hanya menyembunyikan #app di layar, tidak di cetak',()=>{
  const css=read('src/styles/tema.css');
  const aturan=css.match(/html\.tema-memuat #app\{[^}]*\}/g)||[];
  assert.deepEqual(aturan,['html.tema-memuat #app{visibility:hidden}']);
  const pos=css.indexOf(aturan[0]);
  const media=css.lastIndexOf('@media',pos);
  assert.ok(css.startsWith('@media screen',media),'aturan harus berada di dalam @media screen');
  assert.equal(/tema-memuat/.test(read('src/styles/app.css')),false);
});

function pasangDokumenPalsu(){
  const classList=kelasPalsu();classList.add('tema-memuat');
  const style={setProperty(){},removeProperty(){}};
  globalThis.document={documentElement:{classList,dataset:{},style},baseURI:'http://localhost/'};
  return classList;
}

test('D. tirai dibuka setelah tema terpasang (tema bawaan dan ilustrasi)',async()=>{
  const simpan=new Map();
  globalThis.localStorage={getItem:k=>simpan.has(k)?simpan.get(k):null,setItem:(k,v)=>simpan.set(k,String(v)),removeItem:k=>simpan.delete(k)};
  try{
    for(const pref of [null,{id:'sakura',gayaMasuk:'panel'},{id:'malam',gayaMasuk:'kaca'}]){
      if(pref)simpan.set(KUNCI_TEMA,JSON.stringify(pref));else simpan.delete(KUNCI_TEMA);
      const kelas=pasangDokumenPalsu();
      await muatTemaAwal();
      assert.equal(kelas.contains('tema-memuat'),false);
      if(pref)assert.equal(document.documentElement.dataset.tema,pref.id);
    }
  }finally{delete globalThis.localStorage;delete globalThis.document;}
});

test('E. gambar sendiri yang macet di penyimpanan tetap membuka tirai lewat pengaman waktu',async(t)=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const simpan=new Map([[KUNCI_TEMA,JSON.stringify({id:'sendiri',gayaMasuk:'panel'})]]);
  globalThis.localStorage={getItem:k=>simpan.get(k)??null,setItem(){},removeItem(){}};
  /* IndexedDB yang tidak pernah menjawab. */
  globalThis.indexedDB={open:()=>({})};
  try{
    const kelas=pasangDokumenPalsu();
    muatTemaAwal();
    t.mock.timers.tick(BATAS_TIRAI_MS-1);
    assert.equal(kelas.contains('tema-memuat'),true);
    t.mock.timers.tick(1);
    assert.equal(kelas.contains('tema-memuat'),false);
  }finally{delete globalThis.localStorage;delete globalThis.document;delete globalThis.indexedDB;}
});

test('F. bukaTiraiTema aman tanpa dokumen, dan halaman galat awal tidak tertahan tirai',()=>{
  assert.doesNotThrow(()=>bukaTiraiTema());
  const app=read('src/app.js');
  const cabang=app.slice(app.indexOf('if(startupError){'),app.indexOf('}else{',app.indexOf('if(startupError){')));
  assert.ok(cabang.includes('bukaTiraiTema()'));
  assert.ok(BATAS_TIRAI_MS>0&&BATAS_TIRAI_MS<=2000);
});
