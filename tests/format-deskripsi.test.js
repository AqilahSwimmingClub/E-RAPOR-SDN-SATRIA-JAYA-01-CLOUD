/* FORMAT DESKRIPSI RAPOR: SATU KALIMAT ATAU DUA BAGIAN (v1.4.54).

   Permintaan pemilik: sekolah dapat memilih bentuk Deskripsi Capaian Kompetensi. Bawaannya
   tetap satu kalimat (sama persis dengan sebelum v1.4.54); Dua Bagian menyebut kompetensi yang
   dikuasai lalu yang perlu bimbingan, dibaca dari nilai per Butir CP. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ACADEMIC_YEAR, SUBJECTS_DEFAULT } from '../src/data/constants.js';
import { setTeacherAssignment } from '../src/services/teacher-assignments.js';
import { loadDb, saveSubjectMapping } from '../src/services/storage.js';
import { createStudent } from '../src/services/students.js';
import { listCpButir } from '../src/services/cp-butir.js';
import { listSubjectsForStudent } from '../src/services/subjects.js';
import { saveAssessmentScores, saveAssessmentSettings } from '../src/services/assessment.js';
import { saveManualReportScore } from '../src/services/report.js';
import { generateReportDescription, generateAllReportDescriptions, getReportDescription, saveReportDescription } from '../src/services/descriptions.js';
import { selaraskanRaporTersimpan } from '../src/services/report-bulk.js';
import { substansiButir } from '../src/services/cp-descriptions.js';
import { FORMAT_DUA_BAGIAN, FORMAT_SATU_KALIMAT, getFormatDeskripsiRapor, setFormatDeskripsiRapor } from '../src/services/format-deskripsi.js';

function useMemoryStorage(){
  const values=new Map();
  const buat=()=>({getItem:key=>values.has(key)?values.get(key):null,
    setItem:(key,value)=>values.set(key,String(value)),
    removeItem:key=>values.delete(key),clear:()=>values.clear()});
  globalThis.localStorage=buat();globalThis.sessionStorage=buat();
}
const SEMESTER=`Ganjil ${ACADEMIC_YEAR}`;
const admin={role:'admin',academicYear:ACADEMIC_YEAR,semester:SEMESTER,userName:'Admin'};
const BOBOT={formative:30,daily:20,practice:20,scopeSummative:15,semesterSummative:15};

function panggung(){
  useMemoryStorage();
  const sesi={role:'teacher',classId:'5B',academicYear:ACADEMIC_YEAR,semester:SEMESTER};
  saveSubjectMapping(sesi,SUBJECTS_DEFAULT.map(item=>({...item,active:true})));
  setTeacherAssignment(admin,'5B',{subjectIds:SUBJECTS_DEFAULT.map(item=>item.id),active:true});
  const siswa=createStudent(sesi,{classId:'5B',nis:'5B-1',nisn:'7700000001',religion:'Islam',name:'RINA AULIA',gender:'P',photo:''});
  const mapel=listSubjectsForStudent(sesi,siswa).map(item=>item.id)
    .find(id=>{try{return listCpButir(sesi,id,{activeOnly:true}).length>=3;}catch{return false;}});
  saveAssessmentSettings(sesi,mapel,{...BOBOT,kktp:75});
  const butir=listCpButir(sesi,mapel,{activeOnly:true});
  return {sesi,siswa,mapel,A:butir[0],B:butir[1],C:butir[2]};
}
const nilai=(p,butir,skor)=>saveAssessmentScores(p.sesi,p.mapel,'daily',{[p.siswa.id]:skor},{cpButirId:butir.id});
const isi=butir=>substansiButir(butir,'teori');

test('A. Bawaan tetap Satu Kalimat; pilihan tidak dikenal ditolak',()=>{
  useMemoryStorage();
  assert.equal(getFormatDeskripsiRapor(),FORMAT_SATU_KALIMAT);
  setFormatDeskripsiRapor(FORMAT_DUA_BAGIAN);
  assert.equal(getFormatDeskripsiRapor(),FORMAT_DUA_BAGIAN);
  assert.equal(loadDb().settings.formatDeskripsiRapor,FORMAT_DUA_BAGIAN);
  assert.throws(()=>setFormatDeskripsiRapor('TIGA'),/tidak dikenal/);
  setFormatDeskripsiRapor(FORMAT_SATU_KALIMAT);
  assert.equal(getFormatDeskripsiRapor(),FORMAT_SATU_KALIMAT);
});

test('B. Dua Bagian: butir terkuat lalu butir di bawah KKTP',()=>{
  const p=panggung();
  nilai(p,p.A,92);nilai(p,p.B,60);nilai(p,p.C,80);
  const satu=generateReportDescription(p.sesi,p.mapel,p.siswa.id).text;
  assert.equal(satu.split('Ananda').length-1,1,'bawaan: satu kalimat');
  setFormatDeskripsiRapor(FORMAT_DUA_BAGIAN);
  const dua=generateReportDescription(p.sesi,p.mapel,p.siswa.id).text;
  const [kuat,perlu]=dua.split(' Ananda perlu bimbingan dalam ');
  assert.ok(perlu,`dua bagian: ${dua}`);
  assert.match(kuat,/^Ananda RINA AULIA menunjukkan penguasaan yang sangat baik dalam /);
  assert.ok(kuat.includes(isi(p.A)),'bagian pertama menyebut butir terkuat');
  assert.ok(!kuat.includes(isi(p.B)));
  assert.ok(perlu.includes(isi(p.B)),'bagian kedua menyebut butir di bawah KKTP');
  assert.ok(!perlu.includes(isi(p.C)),'butir yang tuntas tidak disebut perlu bimbingan');
});

test('C. Semua butir tuntas: hanya bagian yang dikuasai, kekurangan tidak dikarang',()=>{
  const p=panggung();setFormatDeskripsiRapor(FORMAT_DUA_BAGIAN);
  nilai(p,p.A,84);nilai(p,p.B,80);
  const teks=generateReportDescription(p.sesi,p.mapel,p.siswa.id).text;
  assert.match(teks,/^Ananda RINA AULIA menunjukkan penguasaan yang baik dalam /);
  assert.doesNotMatch(teks,/perlu bimbingan/);
});

test('D. Tanpa nilai per butir (Import Nilai Rapor) atau semua di bawah KKTP: tetap satu kalimat',()=>{
  let p=panggung();setFormatDeskripsiRapor(FORMAT_DUA_BAGIAN);
  saveManualReportScore(p.sesi,p.mapel,p.siswa.id,88);
  const tanpaBukti=generateReportDescription(p.sesi,p.mapel,p.siswa.id).text;
  setFormatDeskripsiRapor(FORMAT_SATU_KALIMAT);
  assert.equal(tanpaBukti,generateReportDescription(p.sesi,p.mapel,p.siswa.id).text);
  p=panggung();setFormatDeskripsiRapor(FORMAT_DUA_BAGIAN);
  nilai(p,p.A,50);nilai(p,p.B,55);
  const lemah=generateReportDescription(p.sesi,p.mapel,p.siswa.id).text;
  assert.doesNotMatch(lemah,/menunjukkan penguasaan/);
  setFormatDeskripsiRapor(FORMAT_SATU_KALIMAT);
  assert.equal(lemah,generateReportDescription(p.sesi,p.mapel,p.siswa.id).text);
});

test('E. Ganti format: deskripsi otomatis disusun ulang, yang diedit guru tidak disentuh',()=>{
  const p=panggung();
  nilai(p,p.A,92);nilai(p,p.B,60);
  saveManualReportScore(p.sesi,p.mapel,p.siswa.id,80);
  generateAllReportDescriptions(p.sesi,p.mapel);
  const lama=getReportDescription(p.sesi,p.mapel,p.siswa.id).text;
  setFormatDeskripsiRapor(FORMAT_DUA_BAGIAN);
  const hasil=selaraskanRaporTersimpan(p.sesi);
  assert.equal(hasil.deskripsi.diperbarui,1);
  const baru=getReportDescription(p.sesi,p.mapel,p.siswa.id);
  assert.notEqual(baru.text,lama);assert.match(baru.text,/perlu bimbingan dalam/);assert.equal(baru.status,'AUTO');
  /* Kembali ke Satu Kalimat: persis seperti semula. */
  setFormatDeskripsiRapor(FORMAT_SATU_KALIMAT);selaraskanRaporTersimpan(p.sesi);
  assert.equal(getReportDescription(p.sesi,p.mapel,p.siswa.id).text,lama);
  /* Deskripsi tulisan guru tetap. */
  saveReportDescription(p.sesi,p.mapel,p.siswa.id,{text:'Tulisan guru sendiri.'});
  setFormatDeskripsiRapor(FORMAT_DUA_BAGIAN);selaraskanRaporTersimpan(p.sesi);
  assert.equal(getReportDescription(p.sesi,p.mapel,p.siswa.id).text,'Tulisan guru sendiri.');
});

test('F. Pilihan tampil di halaman Nilai Rapor dan berkasnya ikut tersimpan offline',()=>{
  const halaman=readFileSync(new URL('../src/pages/reports.js',import.meta.url),'utf8');
  assert.match(halaman,/data-format-deskripsi/);
  assert.match(halaman,/setFormatDeskripsiRapor\(baru\);\s*const hasil=selaraskanRaporTersimpan\(session\);/);
  assert.match(readFileSync(new URL('../sw.js',import.meta.url),'utf8'),/'\.\/src\/services\/format-deskripsi\.js'/);
});
