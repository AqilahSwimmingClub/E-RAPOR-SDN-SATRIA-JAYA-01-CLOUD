import test from 'node:test';
import assert from 'node:assert/strict';
import { ACADEMIC_YEAR, SUBJECTS_DEFAULT } from '../src/data/constants.js';
import { createStudent } from '../src/services/students.js';
import { invalidateDbCache } from '../src/services/storage.js';
import { getReportDescription, generateAllReportDescriptions } from '../src/services/descriptions.js';
import { getReportScore } from '../src/services/report.js';
import { daftarTpMapel, hapusDeskripsiTersimpanMapel, hapusNilaiTersimpanMapel, kalimatKetercapaian, lembarKetercapaianTp,
  MAKS_DESKRIPSI_CAPAIAN, nilaiTersimpanMapel, simpanDeskripsiCapaian, simpanKetercapaianTp } from '../src/services/ketercapaian-tp.js';
import { saveSubjectMapping } from './helpers/penugasan.js';

/* INPUT NILAI RAPOR SEPERTI e-RAPOR KEMENDIKBUD (v1.5.10): nilai + centang TP Tercapai Optimal /
   Perlu Peningkatan, deskripsi Capaian Tertinggi/Terendah (<=300 huruf), dan Nilai Tersimpan. */

function siapkan(){
  const nilai=new Map();
  globalThis.localStorage={getItem:k=>nilai.has(k)?nilai.get(k):null,setItem:(k,v)=>nilai.set(k,String(v)),removeItem:k=>nilai.delete(k),clear:()=>nilai.clear()};
  invalidateDbCache();
  const session={role:'teacher',classId:'5B',academicYear:ACADEMIC_YEAR,semester:`Ganjil ${ACADEMIC_YEAR}`};
  saveSubjectMapping(session,SUBJECTS_DEFAULT.map((item,index)=>({...item,active:['mtk','bindo'].includes(item.id),order:index+1})));
  const siswa=[['Andi Saputra','111','0051234567'],['Bunga Lestari','222','9900000277']]
    .map(([name,nis,nisn])=>createStudent(session,{classId:'5B',nis,nisn,name,gender:'L',religion:'Islam',photo:''}));
  return {session,siswa};
}

test('1. TP = Butir CP aktif semester ini, bernomor TP 1, TP 2, ...',()=>{
  const {session}=siapkan();
  const tp=daftarTpMapel(session,'mtk');
  assert.ok(tp.length>=2,'mapel bawaan memiliki Butir CP aktif');
  assert.deepEqual(tp.slice(0,2).map(item=>item.kode),['TP 1','TP 2']);
  assert.ok(tp.every(item=>item.teks));
});

test('2. Nilai + centang TP tersimpan sebagai nilai manual dan deskripsi dua kalimat',()=>{
  const {session,siswa}=siapkan();
  const tp=daftarTpMapel(session,'mtk');
  const hasil=simpanKetercapaianTp(session,'mtk',[{studentId:siswa[0].id,nilai:'90',optimal:[tp[0].id],perlu:[tp[1].id]}]);
  assert.deepEqual(hasil,{nilai:1,deskripsi:1,terkunci:0});
  assert.equal(getReportScore(session,'mtk',siswa[0].id).finalScore,90);
  const desk=getReportDescription(session,'mtk',siswa[0].id);
  assert.equal(desk.status,'EDITED');
  assert.match(desk.capaianTertinggi,/^Ananda Andi Saputra menunjukkan penguasaan yang sangat baik dalam /);
  assert.match(desk.capaianTerendah,/^Ananda Andi Saputra perlu bimbingan dalam /);
  assert.equal(desk.text,`${desk.capaianTertinggi} ${desk.capaianTerendah}`);
  const baris=lembarKetercapaianTp(session,'mtk').baris[0];
  assert.deepEqual([baris.optimal,baris.perlu],[[tp[0].id],[tp[1].id]],'centang tampil lagi saat dibuka');
  /* Generate otomatis tidak menimpa hasil centang guru. */
  generateAllReportDescriptions(session,'mtk');
  assert.equal(getReportDescription(session,'mtk',siswa[0].id).text,desk.text);
});

test('3. Satu TP tidak boleh Optimal sekaligus Perlu Peningkatan; nilai di luar 0-100 ditolak',()=>{
  const {session,siswa}=siapkan();
  const tp=daftarTpMapel(session,'mtk');
  assert.throws(()=>simpanKetercapaianTp(session,'mtk',[{studentId:siswa[0].id,nilai:'',optimal:[tp[0].id],perlu:[tp[0].id]}]),/tidak boleh dicentang Optimal sekaligus/);
  assert.throws(()=>simpanKetercapaianTp(session,'mtk',[{studentId:siswa[0].id,nilai:'101'}]),/0 sampai 100/);
  assert.throws(()=>simpanKetercapaianTp(session,'mtk',[{studentId:siswa[0].id,nilai:''}]),/Belum ada nilai/);
});

test('4. Deskripsi manual Capaian Tertinggi/Terendah, masing-masing paling banyak 700 huruf',()=>{
  const {session,siswa}=siapkan();
  simpanDeskripsiCapaian(session,'mtk',[{studentId:siswa[1].id,nilai:'78',tertinggi:'Ananda Bunga sangat baik dalam pecahan.',terendah:'Ananda Bunga perlu bimbingan dalam pengukuran.'}]);
  const desk=getReportDescription(session,'mtk',siswa[1].id);
  assert.equal(desk.text,'Ananda Bunga sangat baik dalam pecahan. Ananda Bunga perlu bimbingan dalam pengukuran.');
  assert.equal(getReportScore(session,'mtk',siswa[1].id).finalScore,78);
  assert.throws(()=>simpanDeskripsiCapaian(session,'mtk',[{studentId:siswa[1].id,tertinggi:'x'.repeat(MAKS_DESKRIPSI_CAPAIAN+1)}]),/melebihi 700 huruf/);
});

test('5. Kalimat dari centang tidak pernah melebihi batas 700 huruf per bagian',()=>{
  const panjang='memahami '+'konsep bilangan '.repeat(60);
  const k=kalimatKetercapaian({nama:'Andi',kategori:'BAIK',optimal:[panjang,panjang+'x'],perlu:[panjang]});
  assert.equal(MAKS_DESKRIPSI_CAPAIAN,700);
  assert.ok(k.tertinggi.length<=700&&k.terendah.length<=700);
});

test('6. Nilai Tersimpan: cek nilai dan deskripsi, lalu Hapus Semua per mapel',()=>{
  const {session,siswa}=siapkan();
  const tp=daftarTpMapel(session,'mtk');
  simpanKetercapaianTp(session,'mtk',[{studentId:siswa[0].id,nilai:'88',optimal:[tp[0].id],perlu:[]}]);
  const daftar=nilaiTersimpanMapel(session,'mtk');
  assert.equal(daftar[0].nilai,88);assert.equal(daftar[0].sumberNilai,'Manual');assert.ok(daftar[0].deskripsi);
  assert.equal(daftar[1].nilai,null);
  assert.equal(hapusDeskripsiTersimpanMapel(session,'mtk').dihapus,1);
  assert.equal(getReportDescription(session,'mtk',siswa[0].id),null);
  assert.equal(hapusNilaiTersimpanMapel(session,'mtk').dihapus,1);
  assert.equal(getReportScore(session,'mtk',siswa[0].id),null);
});
