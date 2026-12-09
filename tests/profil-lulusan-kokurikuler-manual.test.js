import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ACADEMIC_YEAR, SUBJECTS_DEFAULT } from '../src/data/constants.js';
import { DIMENSI_PROFIL_LULUSAN, findDimensiProfil, generateCocurricularDescription,
  PREDIKAT_KOKURIKULER_LABEL } from '../src/data/cocurricular.js';
import { getStudentCocurricular, hapusSemuaCocurricular, listCocurricularActivities,
  listKegiatanKokurikulerManual, previewAllCocurricular, saveAllCocurricular } from '../src/services/completeness.js';
import { ATTITUDE_DIMENSIONS, attitudeEvidenceOptions, listStudentAttitudes,
  saveStudentAttitude } from '../src/services/attitudes.js';
import { flattenNavigation } from '../src/data/navigation.js';
import { setTeacherAssignment } from '../src/services/teacher-assignments.js';
import { invalidateDbCache, saveSubjectMapping, scopeKey, updateDb } from '../src/services/storage.js';
import { createStudent } from '../src/services/students.js';
import { getReportDocument } from '../src/services/documents.js';

/* v1.4.93 - PERMINTAAN PEMILIK:

     1. Kokurikuler memakai DELAPAN Dimensi Profil Lulusan, dan deskripsinya ikut sinkron.
     2. Guru dapat MENGETIK SENDIRI nama kegiatan kokurikuler; deskripsinya tetap sinkron
        dengan dimensi dan predikat (Belum / Mulai / Berkembang Sesuai Harapan / Sangat
        Berkembang). Keempat belas kegiatan bawaan tetap ada.
     3. Menu Penilaian Sikap menjadi "Profil Lulusan" dengan delapan dimensi yang sama.

   Yang dijaga paling keras: FUNGSI RAPOR TIDAK RUSAK. Catatan lama tetap terbaca dan tercetak
   apa adanya, tanpa migrasi dan tanpa mengubah isi database. */

const read=path=>readFileSync(new URL(`../${path}`,import.meta.url),'utf8');
function useMemoryStorage(){
  const values=new Map();
  const buat=()=>({getItem:key=>values.has(key)?values.get(key):null,
    setItem:(key,value)=>values.set(key,String(value)),removeItem:key=>values.delete(key),
    clear:()=>values.clear()});
  globalThis.localStorage=buat();globalThis.sessionStorage=buat();
  invalidateDbCache();
}
const SEMESTER=`Ganjil ${ACADEMIC_YEAR}`;
const admin=()=>({role:'admin',academicYear:ACADEMIC_YEAR,semester:SEMESTER,userName:'Admin'});
const guru=(classId='5B',semester=SEMESTER)=>({role:'teacher',classId,academicYear:ACADEMIC_YEAR,semester});
function panggung(classId='5B'){
  const sesi=guru(classId);
  saveSubjectMapping(sesi,SUBJECTS_DEFAULT.map(item=>({...item,active:true})));
  setTeacherAssignment(admin(),classId,{subjectIds:SUBJECTS_DEFAULT.map(item=>item.id),active:true});
  const siswa=[1,2].map(index=>createStudent(sesi,{classId,nis:`${classId}-P${index}`,
    nisn:`55${classId==='5B'?1:2}2${String(index).padStart(6,'0')}`,name:`Siswa ${classId} ${index}`,
    gender:index%2?'L':'P',religion:'Islam',photo:''}));
  return {sesi,siswa};
}
const DELAPAN=['Keimanan dan Ketakwaan terhadap Tuhan YME','Kewargaan','Penalaran Kritis','Kreativitas',
  'Kolaborasi','Kemandirian','Kesehatan','Komunikasi'];
const MANUAL='Gerakan 7 Kebiasaan Anak Indonesia Hebat';

/* -------------------------------------------------------------- 1. KOKURIKULER 8 DIMENSI */

test('1. Kokurikuler dan Profil Lulusan memakai delapan dimensi yang sama, urut daftar resmi',()=>{
  assert.deepEqual(DIMENSI_PROFIL_LULUSAN.map(item=>item.label),DELAPAN);
  assert.deepEqual(ATTITUDE_DIMENSIONS.map(item=>item.label),DELAPAN);
});

test('2. Predikat kokurikuler tetap empat, tanpa istilah baru yang dikarang',()=>{
  assert.deepEqual(PREDIKAT_KOKURIKULER_LABEL,
    ['Sangat Berkembang','Berkembang Sesuai Harapan','Mulai Berkembang','Belum Berkembang']);
});

test('3. Dimensi baru Kesehatan dan Komunikasi diterima dan disimpan layanan',()=>{
  useMemoryStorage();
  const {sesi,siswa}=panggung();
  for(const id of ['kesehatan','komunikasi']){
    const hasil=saveAllCocurricular(sesi,{activity:'Bakti Sosial',rows:[{studentId:siswa[0].id,
      name:siswa[0].name,predicate:'Mulai Berkembang',dimension:id,description:'Catatan.'}]});
    assert.equal(hasil.tersimpan,1);
    assert.equal(getStudentCocurricular(sesi,siswa[0].id).dimension,id);
  }
});

