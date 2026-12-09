import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ACADEMIC_YEAR, SUBJECTS_DEFAULT } from '../src/data/constants.js';
import { setTeacherAssignment } from '../src/services/teacher-assignments.js';
import { loadDb, saveSubjectMapping } from '../src/services/storage.js';
import { createStudent } from '../src/services/students.js';
import { listCpButir } from '../src/services/cp-butir.js';
import { listSubjectsForStudent } from '../src/services/subjects.js';
import {
  ASSESSMENT_TYPES, getAssessmentSettings, getAssessmentSheet, saveAssessmentScores, saveAssessmentSettings,
  saveKatrolSettings, sumatifTengahDipakai,
} from '../src/services/assessment.js';
import { assessmentTemplateWorkbook, commitAssessmentImport, previewAssessmentImport } from '../src/services/assessment-import.js';
import { fillAllAssessmentScores } from '../src/services/assessment-bulk.js';
import { createWorkbookBytes, readWorkbookRows } from '../src/services/excel.js';
import { selaraskanRaporTersimpan } from '../src/services/report-bulk.js';
import { getReportScore } from '../src/services/report.js';
import { calculateReportScore, calculateReportSheet, saveAutomaticReportScores,
  saveManualReportScore } from '../src/services/report.js';

/* v1.4.95 - permintaan pemilik:
     1. Penilaian Sumatif Tengah Semester (STS) untuk sekolah yang mengadakannya, sinkron
        dengan komponen penilaian lain (bobot, isi nilai, impor Excel, nilai rapor).
     2. Bila guru memilih salah satu cara katrol, NILAI KATROL-lah yang masuk rapor; bila tidak
        memilih katrol, nilai murni yang masuk rapor. */

function useMemoryStorage(){
  const values=new Map();
  const buat=()=>({getItem:key=>values.has(key)?values.get(key):null,
    setItem:(key,value)=>values.set(key,String(value)),
    removeItem:key=>values.delete(key),clear:()=>values.clear()});
  globalThis.localStorage=buat();globalThis.sessionStorage=buat();
}
const SEMESTER=`Ganjil ${ACADEMIC_YEAR}`;
const admin=()=>({role:'admin',academicYear:ACADEMIC_YEAR,semester:SEMESTER,userName:'Admin'});
const guru=()=>({role:'teacher',classId:'5B',academicYear:ACADEMIC_YEAR,semester:SEMESTER});
const BOBOT={formative:30,daily:20,practice:20,scopeSummative:15,semesterSummative:15};

function panggung(jumlahSiswa=1){
  useMemoryStorage();
  const sesi=guru();
  saveSubjectMapping(sesi,SUBJECTS_DEFAULT.map(item=>({...item,active:true})));
  setTeacherAssignment(admin(),'5B',{subjectIds:SUBJECTS_DEFAULT.map(item=>item.id),active:true});
  const siswa=Array.from({length:jumlahSiswa},(_,i)=>createStudent(sesi,{classId:'5B',nis:`5B-${i+1}`,
    nisn:`77${String(i+1).padStart(8,'0')}`,religion:'Islam',name:`Siswa ${i+1}`,gender:i%2?'L':'P',photo:''}));
  let mapel='';
  for(const item of listSubjectsForStudent(sesi,siswa[0])){
    try{if(listCpButir(sesi,item.id,{activeOnly:true}).length>=3){mapel=item.id;break;}}catch{}
  }
  const butir=listCpButir(sesi,mapel,{activeOnly:true});
  saveAssessmentSettings(sesi,mapel,{...BOBOT,kktp:75});
  return {sesi,siswa,mapel,A:butir[0],B:butir[1],C:butir[2]};
}
const formatif=(sesi,mapel,id)=>getAssessmentSheet(sesi,mapel,'formative').rows.find(row=>row.studentId===id).score;


const NILAI5={formative:70,daily:80,practice:90,scopeSummative:60,semesterSummative:100};
const isi=(sesi,mapel,id,nilai)=>{for(const [jenis,n] of Object.entries(nilai))saveAssessmentScores(sesi,mapel,jenis,{[id]:n});};

test('STS: komponen keenam berlabel "Sumatif Tengah Semester", opsional, bobot bawaan 0%',()=>{
  const sts=ASSESSMENT_TYPES.find(type=>type.id==='midSummative');
  assert.equal(sts.label,'Sumatif Tengah Semester');
  assert.equal(sts.opsional,true);
  assert.deepEqual(ASSESSMENT_TYPES.map(type=>type.id),['formative','daily','practice','scopeSummative','midSummative','semesterSummative']);
  const {sesi,mapel}=panggung();
  assert.equal(getAssessmentSettings(sesi,mapel).midSummative,0,'pengaturan lama tanpa kolom STS dibaca 0%');
});

