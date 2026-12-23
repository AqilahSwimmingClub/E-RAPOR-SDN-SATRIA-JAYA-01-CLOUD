import test from 'node:test';
import assert from 'node:assert/strict';
import { ACADEMIC_YEAR, SUBJECTS_DEFAULT } from '../src/data/constants.js';
import { previewReportImport } from '../src/services/report-import.js';
import { createStudent } from '../src/services/students.js';
import { invalidateDbCache } from '../src/services/storage.js';
import { saveSubjectMapping } from './helpers/penugasan.js';

/* KOLOM TP KOSONG TIDAK BOLEH MENGGAGALKAN SELURUH BERKAS (v1.5.20).

   Templat kelas 4D (diunduh 14 Des) memuat satu kolom "TP 1" yang dibiarkan kosong; guru hanya
   mengisi Nilai Rapor. Bila daftar TP mapel itu berubah sesudahnya, seluruh berkas dulu ditolak
   "Daftar TP mapel ini sudah berubah". Kini hanya kolom TP yang diisi yang dicocokkan. */

function siapkan(){
  const nilai=new Map();
  globalThis.localStorage={getItem:k=>nilai.has(k)?nilai.get(k):null,setItem:(k,v)=>nilai.set(k,String(v)),removeItem:k=>nilai.delete(k),clear:()=>nilai.clear()};
  invalidateDbCache();
  const session={role:'teacher',classId:'4D',academicYear:ACADEMIC_YEAR,semester:`Ganjil ${ACADEMIC_YEAR}`};
  saveSubjectMapping(session,SUBJECTS_DEFAULT.map((item,index)=>({...item,active:true,order:index+1})));
  createStudent(session,{classId:'4D',nis:'232401095',nisn:'3169799825',name:'ADI IBNU PUTRA',gender:'L',religion:'Islam',photo:''});
  return session;
}
const kepala='No,Nama Siswa,NIS,NISN,Nilai Rapor,TP 99,Validasi Nilai,Mata Pelajaran,Mapel ID,Rombel,Semester';
const baris=tp=>`1,ADI IBNU PUTRA,232401095,3169799825,87,${tp},Sesuai,Matematika,mtk,4D,Ganjil ${ACADEMIC_YEAR}`;

test('A. Kolom TP yang tidak lagi ada tetapi kosong: nilai tetap terbaca',()=>{
  const session=siapkan();
  const preview=previewReportImport(session,'mtk',`${kepala}\r\n${baris('')}`);
  assert.equal(preview.validCount,1);
  assert.equal(preview.rows[0].score,87);
});

test('B. Kolom TP yang tidak lagi ada tetapi DIISI tetap ditolak (pengaman TP tertukar)',()=>{
  const session=siapkan();
  assert.throws(()=>previewReportImport(session,'mtk',`${kepala}\r\n${baris('Optimal')}`),/Daftar TP mapel ini sudah berubah/);
});
