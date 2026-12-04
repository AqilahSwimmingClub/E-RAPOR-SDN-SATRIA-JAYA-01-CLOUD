import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { batasIsiLogo, hapusLatarPiksel } from '../src/services/logo-transparan.js';

/* PENGHAPUS LATAR LOGO OTOMATIS (v1.4.11).

   Logo PNG yang latarnya ikut tergambar (putih padat atau kotak-kotak palsu) tampil dengan
   kotak latar di cover rapor. Latar yang tersambung dengan tepi gambar dibuat transparan;
   isi logo - termasuk bagian putih di dalamnya - tetap utuh. */

const W=60,H=60;
function kanvas(latar){
  const data=new Uint8ClampedArray(W*H*4);
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){const [r,g,b,a]=latar(x,y);const i=(y*W+x)*4;data[i]=r;data[i+1]=g;data[i+2]=b;data[i+3]=a;}
  return data;
}
const px=(data,x,y)=>Array.from(data.slice((y*W+x)*4,(y*W+x)*4+4));
/* Logo: lingkaran biru berjari-jari 20, berisi bintang putih kecil (kotak 6x6) di tengahnya. */
function logo(x,y,latar){
  const dx=x-30,dy=y-30;
  if(Math.abs(dx)<=3&&Math.abs(dy)<=3)return [255,255,255,255];
  if(dx*dx+dy*dy<=400)return [20,60,160,255];
  return latar(x,y);
}

test('1. Latar putih padat dihapus; isi logo dan putih di dalamnya tetap',()=>{
  const data=kanvas((x,y)=>logo(x,y,()=>[255,255,255,255]));
  const hasil=hapusLatarPiksel(data,W,H);
  assert.equal(hasil.changed,true);
  assert.equal(px(data,0,0)[3],0,'pojok jadi transparan');
  assert.equal(px(data,5,30)[3],0,'latar di samping logo transparan');
  assert.deepEqual(px(data,30,15),[20,60,160,255],'isi logo utuh');
  assert.deepEqual(px(data,30,30),[255,255,255,255],'putih DI DALAM logo tidak ikut terhapus');
});

test('2. Latar kotak-kotak palsu (abu-putih) dihapus',()=>{
  const kotak=(x,y)=>((Math.floor(x/8)+Math.floor(y/8))%2?[204,204,204,255]:[255,255,255,255]);
  const data=kanvas((x,y)=>logo(x,y,kotak));
  const hasil=hapusLatarPiksel(data,W,H);
  assert.equal(hasil.changed,true);
  assert.equal(px(data,0,0)[3],0);
  assert.equal(px(data,9,1)[3],0,'kotak abu juga terhapus');
  assert.deepEqual(px(data,30,15),[20,60,160,255]);
});

test('3. PNG yang sudah transparan tidak disentuh',()=>{
  const data=kanvas((x,y)=>logo(x,y,()=>[0,0,0,0]));
  const salinan=data.slice();
  const hasil=hapusLatarPiksel(data,W,H);
  assert.equal(hasil.changed,false);
  assert.equal(hasil.reason,'sudah transparan');
  assert.deepEqual(Array.from(data),Array.from(salinan));
});

test('4. Gambar tanpa latar seragam (foto/berwarna-warni) dibiarkan',()=>{
  const data=kanvas((x,y)=>[(x*37)%256,(y*53)%256,((x+y)*29)%256,255]);
  const salinan=data.slice();
  const hasil=hapusLatarPiksel(data,W,H);
  assert.equal(hasil.changed,false);
  assert.deepEqual(Array.from(data),Array.from(salinan));
});

test('5. Gambar polos satu warna tidak dihapus seluruhnya',()=>{
  const data=kanvas(()=>[255,255,255,255]);
  assert.equal(hapusLatarPiksel(data,W,H).changed,false);
  assert.equal(px(data,30,30)[3],255);
});

test('6. Latar berwarna polos (misalnya hijau) juga dikenali',()=>{
  const data=kanvas((x,y)=>logo(x,y,()=>[30,160,70,255]));
  assert.equal(hapusLatarPiksel(data,W,H).changed,true);
  assert.equal(px(data,0,59)[3],0);
  assert.deepEqual(px(data,30,15),[20,60,160,255]);
});

