import test from 'node:test';
import assert from 'node:assert/strict';
import { ACADEMIC_YEAR, SUBJECTS_DEFAULT } from '../src/data/constants.js';
import { generateCocurricularDescription } from '../src/data/cocurricular.js';
import { generateExtracurricularDescription, defaultExtracurricularActivities } from '../src/data/extracurricular-defaults.js';
import { getAssessmentSettings, saveAssessmentScores, saveAssessmentSettings } from '../src/services/assessment.js';
import { generateAttitudeDescription, attitudeEvidenceOptions, listStudentAttitudes, saveStudentAttitude } from '../src/services/attitudes.js';
import { saveAttendance } from '../src/services/attendance.js';
import { kategoriRapor } from '../src/services/cp-descriptions.js';
import { listCpButir, setCpButirActive } from '../src/services/cp-butir.js';
import { getReportDescription, saveReportDescription } from '../src/services/descriptions.js';
import { getLeger, getReportDocument } from '../src/services/documents.js';
import { getStudentCocurricular, listExtracurriculars, previewAllCocurricular, previewAllExtracurricular,
  saveAllCocurricular, saveAllExtracurricular, saveHomeroomNote, savePromotionStatus } from '../src/services/completeness.js';
import { fillAllIntracurricular, getStudentIntracurricularSelection } from '../src/services/intracurricular.js';
import { selaraskanRaporTersimpan, simpanNilaiManualDenganDeskripsi, simpanOtomatisMapelDenganDeskripsi } from '../src/services/report-bulk.js';
import { calculateReportScore, getReportScore } from '../src/services/report.js';
import { createStudent, updateStudent } from '../src/services/students.js';
import { invalidateDbCache } from '../src/services/storage.js';
import { saveSubjectMapping } from './helpers/penugasan.js';

/* AUDIT ALUR RAPOR DARI AWAL SAMPAI AKHIR (v1.4.15).

   Satu rombel dijalankan seperti guru sungguhan: siswa -> Butir CP -> Bobot & KKTP -> nilai
   Formatif, Harian, Praktik, Sumatif Lingkup Materi, Sumatif Akhir -> Simpan Otomatis -> deskripsi
   -> sikap, intrakurikuler, kokurikuler, ekstrakurikuler, absensi, catatan wali kelas, kenaikan
   kelas -> dokumen rapor. Di setiap langkah diperiksa bahwa angka dan kalimat saling sesuai,
   termasuk SESUDAH guru mengubah nilai, bobot, KKTP, atau nama siswa. */

const MAPEL=['agama','mtk','bindo','pjok'];
const KALIMAT={'SANGAT BAIK':/menunjukkan capaian penguasaan yang sangat baik/,'BAIK':/menunjukkan capaian yang baik/,
  'CUKUP':/capaian pemahaman yang cukup/,'PERLU BIMBINGAN':/perlu meningkatkan pemahaman/};

function siapkan(){
  const isi=new Map();
  globalThis.localStorage={getItem:k=>isi.has(k)?isi.get(k):null,setItem:(k,v)=>isi.set(k,String(v)),
    removeItem:k=>isi.delete(k),clear:()=>isi.clear()};
  invalidateDbCache();
  const s={role:'teacher',classId:'4B',academicYear:ACADEMIC_YEAR,semester:`Ganjil ${ACADEMIC_YEAR}`};
  saveSubjectMapping(s,SUBJECTS_DEFAULT.map((item,index)=>({...item,active:MAPEL.includes(item.id),order:index+1})));
  const data=[['Andi Pratama','L'],['Bunga Lestari','P'],['Citra Ayu','P'],['Dodi Saputra','L']];
  const murid=data.map(([name,gender],i)=>createStudent(s,{classId:'4B',nis:`40${i+1}`,nisn:`00${i+1}1234567`.slice(-10),name,gender,
    religion:'Islam',birthPlace:'Bekasi',birthDate:'2016-02-03',parentName:'Orang Tua',phone:'',address:'Jl. Satria',photo:''}));
  for(const id of MAPEL)listCpButir(s,id).slice(0,2).forEach(item=>setCpButirActive(s,id,item.id,true));
  return {s,murid};
}
/* Nilai lima komponen per murid: [formatif, harian, praktik, sumatif LM, sumatif akhir] */
const NILAI=[[95,92,96,94,98],[85,80,88,84,86],[75,72,78,70,74],[55,60,58,62,50]];
const KOMPONEN=['formative','daily','practice','scopeSummative','semesterSummative'];
function isiNilai(s,murid,subjectId,nilai=NILAI){
  KOMPONEN.forEach((tipe,k)=>saveAssessmentScores(s,subjectId,tipe,Object.fromEntries(murid.map((m,i)=>[m.id,nilai[i][k]]))));
}
function hitungManual(nilai,bobot){
  const total=KOMPONEN.reduce((sum,tipe,k)=>sum+nilai[k]*bobot[tipe],0);
  return Math.round(total/KOMPONEN.reduce((sum,tipe)=>sum+bobot[tipe],0));
}
const BOBOT={formative:30,daily:20,practice:20,scopeSummative:15,semesterSummative:15};

