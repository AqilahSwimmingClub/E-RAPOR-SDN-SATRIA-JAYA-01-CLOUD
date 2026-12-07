/* MASUK NILAI RAPOR TIDAK TERSENDAT SETELAH CP/TP DIGANTI (v1.4.48).

   Keluhan pemilik: setelah mengganti CP/TP di Capaian Pembelajaran, membuka Nilai Rapor
   tersendat lama. Penyebabnya setiap deskripsi yang berubah disimpan sendiri-sendiri, dan
   setiap simpanan menulis ulang seluruh database. Test ini menghitung jumlah penulisan supaya
   masalah itu tidak kembali. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { ACADEMIC_YEAR, SUBJECTS_DEFAULT } from '../src/data/constants.js';
import { aturTpSemester, listCpButirForSemester, listTpSekolah } from '../src/services/cp-butir.js';
import { generateAllReportDescriptions, getReportDescription, lockReportDescription } from '../src/services/descriptions.js';
import { saveAssessmentScores, saveAssessmentSettings } from '../src/services/assessment.js';
import { saveAllAutomaticReports, selaraskanRaporTersimpan } from '../src/services/report-bulk.js';
import { saveAllIntracurricular, previewAllIntracurricular } from '../src/services/intracurricular.js';
import { listStudentIntracurricular } from '../src/services/completeness.js';
import { createStudent } from '../src/services/students.js';
import { invalidateDbCache, loadDb, satuTulis, updateDb } from '../src/services/storage.js';
import { pakaiTpBawaan } from '../src/services/tp-semester.js';
import { saveSubjectMapping } from './helpers/penugasan.js';

let tulis=0;
function siapkan(){
  const isi=new Map();tulis=0;
  globalThis.localStorage={getItem:k=>isi.has(k)?isi.get(k):null,setItem:(k,v)=>{tulis+=1;isi.set(k,String(v));},removeItem:k=>isi.delete(k),clear:()=>isi.clear()};
  invalidateDbCache();
  const s={role:'teacher',classId:'5B',academicYear:ACADEMIC_YEAR,semester:`Ganjil ${ACADEMIC_YEAR}`};
  saveSubjectMapping(s,SUBJECTS_DEFAULT.map((x,i)=>({...x,active:x.id!=='agama_kristen',order:i+1})));
  return s;
}
const MAPEL=['mtk','bindo','ipas','pancasila'];
function kelasBernilai(s,jumlah=12){
  const murid=[];
  for(let i=0;i<jumlah;i+=1)murid.push(createStudent(s,{classId:'5B',nis:`5${i}`,nisn:`00000005${String(i).padStart(2,'0')}`,name:`Murid ${i+1}`,gender:i%2?'P':'L',religion:'Islam',photo:''}));
  for(const id of MAPEL){
    saveAssessmentSettings(s,id,{formative:30,daily:20,practice:20,scopeSummative:15,semesterSummative:15,kktp:75});
    for(const t of ['formative','daily','practice','scopeSummative','semesterSummative'])
      saveAssessmentScores(s,id,t,Object.fromEntries(murid.map((m,i)=>[m.id,60+i*3])));
  }
  saveAllAutomaticReports(s);
  return murid;
}

test('A. satuTulis: banyak updateDb ditulis sekali, dan loadDb di dalamnya melihat perubahan sebelumnya',()=>{
  siapkan();
  const awal=tulis;
  const hasil=satuTulis(()=>{
    for(let i=0;i<20;i+=1)updateDb(db=>{db.cobaSatuTulis=(db.cobaSatuTulis||0)+1;return db;});
    return loadDb().cobaSatuTulis;
  });
  assert.equal(hasil,20);
  assert.equal(tulis-awal,1);
  invalidateDbCache();
  assert.equal(loadDb().cobaSatuTulis,20);
});

test('B. satuTulis: galat di tengah tidak membuang simpanan sebelumnya; tanpa perubahan tidak menulis',()=>{
  siapkan();
  assert.throws(()=>satuTulis(()=>{updateDb(db=>{db.sebelumGalat=true;return db;});throw new Error('gagal');}),/gagal/);
  invalidateDbCache();
  assert.equal(loadDb().sebelumGalat,true);
  const awal=tulis;
  satuTulis(()=>loadDb());
  assert.equal(tulis,awal);
  /* Bersarang: hanya yang terluar menulis. */
  satuTulis(()=>satuTulis(()=>updateDb(db=>{db.bersarang=1;return db;})));
  assert.equal(tulis,awal+1);
});

