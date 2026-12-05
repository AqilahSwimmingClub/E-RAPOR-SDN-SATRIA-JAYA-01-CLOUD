import test from 'node:test';
import assert from 'node:assert/strict';
import { ACADEMIC_YEAR, SUBJECTS_DEFAULT } from '../src/data/constants.js';
import { createCpButir, listCpButir, setCpButirActive } from '../src/services/cp-butir.js';
import { getReportDescription } from '../src/services/descriptions.js';
import { getAssessmentSettings, saveAssessmentScores, saveAssessmentSettings } from '../src/services/assessment.js';
import { kategoriRapor } from '../src/services/cp-descriptions.js';
import { selaraskanRaporTersimpan, simpanOtomatisMapelDenganDeskripsi } from '../src/services/report-bulk.js';
import { getReportScore } from '../src/services/report.js';
import { createStudent } from '../src/services/students.js';
import { invalidateDbCache } from '../src/services/storage.js';
import { saveSubjectMapping } from './helpers/penugasan.js';

/* CP MANUAL MENGHASILKAN DESKRIPSI RAPOR YANG MENGIKUTI NILAI, BOBOT, DAN KKTP (v1.4.20).

   Pertanyaan pemilik: apakah CP yang ditambahkan manual otomatis menghasilkan deskripsi yang
   menyesuaikan KKTP dan bobot nilai? Ditemukan: butir manual selalu berada di belakang butir
   bawaan, sehingga tidak pernah disebut di rapor selama dua butir bawaan aktif. Kini butir
   manual didahulukan. */

const KOMPONEN=['formative','daily','practice','scopeSummative','semesterSummative'];
const KALIMAT={'SANGAT BAIK':/capaian penguasaan yang sangat baik/,'BAIK':/menunjukkan capaian yang baik/,
  'CUKUP':/capaian pemahaman yang cukup/,'PERLU BIMBINGAN':/perlu meningkatkan pemahaman/};
function siapkan(){
  const isi=new Map();
  globalThis.localStorage={getItem:k=>isi.has(k)?isi.get(k):null,setItem:(k,v)=>isi.set(k,String(v)),removeItem:k=>isi.delete(k),clear:()=>isi.clear()};
  invalidateDbCache();
  const s={role:'teacher',classId:'5B',academicYear:ACADEMIC_YEAR,semester:`Ganjil ${ACADEMIC_YEAR}`};
  saveSubjectMapping(s,SUBJECTS_DEFAULT.map((x,i)=>({...x,active:['agama','mtk'].includes(x.id),order:i+1})));
  const murid=[['Andi Pratama',[95,92,96,94,98]],['Bunga Lestari',[55,60,58,62,50]]].map(([name,nilai],i)=>
    ({...createStudent(s,{classId:'5B',nis:`5${i}`,nisn:`000000000${i}`,name,gender:'L',religion:'Islam',photo:''}),nilai}));
  const bawaan=listCpButir(s,'mtk');
  bawaan.slice(0,3).forEach(b=>setCpButirActive(s,'mtk',b.id,true));
  saveAssessmentSettings(s,'mtk',{formative:30,daily:20,practice:20,scopeSummative:15,semesterSummative:15,kktp:75});
  KOMPONEN.forEach((t,k)=>saveAssessmentScores(s,'mtk',t,Object.fromEntries(murid.map(m=>[m.id,m.nilai[k]]))));
  return {s,murid,elementId:bawaan[0].elementId};
}
const MANUAL='membaca dan menuliskan waktu pada jam analog';

test('1. CP manual tersebut di deskripsi rapor walau beberapa butir bawaan aktif',()=>{
  const {s,murid,elementId}=siapkan();
  createCpButir(s,'mtk',{name:'Jam analog',elementId,teori:MANUAL});
  simpanOtomatisMapelDenganDeskripsi(s,'mtk');
  for(const m of murid)assert.match(getReportDescription(s,'mtk',m.id).text,new RegExp(MANUAL));
});

test('2. Kategori kalimat mengikuti Nilai Akhir berbobot dan rubrik dari KKTP',()=>{
  const {s,murid,elementId}=siapkan();
  createCpButir(s,'mtk',{name:'Jam analog',elementId,teori:MANUAL});
  simpanOtomatisMapelDenganDeskripsi(s,'mtk');
  for(const m of murid){
    const skor=getReportScore(s,'mtk',m.id).finalScore;
    const kategori=kategoriRapor(skor,getAssessmentSettings(s,'mtk').rubric);
    assert.match(getReportDescription(s,'mtk',m.id).text,KALIMAT[kategori],`${m.name} ${skor}`);
  }
  assert.match(getReportDescription(s,'mtk',murid[0].id).text,KALIMAT['SANGAT BAIK']);
  assert.match(getReportDescription(s,'mtk',murid[1].id).text,KALIMAT['PERLU BIMBINGAN']);
});

test('3. CP manual ditambahkan SESUDAH deskripsi tersimpan: deskripsi otomatis ikut memuatnya',()=>{
  const {s,murid,elementId}=siapkan();
  simpanOtomatisMapelDenganDeskripsi(s,'mtk');
  assert.doesNotMatch(getReportDescription(s,'mtk',murid[0].id).text,new RegExp(MANUAL));
  createCpButir(s,'mtk',{name:'Jam analog',elementId,teori:MANUAL});
  selaraskanRaporTersimpan(s);
  assert.match(getReportDescription(s,'mtk',murid[0].id).text,new RegExp(MANUAL));
});

test('4. Bobot & KKTP diubah: kalimat CP manual berpindah kategori sesuai nilai baru',()=>{
  const {s,murid,elementId}=siapkan();
  createCpButir(s,'mtk',{name:'Jam analog',elementId,teori:MANUAL});
  /* Bunga: komponen praktik 100, lainnya rendah. Bobot praktik dibuat dominan dan KKTP 65. */
  saveAssessmentScores(s,'mtk','practice',{[murid[1].id]:100});
  simpanOtomatisMapelDenganDeskripsi(s,'mtk');
  const sebelum=getReportScore(s,'mtk',murid[1].id).finalScore;
  saveAssessmentSettings(s,'mtk',{formative:5,daily:5,practice:80,scopeSummative:5,semesterSummative:5,kktp:65});
  selaraskanRaporTersimpan(s);
  const skor=getReportScore(s,'mtk',murid[1].id).finalScore;
  assert.ok(skor>sebelum,`${sebelum} -> ${skor}`);
  const kategori=kategoriRapor(skor,getAssessmentSettings(s,'mtk').rubric);
  assert.notEqual(kategori,'PERLU BIMBINGAN');
  const teks=getReportDescription(s,'mtk',murid[1].id).text;
  assert.match(teks,KALIMAT[kategori]);assert.match(teks,new RegExp(MANUAL));
});

test('5. CP manual dinonaktifkan: deskripsi otomatis kembali ke butir bawaan',()=>{
  const {s,murid,elementId}=siapkan();
  const manual=createCpButir(s,'mtk',{name:'Jam analog',elementId,teori:MANUAL});
  simpanOtomatisMapelDenganDeskripsi(s,'mtk');
  setCpButirActive(s,'mtk',manual.id,false);
  selaraskanRaporTersimpan(s);
  assert.doesNotMatch(getReportDescription(s,'mtk',murid[0].id).text,new RegExp(MANUAL));
});
