/* v1.5.1 - permintaan pemilik: daftar siswa tidak memanjang sampai bawah. Setelah Ambil Data
   Dapodik, siswa dilihat per rombel: membuka 1A hanya menampilkan siswa 1A, membuka 6B hanya
   siswa 6B, sehingga kecocokan data nyata siswa tiap rombel mudah dicek. Berlaku di Data Siswa
   dan di pratinjau Ambil Data Dapodik. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read=p=>readFileSync(new URL(`../${p}`,import.meta.url),'utf8');

test('A. Data Siswa (Admin) punya tombol per rombel 1A-6D beserta jumlah siswanya',()=>{
  const page=read('src/pages/students.js');
  assert.match(page,/data-rombel-chips/);
  assert.match(page,/CLASSES\.map\(id=>`<button type="button" class="rombel-chip/);
  assert.match(page,/data-rombel="ALL"/,'pilihan Semua tetap ada');
  assert.match(page,/<b>\$\{hitung\[id\]\}<\/b>/,'jumlah siswa per rombel tampil');
});

test('B. Data Siswa dibuka pada rombel pertama yang berisi siswa, bukan Semua Rombel',()=>{
  const page=read('src/pages/students.js');
  assert.match(page,/let selectedClass=isAdmin\?\(CLASSES\.find\(id=>jumlahPerRombel\(\)\[id\]>0\)\|\|'ALL'\):session\.classId;/);
  assert.match(page,/classOptions\(selectedClass,true\)/,'pilihan Rombel sejalan dengan tombol rombel');
  assert.match(page,/onchange=event=>pilihRombel\(event\.target\.value\)/);
});

test('C. Guru tetap hanya melihat rombelnya sendiri (tanpa tombol rombel)',()=>{
  const page=read('src/pages/students.js');
  assert.match(page,/\$\{isAdmin\?'<nav class="card rombel-chips" data-rombel-chips/);
  assert.match(page,/:session\.classId;/);
});

test('D. Siswa yang dituju dari Cek Kelengkapan tetap terbuka walau berada di rombel lain',()=>{
  const page=read('src/pages/students.js');
  assert.match(page,/getStudent\(session,fokus,\{classId:isAdmin\?'ALL':selectedClass\}\)/);
  assert.match(page,/pilihRombel\(siswaFokus\.classId\)/);
  assert.match(page,/if\(siswaFokus\)openForm\(siswaFokus\)/);
});

test('E. Pratinjau Ambil Data Dapodik ditampilkan per rombel; centang tetap tersimpan antar rombel',()=>{
  const page=read('src/pages/dapodik.js');
  assert.match(page,/data-rombel-pratinjau/);
  assert.match(page,/filter\(item=>kunciRombel\(item\)===rombelPratinjau\)/,'hanya siswa rombel terpilih yang tampil');
  assert.match(page,/Perlu Diperiksa/,'siswa tanpa rombel dikenali dikumpulkan tersendiri');
  assert.match(page,/accepted\.has\(item\.id\)/,'status centang diambil dari kumpulan yang sama');
  assert.doesNotMatch(page,/ACTION_GROUPS\.map\(\(\[action,judul,keterangan\]\)=>\{\s*const rows=preview\.students\.filter\(item=>item\.action===action\)/,'tidak lagi satu daftar panjang per status');
});

test('F. Tombol rombel tidak ikut tercetak',()=>{
  assert.match(read('src/styles/app.css'),/@media print\{\.rombel-chips\{display:none!important\}\}/);
});
