import test from 'node:test';
import assert from 'node:assert/strict';
import { ACADEMIC_YEAR, SUBJECTS_DEFAULT } from '../src/data/constants.js';
import { createStudent } from '../src/services/students.js';
import { invalidateDbCache } from '../src/services/storage.js';
import { getReportDescription } from '../src/services/descriptions.js';
import { getReportScore, saveManualReportScoresBulk } from '../src/services/report.js';
import { selaraskanRaporTersimpan, simpanNilaiManualDenganDeskripsi } from '../src/services/report-bulk.js';
import { daftarTpMapel, lembarKetercapaianTp, simpanDeskripsiCapaian, simpanKetercapaianTp } from '../src/services/ketercapaian-tp.js';
import { saveSubjectMapping } from './helpers/penugasan.js';

/* LAPORAN PEMILIK (v1.5.25): "ketika sudah di input manual nilainya kemudian sudah saya pilih
   kesemua TP-nya kok sebagian ada gak berubah deskripsinya".

   Penyebab: Simpan pada tab Nilai & TP melewati siswa yang centangnya sama dengan yang tersimpan,
   dan perubahan nilai lewat Input Manual tidak pernah memperbarui kalimat dari centang TP
   (statusnya EDITED). Siswa yang centangnya sudah lengkap sebelumnya tetap memakai tingkat
   penguasaan lama ("cukup" padahal nilainya kini 95). */

function siapkan(){
  const nilai=new Map();
  globalThis.localStorage={getItem:k=>nilai.has(k)?nilai.get(k):null,setItem:(k,v)=>nilai.set(k,String(v)),removeItem:k=>nilai.delete(k),clear:()=>nilai.clear()};
  invalidateDbCache();
  const session={role:'teacher',classId:'4D',academicYear:ACADEMIC_YEAR,semester:`Ganjil ${ACADEMIC_YEAR}`};
  saveSubjectMapping(session,SUBJECTS_DEFAULT.map((item,index)=>({...item,active:true,order:index+1})));
  const siswa=['Andi','Bunga','Citra'].map((name,i)=>createStudent(session,{classId:'4D',nis:`10${i}`,nisn:`00000000${i}`,name,gender:'L',religion:'Islam',photo:''}));
  return {session,siswa,tp:daftarTpMapel(session,'mtk')};
}
const semua=tp=>tp.map(item=>item.id);
/* Persis seperti tombol Simpan Data Nilai: setiap siswa dikirim dengan centang yang tampil. */
function simpanSemuaCentang(session,siswa,tp,nilai={}){
  return simpanKetercapaianTp(session,'mtk',siswa.map(s=>({studentId:s.id,nilai:nilai[s.id]??'',optimal:semua(tp),perlu:[]})));
}

test('A. Reproduksi: nilai diubah lewat Input Manual, semua TP dicentang lagi -> SEMUA deskripsi ikut nilai baru',()=>{
  const {session,siswa,tp}=siapkan();
  /* Dulu: Andi & Bunga sudah dicentang semua TP dengan nilai 75 (cukup); Citra belum dicentang. */
  simpanKetercapaianTp(session,'mtk',[
    {studentId:siswa[0].id,nilai:'75',optimal:semua(tp),perlu:[]},
    {studentId:siswa[1].id,nilai:'75',optimal:semua(tp),perlu:[]},
    {studentId:siswa[2].id,nilai:'75',optimal:[],perlu:[]}]);
  assert.match(getReportDescription(session,'mtk',siswa[0].id).text,/penguasaan yang cukup/);
  /* Nilai diinput manual menjadi 95. */
  simpanNilaiManualDenganDeskripsi(session,siswa.map(s=>({subjectId:'mtk',studentId:s.id,value:95})));
  /* Guru mencentang semua TP untuk semua siswa lalu Simpan. */
  simpanSemuaCentang(session,siswa,tp);
  for(const s of siswa){
    assert.equal(getReportScore(session,'mtk',s.id).finalScore,95);
    const desk=getReportDescription(session,'mtk',s.id);
    assert.match(desk.text,new RegExp(`^Ananda ${s.name} menunjukkan penguasaan yang sangat baik dalam `),`${s.name}: ${desk.text}`);
  }
});

