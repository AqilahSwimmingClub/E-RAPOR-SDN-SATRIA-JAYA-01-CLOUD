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
  getAssessmentSettings, getAssessmentSheet, saveAssessmentScores, saveAssessmentSettings,
  saveFormativeHarian, saveKatrolAllSubjects, saveKatrolSettings,
} from '../src/services/assessment.js';
import { KATROL_METHODS, terapkanKatrol } from '../src/services/katrol.js';
import { calculateReportScore, calculateReportSheet, saveAutomaticReportScores,
  saveManualReportScore } from '../src/services/report.js';
import { generateCocurricularDescription, MAKS_DIMENSI_KOKURIKULER } from '../src/data/cocurricular.js';
import { getStudentCocurricular, saveAllCocurricular, saveStudentCocurricular } from '../src/services/completeness.js';

/* v1.4.94 - tiga permintaan pemilik:
     1. Kokurikuler boleh beberapa dimensi (maks 3), deskripsinya SATU paragraf utuh.
     2. Formatif = penilaian harian bertanggal per TP, jumlahnya bebas; nilai Formatif =
        rata-rata semua TP.
     3. Katrol nilai rapor 4 cara: Atur terendah & tertinggi, Tambah poin, Naikkan ke KKTP,
        Rumus akar. Bawaannya tidak dikatrol; nilai murni tidak pernah diubah. */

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

/* ------------------------------------------------------------------ FORMATIF */

test('Formatif: 5 penilaian harian satu TP -> rata-ratanya menjadi nilai TP dan nilai Formatif',()=>{
  const {sesi,siswa,mapel,A}=panggung();
  const kolom=[1,2,3,4,5].map(n=>({id:`h${n}`,date:`2026-08-0${n}`}));
  const nilai={[siswa[0].id]:{h1:75,h2:80,h3:78,h4:82,h5:85}};
  const lembar=saveFormativeHarian(sesi,mapel,A.id,{kolom,nilai});
  const baris=lembar.rows[0];
  assert.equal(baris.score,80,'(75+80+78+82+85)/5 = 80');
  assert.equal(baris.harian.length,5);
  assert.equal(baris.harian[0].date,'2026-08-01');
  assert.equal(formatif(sesi,mapel,siswa[0].id),80);
});

test('Formatif: jumlah penilaian TIDAK dikunci 5 - 2 kali, 7 kali, 12 kali semua diterima',()=>{
  const {sesi,siswa,mapel,A,B,C}=panggung();
  for(const [butir,n] of [[A,2],[B,7],[C,12]]){
    const kolom=Array.from({length:n},(_,i)=>({id:`k${i}`,date:''}));
    const nilai={[siswa[0].id]:Object.fromEntries(kolom.map(k=>[k.id,80]))};
    const baris=saveFormativeHarian(sesi,mapel,butir.id,{kolom,nilai}).rows[0];
    assert.equal(baris.harian.length,n);
  }
});

test('Formatif: nilai Formatif = rata-rata SEMUA TP (TP1 80, TP2 72 -> 76) dan dipakai rapor',()=>{
  const {sesi,siswa,mapel,A,B}=panggung();
  const id=siswa[0].id;
  saveFormativeHarian(sesi,mapel,A.id,{kolom:[1,2,3,4,5].map(n=>({id:`h${n}`})),nilai:{[id]:{h1:75,h2:80,h3:78,h4:82,h5:85}}});
  saveFormativeHarian(sesi,mapel,B.id,{kolom:[{id:'x1'},{id:'x2'}],nilai:{[id]:{x1:70,x2:74}}});
  assert.equal(formatif(sesi,mapel,id),76);
  const rapor=calculateReportScore(sesi,mapel,id);
  assert.equal(rapor.components.find(item=>item.id==='formative').score,76);
  /* Bukti tiap TP tetap milik TP-nya sendiri. */
  assert.equal(getAssessmentSheet(sesi,mapel,'formative',{cpButirId:A.id}).rows[0].score,80);
  assert.equal(getAssessmentSheet(sesi,mapel,'formative',{cpButirId:B.id}).rows[0].score,72);
});

