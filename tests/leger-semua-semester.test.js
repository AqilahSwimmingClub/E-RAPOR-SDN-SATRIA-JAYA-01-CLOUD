/* v1.5.14: LEGER SEMUA SEMESTER DAN MENU GURU MAPEL SEPERTI AKUN GURU BIDANG KEMENDIKBUD.
   1. Leger Semua Semester: satu file Excel, satu lembar leger per semester yang punya siswa,
      tanpa ikut menyalin siswa ke semester Genap.
   2. Menu guru mapel dikelompokkan persis: Input Nilai Rapor, Nilai Tersimpan, Cek Penilaian.
   3. Status Penilaian guru mapel: tabel No, Nama Mapel, Rombel, Nilai Rapor, Deskripsi. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ACADEMIC_YEAR, SUBJECTS_DEFAULT } from '../src/data/constants.js';
import { legerSemuaSemesterBytes, semesterLegerTersedia } from '../src/services/documents.js';
import * as XLSX from '../assets/vendor/xlsx.mjs';
import { createStudent, listStudents } from '../src/services/students.js';
import { loadDb } from '../src/services/storage.js';
import { navigationForRole } from '../src/data/navigation.js';
import { saveSubjectMapping } from './helpers/penugasan.js';

const root=new URL('../',import.meta.url);
const read=path=>readFileSync(new URL(path,root),'utf8');
function useMemoryStorage(){const values=new Map();globalThis.localStorage={getItem:key=>values.has(key)?values.get(key):null,setItem:(key,value)=>values.set(key,String(value)),removeItem:key=>values.delete(key),clear:()=>values.clear()};}
const ganjil={role:'teacher',classId:'6A',academicYear:ACADEMIC_YEAR,semester:`Ganjil ${ACADEMIC_YEAR}`};
const genap={...ganjil,semester:`Genap ${ACADEMIC_YEAR}`};
function mapping(){return SUBJECTS_DEFAULT.map((item,index)=>({...item,active:['mtk','bindo'].includes(item.id),order:index+1}));}
function siswa(index){return {id:`semua-${index}`,classId:'6A',nis:`1920010${index}`,nisn:`31278837${index}`,name:`Siswa Semua ${index}`,gender:'L',religion:'Islam',birthPlace:'Purwakarta',birthDate:'2012-12-01',parentName:'Orang Tua',phone:'',address:'Kp. Gebang',photo:''};}
const kunciGenap=()=>Object.keys(loadDb().students||{}).filter(kunci=>kunci.startsWith(`${ACADEMIC_YEAR}|Genap ${ACADEMIC_YEAR}|6A|`));

test('1a. Leger Semua Semester hanya memuat semester yang punya siswa dan tidak menyalin siswa ke Genap',()=>{
  useMemoryStorage();saveSubjectMapping(ganjil,mapping());createStudent(ganjil,siswa(1));
  assert.deepEqual(semesterLegerTersedia(ganjil).map(item=>item.label),['Ganjil']);
  const buku=XLSX.read(new Uint8Array(legerSemuaSemesterBytes(ganjil)),{type:'array'});
  assert.deepEqual(buku.SheetNames,['Semester Ganjil','Rekap Ganjil']);
  assert.equal(kunciGenap().length,0,'membuat leger tidak boleh membuat data siswa Genap');
  assert.match(String(buku.Sheets['Semester Ganjil'].A1.v),/GANJIL$/);
});

test('1b. Setelah semester Genap berjalan, Ganjil dan Genap masuk ke satu file',()=>{
  useMemoryStorage();saveSubjectMapping(ganjil,mapping());createStudent(ganjil,siswa(1));
  saveSubjectMapping(genap,mapping());listStudents(genap,{classId:'6A'});
  assert.ok(kunciGenap().length>0);
  const buku=XLSX.read(new Uint8Array(legerSemuaSemesterBytes(genap)),{type:'array'});
  assert.deepEqual(buku.SheetNames,['Semester Ganjil','Semester Genap','Rekap Ganjil','Rekap Genap']);
  assert.match(String(buku.Sheets['Semester Genap'].A1.v),/GENAP$/);
  assert.equal(buku.Sheets['Semester Ganjil'].B8.v,'Siswa Semua 1');
});

test('1c. Halaman Leger punya tombol Unduh Leger Semua Semester',()=>{
  const halaman=read('src/pages/print.js');
  assert.match(halaman,/data-excel-semua/);
  assert.match(halaman,/Unduh Leger Semua Semester/);
  assert.match(halaman,/legerSemuaSemesterBytes\(scope\)/);
});

test('2. Menu guru mapel dikelompokkan seperti akun guru bidang',()=>{
  const grup=navigationForRole('guruMapel');
  assert.deepEqual(grup.map(item=>item.label),['UTAMA','1. PEMBELAJARAN','2. INPUT NILAI RAPOR','3. NILAI TERSIMPAN','4. CEK PENILAIAN','AKUN']);
  const isi=label=>grup.find(item=>item.label===label).children.map(item=>item.label);
  assert.deepEqual(isi('2. INPUT NILAI RAPOR'),['Input Nilai Rapor','Import Nilai Rapor']);
  assert.deepEqual(isi('3. NILAI TERSIMPAN'),['Cek Nilai Rapor','Cek Deskripsi Rapor']);
  assert.deepEqual(isi('4. CEK PENILAIAN'),['Status Penilaian','Capaian Nilai Rapor','Grafik Nilai Rapor']);
});

test('3. Status Penilaian guru mapel berupa tabel per mapel per rombel',async()=>{
  const halaman=read('src/pages/reports.js');
  assert.match(halaman,/<th>No<\/th><th>Nama Mapel<\/th><th>Rombel<\/th><th>Nilai Rapor<\/th><th>Deskripsi<\/th>/);
  const { statusPenilaianGuruMapel }=await import('../src/services/dasbor-guru-mapel.js');
  useMemoryStorage();saveSubjectMapping(ganjil,mapping());createStudent(ganjil,siswa(1));
  const baris=statusPenilaianGuruMapel(ganjil);
  assert.ok(baris.length>0);
  assert.deepEqual(Object.keys(baris[0]).slice(0,3),['no','classId','mapel']);
  assert.equal(baris[0].no,1);assert.equal(baris[0].classId,'6A');assert.equal(baris[0].siswa,1);
});