test('B. Nilai diubah lewat Input Manual saja: kalimat dari centang TP langsung menyesuaikan',()=>{
  const {session,siswa,tp}=siapkan();
  simpanSemuaCentang(session,siswa,tp,Object.fromEntries(siswa.map(s=>[s.id,'75'])));
  const hasil=simpanNilaiManualDenganDeskripsi(session,[{subjectId:'mtk',studentId:siswa[0].id,value:95}]);
  assert.match(getReportDescription(session,'mtk',siswa[0].id).text,/penguasaan yang sangat baik/);
  assert.match(getReportDescription(session,'mtk',siswa[1].id).text,/penguasaan yang cukup/,'siswa lain tidak berubah');
  assert.equal(hasil.deskripsi.perluDiperiksa.length,0,'tidak lagi diminta memeriksa manual');
  assert.ok(hasil.deskripsi.diperbarui>=1);
});

test('C. Data lama yang sudah terlanjur tidak cocok dibetulkan saat halaman rapor dibuka',()=>{
  const {session,siswa,tp}=siapkan();
  simpanSemuaCentang(session,siswa,tp,Object.fromEntries(siswa.map(s=>[s.id,'75'])));
  /* Keadaan peninggalan versi lama: nilai sudah 95 tetapi kalimatnya masih "cukup". */
  saveManualReportScoresBulk(session,[{subjectId:'mtk',studentId:siswa[0].id,value:95}]);
  assert.match(getReportDescription(session,'mtk',siswa[0].id).text,/penguasaan yang cukup/);
  selaraskanRaporTersimpan(session);
  assert.match(getReportDescription(session,'mtk',siswa[0].id).text,/penguasaan yang sangat baik/);
  assert.match(getReportDescription(session,'mtk',siswa[1].id).text,/penguasaan yang cukup/);
});

test('D. Deskripsi yang ditulis sendiri guru tetap dijaga bila centang dan nilai tidak diubah',()=>{
  const {session,siswa,tp}=siapkan();
  simpanSemuaCentang(session,siswa,tp,Object.fromEntries(siswa.map(s=>[s.id,'80'])));
  simpanDeskripsiCapaian(session,'mtk',[{studentId:siswa[0].id,nilai:'',tertinggi:'Tulisan guru sendiri.',terendah:''}]);
  const hasil=simpanSemuaCentang(session,siswa,tp);
  assert.equal(getReportDescription(session,'mtk',siswa[0].id).text,'Tulisan guru sendiri.');
  assert.deepEqual(hasil,{nilai:0,deskripsi:0,terkunci:0,sudahSesuai:true},'tidak ada yang perlu ditulis ulang, tanpa pesan galat');
  /* Nilai diubah lewat Input Manual: tulisan guru tetap. */
  simpanNilaiManualDenganDeskripsi(session,[{subjectId:'mtk',studentId:siswa[0].id,value:95}]);
  assert.equal(getReportDescription(session,'mtk',siswa[0].id).text,'Tulisan guru sendiri.');
});

test('E. Centang diubah tetap menyusun ulang kalimat; centang tampil lagi saat dibuka',()=>{
  const {session,siswa,tp}=siapkan();
  simpanSemuaCentang(session,siswa,tp,Object.fromEntries(siswa.map(s=>[s.id,'90'])));
  simpanKetercapaianTp(session,'mtk',[{studentId:siswa[0].id,nilai:'',optimal:[tp[0].id],perlu:[tp[1].id]}]);
  const desk=getReportDescription(session,'mtk',siswa[0].id);
  assert.match(desk.text,/perlu bimbingan dalam /);
  const baris=lembarKetercapaianTp(session,'mtk').baris.find(b=>b.studentId===siswa[0].id);
  assert.deepEqual([baris.optimal,baris.perlu],[[tp[0].id],[tp[1].id]]);
});

