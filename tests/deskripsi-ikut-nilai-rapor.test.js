import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ACADEMIC_YEAR, SUBJECTS_DEFAULT } from '../src/data/constants.js';
import { listCpButir, setCpButirActive, deactivateAllCpButir } from '../src/services/cp-butir.js';
import { getReportDescription, lockReportDescription, saveReportDescription } from '../src/services/descriptions.js';
import { previewReportImport, reportTemplateCsv } from '../src/services/report-import.js';
import { ringkasanDeskripsi, simpanImportNilaiDenganDeskripsi,
  simpanNilaiManualDenganDeskripsi } from '../src/services/report-bulk.js';
import { getReportScore } from '../src/services/report.js';
import { createStudent } from '../src/services/students.js';
import { invalidateDbCache } from '../src/services/storage.js';
import { saveSubjectMapping } from './helpers/penugasan.js';

/* DESKRIPSI RAPOR IKUT BERUBAH SAAT NILAI RAPOR BERUBAH (v1.4.8).

   Nilai yang diubah lewat Input Manual atau Import Nilai Rapor langsung memperbarui kalimat
   deskripsi tanpa guru menekan Generate. Deskripsi yang disunting atau dikunci guru tidak
   pernah ditimpa; bila kategorinya berpindah, guru diberi tahu. */

function siapkan(){
  const nilai=new Map();
  globalThis.localStorage={getItem:k=>nilai.has(k)?nilai.get(k):null,setItem:(k,v)=>nilai.set(k,String(v)),
    removeItem:k=>nilai.delete(k),clear:()=>nilai.clear()};
  invalidateDbCache();
  const session={role:'teacher',classId:'4B',academicYear:ACADEMIC_YEAR,semester:`Ganjil ${ACADEMIC_YEAR}`};
  saveSubjectMapping(session,SUBJECTS_DEFAULT.map((item,index)=>({...item,active:['mtk','bindo'].includes(item.id),order:index+1})));
  const andi=createStudent(session,{classId:'4B',nis:'1',nisn:'7700000001',name:'Andi',gender:'L',photo:''});
  const bunga=createStudent(session,{classId:'4B',nis:'2',nisn:'7700000002',name:'Bunga',gender:'P',photo:''});
  listCpButir(session,'mtk').slice(0,2).forEach(item=>setCpButirActive(session,'mtk',item.id,true));
  return {session,andi,bunga};
}
const teks=(s,id,mapel='mtk')=>getReportDescription(s,mapel,id)?.text||'';
function importCsv(session,subjectId,nilaiPerBaris){
  const csv=reportTemplateCsv(session,subjectId).split(/\r?\n/)
    .map((baris,i)=>{if(i===0||nilaiPerBaris[i-1]===undefined)return baris;const sel=baris.split(',');sel[4]=nilaiPerBaris[i-1];return sel.join(',');}).join('\n');
  return simpanImportNilaiDenganDeskripsi(session,previewReportImport(session,subjectId,csv));
}

test('1. Import nilai langsung membuat deskripsi sesuai kategori, tanpa Generate',()=>{
  const {session,andi,bunga}=siapkan();
  const hasil=importCsv(session,'mtk',[95,60]);
  assert.equal(hasil.hasilSimpan.length,2);
  assert.equal(hasil.deskripsi.diperbarui,2);
  assert.match(teks(session,andi.id),/^Ananda Andi menunjukkan capaian penguasaan yang sangat baik/);
  assert.match(teks(session,bunga.id),/^Ananda Bunga perlu meningkatkan pemahaman/);
});

test('2. Import ulang dengan nilai berbeda mengganti kalimat lama',()=>{
  const {session,andi,bunga}=siapkan();
  importCsv(session,'mtk',[95,60]);
  const hasil=importCsv(session,'mtk',[60,85]);
  assert.equal(hasil.deskripsi.diperbarui,2);
  assert.match(teks(session,andi.id),/perlu meningkatkan/);
  assert.match(teks(session,bunga.id),/menunjukkan capaian yang baik/);
});

test('3. Input manual (diketik) juga langsung memperbarui deskripsi',()=>{
  const {session,andi}=siapkan();
  simpanNilaiManualDenganDeskripsi(session,[{subjectId:'mtk',studentId:andi.id,value:'92'}]);
  assert.match(teks(session,andi.id),/sangat baik/);
  const hasil=simpanNilaiManualDenganDeskripsi(session,[{subjectId:'mtk',studentId:andi.id,value:'77'}]);
  assert.equal(getReportScore(session,'mtk',andi.id).finalScore,77);
  assert.equal(hasil.deskripsi.diperbarui,1);
  assert.match(teks(session,andi.id),/capaian pemahaman yang cukup/);
});

