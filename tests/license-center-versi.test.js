/* v1.5.15: LICENSE CENTER - VERSI APLIKASI TIDAK MEMBINGUNGKAN PEMILIK.
   Keluhan: "sudah diganti tapi versinya gak berubah", disertai pesan "Versi aplikasi tidak
   ditemukan.". Server dan database bekerja benar; yang menyesatkan adalah tampilan:
   1. pesan merah dari tindakan sebelumnya tetap tampil walaupun tindakan baru berhasil;
   2. tombol pada daftar yang sudah basi (mis. tab License Center kedua) menghasilkan pesan
      "tidak ditemukan" tanpa penjelasan. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const panel=readFileSync(new URL('../server/public/owner/app.js',import.meta.url),'utf8').replace(/\r\n/g,'\n');

test('1. api() membawa kode galat server supaya panel dapat menjelaskan sebabnya',()=>{
  assert.match(panel,/galat\.code=data\?\.error\?\.code\|\|''/);
  assert.match(panel,/galat\.status=res\.status/);
});

test('2. Pesan lama dihapus setiap kali Pemilik memulai tindakan baru',()=>{
  assert.match(panel,/function hapusPesan\(\)\{pesan=null;/);
  const tambah=panel.slice(panel.indexOf("host.querySelector('[data-tambah]').onsubmit"),panel.indexOf('async function muatVersi'));
  assert.match(tambah,/tombol\.disabled=true;hapusPesan\(\);/,'Simpan Versi');
  const aksi=panel.slice(panel.indexOf('async function muatVersi'),panel.indexOf('async function gambarRiwayat'));
  assert.match(aksi,/btn\.disabled=true;hapusPesan\(\);/,'Terbitkan / Tarik / Hapus');
  const unduh=panel.slice(panel.indexOf('async function gambarUnduhan'),panel.indexOf('function barisIdentitas'));
  assert.match(unduh,/tombol\.disabled=true;hapusPesan\(\);/,'Simpan Tautan Unduhan');
});

test('3. Versi yang sudah tidak ada dijelaskan, lalu daftar dimuat ulang',()=>{
  const aksi=panel.slice(panel.indexOf('async function muatVersi'),panel.indexOf('async function gambarRiwayat'));
  assert.match(aksi,/error\.code==='NOT_FOUND'/);
  assert.match(aksi,/sudah dihapus atau diubah dari tab lain/);
  /* lapor() memanggil render(), yang menggambar ulang tab Versi beserta daftarnya. */
  assert.match(panel,/function lapor\(teks,jenis='ok'\)\{pesan=\{teks,jenis\};render\(\);\}/);
  assert.match(panel,/else if\(tab==='versions'\)await gambarVersi\(isi\);/);
});
