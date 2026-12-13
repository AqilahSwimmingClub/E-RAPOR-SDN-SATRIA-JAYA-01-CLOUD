/* v1.5.15: LICENSE CENTER - VERSI APLIKASI TIDAK MEMBINGUNGKAN PEMILIK.
   Keluhan: "sudah diganti tapi versinya gak berubah". Hasil pemeriksaan server: Tautan Unduhan
   tersimpan 1.5.15, tetapi katalog Versi Aplikasi tidak punya satu pun versi Diterbitkan,
   sehingga aplikasi sekolah tidak pernah melihat pembaruan. Penyebab di panel:
   1. confirm()/prompt()/alert() bawaan peramban dimatikan di sebagian peramban (HP/tablet,
      aplikasi terpasang, peramban dalam aplikasi): confirm() langsung menjawab Batal, sehingga
      Terbitkan/Tarik/Hapus diam saja;
   2. tidak ada tanda versi mana yang benar-benar diterima sekolah;
   3. pesan merah lama tetap tampil walaupun tindakan baru berhasil. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { openDatabase } from '../server/src/db.js';
import { createSqliteStore } from '../server/src/store.js';
import * as pembaruan from '../server/src/updates.js';

const panel=readFileSync(new URL('../server/public/owner/app.js',import.meta.url),'utf8').replace(/\r\n/g,'\n');
const css=readFileSync(new URL('../server/public/owner/panel.css',import.meta.url),'utf8');
const bagian=(awal,akhir)=>panel.slice(panel.indexOf(awal),panel.indexOf(akhir));

test('1. api() membawa kode galat server supaya panel dapat menjelaskan sebabnya',()=>{
  assert.match(panel,/galat\.code=data\?\.error\?\.code\|\|''/);
  assert.match(panel,/galat\.status=res\.status/);
});

test('2. Pesan lama dihapus setiap kali Pemilik memulai tindakan baru',()=>{
  assert.match(panel,/function hapusPesan\(\)\{pesan=null;/);
  assert.match(bagian('async function gambarVersi','async function muatVersi'),/tombol\.disabled=true;hapusPesan\(\);/,'Simpan Versi');
  assert.match(bagian('async function muatVersi','async function gambarRiwayat'),/btn\.disabled=true;hapusPesan\(\);/,'Terbitkan / Tarik / Hapus');
  assert.match(bagian('async function gambarUnduhan','function barisIdentitas'),/tombol\.disabled=true;hapusPesan\(\);/,'Simpan Tautan Unduhan');
});

test('3. Tidak ada lagi confirm()/prompt()/alert() bawaan peramban: semuanya dialog di dalam halaman',()=>{
  /* Hanya pemanggilan yang dihitung (ada argumen); penyebutan "confirm()" di komentar tidak. */
  assert.doesNotMatch(panel,/(^|[^.\w]|window\.)(confirm|prompt|alert)\((?!\))/m);
  assert.match(panel,/function tanya\(teks,\{isian=null/);
  assert.match(bagian('async function muatVersi','async function gambarRiwayat'),/await tanya\(konfirmasi/);
  assert.match(panel,/if\(konfirmasi&&!await tanya\(konfirmasi/,'Pesanan');
  assert.match(panel,/alasan=await tanya\(konfirmasi,\{isian:/,'Lisensi: alasan diisi di dialog');
  assert.match(panel,/data-kunci-pulih/,'Lihat Key tampil di halaman, bukan alert()');
  assert.match(css,/\.lc-dialog\{position:fixed/);
});

test('4. Pesan "tidak ditemukan" memakai pesan server, bukan teks Versi di menu Lisensi',()=>{
  assert.doesNotMatch(panel,/Versi ini sudah tidak ada/);
  assert.equal((panel.match(/if\(error\.code==='NOT_FOUND'\)lapor\(`\$\{error\.message\} Daftar sudah dimuat ulang/g)||[]).length,2);
});

test('5. Versi Aplikasi dan Tautan Unduhan menunjukkan versi yang diterima sekolah',()=>{
  assert.match(panel,/async function ringkasanSekolah\(\)/);
  assert.match(panel,/api\(`\/updates\/latest\?platform=\$\{platform\}`\)/,'endpoint yang sama dengan aplikasi sekolah');
  assert.match(bagian('async function gambarVersi','async function muatVersi'),/await ringkasanSekolah\(\)/);
  assert.match(bagian('async function gambarUnduhan','function barisIdentitas'),/await ringkasanSekolah\(\)/);
});

test('6. Tambah Versi dapat langsung diterbitkan, dan tetap wajib punya alamat unduhan',async()=>{
  assert.match(panel,/<input type="checkbox" name="published" checked\/>/);
  assert.match(panel,/published:form\.published\.checked/);
  const store=createSqliteStore(openDatabase(':memory:'));
  await assert.rejects(pembaruan.createAppVersion(store,{platform:'android',version:'1.5.15',published:true}),
    error=>error.code==='DOWNLOAD_URL_REQUIRED');
  const versi=await pembaruan.createAppVersion(store,{platform:'android',version:'1.5.15',versionCode:154,
    downloadUrl:'https://drive.google.com/drive/folders/contoh',published:true});
  assert.equal(versi.published,true);
  const sekolah=await pembaruan.latestUpdate(store,{platform:'android',version:'1.5.14'});
  assert.equal(sekolah.latestVersion,'1.5.15');
  assert.equal(sekolah.updateAvailable,true);
});
