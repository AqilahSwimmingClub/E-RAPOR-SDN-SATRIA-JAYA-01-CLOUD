/* v1.5.43 - Semua template unduhan berformat rapi (judul, keterangan, kepala berwarna, kolom isian
   kuning, pilihan daftar) dan BERKAS UTUHNYA - termasuk baris judul dan baris kosong - tetap bisa
   diimpor kembali. Berkas format lama (kepala di baris pertama) juga tetap diterima. */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from '../assets/vendor/xlsx.mjs';
import { ACADEMIC_YEAR, SUBJECTS_DEFAULT } from '../src/data/constants.js';
import { ASSESSMENT_HEADERS, assessmentTemplateWorkbook, commitAssessmentImport, previewAssessmentImport } from '../src/services/assessment-import.js';
import { getAssessmentSheet, saveAssessmentScores } from '../src/services/assessment.js';
import { createWorkbookBytes, readWorkbookRows } from '../src/services/excel.js';
import { commitStudentImport, createStudent, listStudents, previewStudentWorkbookImport, STUDENT_CSV_HEADERS, studentTemplateWorkbook, studentWorkbookBytes } from '../src/services/students.js';
import { invalidateDbCache } from '../src/services/storage.js';
import { previewTpImport, TP_HEADERS, tpBawaanWorkbook, tpImportText, tpTemplateWorkbook } from '../src/services/tp-semester.js';
import { saveSubjectMapping } from './helpers/penugasan.js';

function bersih(){const isi=new Map();globalThis.localStorage={getItem:k=>isi.has(k)?isi.get(k):null,setItem:(k,v)=>isi.set(k,String(v)),removeItem:k=>isi.delete(k),clear:()=>isi.clear()};invalidateDbCache();}
const guru=(classId='5B')=>({role:'teacher',classId,academicYear:ACADEMIC_YEAR,semester:`Ganjil ${ACADEMIC_YEAR}`});
function aktifkan(session){saveSubjectMapping(session,SUBJECTS_DEFAULT.map((item,index)=>({...item,active:item.id!=='agama_kristen',order:index+1})));}
function siswa(session,n,extra={}){return createStudent(session,{classId:session.classId,nis:`2223${n}`,nisn:`31570${n}`,name:`Siswa Contoh ${n}`,gender:'L',religion:'Islam',birthPlace:'Bekasi',birthDate:'2015-01-02',parentName:'Orang Tua',phone:'0812',address:'Jl. Contoh',photo:'',...extra});}
const isiZip=bytes=>{const cfb=XLSX.CFB.read(new Uint8Array(bytes),{type:'array'});return name=>{const i=cfb.FullPaths.findIndex(j=>j.endsWith(name));assert.ok(i>=0,name);return new TextDecoder().decode(cfb.FileIndex[i].content);};};

