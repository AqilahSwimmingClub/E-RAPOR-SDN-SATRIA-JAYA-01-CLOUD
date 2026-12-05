import test from 'node:test';
import assert from 'node:assert/strict';
import { ACADEMIC_YEAR, SUBJECTS_DEFAULT } from '../src/data/constants.js';
import { deactivateAllCpButir, listCpButir, setCpButirActive } from '../src/services/cp-butir.js';
import { deskripsiCpBerubah, getReportDescription, lockReportDescription, saveReportDescription,
  generateReportDescription } from '../src/services/descriptions.js';
import { getReportDocument } from '../src/services/documents.js';
import { saveAssessmentScores, saveAssessmentSettings } from '../src/services/assessment.js';
import { fillAllIntracurricular } from '../src/services/intracurricular.js';
import { ringkasanDeskripsi, selaraskanRaporTersimpan, simpanOtomatisMapelDenganDeskripsi } from '../src/services/report-bulk.js';
import { getReportScore } from '../src/services/report.js';
import { createStudent } from '../src/services/students.js';
import { invalidateDbCache, updateDb } from '../src/services/storage.js';
import { saveSubjectMapping } from './helpers/penugasan.js';

/* SALAH AKTIFKAN BUTIR CP, LALU DIGANTI (v1.4.22).

   Pertanyaan pemilik: rapor dan nilai sudah jadi dengan satu CP aktif, ternyata CP-nya salah;
   CP itu dinonaktifkan dan CP pengganti diaktifkan. Apakah deskripsinya ikut berganti?
   - Deskripsi OTOMATIS: ya, disusun ulang dengan CP pengganti; nilai tidak berubah.
   - Deskripsi yang DIEDIT/DIKUNCI guru: tidak diubah, tetapi guru diingatkan dan diberi tanda.
   - Intrakurikuler yang memakai CP lama: guru diingatkan untuk memilih ulang. */

function siapkan(){
  const isi=new Map();
  globalThis.localStorage={getItem:k=>isi.has(k)?isi.get(k):null,setItem:(k,v)=>isi.set(k,String(v)),removeItem:k=>isi.delete(k),clear:()=>isi.clear()};
  invalidateDbCache();
  const s={role:'teacher',classId:'5B',academicYear:ACADEMIC_YEAR,semester:`Ganjil ${ACADEMIC_YEAR}`};
  saveSubjectMapping(s,SUBJECTS_DEFAULT.map((x,i)=>({...x,active:['agama','mtk'].includes(x.id),order:i+1})));
  const a=createStudent(s,{classId:'5B',nis:'1',nisn:'0000000001',name:'Andi Pratama',gender:'L',religion:'Islam',photo:''});
  const b=createStudent(s,{classId:'5B',nis:'2',nisn:'0000000002',name:'Bunga Lestari',gender:'P',religion:'Islam',photo:''});
  deactivateAllCpButir(s,'mtk');
  const butir=listCpButir(s,'mtk');const salah=butir[0],benar=butir[5];
  setCpButirActive(s,'mtk',salah.id,true);
  saveAssessmentSettings(s,'mtk',{formative:30,daily:20,practice:20,scopeSummative:15,semesterSummative:15,kktp:75});
  for(const t of ['formative','daily','practice','scopeSummative','semesterSummative'])saveAssessmentScores(s,'mtk',t,{[a.id]:92,[b.id]:80});
  simpanOtomatisMapelDenganDeskripsi(s,'mtk');
  return {s,a,b,salah,benar};
}
function ganti(s,salah,benar){setCpButirActive(s,'mtk',salah.id,false);setCpButirActive(s,'mtk',benar.id,true);}

test('1. Deskripsi otomatis berganti ke CP pengganti; nilai dan dokumen rapor konsisten',()=>{
  const {s,a,salah,benar}=siapkan();
  assert.ok(getReportDescription(s,'mtk',a.id).text.includes(salah.teori));
  ganti(s,salah,benar);
  selaraskanRaporTersimpan(s);
  const teks=getReportDescription(s,'mtk',a.id).text;
  assert.ok(teks.includes(benar.teori),teks);assert.ok(!teks.includes(salah.teori));
  assert.match(teks,/sangat baik/);
  assert.equal(getReportScore(s,'mtk',a.id).finalScore,92);
  assert.equal(getReportDocument(s,a.id).subjects.find(r=>r.subject.id==='mtk').description,teks);
  assert.equal(deskripsiCpBerubah(s,'mtk',getReportDescription(s,'mtk',a.id)),false);
});

