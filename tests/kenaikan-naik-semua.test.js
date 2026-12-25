import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ACADEMIC_YEAR } from '../src/data/constants.js';
import { invalidateDbCache, loadDb } from '../src/services/storage.js';
import { createStudent } from '../src/services/students.js';
import { getGraduationStatus, getPromotionStatus, saveGraduationStatusBulk, savePromotionStatus, savePromotionStatusBulk } from '../src/services/completeness.js';

/* v1.5.58 - permintaan pemilik: seperti "Hadir Semua" di absensi, Kenaikan Kelas punya "Naik
   Semua" yang mengisi pilihan dulu (belum tersimpan), guru mengubah yang berbeda, lalu "Simpan
   Semua". */
function useMemoryStorage(){
  const nilai=new Map();
  globalThis.localStorage={getItem:k=>nilai.has(k)?nilai.get(k):null,
    setItem:(k,v)=>nilai.set(k,String(v)),removeItem:k=>nilai.delete(k),clear:()=>nilai.clear()};
  invalidateDbCache();
}
const genap=`Genap ${ACADEMIC_YEAR}`;
const guru=classId=>({role:'teacher',classId,academicYear:ACADEMIC_YEAR,semester:genap});
let nomor=0;
const siswa=(sesi,n)=>Array.from({length:n},(_,i)=>createStudent(sesi,{classId:sesi.classId,nis:`${sesi.classId}-${i+1}`,
  nisn:`97${String(++nomor).padStart(8,'0')}`,name:`Siswa Contoh ${String(i+1).padStart(2,'0')}`,gender:'L',religion:'Islam',photo:''}));

test('1. Simpan Semua menyimpan seluruh pilihan sekaligus, tujuan kelas benar',()=>{
  useMemoryStorage();const sesi=guru('5B');const murid=siswa(sesi,4);
  const hasil=savePromotionStatusBulk(sesi,murid.map((m,i)=>({studentId:m.id,status:i===2?'RETAINED':'PROMOTED'})));
  assert.equal(hasil.saved,4);
  assert.equal(getPromotionStatus(sesi,murid[0].id).targetClass,'6B');
  assert.equal(getPromotionStatus(sesi,murid[2].id).targetClass,'5B');
});

test('2. Satu isian tidak valid: tidak ada yang disimpan',()=>{
  useMemoryStorage();const sesi=guru('4A');const murid=siswa(sesi,3);
  assert.throws(()=>savePromotionStatusBulk(sesi,[{studentId:murid[0].id,status:'PROMOTED'},{studentId:murid[1].id,status:'SALAH'}]),/tidak valid/);
  assert.equal(getPromotionStatus(sesi,murid[0].id),null);
  assert.throws(()=>savePromotionStatusBulk(sesi,[{studentId:'bukan-siswa-kelas-ini',status:'PROMOTED'}]));
});

test('3. Pilihan kosong dilewati dan status tersimpan siswa lain tidak berubah',()=>{
  useMemoryStorage();const sesi=guru('3C');const murid=siswa(sesi,3);
  savePromotionStatus(sesi,murid[1].id,'RETAINED');
  savePromotionStatusBulk(sesi,[{studentId:murid[0].id,status:'PROMOTED'},{studentId:murid[2].id,status:''}]);
  assert.equal(getPromotionStatus(sesi,murid[1].id).status,'RETAINED');
  assert.equal(getPromotionStatus(sesi,murid[2].id),null);
  assert.equal(Object.keys(loadDb().promotionStatus).length,2);
});

test('4. Kelas 6: Lulus Semua lewat struktur kelulusan; kenaikan massal ditolak',()=>{
  useMemoryStorage();const sesi=guru('6A');const murid=siswa(sesi,2);
  assert.throws(()=>savePromotionStatusBulk(sesi,[{studentId:murid[0].id,status:'PROMOTED'}]),/Kelas 6/);
  saveGraduationStatusBulk(sesi,murid.map(m=>({studentId:m.id,status:'GRADUATED'})));
  assert.equal(getGraduationStatus(sesi,murid[1].id).status,'GRADUATED');
  assert.throws(()=>saveGraduationStatusBulk(guru('5A'),[]),/Kelas 6/);
});

test('5. Halaman: Naik Semua hanya mengisi yang kosong, Simpan per baris tidak menghapus isian lain',()=>{
  const halaman=readFileSync(new URL('../src/pages/completeness.js',import.meta.url),'utf8');
  assert.match(halaman,/const kosong=pilihan\.filter\(select=>!select\.value\)/);
  assert.match(halaman,/labelSemua:'Naik Semua'/);assert.match(halaman,/labelSemua:'Lulus Semua'/);
  assert.match(halaman,/simpanSatu\(session,id,select\.value\);select\.dataset\.tersimpan=select\.value;/);
  assert.match(halaman,/data-simpan-semua disabled/);
});
