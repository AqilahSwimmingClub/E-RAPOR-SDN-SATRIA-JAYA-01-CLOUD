/* v1.5.4 - laporan pemilik: setelah memasang, e-Rapor tidak membuka browser sama sekali.
   Laptopnya tidak punya browser default yang sah (Default apps rusak), shell.openExternal
   gagal, dan kegagalan itu dulu membuat aplikasi menutup diri diam-diam. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require=createRequire(import.meta.url);
const {bukaAlamat,kandidatBrowser}=require('../electron/buka-browser.cjs');
const ALAMAT='http://127.0.0.1:5321/';
const env={ProgramFiles:'C:\\Program Files','ProgramFiles(x86)':'C:\\Program Files (x86)',LOCALAPPDATA:'C:\\Users\\Guru\\AppData\\Local'};
const gagal=async()=>{throw new Error('Failed to open');};

test('A. browser bawaan dipakai lebih dulu; browser lain tidak disentuh bila berhasil',async()=>{
  const dijalankan=[];
  const hasil=await bukaAlamat(ALAMAT,{bukaDefault:async()=>{},ada:()=>true,jalankan:(...a)=>{dijalankan.push(a);},env,tampilkanPesan:async()=>{throw new Error('tidak boleh');}});
  assert.deepEqual(hasil,{cara:'default'});assert.equal(dijalankan.length,0);
});

test('B. browser bawaan gagal -> browser terpasang dibuka dengan alamat e-Rapor saja',async()=>{
  const dijalankan=[];
  const edge='C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
  const hasil=await bukaAlamat(ALAMAT,{bukaDefault:gagal,ada:f=>f===edge,jalankan:(exe,args,opsi)=>{dijalankan.push([exe,args,opsi]);return {on(){},unref(){}};},env,tampilkanPesan:async()=>{}});
  assert.deepEqual(hasil,{cara:'browser',exe:edge});
  assert.deepEqual(dijalankan[0][1],[ALAMAT],'satu-satunya argumen adalah alamat lokal');
  assert.equal(dijalankan[0][2].detached,true);
});

test('C. Chrome diutamakan bila terpasang, lalu Edge, lalu Firefox',()=>{
  const d=kandidatBrowser(env);
  const i=n=>d.findIndex(x=>x.endsWith(n));
  assert.ok(i('chrome.exe')<i('msedge.exe')&&i('msedge.exe')<i('firefox.exe'));
  assert.ok(d.includes('C:\\Users\\Guru\\AppData\\Local\\Google\\Chrome\\Application\\chrome.exe'),'Chrome per pengguna');
});

test('D. tidak ada browser -> pesan berisi alamat; tidak pernah melempar',async()=>{
  let pesan='';
  const hasil=await bukaAlamat(ALAMAT,{bukaDefault:gagal,ada:()=>false,jalankan:()=>{throw new Error('x');},env,tampilkanPesan:async url=>{pesan=url;}});
  assert.deepEqual(hasil,{cara:'pesan'});assert.equal(pesan,ALAMAT);
  const tetap=await bukaAlamat(ALAMAT,{bukaDefault:gagal,ada:()=>{throw new Error('x');},jalankan:()=>{},env,tampilkanPesan:gagal});
  assert.deepEqual(tetap,{cara:'pesan'});
});

test('E. main.cjs memakai cadangan ini dan tetap membuka browser bawaan lebih dulu',()=>{
  const main=readFileSync(new URL('../electron/main.cjs',import.meta.url),'utf8');
  assert.match(main,/require\('\.\/buka-browser\.cjs'\)/);
  assert.match(main,/bukaDefault:\(\)=>shell\.openExternal\(appUrl\(\)\)/);
  assert.match(main,/buttons:\['Salin Alamat','Tutup'\]/);
  assert.match(main,/clipboard\.writeText\(url\)/);
});

const cepat={jedaMs:1,batasMs:5,tidur:async()=>{}};

test('F. Windows bilang berhasil tetapi tidak ada browser yang membuka halaman -> cadangan dijalankan',async()=>{
  const dijalankan=[];
  const chrome='C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
  const hasil=await bukaAlamat(ALAMAT,{...cepat,bukaDefault:async()=>{},sudahDibuka:()=>false,ada:f=>f===chrome,jalankan:(exe,args)=>{dijalankan.push([exe,args]);return {on(){},unref(){}};},env,tampilkanPesan:async()=>{}});
  assert.deepEqual(hasil,{cara:'browser',exe:chrome});
  assert.deepEqual(dijalankan,[[chrome,[ALAMAT]]]);
});

test('G. halaman benar-benar dibuka browser bawaan -> tidak ada browser tambahan',async()=>{
  let n=0;const dijalankan=[];
  const hasil=await bukaAlamat(ALAMAT,{...cepat,bukaDefault:async()=>{},sudahDibuka:()=>++n>=3,ada:()=>true,jalankan:(...a)=>{dijalankan.push(a);},env,tampilkanPesan:async()=>{}});
  assert.deepEqual(hasil,{cara:'default'});assert.equal(dijalankan.length,0);
});

test('H. main.cjs mencatat permintaan halaman dari komputer ini dan memakainya sebagai bukti',()=>{
  const main=readFileSync(new URL('../electron/main.cjs',import.meta.url),'utf8');
  assert.match(main,/if\(path\.basename\(file\)==='index\.html'&&permintaanDariLoopback\(request\)\)halamanTerakhirDiminta=Date\.now\(\);/);
  assert.match(main,/sudahDibuka:server\?\(\)=>halamanTerakhirDiminta>=mulai:null,/);
  assert.match(readFileSync(new URL('../electron/buka-browser.cjs',import.meta.url),'utf8'),/batasMs=15000/);
});
