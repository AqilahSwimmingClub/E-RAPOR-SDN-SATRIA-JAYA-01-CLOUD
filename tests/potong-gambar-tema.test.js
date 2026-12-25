/* Atur Potongan Gambar sebelum gambar sendiri dipasang sebagai tema (v1.4.32). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { POTONGAN_MIN, gayaPratinjauPotongan, potonganAman, potonganRasio } from '../src/services/theme.js';
import { RASIO_POTONGAN, geserPotongan, tarikSudut } from '../src/ui/image-cropper.js';

const read=p=>readFileSync(new URL(`../${p}`,import.meta.url),'utf8');
const dekat=(a,b,eps=0.002)=>Math.abs(a-b)<=eps;

test('A. potongan selalu di dalam gambar dan tidak lebih kecil dari batas minimum',()=>{
  assert.deepEqual(potonganAman({x:-1,y:2,w:3,h:0}),{x:0,y:1-POTONGAN_MIN,w:1,h:POTONGAN_MIN});
  assert.deepEqual(potonganAman(null),{x:0,y:0,w:1,h:1});
  assert.deepEqual(potonganAman({x:'a',y:NaN,w:0.5,h:0.5}),{x:0,y:0,w:0.5,h:0.5});
  const p=potonganAman({x:0.9,y:0.9,w:0.5,h:0.5});assert.ok(p.x+p.w<=1&&p.y+p.h<=1);
});

test('B. bentuk HP, Tablet, Laptop menghasilkan potongan terbesar dengan rasio layar yang tepat',()=>{
  for(const [lebar,tinggi] of [[3000,4000],[4000,3000],[1080,1920]]){
    for(const r of RASIO_POTONGAN.filter(x=>x.rasio)){
      const p=potonganRasio(r.rasio,lebar,tinggi);
      assert.ok(dekat((p.w*lebar)/(p.h*tinggi),r.rasio,0.01),`${r.id} ${lebar}x${tinggi}`);
      assert.ok(dekat(p.w,1)||dekat(p.h,1),'sebesar mungkin');
      assert.ok(dekat(p.x+p.w/2,0.5)&&dekat(p.y+p.h/2,0.5),'berpusat');
    }
  }
  const tepi=potonganRasio(9/16,4000,3000,0.99,0.5);assert.ok(tepi.x+tepi.w<=1,'tidak keluar gambar walau pusat di tepi');
});

test('C. geser kotak berhenti di tepi gambar',()=>{
  const p={x:0.2,y:0.2,w:0.5,h:0.5};
  assert.deepEqual(geserPotongan(p,0.1,-0.05),{x:0.3,y:0.15,w:0.5,h:0.5});
  assert.deepEqual(geserPotongan(p,5,5),{x:0.5,y:0.5,w:0.5,h:0.5});
  assert.deepEqual(geserPotongan(p,-5,-5),{x:0,y:0,w:0.5,h:0.5});
});

test('D. tarik sudut: sudut lawan diam, ukuran dibatasi gambar, bentuk terkunci tetap',()=>{
  const p={x:0.2,y:0.2,w:0.4,h:0.4};
  const se=tarikSudut(p,'se',0.5,0.45);assert.ok(dekat(se.x,0.2)&&dekat(se.y,0.2)&&dekat(se.w,0.3)&&dekat(se.h,0.25));
  const nw=tarikSudut(p,'nw',0.1,0.05);assert.ok(dekat(nw.x+nw.w,0.6)&&dekat(nw.y+nw.h,0.6)&&dekat(nw.x,0.1)&&dekat(nw.y,0.05));
  const luar=tarikSudut(p,'se',3,3);assert.ok(dekat(luar.x+luar.w,1)&&dekat(luar.y+luar.h,1));
  const kecil=tarikSudut(p,'se',0.2,0.2);assert.ok(kecil.w>=POTONGAN_MIN&&kecil.h>=POTONGAN_MIN);
  const rasio=0.75;const k=tarikSudut(p,'ne',0.9,0,rasio);assert.ok(dekat(k.w/k.h,rasio,0.01));assert.ok(dekat(k.y+k.h,0.6),'sudut bawah kiri tetap');
});

test('E. pratinjau menampilkan potongan memenuhi layar (cover) tepat di tengah potongan',()=>{
  const g=gayaPratinjauPotongan({x:0.25,y:0,w:0.5,h:1},2000,1000,100,100);
  /* potongan 1000x1000 px -> skala 0.1; gambar 200x100; pusat potongan (1000,500) -> 100,50 */
  assert.equal(g.ukuran,'200px 100px');assert.equal(g.posisi,'-50px 0px');
});

test('F. gambar baru: jendela potong dibuka DULU; Batal tidak mengubah apa pun',()=>{
  const js=read('src/ui/theme-picker.js');
  /* v1.4.34: sumber jendela potong = berkas itu sendiri, atau bingkai diam bila berkasnya video. */
  assert.match(js,/const potong=await bukaPemotongGambar\(\{sumber:diam[^)]*\}\);\s*if\(!potong\)return;\s*const hasil=await simpanGambarSendiri\(diam,\{potong\}\);/);
  assert.match(js,/data-atur-potongan/);
  assert.match(js,/const sumber=await bacaGambarAsliSendiri\(\);/,'potong ulang memakai salinan asli');
  assert.match(js,/bukaPemotongGambar\(\{sumber,potongan:pref\.potongan\}\)/,'membuka potongan terakhir');
  assert.match(js,/warnaSendiri:null,potongan:null,bergerak:null\}/,'hapus gambar ikut menghapus potongan');
});

test('G. layanan menyimpan salinan asli + hasil potong; preferensi menyimpan potongan',()=>{
  const js=read('src/services/theme.js');
  assert.match(js,/store\.put\(asli,KUNCI_ASLI\);return store\.put\(blob,TEMA_SENDIRI\);/);
  assert.match(js,/ctx\.drawImage\(bitmap,sx,sy,sw,sh,0,0,w,h\)/);
  assert.match(js,/store\.delete\(KUNCI_ASLI\);store\.delete\(KUNCI_GERAK\);(?:store\.delete\(KUNCI_DALAM\);)?return store\.delete\(TEMA_SENDIRI\);/,'Hapus Gambar membersihkan keduanya (v1.5.63: juga gambar dalam aplikasi)');
  assert.match(js,/\(await transaksi\('readonly',store=>store\.get\(KUNCI_ASLI\)\)\)\|\|await bacaGambarSendiri\(\)/,'gambar dari versi lama tetap bisa dipotong');
  assert.match(js,/potongan:data\.potongan\?potonganAman\(data\.potongan\):null/);
});

test('H. jendela potong ramah sentuh dan responsif',()=>{
  const css=read('src/styles/tema.css'),ui=read('src/ui/image-cropper.js');
  assert.match(ui,/addEventListener\('pointerdown'/);assert.match(ui,/setPointerCapture/);
  assert.match(css,/\.panggung-potong\{[^}]*touch-action:none/);
  assert.match(css,/\.pegangan-potong\{position:absolute;width:28px;height:28px/,'pegangan cukup besar untuk jari');
  assert.match(css,/@media \(max-height:520px\) and \(min-width:600px\)\{/,'HP mendatar: dua kolom, tombol tetap terlihat');
  assert.doesNotMatch(ui,/createObjectURL/,'tanpa blob URL');
  assert.doesNotMatch(ui,/overlay\.addEventListener\('click'/,'ketukan meleset di luar jendela tidak membuang potongan');
});
