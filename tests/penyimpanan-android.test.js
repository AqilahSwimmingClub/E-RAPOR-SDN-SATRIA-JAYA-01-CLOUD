import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { invalidateDbCache, loadDb, storageKey, updateDb } from '../src/services/storage.js';
import { KUNCI_STATUS_PEMINDAHAN, lupakanNativeDb, statusPemindahanAndroid } from '../src/services/native-db.js';
import { runAppMigrations } from '../src/services/migrations.js';
import { APP_VERSION } from '../src/data/version.js';

/* DATABASE ANDROID PINDAH KE BERKAS MILIK APLIKASI (v1.4.13).

   localStorage WebView hanya sekitar 5 MB, berapa pun kapasitas tablet. APK kini menyediakan
   NativeDb; data lama dipindahkan sekali, diverifikasi, dan salinan lama di localStorage
   dibiarkan utuh sebagai cadangan. */

function lokal({penuh=false}={}){
  const isi=new Map();
  globalThis.localStorage={getItem:k=>isi.has(k)?isi.get(k):null,removeItem:k=>isi.delete(k),clear:()=>isi.clear(),
    setItem:(k,v)=>{if(penuh&&String(v).length>2000){const e=new Error('exceeded the quota');e.name='QuotaExceededError';throw e;}isi.set(k,String(v));}};
  return isi;
}
/* Tiruan jembatan Java dengan protokol yang sama persis. */
function berkas({rusakSaatTulis=false,penuh=false,gagalBaca=false}={}){
  const b={isi:null,tulis:0,buang:0};
  globalThis.NativeDb={
    read:()=>gagalBaca?'GAGAL:io':(b.isi===null?'KOSONG':`ADA:${b.isi}`),
    write:raw=>{b.tulis+=1;if(penuh)return 'PENUH:ruang kosong tidak cukup';b.isi=rusakSaatTulis?raw.slice(0,-1):raw;return 'OK';},
    discard:()=>{b.buang+=1;b.isi=null;return 'OK';}
  };
  return b;
}
function mulai(){lupakanNativeDb();invalidateDbCache();}
test.afterEach(()=>{delete globalThis.NativeDb;lupakanNativeDb();invalidateDbCache();});

test('1. Data lama di localStorage dipindahkan ke berkas, diverifikasi, dan salinan lama dibiarkan',()=>{
  const ls=lokal();
  ls.set(storageKey(),JSON.stringify({masterData:{school:{name:'SDN Lama'}}}));
  const lama=ls.get(storageKey());
  const b=berkas();mulai();
  assert.equal(loadDb().masterData.school.name,'SDN Lama');
  assert.equal(b.isi,lama,'isi berkas sama persis dengan data lama');
  assert.equal(statusPemindahanAndroid().status,'DIPINDAHKAN');
  updateDb(db=>{db.masterData.school.name='SDN Baru';return db;});
  assert.match(b.isi,/SDN Baru/);
  assert.equal(ls.get(storageKey()),lama,'localStorage tidak ditulisi lagi - tetap cadangan');
});

test('2. Database lebih besar dari batas localStorage tetap tersimpan di berkas',()=>{
  lokal({penuh:true});
  const b=berkas();mulai();
  const besar='x'.repeat(50000);
  updateDb(db=>{db.masterData.school.ministryLogo=`data:image/png;base64,${besar}`;return db;});
  invalidateDbCache();
  assert.equal(loadDb().masterData.school.ministryLogo.length,besar.length+22);
  assert.ok(b.isi.length>50000);
});

test('3. Berkas yang sudah berisi menjadi sumber kebenaran (localStorage lama diabaikan)',()=>{
  const ls=lokal();
  ls.set(storageKey(),JSON.stringify({masterData:{school:{name:'Salinan lama'}}}));
  const b=berkas();b.isi=JSON.stringify({masterData:{school:{name:'Dari berkas'}}});mulai();
  assert.equal(loadDb().masterData.school.name,'Dari berkas');
  assert.equal(b.tulis,0,'tidak ada penulisan saat membaca');
});

test('4. Verifikasi gagal: berkas dibuang dan aplikasi tetap memakai localStorage tanpa kehilangan data',()=>{
  const ls=lokal();
  ls.set(storageKey(),JSON.stringify({masterData:{school:{name:'SDN Aman'}}}));
  const b=berkas({rusakSaatTulis:true});mulai();
  assert.equal(loadDb().masterData.school.name,'SDN Aman');
  assert.equal(b.buang,1);
  assert.equal(statusPemindahanAndroid().status,'GAGAL');
  updateDb(db=>{db.masterData.school.name='SDN Tetap Jalan';return db;});
  assert.match(ls.get(storageKey()),/SDN Tetap Jalan/,'masih bekerja seperti versi sebelumnya');
});

test('5. Memori tablet penuh: pesan Indonesia, data lama tetap',()=>{
  lokal();
  const b=berkas();mulai();
  updateDb(db=>{db.masterData.school.name='Awal';return db;});
  globalThis.NativeDb.write=()=>'PENUH:ruang kosong tidak cukup';
  assert.throws(()=>updateDb(db=>{db.masterData.school.name='Baru';return db;}),/Memori tablet penuh, perubahan ini BELUM tersimpan/);
  assert.match(b.isi,/Awal/);
  invalidateDbCache();
  assert.equal(loadDb().masterData.school.name,'Awal');
});

test('6. Berkas tidak terbaca: tidak menimpa apa pun dan melaporkan kesalahan',()=>{
  const ls=lokal();ls.set(storageKey(),'{"a":1}');
  const b=berkas({gagalBaca:true});mulai();
  assert.throws(()=>loadDb(),/tidak dapat dibaca/);
  assert.equal(b.tulis,0);
});

test('7. Migrasi versi di Android mengenai berkas, bukan salinan lama di localStorage',()=>{
  const ls=lokal();
  ls.set(storageKey(),JSON.stringify({appSchemaVersion:5,appVersion:'1.4.12',masterData:{}}));
  const lama=ls.get(storageKey());
  const b=berkas();mulai();
  runAppMigrations();
  assert.equal(JSON.parse(b.isi).appVersion,APP_VERSION);
  assert.equal(ls.get(storageKey()),lama);
});

test('8. Instalasi baru langsung memakai berkas; web tanpa jembatan tetap localStorage',()=>{
  const ls=lokal();
  const b=berkas();mulai();
  updateDb(db=>{db.masterData.school.name='Baru';return db;});
  assert.match(b.isi,/Baru/);
  assert.equal(ls.get(storageKey()),undefined);
  assert.equal(statusPemindahanAndroid().status,'BARU');
  delete globalThis.NativeDb;mulai();
  updateDb(db=>{db.masterData.school.name='Web';return db;});
  assert.match(ls.get(storageKey()),/Web/);
  assert.ok(ls.has(KUNCI_STATUS_PEMINDAHAN));
});

test('9. APK menyediakan jembatan NativeDb dengan penulisan atomik',()=>{
  const java=readFileSync(new URL('../android/app/src/main/java/id/sch/sdn/satriajaya01/erapor/MainActivity.java',import.meta.url),'utf8');
  assert.match(java,/addJavascriptInterface\(new NativeDbBridge\(getFilesDir\(\)\), "NativeDb"\)/);
  assert.match(java,/getFD\(\)\.sync\(\)/,'fsync sebelum mengganti berkas');
  assert.match(java,/renameTo\(cadangan\(\)\)/,'versi lama disimpan sebagai .bak');
});