test('4. Deskripsi sinkron: menyebut dimensi beserta kalimat fokusnya pada setiap predikat',()=>{
  for(const dimensi of DIMENSI_PROFIL_LULUSAN)for(const predikat of PREDIKAT_KOKURIKULER_LABEL){
    const teks=generateCocurricularDescription({studentName:'Andi',activity:'Bakti Sosial',
      predicate:predikat,classId:'5B',dimension:dimensi.id});
    assert.ok(teks.startsWith(`Ananda Andi ${predikat} dalam dimensi ${dimensi.label},`),teks);
    assert.ok(teks.includes(`Penilaian dimensi ${dimensi.label} berfokus pada kemampuan ${dimensi.fokus}.`),
      `${dimensi.label}: kalimat fokus milik dimensinya sendiri`);
    for(const lain of DIMENSI_PROFIL_LULUSAN.filter(item=>item.id!==dimensi.id))
      assert.equal(teks.includes(lain.fokus),false,`tidak membawa fokus dimensi ${lain.label}`);
  }
});

/* ----------------------------------------------------- 2. KEGIATAN DIKETIK SENDIRI */

test('5. Keempat belas kegiatan bawaan tetap ada',()=>{
  const daftar=listCocurricularActivities();
  assert.equal(daftar.length,14);
  assert.ok(daftar.includes('Projek Penguatan Profil Pelajar Pancasila (P5)'));
  assert.ok(daftar.includes('Kunjungan Edukasi (Field Trip)'));
});

test('6. Kegiatan ketikan: deskripsi memakai nama, dimensi, dan predikatnya tanpa kalimat preset karangan',()=>{
  const teks=generateCocurricularDescription({studentName:'Adwa',activity:MANUAL,
    predicate:'Mulai Berkembang',classId:'4A',dimension:'kesehatan'});
  assert.match(teks,/^Ananda Adwa Mulai Berkembang dalam dimensi Kesehatan, /);
  assert.ok(teks.includes(`pada kegiatan kokurikuler ${MANUAL}.`));
  assert.ok(teks.includes('Penilaian dimensi Kesehatan berfokus pada kemampuan menjaga kebersihan diri'));
  assert.ok(teks.endsWith('Capaian dimensi Kesehatan Ananda Adwa dapat ditingkatkan melalui pendampingan/stimulus yang lebih terarah.'));
  assert.equal(/Kegiatan ini mencakup/.test(teks),false,'tidak mengarang isi kegiatan yang tidak dikenal');
  assert.equal(/Projek P5/.test(teks),false,'kegiatan ketikan tidak disebut Projek P5');
});

test('7. Kegiatan ketikan berjalan di alur Isi Otomatis, Simpan Semua, rapor, dan Hapus Semua',()=>{
  useMemoryStorage();
  const {sesi,siswa}=panggung();
  const pratinjau=previewAllCocurricular(sesi,{activity:MANUAL,predicate:'Berkembang Sesuai Harapan',
    dimension:'komunikasi',describe:({student,activity,predicate,dimension})=>generateCocurricularDescription(
      {studentName:student.name,activity,predicate,classId:'5B',dimension})});
  assert.equal(pratinjau.rows.length,2);
  const hasil=saveAllCocurricular(sesi,{activity:MANUAL,rows:pratinjau.rows});
  assert.equal(hasil.tersimpan,2);
  const doc=getReportDocument(sesi,siswa[1].id);
  const koku=Array.isArray(doc.cocurricular)?doc.cocurricular[0]:doc.cocurricular;
  assert.equal(koku.activity,MANUAL);
  assert.equal(koku.dimension,'komunikasi');
  assert.match(koku.description,/Berkembang Sesuai Harapan dalam dimensi Komunikasi/);
  assert.equal(hapusSemuaCocurricular(sesi,MANUAL).terhapus,2);
  assert.equal(getStudentCocurricular(sesi,siswa[0].id),null);
});

test('8. Kegiatan ketikan muncul lagi sebagai pilihan, hanya di kelas dan semester yang sama',()=>{
  useMemoryStorage();
  const {sesi,siswa}=panggung('5B');
  const lain=panggung('5C');
  saveAllCocurricular(sesi,{activity:MANUAL,rows:[{studentId:siswa[0].id,name:siswa[0].name,
    predicate:'Sangat Berkembang',dimension:'kesehatan',description:'Catatan.'}]});
  saveAllCocurricular(sesi,{activity:'Bakti Sosial',rows:[{studentId:siswa[1].id,name:siswa[1].name,
    predicate:'Sangat Berkembang',description:'Catatan.'}]});
  assert.deepEqual(listKegiatanKokurikulerManual(sesi),[MANUAL],'kegiatan bawaan tidak dihitung dua kali');
  assert.deepEqual(listKegiatanKokurikulerManual(lain.sesi),[],'rombel lain tidak ikut');
  assert.deepEqual(listKegiatanKokurikulerManual(guru('5B',`Genap ${ACADEMIC_YEAR}`)),[],'semester lain tidak ikut');
});