test('C. Setelah TP diganti, membuka rapor menulis database SEKALI untuk seluruh deskripsi',()=>{
  const s=siapkan();
  const murid=kelasBernilai(s);
  const lama=getReportDescription(s,'mtk',murid[0].id).text;
  pakaiTpBawaan(s);
  const awal=tulis;
  const hasil=selaraskanRaporTersimpan(s);
  assert.equal(tulis-awal,1,'satu kali tulis');
  assert.ok(hasil.deskripsi.diperbarui>=MAPEL.length*murid.length,`diperbarui ${hasil.deskripsi.diperbarui}`);
  const baru=getReportDescription(s,'mtk',murid[0].id);
  assert.notEqual(baru.text,lama);
  assert.equal(baru.status,'AUTO');
  assert.ok(listCpButirForSemester(s,'mtk').some(tp=>baru.text.toLowerCase().includes(tp.name.toLowerCase().slice(0,30))));
  assert.deepEqual(baru.butirRapor.length>0,true);
  /* Dibuka lagi tanpa perubahan: tidak menulis apa pun. */
  const kedua=tulis;
  assert.equal(selaraskanRaporTersimpan(s).deskripsi.diperbarui,0);
  assert.equal(tulis,kedua);
});

test('D. Deskripsi terkunci tetap tidak tersentuh oleh penulisan massal',()=>{
  const s=siapkan();
  const murid=kelasBernilai(s,4);
  const terkunci=lockReportDescription(s,'mtk',murid[1].id);
  pakaiTpBawaan(s);
  const hasil=selaraskanRaporTersimpan(s);
  assert.equal(getReportDescription(s,'mtk',murid[1].id).text,terkunci.text);
  assert.equal(getReportDescription(s,'mtk',murid[1].id).locked,true);
  assert.ok(hasil.deskripsi.perluDiperiksa.some(item=>item.studentId===murid[1].id));
  /* Generate semua siswa juga menulis sekali dan melewati yang terkunci. */
  const awal=tulis;
  const gen=generateAllReportDescriptions(s,'mtk',{overwriteEdited:true});
  assert.equal(tulis-awal,1);
  assert.equal(gen.terisi,3);
  assert.equal(getReportDescription(s,'mtk',murid[1].id).text,terkunci.text);
});

test('E. Intrakurikuler: Simpan Semua dan penyesuaian setelah kalimat TP diubah, masing-masing satu tulis',()=>{
  const s=siapkan();
  const murid=kelasBernilai(s,6);
  pakaiTpBawaan(s);selaraskanRaporTersimpan(s);
  const tp=listCpButirForSemester(s,'mtk');
  const pratinjau=previewAllIntracurricular(s,{subjectId:'mtk',butirIds:[tp[0].id],predicate:'Baik'});
  let awal=tulis;
  const simpan=saveAllIntracurricular(s,{subjectId:'mtk',rows:pratinjau.rows});
  assert.equal(simpan.tersimpan,murid.length);
  assert.equal(tulis-awal,1);
  const daftar=listTpSekolah(s,'mtk',{tpSemester:1}).filter(x=>x.active!==false).map(x=>x.name);
  daftar[0]=`${daftar[0]} dengan teliti`;
  aturTpSemester(s,'mtk',1,daftar);
  awal=tulis;
  selaraskanRaporTersimpan(s);
  assert.equal(tulis-awal,1);
  const intra=listStudentIntracurricular(s,murid[0].id).find(item=>item.subjectId==='mtk');
  assert.match(intra.description,/dengan teliti/);
});

test('F. satuTulis: mutator yang gagal di tengah jalan tidak meninggalkan setengah perubahan',()=>{
  siapkan();
  satuTulis(()=>{
    updateDb(db=>{db.reportDescriptions=db.reportDescriptions||{};db.reportDescriptions.utuh={text:'A'};return db;});
    try{
      updateDb(db=>{db.reportDescriptions.setengah={text:'B'};db.barangBaru=1;throw new Error('gagal di tengah');});
    }catch{/* ditangkap pemanggil, seperti loop penyelarasan */}
    updateDb(db=>{db.reportDescriptions.sesudah={text:'C'};return db;});
  });
  invalidateDbCache();
  const db=loadDb();
  assert.equal(db.reportDescriptions.utuh.text,'A');
  assert.equal(db.reportDescriptions.sesudah.text,'C');
  assert.equal(db.reportDescriptions.setengah,undefined);
  assert.equal(db.barangBaru,undefined);
});