test('A. Nilai Akhir = rumus bobot persis, ketuntasan mengikuti KKTP',()=>{
  const {s,murid}=siapkan();
  saveAssessmentSettings(s,'mtk',{...BOBOT,kktp:75});
  isiNilai(s,murid,'mtk');
  murid.forEach((m,i)=>{
    const hasil=calculateReportScore(s,'mtk',m.id);
    assert.equal(hasil.finalScore,hitungManual(NILAI[i],BOBOT),`${m.name}`);
    assert.equal(hasil.completionStatus,'COMPLETE');
    assert.equal(hasil.masteryStatus,hasil.finalScore>=75?'TUNTAS':'BELUM TUNTAS');
  });
});

test('B. Bobot OFF = rata-rata polos; komponen kosong tidak dihitung nol',()=>{
  const {s,murid}=siapkan();
  saveAssessmentSettings(s,'mtk',{...BOBOT,kktp:75,useWeights:false});
  isiNilai(s,murid,'mtk');
  assert.equal(calculateReportScore(s,'mtk',murid[0].id).finalScore,Math.round(NILAI[0].reduce((a,b)=>a+b)/5));
  saveAssessmentSettings(s,'bindo',{...BOBOT,kktp:75});
  saveAssessmentScores(s,'bindo','formative',{[murid[0].id]:80});
  saveAssessmentScores(s,'bindo','practice',{[murid[0].id]:90});
  const sebagian=calculateReportScore(s,'bindo',murid[0].id);
  assert.equal(sebagian.finalScore,Math.round((80*30+90*20)/50));
  assert.equal(sebagian.completionStatus,'PARTIAL');
});

test('C. Simpan Otomatis: deskripsi setiap murid sesuai kategori nilainya menurut rubrik',()=>{
  const {s,murid}=siapkan();
  for(const id of MAPEL){saveAssessmentSettings(s,id,{...BOBOT,kktp:75});isiNilai(s,murid,id);simpanOtomatisMapelDenganDeskripsi(s,id);}
  for(const id of MAPEL)murid.forEach(m=>{
    const skor=getReportScore(s,id,m.id).finalScore;
    const kategori=kategoriRapor(skor,getAssessmentSettings(s,id).rubric);
    assert.match(getReportDescription(s,id,m.id).text,KALIMAT[kategori],`${id} ${m.name} ${skor} ${kategori}`);
    assert.match(getReportDescription(s,id,m.id).text,new RegExp(`^Ananda ${m.name} `));
  });
});

test('D. Nilai komponen diubah SESUDAH Simpan Otomatis: rapor dan deskripsinya ikut berubah',()=>{
  const {s,murid}=siapkan();
  saveAssessmentSettings(s,'mtk',{...BOBOT,kktp:75});isiNilai(s,murid,'mtk');simpanOtomatisMapelDenganDeskripsi(s,'mtk');
  assert.match(getReportDescription(s,'mtk',murid[3].id).text,KALIMAT['PERLU BIMBINGAN']);
  /* Dodi remedial: seluruh komponennya kini 92. */
  KOMPONEN.forEach(tipe=>saveAssessmentScores(s,'mtk',tipe,{[murid[3].id]:92}));
  const hasil=selaraskanRaporTersimpan(s);
  assert.equal(hasil.nilaiDiperbarui,1);
  assert.equal(getReportScore(s,'mtk',murid[3].id).finalScore,92);
  assert.equal(getReportScore(s,'mtk',murid[3].id).masteryStatus,'TUNTAS');
  assert.match(getReportDescription(s,'mtk',murid[3].id).text,KALIMAT['SANGAT BAIK']);
  assert.equal(getReportDocument(s,murid[3].id).subjects.find(row=>row.subject.id==='mtk').score,92,'dokumen rapor memakai nilai baru');
  assert.equal(selaraskanRaporTersimpan(s).nilaiDiperbarui,0,'pemanggilan kedua tidak mengubah apa pun');
});

