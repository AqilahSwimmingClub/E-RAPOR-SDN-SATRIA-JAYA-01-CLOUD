import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ACADEMIC_YEAR } from '../src/data/constants.js';
import { invalidateDbCache, scopeKey, updateDb } from '../src/services/storage.js';
import { createStudent } from '../src/services/students.js';
import { pemakaianOpsionalKelas } from '../src/services/completeness.js';
import { langkahGuru } from '../src/services/alur-rapor.js';
import { rincianKerjaUtama } from '../src/pages/dashboard.js';

/* v1.5.57 - permintaan pemilik: Profil Lulusan dan Kegiatan tetap opsional, tetapi bila sudah
   dipakai tampil hijau supaya guru tidak ragu sudah mengisi atau belum. Yang tidak dipakai tetap
   bertuliskan Opsional, dan keduanya tidak pernah menjadi pekerjaan wajib. */
function useMemoryStorage(){
  const nilai=new Map();
  globalThis.localStorage={getItem:k=>nilai.has(k)?nilai.get(k):null,
    setItem:(k,v)=>nilai.set(k,String(v)),removeItem:k=>nilai.delete(k),clear:()=>nilai.clear()};
  invalidateDbCache();
}
const semester=`Ganjil ${ACADEMIC_YEAR}`;
const guru={role:'teacher',classId:'5B',academicYear:ACADEMIC_YEAR,semester};
const lain={...guru,classId:'5A'};
function siswa(sesi,nomor){
  return createStudent(sesi,{classId:sesi.classId,nis:`${sesi.classId}-${nomor}`,nisn:`98${sesi.classId==='5B'?1:2}${String(nomor).padStart(7,'0')}`,
    name:`Siswa Contoh ${String(nomor).padStart(2,'0')}`,gender:'L',religion:'Islam',photo:''});
}
const laporan=n=>({students:Array.from({length:n},()=>({categories:{}}))});
const ambil=(langkah,id)=>langkah.find(item=>item.id===id);

test('1. Belum dipakai: tetap Opsional dan tidak dihitung',()=>{
  useMemoryStorage();
  siswa(guru,1);
  const pakai=pemakaianOpsionalKelas(guru);
  assert.deepEqual(pakai,{profil:0,kegiatan:0,rincianKegiatan:{intrakurikuler:0,kokurikuler:0,ekstrakurikuler:0}});
  const langkah=langkahGuru({report:laporan(1),opsional:pakai});
  for(const id of ['sikap','kegiatan'])assert.equal(ambil(langkah,id).status,'opsional',id);
});

test('2. Sudah dipakai: hijau dengan jumlah siswa, tetap tidak menjadi pekerjaan wajib',()=>{
  useMemoryStorage();
  const a=siswa(guru,1),b=siswa(guru,2);siswa(guru,3);
  const awalan=scopeKey(guru);
  updateDb(db=>{
    db.attitudeProfiles[`${awalan}|${a.id}|beriman`]={level:'Berkembang'};
    db.attitudeProfiles[`${awalan}|${a.id}|mandiri`]={level:'Berkembang'};
    db.extracurricularScores[`${awalan}|${a.id}|pramuka`]={name:'Pramuka'};
    db.intracurricularScores[`${awalan}|matematika|${b.id}`]={score:80};
    return db;
  });
  const pakai=pemakaianOpsionalKelas(guru);
  assert.deepEqual(pakai,{profil:1,kegiatan:2,rincianKegiatan:{intrakurikuler:1,kokurikuler:0,ekstrakurikuler:1}},'dihitung per siswa, bukan per isian');
  const langkah=langkahGuru({report:laporan(3),opsional:pakai});
  const sikap=ambil(langkah,'sikap'),kegiatan=ambil(langkah,'kegiatan');
  assert.equal(sikap.status,'selesai');assert.equal(sikap.opsional,true);
  assert.match(sikap.ket,/1 dari 3 siswa/);
  /* Kegiatan menyebut jenis yang sudah dan belum diisi. */
  assert.equal(kegiatan.ket,'Sudah diisi: Intrakurikuler (1 siswa), Ekstrakurikuler (1 siswa). Belum diisi: Kokurikuler.');
  assert.equal(sikap.berikutnya,false);
  /* Progres Kerja Utama sama persis dengan atau tanpa langkah opsional yang terisi. */
  const tanpa=rincianKerjaUtama(langkahGuru({report:laporan(3)}));
  const dengan=rincianKerjaUtama(langkah);
  assert.equal(dengan.total,tanpa.total);
  assert.equal(dengan.baris.find(item=>item.judul==='Profil Lulusan').dihitung,false);
});

test('3. Isian rombel lain atau semester lain tidak membuat rombel ini hijau',()=>{
  useMemoryStorage();
  const a=siswa(guru,1);const c=siswa(lain,1);
  updateDb(db=>{
    db.attitudeProfiles[`${scopeKey(lain)}|${c.id}|beriman`]={level:'Berkembang'};
    db.cocurricularScores[`${scopeKey({...guru,semester:`Genap ${ACADEMIC_YEAR}`})}|${a.id}`]={predicate:'Baik'};
    return db;
  });
  assert.equal(pemakaianOpsionalKelas(guru).profil,0);assert.equal(pemakaianOpsionalKelas(guru).kegiatan,0);
});

test('4. Panel Alur: hitungan "x/y selesai" mengabaikan langkah opsional yang hijau',()=>{
  const sumber=readFileSync(new URL('../src/pages/dashboard.js',import.meta.url),'utf8');
  assert.match(sumber,/item\.status==='selesai'&&!item\.opsional/);
  assert.match(sumber,/!\['opsional','info'\]\.includes\(item\.status\)&&!item\.opsional\)\.length/);
});

test('5. Ketiga jenis kegiatan terisi: tidak ada keterangan "Belum diisi"',()=>{
  const langkah=langkahGuru({report:laporan(4),opsional:{profil:0,kegiatan:4,rincianKegiatan:{intrakurikuler:4,kokurikuler:3,ekstrakurikuler:2}}});
  assert.equal(ambil(langkah,'kegiatan').ket,'Sudah diisi: Intrakurikuler (4 siswa), Kokurikuler (3 siswa), Ekstrakurikuler (2 siswa).');
});