test('F. Nilai di bawah rentang Cukup tidak lagi tertulis "penguasaan yang baik"',()=>{
  const {session,siswa,tp}=siapkan();
  simpanKetercapaianTp(session,'mtk',[{studentId:siswa[0].id,nilai:'60',optimal:semua(tp),perlu:[]}]);
  const teks=getReportDescription(session,'mtk',siswa[0].id).text;
  assert.doesNotMatch(teks,/penguasaan yang baik/);
  assert.match(teks,/penguasaan yang mulai berkembang/);
});

test('G. Tombol Simpan Data Nilai mengirim centang yang tampil untuk SETIAP siswa (tidak dibuang bila sama)',async()=>{
  const { readFileSync }=await import('node:fs');
  const kode=readFileSync(new URL('../src/pages/reports.js',import.meta.url),'utf8');
  assert.match(kode,/return \{studentId:row\.studentId,nilai,optimal:cek\('optimal'\),perlu:cek\('perlu'\)\};/);
  assert.doesNotMatch(kode,/optimal:berubah\?optimal:\[\]/);
  assert.match(kode,/hasil\.sudahSesuai/);
});

/* LAPORAN PEMILIK (v1.5.25, halaman KKTP): rubrik diubah (Cukup 65-79, Perlu Bimbingan 0-64)
   lalu disimpan, tetapi yang tampil lagi angka bawaan dan deskripsi tidak ikut berubah. */
test('H. Rubrik/KKTP baru: deskripsi otomatis DAN dari centang TP mengikuti kategori barunya',async()=>{
  const { saveAssessmentSettings, getAssessmentSettings }=await import('../src/services/assessment.js');
  const {session,siswa,tp}=siapkan();
  simpanKetercapaianTp(session,'mtk',[{studentId:siswa[0].id,nilai:'65',optimal:semua(tp),perlu:[]}]);
  simpanNilaiManualDenganDeskripsi(session,[{subjectId:'mtk',studentId:siswa[1].id,value:65},{subjectId:'mtk',studentId:siswa[2].id,value:64}]);
  assert.match(getReportDescription(session,'mtk',siswa[0].id).text,/mulai berkembang/,'65 masih Perlu Bimbingan pada rubrik bawaan');
  assert.match(getReportDescription(session,'mtk',siswa[1].id).text,/perlu meningkatkan/);
  const lama=getAssessmentSettings(session,'mtk');
  saveAssessmentSettings(session,'mtk',{...lama,kktp:65,rubric:[
    {category:'SANGAT BAIK',min:90,max:100},{category:'BAIK',min:80,max:89},
    {category:'CUKUP',min:65,max:79},{category:'PERLU BIMBINGAN',min:0,max:64}]});
  const hasil=selaraskanRaporTersimpan(session);
  assert.match(getReportDescription(session,'mtk',siswa[0].id).text,/penguasaan yang cukup/,'centang TP');
  assert.match(getReportDescription(session,'mtk',siswa[1].id).text,/cukup/,'otomatis 65 -> Cukup');
  assert.match(getReportDescription(session,'mtk',siswa[2].id).text,/perlu meningkatkan/,'64 tetap Perlu Bimbingan');
  assert.equal(hasil.deskripsi.perluDiperiksa.length,0,'tidak ada peringatan "Butir CP aktif sudah diganti" yang keliru');
});

test('I. Deskripsi dari sebagian TP tidak dilaporkan memakai CP lama',()=>{
  const {session,siswa,tp}=siapkan();
  simpanKetercapaianTp(session,'mtk',[{studentId:siswa[0].id,nilai:'85',optimal:[tp[0].id],perlu:[]}]);
  const hasil=selaraskanRaporTersimpan(session);
  assert.equal(hasil.deskripsi.perluDiperiksa.filter(item=>item.jenis==='cp').length,0);
});

test('J. Halaman KKTP mengingat mapel yang disunting dan langsung menyelaraskan deskripsi saat Simpan',async()=>{
  const { readFileSync }=await import('node:fs');
  const kode=readFileSync(new URL('../src/pages/weights.js',import.meta.url),'utf8');
  assert.match(kode,/mapelTerakhir\.set\(kunciMapelTerakhir\(session\),subjectId\)/);
  assert.match(kode,/subject\.id===subjectId\?'selected':''/);
  assert.match(kode,/selaraskanRaporTersimpan\(session\)/);
});