test('E. Bobot dan KKTP diubah: Nilai Akhir dan status ketuntasan rapor menyesuaikan',()=>{
  const {s,murid}=siapkan();
  saveAssessmentSettings(s,'mtk',{...BOBOT,kktp:75});isiNilai(s,murid,'mtk');simpanOtomatisMapelDenganDeskripsi(s,'mtk');
  const bobotBaru={formative:10,daily:10,practice:10,scopeSummative:10,semesterSummative:60};
  saveAssessmentSettings(s,'mtk',{...bobotBaru,kktp:80});
  selaraskanRaporTersimpan(s);
  murid.forEach((m,i)=>{
    const r=getReportScore(s,'mtk',m.id);
    assert.equal(r.finalScore,hitungManual(NILAI[i],bobotBaru));
    assert.equal(r.kktp,80);
    assert.equal(r.masteryStatus,r.finalScore>=80?'TUNTAS':'BELUM TUNTAS');
  });
});

test('F. Override manual tetap angkanya, tetapi status ketuntasan mengikuti KKTP baru',()=>{
  const {s,murid}=siapkan();
  saveAssessmentSettings(s,'mtk',{...BOBOT,kktp:75});isiNilai(s,murid,'mtk');simpanOtomatisMapelDenganDeskripsi(s,'mtk');
  simpanNilaiManualDenganDeskripsi(s,[{subjectId:'mtk',studentId:murid[0].id,value:78}]);
  saveAssessmentSettings(s,'mtk',{...BOBOT,kktp:80});
  selaraskanRaporTersimpan(s);
  const r=getReportScore(s,'mtk',murid[0].id);
  assert.equal(r.finalScore,78);assert.equal(r.isManualOverride,true);
  assert.equal(r.masteryStatus,'BELUM TUNTAS');
});

test('G. Deskripsi yang disunting guru tidak ditimpa; guru diberi tahu bila kategorinya berpindah',()=>{
  const {s,murid}=siapkan();
  saveAssessmentSettings(s,'mtk',{...BOBOT,kktp:75});isiNilai(s,murid,'mtk');simpanOtomatisMapelDenganDeskripsi(s,'mtk');
  saveReportDescription(s,'mtk',murid[0].id,{text:'Kalimat khusus dari guru.'});
  KOMPONEN.forEach(tipe=>saveAssessmentScores(s,'mtk',tipe,{[murid[0].id]:60}));
  const hasil=selaraskanRaporTersimpan(s);
  assert.equal(getReportDescription(s,'mtk',murid[0].id).text,'Kalimat khusus dari guru.');
  assert.equal(hasil.deskripsi.perluDiperiksa.length,1);
});

test('H. Nama siswa dibetulkan: semua kalimat otomatis memakai nama baru',()=>{
  const {s,murid}=siapkan();
  saveAssessmentSettings(s,'mtk',{...BOBOT,kktp:75});isiNilai(s,murid,'mtk');simpanOtomatisMapelDenganDeskripsi(s,'mtk');
  const bukti=attitudeEvidenceOptions('independent')[0];
  saveStudentAttitude(s,murid[0].id,'independent',{level:'Berkembang Sesuai Harapan',behaviorEvidence:bukti});
  fillAllIntracurricular(s,{subjectId:'mtk',butirIds:listCpButir(s,'mtk').filter(b=>b.active).map(b=>b.id),predicate:'Baik'});
  updateStudent(s,murid[0].id,{name:'Andi Pratama Putra'});
  selaraskanRaporTersimpan(s);
  assert.match(getReportDescription(s,'mtk',murid[0].id).text,/^Ananda Andi Pratama Putra /);
  assert.match(listStudentAttitudes(s,murid[0].id).find(x=>x.dimensionId==='independent').description,/Andi Pratama Putra/);
  assert.match(getStudentIntracurricularSelection(s,murid[0].id,'mtk').description,/Andi Pratama Putra/);
  const ulang=selaraskanRaporTersimpan(s);
  assert.equal(ulang.nilaiDiperbarui,0,'pemanggilan kedua: tidak ada nilai yang ditulis ulang');
  assert.equal(ulang.deskripsi.diperbarui,0,'pemanggilan kedua: tidak ada deskripsi/sikap/intrakurikuler yang ditulis ulang');
});

test('I. Sikap: kalimat sesuai tingkat perkembangan dan dimensinya',()=>{
  const {s,murid}=siapkan();
  for(const level of ['Mulai Berkembang','Sedang Berkembang','Berkembang Sesuai Harapan','Berkembang Sangat Baik']){
    const bukti=attitudeEvidenceOptions('mutual-cooperation')[0];
    const simpan=saveStudentAttitude(s,murid[1].id,'mutual-cooperation',{level,behaviorEvidence:bukti});
    assert.equal(simpan.description,generateAttitudeDescription(murid[1].name,'mutual-cooperation',level,bukti));
    assert.match(simpan.description,new RegExp(`${level.toLowerCase()} dalam dimensi Gotong Royong`));
  }
});

