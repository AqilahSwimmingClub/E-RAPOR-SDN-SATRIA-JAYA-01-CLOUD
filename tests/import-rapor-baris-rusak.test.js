import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ACADEMIC_YEAR, SUBJECTS_DEFAULT } from '../src/data/constants.js';
import { commitReportImport, previewReportImport, reportTemplateCsv } from '../src/services/report-import.js';
import { getReportScore } from '../src/services/report.js';
import { createStudent } from '../src/services/students.js';
import { invalidateDbCache } from '../src/services/storage.js';
import { saveSubjectMapping } from './helpers/penugasan.js';

/* BARIS TERAKHIR DITOLAK "Rombel harus 5B. Mapel ID harus pjok." (v1.4.19).

   Laporan pemilik: template PJOK kelas 5B diisi di tablet, 32 baris valid tetapi baris terakhir
   (Zamir Harliyansyah) ditolak, padahal rombel dan mapelnya benar. Nama mapel PJOK mengandung
   koma sehingga bertanda kutip; aplikasi lembar kerja memotong ujung berkas / membuang kutipnya,
   sehingga kolom Mata Pelajaran, Mapel ID, Rombel, Semester baris itu hilang atau bergeser. */

function siapkan(){
  const nilai=new Map();
  globalThis.localStorage={getItem:k=>nilai.has(k)?nilai.get(k):null,setItem:(k,v)=>nilai.set(k,String(v)),
    removeItem:k=>nilai.delete(k),clear:()=>nilai.clear()};
  invalidateDbCache();
  const session={role:'teacher',classId:'5B',academicYear:ACADEMIC_YEAR,semester:`Ganjil ${ACADEMIC_YEAR}`};
  saveSubjectMapping(session,SUBJECTS_DEFAULT.map((item,index)=>({...item,active:['pjok','agama','mtk'].includes(item.id),order:index+1})));
  const data=[['Wiratman Alim','222301066','3151422464'],['Zaharbi Mukhlis Ibrahim','222301067','3156597843'],['Zamir Harliyansyah','222301046','3159575840']];
  const siswa=data.map(([name,nis,nisn])=>createStudent(session,{classId:'5B',nis,nisn,name,gender:'L',religion:'Islam',photo:''}));
  return {session,siswa};
}
function terisi(session,nilai=[88,88,88]){
  return reportTemplateCsv(session,'pjok').split('\r\n').map((baris,i)=>{
    if(i===0||!baris)return baris;
    return baris.replace(/^(\d+,[^,]+,[^,]+,[^,]+,)/,`$1${nilai[i-1]}`);
  }).join('\r\n');
}
const skor=(s,id)=>getReportScore(s,'pjok',id)?.finalScore??null;

test('1. Template PJOK benar-benar bertanda kutip pada nama mapel (asal masalah)',()=>{
  const {session}=siapkan();
  assert.match(reportTemplateCsv(session,'pjok'),/,"Pendidikan Jasmani, Olahraga, dan Kesehatan",pjok,5B,/);
});

test('2. Ujung berkas terpotong di tengah nama mapel: baris terakhir tetap diterima',()=>{
  const {session,siswa}=siapkan();
  const csv=terisi(session).trimEnd();
  const potong=csv.slice(0,csv.lastIndexOf('"Pendidikan')+12);
  const preview=previewReportImport(session,'pjok',potong);
  assert.equal(preview.invalidCount,0,JSON.stringify(preview.rows.map(r=>r.errors)));
  assert.equal(preview.validCount,3);
  commitReportImport(session,preview);
  assert.deepEqual(siswa.map(m=>skor(session,m.id)),[88,88,88]);
});

test('3. Baris terakhir hanya sampai kolom Nilai Manual: tetap diterima',()=>{
  const {session}=siapkan();
  const baris=terisi(session).trimEnd().split('\r\n');
  baris[baris.length-1]=baris[baris.length-1].replace(/,"Pendidikan.*$/,'');
  const preview=previewReportImport(session,'pjok',baris.join('\r\n'));
  assert.equal(preview.invalidCount,0,JSON.stringify(preview.rows.map(r=>r.errors)));
  assert.equal(preview.validCount,3);
});

test('4. Tanda kutip dibuang (nama mapel terpecah koma): kolom disejajarkan kembali',()=>{
  const {session,siswa}=siapkan();
  const csv=terisi(session,[70,80,90]).replace(/"Pendidikan Jasmani, Olahraga, dan Kesehatan"/g,'Pendidikan Jasmani, Olahraga, dan Kesehatan');
  const preview=previewReportImport(session,'pjok',csv);
  assert.equal(preview.invalidCount,0,JSON.stringify(preview.rows.map(r=>r.errors)));
  commitReportImport(session,preview);
  assert.deepEqual(siswa.map(m=>skor(session,m.id)),[70,80,90]);
});

test('5. Ekor berkas berisi sampah/baris kosong diabaikan',()=>{
  const {session}=siapkan();
  const preview=previewReportImport(session,'pjok',`${terisi(session)},,,,,,,,\r\n ; \r\n`);
  assert.equal(preview.invalidCount,0,JSON.stringify(preview.rows.map(r=>r.errors)));
  assert.equal(preview.rows.length,3);
});

test('6. Pengaman tetap: rombel/mapel/semester yang BERBEDA tetap ditolak',()=>{
  const {session}=siapkan();
  const csv=terisi(session);
  assert.match(previewReportImport(session,'pjok',csv.replace(/,pjok,5B,/,',pjok,5C,')).rows[0].errors.join(' '),/Rombel harus 5B/);
  assert.match(previewReportImport(session,'mtk',csv).rows[0].errors.join(' '),/Mapel ID harus mtk/);
  const genap={...session,semester:`Genap ${ACADEMIC_YEAR}`};
  assert.equal(previewReportImport(genap,'pjok',csv).canCommit,false);
});

test('7. Pengaman tetap: berkas yang kolom Rombel & Mapel ID-nya kosong semua tetap ditolak',()=>{
  const {session}=siapkan();
  const csv=terisi(session).replace(/,pjok,5B,/g,',,,');
  const preview=previewReportImport(session,'pjok',csv);
  assert.equal(preview.canCommit,false);
  assert.match(preview.rows[0].errors.join(' '),/Rombel harus 5B\. Mapel ID harus pjok\./);
});

test('8. Mapel lain bernama tanpa koma tidak terpengaruh',()=>{
  const {session,siswa}=siapkan();
  const csv=reportTemplateCsv(session,'mtk').split('\r\n').map((b,i)=>i===0||!b?b:b.replace(/^(\d+,[^,]+,[^,]+,[^,]+,)/,'$195')).join('\r\n');
  commitReportImport(session,previewReportImport(session,'mtk',csv));
  assert.deepEqual(siswa.map(m=>getReportScore(session,'mtk',m.id)?.finalScore),[95,95,95]);
});

test('9. Android menimpa berkas dengan mode truncate ("wt")',()=>{
  const java=readFileSync(new URL('../android/app/src/main/java/id/sch/sdn/satriajaya01/erapor/MainActivity.java',import.meta.url),'utf8');
  assert.match(java,/openOutputStream\(uri, "wt"\)/);
});
