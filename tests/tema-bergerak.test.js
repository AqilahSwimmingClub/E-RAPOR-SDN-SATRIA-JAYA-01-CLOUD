/* Tema Gambar Sendiri yang bergerak (v1.4.34): GIF / WEBP / PNG animasi atau video MP4/WEBM
   hanya bergerak di halaman Masuk; di dalam aplikasi latar tetap bingkai diam. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { jenisGambarGerak, kotakLatarGerak, gayaPratinjauPotongan, bacaPreferensiTema, KUNCI_TEMA } from '../src/services/theme.js';

const read=p=>readFileSync(new URL(`../${p}`,import.meta.url),'utf8');
const byte=(...bagian)=>Uint8Array.from(bagian.flatMap(x=>typeof x==='string'?[...x].map(c=>c.charCodeAt(0)):Array.isArray(x)?x:[x]));
const pad=n=>Array(n).fill(0);

test('A. GIF: lebih dari satu bingkai = animasi, satu bingkai = diam',()=>{
  const gce=[0x21,0xF9,0x04,0,0,0,0,0];
  assert.equal(jenisGambarGerak(byte('GIF89a',pad(7),gce,pad(10),gce,pad(10))),'animasi');
  assert.equal(jenisGambarGerak(byte('GIF89a',pad(7),gce,pad(20))),null);
});
test('B. WEBP: hanya bendera animasi pada VP8X',()=>{
  assert.equal(jenisGambarGerak(byte('RIFF',pad(4),'WEBP','VP8X',pad(4),0x02,pad(9))),'animasi');
  assert.equal(jenisGambarGerak(byte('RIFF',pad(4),'WEBP','VP8X',pad(4),0x10,pad(9))),null);
  assert.equal(jenisGambarGerak(byte('RIFF',pad(4),'WEBP','VP8 ',pad(14))),null);
});
test('C. PNG: acTL sebelum IDAT = animasi (APNG); PNG biasa = diam',()=>{
  const potong=(jenis,isi=0)=>[0,0,0,isi,...[...jenis].map(c=>c.charCodeAt(0)),...pad(isi),0,0,0,0];
  const kepala=[0x89,...'PNG'.split('').map(c=>c.charCodeAt(0)),13,10,26,10];
  assert.equal(jenisGambarGerak(byte(kepala,potong('IHDR',13),potong('acTL',8),potong('IDAT',2))),'animasi');
  assert.equal(jenisGambarGerak(byte(kepala,potong('IHDR',13),potong('IDAT',2),potong('IEND'))),null);
});
test('D. video MP4/WEBM dikenali dari tipenya; JPG dan berkas rusak tidak',()=>{
  assert.equal(jenisGambarGerak(new Uint8Array(0),'video/mp4'),'video');
  assert.equal(jenisGambarGerak(new Uint8Array(0),'video/webm'),'video');
  assert.equal(jenisGambarGerak(byte(0xFF,0xD8,0xFF,pad(20)),'image/jpeg'),null);
  assert.equal(jenisGambarGerak(byte(1,2,3)),null);
});
test('E. kotak gambar bergerak = latar diam (potongan sama, tidak meloncat), untuk HP, tablet, laptop',()=>{
  const potong={x:0.2,y:0.1,w:0.5,h:0.6};
  for(const [W,H] of [[390,844],[820,1180],[1280,800],[1920,1080]]){
    const k=kotakLatarGerak(potong,800,500,W,H);const g=gayaPratinjauPotongan(potong,800,500,W,H);
    assert.equal(`${k.lebar}px ${k.tinggi}px`,g.ukuran);assert.equal(`${k.kiri}px ${k.atas}px`,g.posisi);
    assert.ok(k.kiri<=0.01&&k.atas<=0.01&&k.kiri+k.lebar>=W-0.01&&k.atas+k.tinggi>=H-0.01,'selalu menutup layar');
  }
  /* Tanpa potongan + geser: mengikuti background-position persen. */
  const k=kotakLatarGerak(null,1000,500,500,500,0,50);assert.deepEqual([k.kiri,k.atas,k.lebar,k.tinggi],[0,0,1000,500]);
  const k2=kotakLatarGerak(null,1000,500,500,500,100,50);assert.equal(k2.kiri,-500);
});
test('F. preferensi: hanya "animasi"/"video" yang diterima',()=>{
  const isi=new Map();globalThis.localStorage={getItem:k=>isi.get(k)??null,setItem:(k,v)=>isi.set(k,String(v)),removeItem:k=>isi.delete(k)};
  isi.set(KUNCI_TEMA,JSON.stringify({id:'sendiri',bergerak:'video'}));assert.equal(bacaPreferensiTema().bergerak,'video');
  isi.set(KUNCI_TEMA,JSON.stringify({id:'sendiri',bergerak:'<script>'}));assert.equal(bacaPreferensiTema().bergerak,null);
  isi.set(KUNCI_TEMA,JSON.stringify({id:'sendiri'}));assert.equal(bacaPreferensiTema().bergerak,null);
});
test('G. bergerak HANYA di halaman Masuk; di dalam aplikasi dan saat cetak tidak ada',()=>{
  const app=read('src/app.js'),tema=read('src/styles/tema.css'),svc=read('src/services/theme.js');
  const login=app.slice(app.indexOf("if(route==='login'){"),app.indexOf('return;',app.indexOf("if(route==='login'){")));
  assert.match(login,/pasangLatarGerak\(app\.querySelector\('\.login-stage'\)\)/);
  assert.equal((app.match(/pasangLatarGerak\(/g)||[]).length,1,'tidak dipanggil di halaman lain');
  assert.match(tema,/\.latar-gerak\{display:none\}/);
  const pemilih=tema.replace(/\/\*[\s\S]*?\*\//g,'').split('}').map(b=>b.split('{')[0].trim()).filter(x=>x.includes('.latar-gerak'));
  assert.ok(pemilih.length>=4);
  for(const sel of pemilih)if(sel!=='.latar-gerak')sel.split(',').filter(bagian=>bagian.includes('.latar-gerak')).forEach(bagian=>assert.match(bagian,/html\[data-tema\]\[data-route="login"\](\[data-gaya-masuk="(?:panel|sapa|miring)"\])? (\.login-layout>)?\.latar-gerak/,bagian));
  assert.match(svc,/prefers-reduced-motion: reduce/,'menghormati pengaturan kurangi animasi');
  assert.match(svc,/store\.delete\(KUNCI_GERAK\)/,'Hapus Gambar ikut menghapus berkas bergerak');
});
test('H. pemilih tema menerima GIF & video dan memotong bingkai diamnya',()=>{
  const ui=read('src/ui/theme-picker.js');
  assert.match(ui,/accept="image\/\*,video\/mp4,video\/webm"/);
  assert.match(ui,/bergerak==='video'\?await bingkaiVideo\(file\):file/);
  assert.match(ui,/bukaPemotongGambar\(\{sumber:diam/);
  assert.match(ui,/bergerak:null\}\);/,'Hapus Gambar mematikan gerak');
});

/* v1.4.35: rekaman layar HP (video lanskap di dalam bingkai potret) punya pita hitam atas-bawah;
   potongan awal langsung tanpa pita itu. Video selalu tanpa suara. */
import { batasIsiGambar } from '../src/services/theme.js';
function kanvas(w,h,isi){const d=new Uint8ClampedArray(w*h*4);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=(y*w+x)*4,v=isi(x,y)?180:3;d[i]=v;d[i+1]=v;d[i+2]=v;d[i+3]=255;}return d;}
test('I. pita hitam atas-bawah dibuang dari potongan awal',()=>{
  const w=90,h=160,p=batasIsiGambar(kanvas(w,h,(x,y)=>y>=57&&y<108),w,h);
  assert.ok(Math.abs(p.y-57/160)<0.01&&Math.abs(p.y+p.h-108/160)<0.01,JSON.stringify(p));
  assert.ok(p.x===0&&p.w===1);
});
test('J. pita kiri-kanan juga; gambar biasa, gambar gelap, dan gambar hitam total tidak diubah',()=>{
  const p=batasIsiGambar(kanvas(160,90,x=>x>=20&&x<140),160,90);assert.ok(p.x>0.12&&p.x+p.w<0.88&&p.h===1);
  assert.equal(batasIsiGambar(kanvas(100,100,()=>true),100,100),null);
  assert.equal(batasIsiGambar(kanvas(100,100,()=>false),100,100),null,'malam gelap total bukan pita');
  assert.equal(batasIsiGambar(kanvas(100,100,(x,y)=>y>=1),100,100),null,'pita setipis 1% diabaikan');
  /* Objek gelap di tengah (bukan di tepi) tidak memotong apa pun. */
  assert.equal(batasIsiGambar(kanvas(100,100,(x,y)=>!(y>40&&y<60)),100,100),null);
});
test('K. video selalu dibisukan, dan pemilih memakai potongan awal tanpa pita',()=>{
  const svc=read('src/services/theme.js'),ui=read('src/ui/theme-picker.js');
  assert.match(svc,/muted:true,defaultMuted:true,volume:0/);
  assert.match(svc,/addEventListener\('volumechange'/);
  assert.match(ui,/const awal=await deteksiPitaHitam\(diam\)\.catch\(\(\)=>null\);/);
  assert.match(ui,/bukaPemotongGambar\(\{sumber:diam,potongan:awal/);
});
