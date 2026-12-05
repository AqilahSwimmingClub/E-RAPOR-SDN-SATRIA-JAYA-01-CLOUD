import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ACADEMIC_YEAR, SUBJECTS_DEFAULT } from '../src/data/constants.js';
import { listCpButir, setCpButirActive } from '../src/services/cp-butir.js';
import { generateAllReportDescriptions, getReportDescription } from '../src/services/descriptions.js';
import { getReportDocument } from '../src/services/documents.js';
import { saveAssessmentScores, saveAssessmentSettings } from '../src/services/assessment.js';
import { reportTemplateCsv, previewReportImport } from '../src/services/report-import.js';
import { saveAllAutomaticReports, selaraskanRaporTersimpan, simpanImportNilaiDenganDeskripsi,
  simpanOtomatisMapelDenganDeskripsi } from '../src/services/report-bulk.js';
import { getReportScore } from '../src/services/report.js';
import { createStudent } from '../src/services/students.js';
import { invalidateDbCache } from '../src/services/storage.js';
import { saveSubjectMapping } from './helpers/penugasan.js';

/* NILAI DARI TEMPLATE IMPORT MANUAL SINKRON DENGAN RAPOR DAN DESKRIPSI (v1.4.23).

   Keluhan pemilik: nilai sudah diinput lewat template Import Nilai Rapor Manual, tetapi tab
   Nilai Otomatis tetap menampilkan hitungan 5 komponen (79), sehingga tampak tidak sinkron.
   Nilai import adalah nilai rapor; Generate Semua Siswa, Simpan Otomatis, penyelarasan, dan
   dokumen rapor semuanya memakainya. Tab Nilai Otomatis kini menampilkannya. */

function siapkan(){
  const isi=new Map();
  globalThis.localStorage={getItem:k=>isi.has(k)?isi.get(k):null,setItem:(k,v)=>isi.set(k,String(v)),removeItem:k=>isi.delete(k),clear:()=>isi.clear()};
  invalidateDbCache();
  const s={role:'teacher',classId:'5B',academicYear:ACADEMIC_YEAR,semester:`Ganjil ${ACADEMIC_YEAR}`};
  saveSubjectMapping(s,SUBJECTS_DEFAULT.map((x,i)=>({...x,active:['agama','mtk'].includes(x.id),order:i+1})));
  const murid=['Adwa Habibi Rizky','Afrizal Alfarizi Setiadi'].map((name,i)=>createStudent(s,{classId:'5B',nis:`22230103${5+i}`,nisn:`315251300${i}`,name,gender:'L',religion:'Islam',photo:''}));
  listCpButir(s,'agama').slice(0,2).forEach(b=>setCpButirActive(s,'agama',b.id,true));
  saveAssessmentSettings(s,'agama',{formative:30,daily:20,practice:20,scopeSummative:15,semesterSummative:15,kktp:70});
  for(const t of ['formative','daily','practice','scopeSummative','semesterSummative'])saveAssessmentScores(s,'agama',t,{[murid[0].id]:79,[murid[1].id]:89});
  return {s,murid};
}
function impor(s,nilai){
  const csv=reportTemplateCsv(s,'agama').split('\r\n').map((b,i)=>i===0||!b?b:b.replace(/^(\d+,[^,]+,[^,]+,[^,]+,)/,`$1${nilai[i-1]}`)).join('\r\n');
  return simpanImportNilaiDenganDeskripsi(s,previewReportImport(s,'agama',csv));
}

test('1. Import manual sesudah Simpan Otomatis: nilai rapor dan deskripsi mengikuti nilai import',()=>{
  const {s,murid}=siapkan();
  simpanOtomatisMapelDenganDeskripsi(s,'agama');
  assert.match(getReportDescription(s,"agama",murid[0].id).text,/capaian pemahaman yang cukup/,"79 dengan KKTP 70 = Cukup");
  impor(s,[95,60]);
  assert.equal(getReportScore(s,'agama',murid[0].id).finalScore,95);
  assert.match(getReportDescription(s,'agama',murid[0].id).text,/sangat baik/);
  assert.match(getReportDescription(s,'agama',murid[1].id).text,/perlu meningkatkan/);
  assert.equal(getReportScore(s,'agama',murid[1].id).masteryStatus,'BELUM TUNTAS');
});

test('2. Generate Semua Siswa memakai nilai import, bukan hitungan 5 komponen',()=>{
  const {s,murid}=siapkan();
  impor(s,[95,60]);
  generateAllReportDescriptions(s,'agama',{overwriteEdited:true});
  assert.match(getReportDescription(s,'agama',murid[0].id).text,/sangat baik/);
  assert.match(getReportDescription(s,'agama',murid[1].id).text,/perlu meningkatkan/);
});

test('3. Simpan Hasil Otomatis / Simpan Semua Mapel / penyelarasan tidak menimpa nilai import',()=>{
  const {s,murid}=siapkan();
  impor(s,[95,60]);
  simpanOtomatisMapelDenganDeskripsi(s,'agama');
  saveAllAutomaticReports(s);
  selaraskanRaporTersimpan(s);
  assert.equal(getReportScore(s,'agama',murid[0].id).finalScore,95);
  assert.equal(getReportScore(s,'agama',murid[1].id).finalScore,60);
  assert.match(getReportDescription(s,'agama',murid[0].id).text,/sangat baik/);
  const dok=getReportDocument(s,murid[0].id).subjects.find(r=>r.subject.id==='agama');
  assert.equal(dok.score,95);assert.match(dok.description,/sangat baik/);
});

test('4. Tab Nilai Otomatis menampilkan Nilai Rapor dari import (tabel dan kartu tablet)',()=>{
  const page=readFileSync(new URL('../src/pages/reports.js',import.meta.url),'utf8');
  assert.match(page,/function nilaiDipakai\(row,saved\)/);
  assert.match(page,/Nilai Rapor \(\$\{escapeHtml\(pakai\.asal\)\}\)/,'kartu tablet');
  assert.match(page,/<th>Nilai Rapor<\/th>/,'tabel laptop');
  assert.match(page,/data-banner-manual/);
});