test('Formatif: kotak kosong tidak dihitung; mengosongkan semua menghapus bukti TP itu saja',()=>{
  const {sesi,siswa,mapel,A,B}=panggung();
  const id=siswa[0].id;
  saveFormativeHarian(sesi,mapel,A.id,{kolom:[{id:'a'},{id:'b'},{id:'c'}],nilai:{[id]:{a:90,b:'',c:70}}});
  assert.equal(getAssessmentSheet(sesi,mapel,'formative',{cpButirId:A.id}).rows[0].score,80,'(90+70)/2');
  saveFormativeHarian(sesi,mapel,B.id,{kolom:[{id:'z'}],nilai:{[id]:{z:60}}});
  assert.equal(formatif(sesi,mapel,id),70);
  saveFormativeHarian(sesi,mapel,B.id,{kolom:[{id:'z'}],nilai:{[id]:{z:''}}});
  assert.equal(formatif(sesi,mapel,id),80,'TP B dikosongkan -> tinggal TP A');
  assert.equal(getAssessmentSheet(sesi,mapel,'formative',{cpButirId:B.id}).rows[0].score,null,
    'TP B tidak menampilkan rata-rata TP lain');
  saveFormativeHarian(sesi,mapel,A.id,{kolom:[{id:'a'}],nilai:{[id]:{a:''}}});
  assert.equal(formatif(sesi,mapel,id),null);
});

test('Formatif: nilai lama (satu angka per TP) dibaca sebagai penilaian ke-1 dan tidak hilang',()=>{
  const {sesi,siswa,mapel,A}=panggung();
  const id=siswa[0].id;
  saveAssessmentScores(sesi,mapel,'formative',{[id]:88},{cpButirId:A.id});
  const baris=getAssessmentSheet(sesi,mapel,'formative',{cpButirId:A.id}).rows[0];
  assert.deepEqual(baris.harian,[{id:'awal',date:'',score:88}]);
  saveFormativeHarian(sesi,mapel,A.id,{kolom:[{id:'awal'},{id:'baru',date:'2026-09-01'}],nilai:{[id]:{awal:88,baru:92}}});
  assert.equal(formatif(sesi,mapel,id),90);
});

test('Formatif: tanggal salah dan siswa kelas lain ditolak; komponen lain tidak tersentuh',()=>{
  const {sesi,siswa,mapel,A}=panggung();
  const id=siswa[0].id;
  saveAssessmentScores(sesi,mapel,'daily',{[id]:66});
  assert.throws(()=>saveFormativeHarian(sesi,mapel,A.id,{kolom:[{id:'a',date:'31-08-2026'}],nilai:{[id]:{a:80}}}),/Tanggal/);
  assert.throws(()=>saveFormativeHarian(sesi,mapel,A.id,{kolom:[{id:'a'}],nilai:{orang_lain:{a:80}}}),/scope/);
  saveFormativeHarian(sesi,mapel,A.id,{kolom:[{id:'a'}],nilai:{[id]:{a:80}}});
  assert.equal(getAssessmentSheet(sesi,mapel,'daily').rows[0].score,66);
});

/* -------------------------------------------------------------------- KATROL */

test('Katrol: 4 cara sesuai contoh pemilik (50/62/73/81/90)',()=>{
  const kelas={terendah:50,tertinggi:90};
  const hasil=cara=>[50,62,73,81,90].map(n=>terapkanKatrol(n,cara,{kktp:75,kelas}));
  assert.deepEqual(hasil({method:'minmax',min:75,max:95}),[75,81,87,91,95]);
  assert.deepEqual(hasil({method:'points',points:5}),[55,67,78,86,95]);
  assert.deepEqual(hasil({method:'kktp'}),[75,75,75,81,90]);
  assert.deepEqual(hasil({method:'sqrt'}),[71,79,85,90,95]);
  assert.equal(terapkanKatrol(49,{method:'sqrt'}),70);
  assert.equal(terapkanKatrol(81,{method:'sqrt'}),90);
  assert.equal(terapkanKatrol(98,{method:'points',points:5}),100,'paling tinggi 100');
  assert.equal(terapkanKatrol(98,{method:'minmax',min:75,max:95},{kelas:{terendah:50,tertinggi:98}}),98,'tidak pernah turun');
  assert.equal(KATROL_METHODS.length,5);
});