test('4. Nilai berubah dalam kategori yang sama: kalimat tetap, tidak dihitung sebagai perubahan',()=>{
  const {session,andi}=siapkan();
  simpanNilaiManualDenganDeskripsi(session,[{subjectId:'mtk',studentId:andi.id,value:'91'}]);
  const sebelum=teks(session,andi.id);
  const hasil=simpanNilaiManualDenganDeskripsi(session,[{subjectId:'mtk',studentId:andi.id,value:'98'}]);
  assert.equal(teks(session,andi.id),sebelum);
  assert.equal(hasil.deskripsi.diperbarui,0);
});

test('5. Deskripsi yang DIEDIT guru tidak ditimpa, tetapi dilaporkan bila kategorinya berubah',()=>{
  const {session,andi}=siapkan();
  simpanNilaiManualDenganDeskripsi(session,[{subjectId:'mtk',studentId:andi.id,value:'95'}]);
  saveReportDescription(session,'mtk',andi.id,{text:'Kalimat tulisan guru sendiri.'});
  const hasil=simpanNilaiManualDenganDeskripsi(session,[{subjectId:'mtk',studentId:andi.id,value:'60'}]);
  assert.equal(teks(session,andi.id),'Kalimat tulisan guru sendiri.');
  assert.equal(hasil.deskripsi.perluDiperiksa.length,1);
  assert.equal(hasil.deskripsi.perluDiperiksa[0].alasan,'deskripsi diedit guru');
  assert.equal(hasil.deskripsi.perluDiperiksa[0].kategoriBaru,'PERLU BIMBINGAN');
  assert.match(ringkasanDeskripsi(hasil.deskripsi).join(' '),/Periksa deskripsi Andi/);
});

test('6. Deskripsi yang DIKUNCI tidak pernah berubah, dan dilaporkan',()=>{
  const {session,andi}=siapkan();
  simpanNilaiManualDenganDeskripsi(session,[{subjectId:'mtk',studentId:andi.id,value:'95'}]);
  lockReportDescription(session,'mtk',andi.id);
  const terkunci=teks(session,andi.id);
  const hasil=simpanNilaiManualDenganDeskripsi(session,[{subjectId:'mtk',studentId:andi.id,value:'60'}]);
  assert.equal(teks(session,andi.id),terkunci);
  assert.equal(hasil.deskripsi.perluDiperiksa[0].alasan,'deskripsi terkunci');
});

test('7. Diedit tetapi kategori tidak berubah: tidak ada peringatan',()=>{
  const {session,andi}=siapkan();
  simpanNilaiManualDenganDeskripsi(session,[{subjectId:'mtk',studentId:andi.id,value:'95'}]);
  saveReportDescription(session,'mtk',andi.id,{text:'Kalimat guru.'});
  const hasil=simpanNilaiManualDenganDeskripsi(session,[{subjectId:'mtk',studentId:andi.id,value:'92'}]);
  assert.deepEqual(hasil.deskripsi.perluDiperiksa,[]);
});

test('8. Mapel tanpa Butir CP aktif: nilai tetap tersimpan, kegagalan deskripsi dilaporkan',()=>{
  const {session,andi}=siapkan();
  deactivateAllCpButir(session,'mtk');
  const hasil=simpanNilaiManualDenganDeskripsi(session,[{subjectId:'mtk',studentId:andi.id,value:'88'}]);
  assert.equal(getReportScore(session,'mtk',andi.id).finalScore,88);
  assert.equal(hasil.deskripsi.gagal.length,1);
  assert.match(ringkasanDeskripsi(hasil.deskripsi).join(' '),/deskripsi belum dapat dibuat/);
});

test('9. Hanya mapel yang disimpan yang tersentuh; murid lain tidak dibuatkan kalimat palsu',()=>{
  const {session,andi,bunga}=siapkan();
  listCpButir(session,'bindo').slice(0,1).forEach(item=>setCpButirActive(session,'bindo',item.id,true));
  simpanNilaiManualDenganDeskripsi(session,[{subjectId:'mtk',studentId:andi.id,value:'90'}]);
  assert.equal(teks(session,andi.id,'bindo'),'','mapel lain tidak tersentuh');
  assert.equal(teks(session,bunga.id),'','murid tanpa nilai tidak dibuatkan deskripsi');
});

test('10. Halaman Nilai Rapor memakai pembungkus untuk ketiga tombol simpan',()=>{
  const page=readFileSync(new URL('../src/pages/reports.js',import.meta.url),'utf8');
  assert.match(page,/simpanNilaiManualDenganDeskripsi\(session,/);
  assert.match(page,/simpanImportNilaiDenganDeskripsi\(session,preview\)/);
  assert.match(page,/simpanOtomatisMapelDenganDeskripsi\(session,subjectId\)/);
  assert.doesNotMatch(page,/commitReportImport\(|saveManualReportScoresBulk\(|saveAutomaticReportScores\(/);
});