function cekBerformat(bytes,{judul,kepala}){
  const rows=readWorkbookRows(bytes);
  assert.match(String(rows[0][0]),judul,'baris 1 = judul');
  assert.ok(String(rows[1][0]).length>20,'baris 2 = keterangan/petunjuk');
  assert.deepEqual(rows[2].slice(0,kepala.length),kepala,'baris 3 = kepala tabel');
  const f=isiZip(bytes);
  assert.match(f('styles.xml'),/<fills count="5">/,'memakai gaya warna template');
  assert.match(f('worksheets/sheet1.xml'),/<mergeCell ref="A1:/,'judul digabung melebar');
  return rows;
}

test('A. Template Data Siswa berformat, berisi siswa + baris kosong, pilihan JK dan Agama',()=>{
  bersih();const s=guru();aktifkan(s);siswa(s,'01');siswa(s,'02',{gender:'P'});
  const bytes=studentTemplateWorkbook(s,{classId:'5B'});
  const rows=cekBerformat(bytes,{judul:/^DATA SISWA KELAS 5B/,kepala:STUDENT_CSV_HEADERS});
  assert.equal(rows.length,3+2+15,'judul + keterangan + kepala + 2 siswa + 15 baris kosong');
  const lembar=isiZip(bytes)('worksheets/sheet1.xml');
  assert.match(lembar,/<formula1>"L,P"<\/formula1>/);
  assert.match(lembar,/<formula1>"Islam,Kristen,Katolik,Hindu,Buddha,Konghucu"<\/formula1>/);
  cekBerformat(studentWorkbookBytes(s,{classId:'5B'}),{judul:/^DATA SISWA KELAS 5B/,kepala:STUDENT_CSV_HEADERS});
});

test('B. Berkas Data Siswa utuh diimpor kembali: tanpa galat, tanpa duplikat, siswa baru di baris kosong ikut',()=>{
  bersih();const s=guru();aktifkan(s);siswa(s,'01');siswa(s,'02');
  const rows=readWorkbookRows(studentTemplateWorkbook(s,{classId:'5B'}));
  const ulang=previewStudentWorkbookImport(s,createWorkbookBytes('Data Siswa',rows),{classId:'5B'});
  assert.equal(ulang.invalidCount,0,ulang.rows.flatMap(r=>r.errors).join(' | '));
  assert.equal(ulang.newCount,0,'tidak ada siswa ganda');
  rows[5]=['222399','3157099','Siswa Baru','P','Islam','Bekasi, 3 Maret 2015','Orang Tua','','Jl. Baru'];
  const tambah=previewStudentWorkbookImport(s,createWorkbookBytes('Data Siswa',rows),{classId:'5B'});
  assert.equal(tambah.invalidCount,0,tambah.rows.flatMap(r=>r.errors).join(' | '));
  assert.equal(tambah.newCount,1);
  commitStudentImport(s,tambah);
  assert.equal(listStudents(s,{classId:'5B'}).length,3);
  /* berkas template utuh langsung (bukan disalin) juga diterima */
  assert.equal(previewStudentWorkbookImport(s,studentTemplateWorkbook(s,{classId:'5B'}),{classId:'5B'}).invalidCount,0);
});

test('C. Template Nilai Penilaian berformat dan berkas utuhnya diimpor kembali',()=>{
  bersih();const s=guru();aktifkan(s);const a=siswa(s,'01');siswa(s,'02');
  saveAssessmentScores(s,'mtk','formative',{[a.id]:80});
  const bytes=assessmentTemplateWorkbook(s,'mtk');
  const rows=cekBerformat(bytes,{judul:/^FORMAT IMPORT NILAI PENILAIAN MATEMATIKA - KELAS 5B/,kepala:ASSESSMENT_HEADERS});
  assert.match(String(rows[1][0]),/Tahun Pelajaran: .* \| Semester: .* \| Rombel: 5B \| Mapel: Matematika \| Mapel ID: mtk \| /);
  assert.match(isiZip(bytes)('worksheets/sheet1.xml'),/<col min="13" max="13"[^>]*hidden="1"/,'kolom ID Sistem disembunyikan');
  const ulang=previewAssessmentImport(s,'mtk',bytes);
  assert.equal(ulang.invalidCount,0,ulang.rows.flatMap(r=>r.errors).join(' | '));
  assert.equal(ulang.newScoreCount+ulang.updatedScoreCount,0,'round-trip tidak mengubah apa pun');
  assert.throws(()=>previewAssessmentImport(s,'bindo',bytes),/milik mata pelajaran mtk/,'berkas mapel lain tetap ditolak');
  const ubah=readWorkbookRows(bytes);ubah[3][3]=91;
  const p=previewAssessmentImport(s,'mtk',ubah);
  commitAssessmentImport(s,p);
  assert.equal(getAssessmentSheet(s,'mtk','formative').rows.find(r=>r.studentId===a.id).score,91);
});

test('D. Berkas nilai format lama (info di baris 1, kepala di baris 2) tetap diterima dan dikunci',()=>{
  bersih();const s=guru();aktifkan(s);const a=siswa(s,'01');
  const info=[`Tahun Pelajaran: ${ACADEMIC_YEAR}`,`Semester: Ganjil ${ACADEMIC_YEAR}`,'Rombel: 5B','Mapel: Matematika','Mapel ID: mtk'];
  const lama=[info,ASSESSMENT_HEADERS,[a.nis,a.nisn,a.name,77,'','','','','','','','',a.id]];
  const p=previewAssessmentImport(s,'mtk',lama);
  assert.equal(p.invalidCount,0,p.rows.flatMap(r=>r.errors).join(' | '));
  assert.equal(p.newScoreCount,1);
  assert.throws(()=>previewAssessmentImport(s,'bindo',lama),/milik mata pelajaran mtk/);
});

test('E. Template TP Semester dan TP Bawaan berformat; berkas utuhnya terbaca oleh Import TP',()=>{
  bersih();const s=guru();aktifkan(s);
  for(const [bytes,judul,nama] of [[tpTemplateWorkbook(s),/^TEMPLATE TUJUAN PEMBELAJARAN \(TP\) SEMESTER - KELAS 5B/,'TP.xlsx'],[tpBawaanWorkbook(s),/^TP BAWAAN SESUAI CP - KELAS 5B/,'TP-BAWAAN.xlsx']]){
    cekBerformat(bytes,{judul,kepala:TP_HEADERS});
    const p=previewTpImport(s,tpImportText({name:nama,arrayBuffer:bytes}));
    assert.ok(Array.isArray(p.rows));
    assert.ok(p.rows.every(r=>r.status!=='salah'),p.rows.filter(r=>r.status==='salah').map(r=>`${r.rowNumber}: ${r.pesan}`).join(' | '));
    assert.ok(p.rows.every(r=>r.rowNumber>=4),'nomor baris galat menunjuk baris Excel yang benar (data mulai baris 4)');
  }
  assert.ok(previewTpImport(s,tpImportText({name:'b.xlsx',arrayBuffer:tpBawaanWorkbook(s)})).rows.length>0,'TP Bawaan berisi TP');
});

test('F. Berkas TP format lama (kepala di baris 1) tetap terbaca',()=>{
  bersih();const s=guru();aktifkan(s);
  const p=previewTpImport(s,[TP_HEADERS.join(','),'1,5B,1,Matematika,mtk,Menghitung pecahan berpenyebut berbeda dengan benar,'].join('\r\n'));
  assert.equal(p.rows.length,1);assert.equal(p.rows[0].rowNumber,2);
});