test('9. Halaman Kokurikuler menawarkan pilihan ketik sendiri tanpa menghapus dropdown kegiatan',()=>{
  const halaman=read('src/pages/cocurricular-input.js');
  assert.match(halaman,/<select class="input" data-activity>/,'dropdown kegiatan bawaan tetap ada');
  assert.match(halaman,/✍️ Ketik kegiatan sendiri…/);
  assert.match(halaman,/data-activity-manual/);
  assert.match(halaman,/listKegiatanKokurikulerManual\(session\)/);
  assert.match(halaman,/Dimensi Profil Lulusan \*/);
  assert.match(halaman,/Ketik nama kegiatan kokurikuler terlebih dahulu/,'nama kosong tidak bisa disimpan');
});

/* ------------------------------------------------------------- 3. DATA LAMA TETAP AMAN */

test('10. Catatan kokurikuler lama (dimensi Gotong Royong) tetap tercetak apa adanya',()=>{
  useMemoryStorage();
  const {sesi,siswa}=panggung();
  const lama='Ananda Siswa 5B 1 Berkembang Sesuai Harapan dalam dimensi Gotong Royong pada kegiatan kokurikuler Bakti Sosial.';
  updateDb(db=>{db.cocurricularScores[`${scopeKey(sesi)}|${siswa[0].id}`]={classId:'5B',studentId:siswa[0].id,
    semester:SEMESTER,academicYear:ACADEMIC_YEAR,activity:'Bakti Sosial',predicate:'Baik',
    dimension:'gotong-royong',description:lama};return db;});
  const doc=getReportDocument(sesi,siswa[0].id);
  const koku=Array.isArray(doc.cocurricular)?doc.cocurricular[0]:doc.cocurricular;
  assert.equal(koku.description,lama,'deskripsi lama tidak ditulis ulang');
  assert.equal(findDimensiProfil(koku.dimension).label,'Kolaborasi','id lama terbaca sebagai dimensi baru');
  assert.equal(findDimensiProfil('Gotong Royong').id,'gotong-royong','label lama tetap dikenali');
});

test('11. Catatan Profil Lulusan lama tetap ditemukan, labelnya terkini, deskripsinya utuh',()=>{
  useMemoryStorage();
  const {sesi,siswa}=panggung();
  const lama='Ananda Siswa 5B 1 berkembang sesuai harapan dalam dimensi Gotong Royong.';
  updateDb(db=>{db.attitudeProfiles[`${scopeKey(sesi)}|${siswa[0].id}|mutual-cooperation`]={
    studentId:siswa[0].id,dimensionId:'mutual-cooperation',dimensionLabel:'Gotong Royong',
    level:'Berkembang Sesuai Harapan',description:lama,status:'AUTO',classId:'5B',semester:SEMESTER,
    academicYear:ACADEMIC_YEAR};return db;});
  const rekaman=listStudentAttitudes(sesi,siswa[0].id).find(item=>item.dimensionId==='mutual-cooperation');
  assert.equal(rekaman.dimensionLabel,'Kolaborasi');
  assert.equal(rekaman.description,lama);
  const doc=getReportDocument(sesi,siswa[0].id);
  assert.deepEqual(doc.attitudes.map(item=>item.description),[lama],'rapor mencetak catatan lama apa adanya');
});

test('12. Profil Lulusan: Kesehatan dan Komunikasi punya bukti perilakunya sendiri dan tersimpan',()=>{
  useMemoryStorage();
  const {sesi,siswa}=panggung();
  for(const [id,label] of [['health','Kesehatan'],['communication','Komunikasi']]){
    const bukti=attitudeEvidenceOptions(id);
    assert.ok(bukti.length>=3,`${label} punya pilihan bukti`);
    const hasil=saveStudentAttitude(sesi,siswa[0].id,id,{level:'Berkembang Sangat Baik',behaviorEvidence:bukti[0]});
    assert.equal(hasil.description,`Ananda ${siswa[0].name} berkembang sangat baik dalam dimensi ${label}, yang ditunjukkan melalui ${bukti[0]}.`);
  }
});

test('13. Menu Penilaian Sikap kini bernama Profil Lulusan',()=>{
  const item=flattenNavigation('teacher').find(entry=>entry.route==='attitudes');
  assert.equal(item.label,'Profil Lulusan');
  assert.match(read('src/pages/attitudes.js'),/<h1>Profil Lulusan<\/h1>/);
});
