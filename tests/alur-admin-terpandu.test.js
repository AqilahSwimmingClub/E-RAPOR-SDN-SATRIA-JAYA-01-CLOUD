/* v1.5.2 - permintaan pemilik: urutan pemakaian aplikasi harus jelas supaya sekolah yang
   membeli tidak bingung. Alur Admin: Dapodik (opsional) -> Data Sekolah -> Rombel -> Data Guru ->
   Data Siswa -> Mapel/CP -> Akun Guru & Penugasan -> Kesiapan Guru (aktifkan) -> Dokumen ->
   Pantau. Setelah Kesiapan aktif, guru masuk ke akunnya dan mengikuti alur menu Guru.
   Setiap halaman alur menampilkan "Langkah X dari Y", tombol ke langkah berikutnya, dan papan
   "Cara pakai menu ini" (kini juga untuk Admin). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ALUR_ADMIN, ALUR_GURU, PANDUAN_ADMIN, PANDUAN_MENU, langkahAlur } from '../src/ui/panduan-menu.js';
import { flattenNavigation } from '../src/data/navigation.js';
import { langkahAdmin } from '../src/services/alur-rapor.js';

const read=p=>readFileSync(new URL(`../${p}`,import.meta.url),'utf8');
const rute=role=>flattenNavigation(role).map(item=>item.route??item.id);

test('A. setiap langkah alur Admin dan Guru adalah menu yang benar-benar ada',()=>{
  for(const langkah of ALUR_ADMIN)assert.ok(rute('admin').includes(langkah.route),`admin: ${langkah.route}`);
  for(const langkah of ALUR_GURU)assert.ok(rute('teacher').includes(langkah.route),`guru: ${langkah.route}`);
});

test('B. urutan langkah Admin sama dengan urutan menu (kecuali Kirim Nilai yang memang di akhir)',()=>{
  const posisi=route=>rute('admin').indexOf(route);
  const urut=ALUR_ADMIN.filter(item=>item.route!=='dapodik-push').map(item=>item.route);
  for(let i=1;i<urut.length;i++)assert.ok(posisi(urut[i-1])<posisi(urut[i]),`${urut[i-1]} sebelum ${urut[i]}`);
  const i=r=>ALUR_ADMIN.findIndex(item=>item.route===r);
  assert.ok(i('dapodik-pull')<i('reference-teachers')&&i('reference-teachers')<i('reference-students'),'Dapodik -> Data Guru -> Data Siswa');
  assert.ok(i('teacher-assignments')<i('teacher-readiness'),'Penugasan sebelum Kesiapan Guru');
  assert.ok(i('assessment-status')<i('dapodik-push'),'Kirim Nilai setelah penilaian dipantau');
});

test('C. setiap langkah alur Admin punya panduan; panduan Guru lama tetap utuh',()=>{
  for(const langkah of ALUR_ADMIN)assert.ok(PANDUAN_ADMIN[langkah.route]?.length>=2,`panduan ${langkah.route}`);
  for(const langkah of ALUR_GURU)assert.ok(PANDUAN_MENU[langkah.route]?.length>=2,`panduan guru ${langkah.route}`);
  assert.match(PANDUAN_ADMIN['teacher-readiness'].join(' '),/AKTIFKAN e-RAPOR UNTUK GURU/);
  assert.match(PANDUAN_ADMIN['teacher-assignments'].join(' '),/Guru1A/);
  assert.match(PANDUAN_ADMIN['dapodik-service'].join(' '),/Token cukup diisi sekali/);
});

test('D. Langkah X dari Y beserta langkah sebelum dan berikutnya',()=>{
  const guru=langkahAlur('admin','reference-teachers');
  assert.equal(guru.nomor,5);assert.equal(guru.total,ALUR_ADMIN.length);
  assert.equal(guru.sebelum.route,'reference-classes');assert.equal(guru.berikut.route,'reference-students');
  const siap=langkahAlur('admin','teacher-readiness');
  assert.equal(siap.sebelum.route,'teacher-assignments');
  assert.equal(langkahAlur('admin','dapodik-service').sebelum,null);
  assert.equal(langkahAlur('teacher','print-report').berikut,null,'langkah terakhir Guru');
  assert.equal(langkahAlur('admin','backup'),null,'menu di luar alur tidak diberi penanda');
  assert.equal(langkahAlur('teacher','reference-school'),null,'Guru tidak memakai alur Admin');
});

test('E. layout memasang panduan untuk Admin dan Guru; penanda langkah tidak ikut tercetak',()=>{
  const src=read('src/ui/panduan-menu.js');
  assert.match(src,/if\(\(role!=='teacher'&&role!=='admin'\)\|\|!content\)return;/);
  assert.match(src,/data-langkah-berikut/);
  assert.match(read('src/ui/layout.js'),/pasangPanduanMenu\(content,route,session\)/);
  assert.match(read('src/styles/app.css'),/@media print\{\.langkah-alur\{display:none!important\}\}/);
});

test('F. Dashboard Admin: langkah wali kelas menuju Data Guru, Dapodik dimulai dari Web Service',()=>{
  const langkah=langkahAdmin({kesiapan:{items:[],active:false},persenRapor:0});
  assert.equal(langkah.find(item=>item.id==='rombel').route,'reference-teachers');
  assert.equal(langkah.find(item=>item.id==='dapodik').route,'dapodik-service');
});