test('J. Ekstrakurikuler dan Kokurikuler: kalimat sesuai predikat masing-masing murid',()=>{
  const {s,murid}=siapkan();
  const kegiatan=defaultExtracurricularActivities('4B')[0];
  const predikat={[murid[0].id]:'Sangat Baik',[murid[3].id]:'Perlu Bimbingan'};
  const susunEkskul=({student,predicate})=>generateExtracurricularDescription({studentName:student.name,activity:kegiatan,predicate,classId:'4B'});
  const ekskul=previewAllExtracurricular(s,{name:kegiatan.name,predicate:'Baik',predicates:predikat,describe:susunEkskul});
  saveAllExtracurricular(s,{name:kegiatan.name,rows:ekskul.rows});
  const sangat=listExtracurriculars(s,murid[0].id)[0],perlu=listExtracurriculars(s,murid[3].id)[0];
  assert.equal(sangat.predicate,'Sangat Baik');assert.equal(perlu.predicate,'Perlu Bimbingan');
  assert.notEqual(sangat.description,perlu.description.replace(murid[3].name,murid[0].name),'predikat berbeda, kalimat berbeda');
  assert.equal(perlu.description,susunEkskul({student:murid[3],predicate:'Perlu Bimbingan'}));
  const keg='Projek Penguatan Profil Pelajar Pancasila';
  const susunKoku=({student,activity,predicate,dimension})=>generateCocurricularDescription({studentName:student.name,activity,predicate,classId:'4B',dimension});
  const koku=previewAllCocurricular(s,{activity:keg,predicate:'Berkembang Sesuai Harapan',
    predicates:{[murid[2].id]:'Belum Berkembang'},describe:susunKoku});
  saveAllCocurricular(s,{activity:keg,rows:koku.rows});
  const catatan=getStudentCocurricular(s,murid[2].id);
  assert.equal(catatan.predicate,'Belum Berkembang');
  assert.match(catatan.description,/Belum Berkembang/);
  assert.match(getStudentCocurricular(s,murid[0].id).description,/Berkembang Sesuai Harapan/);
});

test('K. Alur penuh sampai dokumen rapor lengkap dan leger konsisten',()=>{
  const {s,murid}=siapkan();
  for(const id of MAPEL){saveAssessmentSettings(s,id,{...BOBOT,kktp:75});isiNilai(s,murid,id);simpanOtomatisMapelDenganDeskripsi(s,id);}
  const tanggal=['2026-07-14','2026-07-15','2026-07-16'];
  for(const t of tanggal)saveAttendance(s,t,Object.fromEntries(murid.map(m=>[m.id,'Hadir'])));
  murid.forEach(m=>{saveHomeroomNote(s,m.id,'Terus semangat belajar.');savePromotionStatus(s,m.id,'PROMOTED');});
  for(const m of murid){
    const dok=getReportDocument(s,m.id);
    assert.equal(dok.complete,true,`${m.name}: ${dok.missing.join(', ')}`);
    for(const baris of dok.subjects){
      const r=getReportScore(s,baris.subject.id,m.id);
      assert.equal(baris.score,r.finalScore);
      assert.equal(baris.masteryStatus,r.finalScore>=75?'TUNTAS':'BELUM TUNTAS');
      assert.match(baris.description,KALIMAT[kategoriRapor(r.finalScore,getAssessmentSettings(s,baris.subject.id).rubric)]);
    }
    assert.equal(dok.attendance.Hadir,3);
  }
  const leger=getLeger(s);
  leger.students.forEach(row=>row.scores.forEach(item=>assert.equal(item.score,getReportScore(s,item.subject.id,row.student.id).finalScore)));
});

test('L. Halaman: rapor diselaraskan saat dibuka; predikat/tingkat diganti membuat kalimat ikut berganti',async()=>{
  const { readFileSync } = await import('node:fs');
  const baca=p=>readFileSync(new URL(`../${p}`,import.meta.url),'utf8');
  const app=baca('src/app.js');
  assert.match(app,/selaraskanRaporTersimpan\(session\)/);
  for(const rute of ['report-input','print-report','print-ledger','print-supplement'])assert.match(app,new RegExp(`RUTE_RAPOR=new Set\\([^)]*'${rute}'`));
  const ekskul=baca('src/pages/extracurricular-input.js');
  assert.match(ekskul,/if\(!teks\|\|teks===susun\(student,predikatLama\)\)catatDraf\(susun\(student,predicate\)\)/);
  const koku=baca('src/pages/cocurricular-input.js');
  assert.match(koku,/ikutiPilihan\(predikatLama,dimensi\)/);
  assert.match(koku,/ikutiPilihan\(predicate,dimensiLama\)/);
  assert.match(baca('src/pages/attitudes.js'),/let otomatis=susun\(\);/,'kalimat sikap yang disunting guru tidak tertimpa saat tingkat diganti');
});