test('Katrol: bawaan tidak dikatrol - nilai rapor sama persis seperti sebelumnya',()=>{
  const {sesi,siswa,mapel}=panggung();
  const id=siswa[0].id;
  for(const [jenis,n] of Object.entries({formative:72,daily:74,practice:75,scopeSummative:73,semesterSummative:72}))
    saveAssessmentScores(sesi,mapel,jenis,{[id]:n});
  assert.equal(getAssessmentSettings(sesi,mapel).katrol.method,'none');
  const rapor=calculateReportScore(sesi,mapel,id);
  assert.equal(rapor.roundedScore,73);assert.equal(rapor.finalScore,73);
  assert.equal(rapor.masteryStatus,'BELUM TUNTAS');
  assert.equal(Object.hasOwn(rapor,'katrolApplied'),false,'bentuk hasil lama tidak berubah');
});

test('Katrol Naikkan ke KKTP: IPAS murni 73, KKTP 75 -> rapor 75 TUNTAS, nilai murni tetap 73',()=>{
  const {sesi,siswa,mapel}=panggung();
  const id=siswa[0].id;
  for(const [jenis,n] of Object.entries({formative:72,daily:74,practice:75,scopeSummative:73,semesterSummative:72}))
    saveAssessmentScores(sesi,mapel,jenis,{[id]:n});
  saveKatrolSettings(sesi,mapel,{method:'kktp'});
  const rapor=calculateReportScore(sesi,mapel,id);
  assert.equal(rapor.roundedScore,73,'nilai murni');
  assert.equal(rapor.finalScore,75,'nilai rapor');
  assert.equal(rapor.scoreBeforeKatrol,73);
  assert.equal(rapor.katrolApplied,true);
  assert.equal(rapor.masteryStatus,'TUNTAS');
  const tersimpan=saveAutomaticReportScores(sesi,mapel).find(row=>row.studentId===id);
  assert.equal(tersimpan.finalScore,75);
  /* Nilai komponen tidak disentuh. */
  assert.equal(getAssessmentSheet(sesi,mapel,'daily').rows[0].score,74);
  /* Kembali ke tidak dikatrol -> nilai murni lagi. */
  saveKatrolSettings(sesi,mapel,{method:'none'});
  assert.equal(calculateReportScore(sesi,mapel,id).finalScore,73);
});

test('Katrol Atur terendah & tertinggi memakai nilai terendah/tertinggi KELAS',()=>{
  const {sesi,siswa,mapel}=panggung(3);
  const murni=[50,70,90];
  siswa.forEach((s,i)=>saveAssessmentScores(sesi,mapel,'daily',{[s.id]:murni[i]}));
  saveKatrolSettings(sesi,mapel,{method:'minmax',min:75,max:95});
  const hasil=calculateReportSheet(sesi,mapel).map(row=>row.finalScore);
  assert.deepEqual(hasil,[75,85,95]);
});

test('Katrol: nilai rapor manual tidak dikatrol; pengaturan bobot lama tetap terjaga',()=>{
  const {sesi,siswa,mapel}=panggung();
  const id=siswa[0].id;
  saveAssessmentScores(sesi,mapel,'daily',{[id]:60});
  saveKatrolSettings(sesi,mapel,{method:'kktp'});
  const manual=saveManualReportScore(sesi,mapel,id,65);
  assert.equal(manual.finalScore,65);assert.equal(manual.katrolApplied,false);
  /* Menyimpan Bobot tidak membuang pilihan katrol, dan sebaliknya. */
  saveAssessmentSettings(sesi,mapel,{...BOBOT,kktp:70});
  assert.equal(getAssessmentSettings(sesi,mapel).katrol.method,'kktp');
  assert.equal(getAssessmentSettings(sesi,mapel).kktp,70);
  assert.equal(getAssessmentSettings(sesi,mapel).formative,30);
});

test('Katrol: validasi dan Terapkan ke semua mapel',()=>{
  const {sesi,mapel}=panggung();
  assert.throws(()=>saveKatrolSettings(sesi,mapel,{method:'curang'}),/tidak valid/);
  assert.throws(()=>saveKatrolSettings(sesi,mapel,{method:'minmax',min:95,max:75}),/terendah/);
  assert.throws(()=>saveKatrolSettings(sesi,mapel,{method:'points',points:0}),/poin/);
  const ids=SUBJECTS_DEFAULT.slice(0,3).map(item=>item.id);
  const hasil=saveKatrolAllSubjects(sesi,ids,{method:'sqrt'});
  assert.equal(hasil.jumlah,3);
  for(const id of ids)assert.equal(getAssessmentSettings(sesi,id).katrol.method,'sqrt');
});

/* ---------------------------------------------------------------- KOKURIKULER */

