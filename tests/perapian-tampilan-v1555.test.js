import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

/* v1.5.55 - permintaan pemilik: "halaman ini juga rapihkan, sekalian cek semuanya buat pengguna
   browser, tablet serta hp". Audit tata letak di 5 ukuran layar (PC, laptop, tablet mendatar,
   tablet tegak, HP) menemukan kolom penting yang tersembunyi di HP. Suite ini menjaga perbaikannya. */
const baca=path=>readFileSync(new URL(`../${path}`,import.meta.url),'utf8');
const css=baca('src/styles/app.css');

test('1. Judul tabel di kartu tanpa padding tidak menempel ke tepi kartu',()=>{
  assert.match(css,/\.wide-table-card>\.section-head,\.users-table-card>\.section-head\{padding:18px 18px 12px/);
});

test('2. Data Guru: kontak kosong satu tanda, label ganda ringkas, kartu di HP/tablet tegak',()=>{
  const halaman=baca('src/pages/users.js');
  assert.match(halaman,/guru-wali-kartu/);
  assert.match(halaman,/<span class="muted">—<\/span>/,'kontak kosong cukup satu tanda');
  assert.doesNotMatch(halaman,/\$\{escapeHtml\(item\.phone\|\|'—'\)\}<span>\$\{escapeHtml\(item\.email\|\|'—'\)\}/,'tidak lagi dua tanda —');
  /* Kartu memuat tombol yang sama dengan tabel. */
  const kartu=halaman.slice(halaman.indexOf('guru-wali-kartu'));
  assert.ok(kartu.includes('${aksi(item)}'));
  assert.match(css,/@media \(max-width:900px\)\{\s*\.guru-wali-tabel\{display:none\}\s*\.guru-wali-kartu\{display:block\}/);
  assert.match(css,/\.guru-wali-card \.guru-ganda\{display:inline-flex!important;width:auto!important/);
});

test('3. Mata Pelajaran: nama mapel didahulukan, kode dilipat di HP',()=>{
  const halaman=baca('src/pages/references.js');
  assert.match(halaman,/<th>Mata Pelajaran<\/th><th class="kol-kode">Kode<\/th>/);
  assert.match(css,/\.reference-subject-table \.kol-kode\{display:none\}/);
});

test('4. Absensi di HP: rekap tanpa geser, input manual berlabel Sakit/Izin/Alpa',()=>{
  const halaman=baca('src/pages/attendance.js');
  for(const k of ['Sakit','Izin','Alpa'])assert.ok(halaman.includes(`data-label="${k}"`),k);
  assert.match(css,/\.recap-table \.kol-nis\{display:none\}/);
  assert.match(css,/\.attendance-manual td\.attendance-manual-cell::before\{content:attr\(data-label\)/);
});

test('5. Input Nilai Rapor di HP: seluruh kotak TP terlihat (tabel tidak membawa lebar minimum)',()=>{
  assert.match(css,/\.tp-kemendikbud-table\{min-width:0!important;max-width:100%\}/);
});

test('6. Dashboard, Katrol, dan Hasil Semua Siswa memperlihatkan kolom penting di HP',()=>{
  assert.match(css,/\.rincian-kerja-table th:first-child,\.rincian-kerja-table td:first-child\{display:none\}/);
  assert.match(css,/\.katrol-pratinjau\{min-width:0;width:100%\}/);
  assert.match(css,/table\.data-table\[data-preview\] thead\{display:none\}/);
});

test('7. Nilai/Deskripsi Tersimpan memakai kartu di tablet mendatar; nama tetap terlihat di Penilaian Harian',()=>{
  assert.match(css,/@media \(max-width:1440px\)\{\s*\.saved-table-card\{display:none\}/);
  assert.match(css,/\.formatif-harian-table td:nth-child\(2\)\{position:sticky;left:0/);
});