test('STS tidak dipakai (0%): nilai rapor, status LENGKAP, dan komponen sama persis seperti sebelumnya',()=>{
  const {sesi,siswa,mapel}=panggung();const id=siswa[0].id;
  isi(sesi,mapel,id,NILAI5);
  const rapor=calculateReportScore(sesi,mapel,id);
  /* (70x30 + 80x20 + 90x20 + 60x15 + 100x15) / 100 = 79 */
  assert.equal(rapor.roundedScore,79);
  assert.equal(rapor.completionStatus,'COMPLETE');
  assert.equal(rapor.componentCount,5);
  assert.ok(!rapor.components.some(item=>item.id==='midSummative'));
  /* Mengisi nilai STS saat bobotnya 0% tidak mengubah nilai rapor berbobot. */
  saveAssessmentScores(sesi,mapel,'midSummative',{[id]:10});
  assert.equal(calculateReportScore(sesi,mapel,id).finalScore,79);
});

test('STS dipakai (bobot > 0%): ikut nilai rapor dan ikut syarat LENGKAP',()=>{
  const {sesi,siswa,mapel}=panggung();const id=siswa[0].id;
  saveAssessmentSettings(sesi,mapel,{formative:20,daily:10,practice:20,scopeSummative:15,midSummative:15,semesterSummative:20,kktp:75});
  assert.equal(sumatifTengahDipakai(getAssessmentSettings(sesi,mapel)),true);
  isi(sesi,mapel,id,NILAI5);
  let rapor=calculateReportScore(sesi,mapel,id);
  assert.equal(rapor.componentCount,6);
  assert.equal(rapor.completionStatus,'PARTIAL','STS belum diisi');
  saveAssessmentScores(sesi,mapel,'midSummative',{[id]:50});
  rapor=calculateReportScore(sesi,mapel,id);
  /* (70x20 + 80x10 + 90x20 + 60x15 + 50x15 + 100x20) / 100 = 76.5 -> 77 */
  assert.equal(rapor.rawScore,76.5);
  assert.equal(rapor.roundedScore,77);
  assert.equal(rapor.completionStatus,'COMPLETE');
  assert.equal(rapor.components.find(item=>item.id==='midSummative').label,'Sumatif Tengah Semester');
});

test('STS pada Bobot OFF: ikut rata-rata begitu nilainya diisi',()=>{
  const {sesi,siswa,mapel}=panggung();const id=siswa[0].id;
  saveAssessmentSettings(sesi,mapel,{...BOBOT,kktp:75,useWeights:false});
  isi(sesi,mapel,id,NILAI5);
  assert.equal(calculateReportScore(sesi,mapel,id).rawScore,80,'(70+80+90+60+100)/5');
  saveAssessmentScores(sesi,mapel,'midSummative',{[id]:50});
  assert.equal(calculateReportScore(sesi,mapel,id).rawScore,75,'(70+80+90+60+50+100)/6');
});

test('STS: Isi Semua Nilai hanya mengisi STS bila mapel memakainya',()=>{
  const {sesi,siswa,mapel}=panggung(2);
  let hasil=fillAllAssessmentScores(sesi,mapel,80);
  assert.deepEqual(hasil.skippedTypes,['midSummative']);
  assert.equal(getAssessmentSheet(sesi,mapel,'midSummative').filledCount,0);
  saveAssessmentSettings(sesi,mapel,{formative:20,daily:20,practice:20,scopeSummative:10,midSummative:10,semesterSummative:20,kktp:75});
  hasil=fillAllAssessmentScores(sesi,mapel,85);
  assert.deepEqual(hasil.skippedTypes,[]);
  assert.equal(getAssessmentSheet(sesi,mapel,'midSummative').filledCount,2);
  assert.equal(calculateReportScore(sesi,mapel,siswa[0].id).completionStatus,'COMPLETE');
});

test('STS: template Excel memuat kolom STS hanya bila dipakai, dan impornya tersimpan',()=>{
  const {sesi,siswa,mapel}=panggung(2);
  const tanpa=readWorkbookRows(assessmentTemplateWorkbook(sesi,mapel));
  assert.ok(!tanpa[1].includes('Sumatif Tengah Semester'),'template sekolah tanpa STS tidak berubah');
  saveAssessmentSettings(sesi,mapel,{formative:20,daily:20,practice:20,scopeSummative:10,midSummative:10,semesterSummative:20,kktp:75});
  const rows=readWorkbookRows(assessmentTemplateWorkbook(sesi,mapel));
  const kolom=rows[1].indexOf('Sumatif Tengah Semester');
  assert.ok(kolom>rows[1].indexOf('Sumatif LM5')&&kolom<rows[1].indexOf('Sumatif Akhir Semester'),'STS di antara LM5 dan Sumatif Akhir');
  rows.slice(2).forEach((row,i)=>{row[kolom]=70+i;});
  const preview=previewAssessmentImport(sesi,mapel,createWorkbookBytes('Nilai',rows));
  commitAssessmentImport(sesi,preview);
  const sheet=getAssessmentSheet(sesi,mapel,'midSummative');
  assert.equal(sheet.rows.find(row=>row.studentId===siswa[0].id).score,70);
  assert.equal(sheet.rows.find(row=>row.studentId===siswa[1].id).score,71);
});