test('Kokurikuler: satu dimensi menghasilkan kalimat yang sama persis seperti sebelumnya',()=>{
  const satu=generateCocurricularDescription({studentName:'Aisyah',activity:'Bakti Sosial',predicate:'BSH',dimension:'gotong-royong',classId:'5B'});
  const daftar=generateCocurricularDescription({studentName:'Aisyah',activity:'Bakti Sosial',predicate:'BSH',dimension:['gotong-royong'],classId:'5B'});
  assert.equal(daftar,satu);
  assert.match(satu,/dalam dimensi Kolaborasi,/);
});

test('Kokurikuler: dua/tiga dimensi -> SATU paragraf utuh tanpa penomoran, semua fokus masuk',()=>{
  const dua=generateCocurricularDescription({studentName:'Aisyah',activity:'Proyek Peduli Lingkungan',
    predicate:'BSH',dimension:['gotong-royong','berkebinekaan-global'],classId:'5B'});
  assert.match(dua,/dalam dimensi Kewargaan dan Kolaborasi,/);
  assert.match(dua,/menaati aturan bersama/);assert.match(dua,/bekerja sama, berbagi peran/);
  assert.match(dua,/Proyek Peduli Lingkungan/);
  assert.doesNotMatch(dua,/\n|1\)|2\)|Dimensi Kewargaan:/,'tidak ada penomoran per dimensi');
  const tiga=generateCocurricularDescription({studentName:'Aisyah',activity:'Kegiatan Ketikan Guru',
    predicate:'SB',dimension:['kreatif','gotong-royong','komunikasi'],classId:'5B'});
  assert.match(tiga,/dimensi Kreativitas, Kolaborasi, dan Komunikasi/);
  assert.match(tiga,/Kegiatan Ketikan Guru/);
  assert.ok(tiga.length<=1200);
  assert.equal(MAKS_DIMENSI_KOKURIKULER,3);
});

test('Kokurikuler: beberapa dimensi tersimpan; lebih dari 3 dan dimensi asing ditolak',()=>{
  const {sesi,siswa}=panggung();
  const id=siswa[0].id;
  const r=saveStudentCocurricular(sesi,id,{activity:'Bakti Sosial',predicate:'BSH',description:'Deskripsi.',
    dimension:['komunikasi','gotong-royong']});
  assert.equal(r.dimension,'gotong-royong','dimensi pertama menurut urutan resmi');
  assert.deepEqual(r.dimensions,['gotong-royong','komunikasi']);
  assert.throws(()=>saveStudentCocurricular(sesi,id,{activity:'Bakti Sosial',predicate:'BSH',description:'D.',
    dimension:['kreatif','gotong-royong','komunikasi','mandiri']}),/paling banyak 3/);
  assert.throws(()=>saveStudentCocurricular(sesi,id,{activity:'Bakti Sosial',predicate:'BSH',description:'D.',
    dimension:['kreatif','sihir']}),/tidak valid/);
  /* Satu dimensi tetap berbentuk lama (tanpa kolom dimensions). */
  const lama=saveStudentCocurricular(sesi,id,{activity:'Bakti Sosial',predicate:'BSH',description:'D.',dimension:'kreatif'});
  assert.equal(lama.dimension,'kreatif');assert.equal(Object.hasOwn(lama,'dimensions'),false);
  const hasil=saveAllCocurricular(sesi,{activity:'Bakti Sosial',rows:[{studentId:id,name:'x',predicate:'SB',
    description:'Deskripsi.',dimension:['mandiri','kreatif']}]});
  assert.equal(hasil.tersimpan,1);
  assert.deepEqual(getStudentCocurricular(sesi,id).dimensions,['kreatif','mandiri']);
});

test('Halaman: centang dimensi, tambah penilaian harian, dan panel katrol tersedia',()=>{
  const koku=readFileSync(new URL('../src/pages/cocurricular-input.js',import.meta.url),'utf8');
  assert.match(koku,/type="checkbox" data-dimension-item/);
  const nilai=readFileSync(new URL('../src/pages/assessment.js',import.meta.url),'utf8');
  assert.match(nilai,/data-tambah-kolom/);assert.match(nilai,/saveFormativeHarian/);
  const bobot=readFileSync(new URL('../src/pages/weights.js',import.meta.url),'utf8');
  assert.match(bobot,/Katrol Nilai Rapor/);assert.match(bobot,/Terapkan ke semua mapel/);
  assert.ok(loadDb());
});
