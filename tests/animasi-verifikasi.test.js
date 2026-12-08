import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { animasiVerifikasi, judulGagal, VIDEO_VERIFIKASI } from '../src/ui/animasi-verifikasi.js';

const read=path=>readFileSync(new URL(`../${path}`,import.meta.url),'utf8');

test('v1.4.73: video animasi verifikasi ada, kecil, dan di-precache service worker',()=>{
  const ukuran=statSync(new URL(`../${VIDEO_VERIFIKASI}`,import.meta.url)).size;
  assert.ok(ukuran>10_000&&ukuran<600_000,`ukuran video wajar (${ukuran} byte)`);
  const sw=read('sw.js');
  assert.match(sw,/'\.\/assets\/animasi\/verifikasi-masuk\.mp4'/);
  assert.match(sw,/'\.\/src\/ui\/animasi-verifikasi\.js'/);
  assert.match(read('package.json'),/node --check src\/ui\/animasi-verifikasi\.js/);
});

test('v1.4.73: alur login tetap sama, animasi hanya menyela tampilan',()=>{
  const src=read('src/pages/login.js');
  /* saveSession tetap terjadi sebelum animasi berhasil, lalu onSuccess (ke halaman utama). */
  assert.match(src,/saveSession\(session\);\s*await animasi\.berhasil\(\);\s*onSuccess\(session\);/);
  /* Lisensi diblokir: lapisan langsung ditutup tanpa menunggu animasi. */
  assert.match(src,/LICENSE_BLOCKED'\)\{animasi\.tutup\(\);onLicenseBlocked\?\.\(error\);return;\}/);
  assert.match(src,/await animasi\.gagal\(error\.message\);\s*errorBox\.textContent=error\.message;/);
  assert.match(src,/await refreshLicenseForLogin\(\);/);
});

test('v1.4.73: judul gagal hanya menyebut password bila pesannya soal password',()=>{
  assert.equal(judulGagal('Username atau password Guru tidak sesuai.'),'Password tidak cocok');
  assert.equal(judulGagal('Username atau password Admin tidak sesuai.'),'Password tidak cocok');
  assert.equal(judulGagal('Akun Admin belum diaktivasi oleh pemilik aplikasi.'),'Gagal masuk');
  assert.equal(judulGagal(undefined),'Gagal masuk');
});

test('v1.4.73: animasi tidak pernah melempar galat walau kotak masuk tidak ada',async()=>{
  const a=animasiVerifikasi(null);
  assert.doesNotThrow(()=>a.mulai());
  await a.berhasil();await a.gagal('x');
  assert.doesNotThrow(()=>a.tutup());
});

test('v1.4.73: latar animasi mengikuti gambar tema, tema gelap membalik garis video',()=>{
  const css=read('src/styles/app.css');
  assert.match(css,/\.verif-latar\{[^}]*background-image:var\(--t-gambar,none\)/);
  /* Tanpa tema: memakai gambar latar halaman masuk yang sedang tampil (.login-stage). */
  assert.match(read('src/ui/animasi-verifikasi.js'),/closest\?\.\('\.login-stage'\)/);
  /* Bilah kemajuan mengisi sekali, tidak berulang (aturan halaman masuk: tanpa infinite). */
  assert.doesNotMatch(css.slice(css.indexOf('ANIMASI VERIFIKASI')),/infinite/);
  assert.match(css,/\.verif-video\{[^}]*mix-blend-mode:multiply/);
  assert.match(css,/html\[data-tema-gelap\] \.verif-video\{filter:invert\(1\);mix-blend-mode:screen\}/);
  assert.match(css,/@media\(prefers-reduced-motion:reduce\)\{\s*\.verif-lapis/);
});