test('STS: judul kolom pendek STS / PTS juga dikenali saat impor',()=>{
  const {sesi,siswa,mapel}=panggung();
  const rows=readWorkbookRows(assessmentTemplateWorkbook(sesi,mapel));
  rows[1].splice(rows[1].length-1,0,'PTS');rows.slice(2).forEach(row=>row.splice(row.length-1,0,88));
  commitAssessmentImport(sesi,previewAssessmentImport(sesi,mapel,createWorkbookBytes('Nilai',rows)));
  assert.equal(getAssessmentSheet(sesi,mapel,'midSummative').rows[0].score,88);
  assert.equal(siswa.length,1);
});

/* ------------------------------------------------------------------ KATROL -> RAPOR */

test('Katrol dipilih: NILAI KATROL yang masuk rapor (juga rapor yang sudah tersimpan); tanpa katrol: nilai murni',()=>{
  const {sesi,siswa,mapel}=panggung();const id=siswa[0].id;
  saveAssessmentSettings(sesi,mapel,{formative:20,daily:10,practice:20,scopeSummative:15,midSummative:15,semesterSummative:20,kktp:75});
  isi(sesi,mapel,id,{formative:70,daily:72,practice:70,scopeSummative:68,midSummative:66,semesterSummative:70});
  /* Rapor disimpan dulu TANPA katrol -> nilai murni. */
  assert.equal(saveAutomaticReportScores(sesi,mapel).find(row=>row.studentId===id).finalScore,69);
  /* Guru memilih katrol "Naikkan ke KKTP": rapor yang sudah tersimpan ikut berganti ke nilai
     katrol saat halaman rapor dibuka (penyelarasan otomatis), tanpa menekan simpan lagi. */
  saveKatrolSettings(sesi,mapel,{method:'kktp'});
  selaraskanRaporTersimpan(sesi);
  let tersimpan=getReportScore(sesi,mapel,id);
  assert.equal(tersimpan.finalScore,75,'nilai katrol masuk rapor');
  assert.equal(tersimpan.roundedScore,69,'nilai murni tetap tercatat');
  assert.equal(tersimpan.masteryStatus,'TUNTAS');
  /* Cara lain: Tambah poin 5 -> 74. */
  saveKatrolSettings(sesi,mapel,{method:'points',points:5});
  selaraskanRaporTersimpan(sesi);
  assert.equal(getReportScore(sesi,mapel,id).finalScore,74);
  /* Katrol dimatikan -> nilai murni kembali masuk rapor. */
  saveKatrolSettings(sesi,mapel,{method:'none'});
  selaraskanRaporTersimpan(sesi);
  tersimpan=getReportScore(sesi,mapel,id);
  assert.equal(tersimpan.finalScore,69);
  assert.equal(tersimpan.masteryStatus,'BELUM TUNTAS');
});

test('Halaman: bobot STS bertanda opsional dan Penilaian memberi tahu bila STS belum dipakai',()=>{
  const bobot=readFileSync(new URL('../src/pages/weights.js',import.meta.url),'utf8');
  assert.match(bobot,/data-weight-opsional/);
  const nilai=readFileSync(new URL('../src/pages/assessment.js',import.meta.url),'utf8');
  assert.match(nilai,/data-sts-belum-dipakai/);
});

test('Keempat cara katrol masuk rapor tersimpan; nilai rapor MANUAL tidak pernah dikatrol',()=>{
  const {sesi,siswa,mapel}=panggung(3);
  saveAssessmentSettings(sesi,mapel,{formative:20,daily:10,practice:20,scopeSummative:15,midSummative:15,semesterSummative:20,kktp:75});
  const murni=[86,76,66];
  siswa.forEach((s,i)=>isi(sesi,mapel,s.id,Object.fromEntries(['formative','daily','practice','scopeSummative','midSummative','semesterSummative'].map(j=>[j,murni[i]]))));
  saveAutomaticReportScores(sesi,mapel);
  saveManualReportScore(sesi,mapel,siswa[2].id,60);
  const harapan={
    none:[86,76,60],
    minmax:[95,85,60],   /* kelas 66-86 dipetakan ke 75-95; siswa ke-3 manual */
    points:[91,81,60],
    kktp:[86,76,60],
    sqrt:[93,87,60],
  };
  for(const [method,nilai] of Object.entries(harapan)){
    saveKatrolSettings(sesi,mapel,{method,min:75,max:95,points:5});
    selaraskanRaporTersimpan(sesi);
    assert.deepEqual(siswa.map(s=>getReportScore(sesi,mapel,s.id).finalScore),nilai,`katrol ${method}`);
  }
  assert.equal(getReportScore(sesi,mapel,siswa[2].id).isManualOverride,true,'nilai manual tetap milik guru');
});