test('2. Deskripsi diedit/dikunci tidak diubah, tetapi guru diingatkan dan diberi tanda',()=>{
  const {s,a,b,salah,benar}=siapkan();
  saveReportDescription(s,'mtk',b.id,{text:`${getReportDescription(s,'mtk',b.id).text} Pertahankan.`});
  lockReportDescription(s,'mtk',a.id);
  const teksB=getReportDescription(s,'mtk',b.id).text,teksA=getReportDescription(s,'mtk',a.id).text;
  assert.equal(deskripsiCpBerubah(s,'mtk',getReportDescription(s,'mtk',b.id)),false,'sebelum diganti tidak ada tanda');
  ganti(s,salah,benar);
  const hasil=selaraskanRaporTersimpan(s);
  assert.equal(getReportDescription(s,'mtk',b.id).text,teksB);
  assert.equal(getReportDescription(s,'mtk',a.id).text,teksA);
  assert.deepEqual(hasil.deskripsi.perluDiperiksa.map(x=>[x.name,x.jenis]).sort(),[['Andi Pratama','cp'],['Bunga Lestari','cp']]);
  assert.match(ringkasanDeskripsi(hasil.deskripsi).join(' '),/Butir CP aktif sudah diganti/);
  assert.equal(deskripsiCpBerubah(s,'mtk',getReportDescription(s,'mtk',b.id)),true);
  /* Guru menekan Generate lalu Simpan: tanda hilang. */
  saveReportDescription(s,'mtk',b.id,{text:generateReportDescription(s,'mtk',b.id).text});
  assert.equal(deskripsiCpBerubah(s,'mtk',getReportDescription(s,'mtk',b.id)),false);
  assert.ok(getReportDescription(s,'mtk',b.id).text.includes(benar.teori));
});

test('3. Catatan lama tanpa dasar Butir CP dikenali dari kalimatnya',()=>{
  const {s,b,salah,benar}=siapkan();
  saveReportDescription(s,'mtk',b.id,{text:`${getReportDescription(s,'mtk',b.id).text} Pertahankan.`});
  updateDb(db=>{for(const k of Object.keys(db.reportDescriptions))delete db.reportDescriptions[k].butirRapor;return db;});
  assert.equal(deskripsiCpBerubah(s,'mtk',getReportDescription(s,'mtk',b.id)),false);
  ganti(s,salah,benar);
  assert.equal(deskripsiCpBerubah(s,'mtk',getReportDescription(s,'mtk',b.id)),true);
});

test('4. Intrakurikuler yang memakai CP yang dinonaktifkan dilaporkan',()=>{
  const {s,salah,benar}=siapkan();
  fillAllIntracurricular(s,{subjectId:'mtk',butirIds:[salah.id],predicate:'Baik'});
  assert.equal(selaraskanRaporTersimpan(s).deskripsi.intraButirNonaktif.length,0);
  ganti(s,salah,benar);
  const hasil=selaraskanRaporTersimpan(s);
  assert.equal(hasil.deskripsi.intraButirNonaktif.length,2);
  assert.match(ringkasanDeskripsi(hasil.deskripsi).join(' '),/Intrakurikuler .* Butir CP yang sudah dinonaktifkan/);
});

test('5. Menambah butir aktif yang tidak disebut kalimat rapor tidak memberi tanda palsu',()=>{
  const {s,b,salah}=siapkan();
  saveReportDescription(s,'mtk',b.id,{text:`${getReportDescription(s,'mtk',b.id).text} Pertahankan.`});
  setCpButirActive(s,'mtk',listCpButir(s,'mtk')[1].id,true);
  setCpButirActive(s,'mtk',listCpButir(s,'mtk')[2].id,true);
  /* Butir ke-3 tidak disebut (kalimat memuat paling banyak 2 butir); butir ke-2 memang disebut. */
  assert.ok(salah);
  const catatan=getReportDescription(s,'mtk',b.id);
  assert.equal(deskripsiCpBerubah(s,'mtk',{...catatan,butirRapor:[listCpButir(s,'mtk')[0].id,listCpButir(s,'mtk')[1].id]}),false);
});
