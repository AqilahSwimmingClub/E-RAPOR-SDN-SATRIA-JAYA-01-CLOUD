/* v1.5.39 - Input Nilai Rapor: mapel agama hanya menampilkan siswa yang agamanya sesuai
   (seperti e-Rapor Kemendikbud). Nilai agama siswa beragama lain tidak pernah tercetak dan ditolak
   saat Kirim Nilai, jadi kolomnya tidak boleh ditawarkan. Penyaringan hanya tampilan. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { religionMatches, religionOfSubject, SUBJECTS_DEFAULT } from '../src/data/constants.js';

const sumber=readFileSync(new URL('../src/pages/reports.js',import.meta.url),'utf8');

test('A. Ketiga tab Input Nilai Rapor memakai saringan agama',()=>{
  assert.match(sumber,/const lembar=\{\.\.\.lembarAsli,baris:saringTp\.rows\}/,'tab Nilai & TP');
  assert.match(sumber,/saringOto=saringAgama\(calculateReportSheet\(session,subjectId\)/,'tab Nilai Otomatis');
  assert.match(sumber,/saringManual=saringAgama\(calculateReportSheet\(session,subjectId\)/,'tab Input Manual');
  assert.equal((sumber.match(/bannerAgama\(saring(Tp|Oto|Manual)\.lain\)/g)||[]).length,3,'banner jumlah siswa yang disembunyikan');
});

test('B. Aturan saringan: agama kosong tetap tampil, mapel bukan agama tidak tersaring',()=>{
  /* salinan aturan di halaman, diuji dengan data mapel bawaan */
  const tampil=(mapel,agamaSiswa)=>{const a=religionOfSubject(mapel);if(!a)return true;return !agamaSiswa||religionMatches(a,agamaSiswa);};
  const cari=id=>SUBJECTS_DEFAULT.find(item=>item.id===id);
  assert.equal(tampil(cari('agama'),'Islam'),true);
  assert.equal(tampil(cari('agama'),'Kristen'),false);
  assert.equal(tampil(cari('agama_kristen'),'Kristen Protestan'),true);
  assert.equal(tampil(cari('agama_kristen'),'Islam'),false);
  assert.equal(tampil(cari('agama_kristen'),''),true,'agama belum diisi: tidak ditebak, tetap tampil');
  assert.equal(tampil(cari('mtk'),'Islam'),true);
  assert.match(sumber,/return !agamaSiswa\|\|religionMatches\(agamaMapel,agamaSiswa\)/);
});