test('7. Kedua tempat upload logo memakai penghapus latar dan menyediakan gambar asli',()=>{
  const referensi=readFileSync(new URL('../src/pages/references.js',import.meta.url),'utf8');
  const setup=readFileSync(new URL('../src/pages/school-setup.js',import.meta.url),'utf8');
  assert.match(referensi,/await hapusLatarLogo\(asli\)/);
  assert.match(referensi,/Pakai gambar asli/);
  assert.match(setup,/await hapusLatarLogo\(/);
  const layanan=readFileSync(new URL('../src/services/logo-transparan.js',import.meta.url),'utf8');
  assert.match(layanan,/toDataURL\('image\/png'\)/,'hasil selalu PNG agar transparansi terjaga');
});

/* ---------------------------------------- Penyimpanan Android penuh (v1.4.12) */

test('8. Penyimpanan penuh menghasilkan pesan Indonesia dan data lama tetap utuh',async()=>{
  const { invalidateDbCache, loadDb, updateDb } = await import('../src/services/storage.js');
  const isi=new Map();let penuh=false;
  globalThis.localStorage={getItem:k=>isi.has(k)?isi.get(k):null,removeItem:k=>isi.delete(k),clear:()=>isi.clear(),
    setItem:(k,v)=>{if(penuh){const e=new Error("Failed to execute 'setItem' on 'Storage': Setting the value of 'x' exceeded the quota.");e.name='QuotaExceededError';throw e;}isi.set(k,String(v));}};
  invalidateDbCache();
  updateDb(db=>{db.masterData.school.name='SDN Asli';return db;});
  penuh=true;
  assert.throws(()=>updateDb(db=>{db.masterData.school.name='SDN Baru';return db;}),
    /Penyimpanan perangkat penuh, perubahan ini BELUM tersimpan \(data lama tetap aman\)/);
  invalidateDbCache();
  assert.equal(loadDb().masterData.school.name,'SDN Asli');
});

test('9. Logo dan foto diperkecil sebelum disimpan',()=>{
  const baca=p=>readFileSync(new URL(`../${p}`,import.meta.url),'utf8');
  const layanan=baca('src/services/logo-transparan.js');
  assert.match(layanan,/export const MAKS_LOGO=480;/);
  assert.match(layanan,/export const MAKS_FOTO=400;/);
  assert.match(baca('src/pages/references.js'),/logos\[key\]=await rapikanLogo\(logos\[key\]\)/,
    'logo lama yang besar diperkecil saat disimpan');
  for(const p of ['src/pages/students.js','src/pages/users.js','src/pages/profile.js'])
    assert.match(baca(p),/photoData=await ringkasFoto\(String\(reader\.result\)\)/,`${p} memperkecil foto`);
});

/* ------------------------------------- Ruang kosong di sekitar logo dipangkas (v1.4.13) */

test('10. Logo transparan dengan margin lebar dipangkas sampai isinya',()=>{
  const data=kanvas((x,y)=>(x>=20&&x<40&&y>=15&&y<45)?[20,60,160,255]:[0,0,0,0]);
  const kotak=batasIsiLogo(data,W,H);
  assert.ok(kotak,'dipangkas');
  assert.ok(kotak.x<=20&&kotak.x>=18&&kotak.y<=15&&kotak.y>=13);
  assert.ok(kotak.width>=20&&kotak.width<=24&&kotak.height>=30&&kotak.height<=34);
});

test('11. Margin putih padat juga dipangkas; logo yang sudah penuh tidak disentuh',()=>{
  const putih=kanvas((x,y)=>logo(x,y,()=>[255,255,255,255]));
  const kotak=batasIsiLogo(putih,W,H);
  assert.ok(kotak&&kotak.width<=44&&kotak.height<=44,'lingkaran r=20 dipangkas');
  const penuh=kanvas((x,y)=>(x>0&&x<59&&y>0&&y<59)?[20,60,160,255]:[0,0,0,0]);
  assert.equal(batasIsiLogo(penuh,W,H),null);
  assert.equal(batasIsiLogo(kanvas(()=>[0,0,0,0]),W,H),null,'gambar kosong tidak dipangkas');
});

test('12. Logo tersimpan dirapikan saat aplikasi dibuka dan saat disimpan',()=>{
  const app=readFileSync(new URL('../src/app.js',import.meta.url),'utf8');
  assert.match(app,/rapikanLogoTersimpan\(\)/);
});
