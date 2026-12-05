import test from 'node:test';
import assert from 'node:assert/strict';
import { ACADEMIC_YEAR, CLASSES, SUBJECTS_DEFAULT } from '../src/data/constants.js';
import { phaseForClassId } from '../src/data/learning-objective-defaults.js';
import { cpBerlaku } from '../src/data/curriculum-cp.js';
import { listCpButir, setCpButirActive, deactivateAllCpButir, createCpButir } from '../src/services/cp-butir.js';
import { saveAssessmentScores, saveAssessmentSettings, getAssessmentSettings } from '../src/services/assessment.js';
import { saveAttendance } from '../src/services/attendance.js';
import { saveGraduationStatus, saveHomeroomNote, savePromotionStatus } from '../src/services/completeness.js';
import { deskripsiBocorFase, kategoriRapor } from '../src/services/cp-descriptions.js';
import { deskripsiCpBerubah, getReportDescription, saveReportDescription } from '../src/services/descriptions.js';
import { getLeger, getReportDocument } from '../src/services/documents.js';
import { previewReportImport, reportTemplateCsv, REPORT_CSV_HEADERS } from '../src/services/report-import.js';
import { selaraskanRaporTersimpan, simpanImportNilaiDenganDeskripsi, simpanOtomatisMapelDenganDeskripsi } from '../src/services/report-bulk.js';
import { getReportScore } from '../src/services/report.js';
import { createStudent } from '../src/services/students.js';
import { listActiveSubjects } from '../src/services/subjects.js';
import { invalidateDbCache } from '../src/services/storage.js';
import { saveSubjectMapping } from './helpers/penugasan.js';

/* AUDIT SELURUH ROMBEL 1A-6D SEBELUM DIJUAL KE SEKOLAH LAIN (v1.4.25).

   Setiap rombel dijalankan dengan alur guru sungguhan: siswa Islam dan Kristen, seluruh mapel
   yang berlaku pada fasenya, Butir CP, Bobot & KKTP, nilai lima komponen, Simpan Otomatis,
   Import Nilai Rapor Manual (termasuk baris terakhir terpotong), CP manual, penggantian Butir CP,
   absensi, catatan wali kelas, kenaikan kelas, dokumen rapor, dan leger. */

const KOMPONEN=['formative','daily','practice','scopeSummative','semesterSummative'];
const BOBOT={formative:30,daily:20,practice:20,scopeSummative:15,semesterSummative:15};
const NILAI=[95,84,72,58];

function jalankanRombel(kelas){
  const isi=new Map();
  globalThis.localStorage={getItem:k=>isi.has(k)?isi.get(k):null,setItem:(k,v)=>isi.set(k,String(v)),removeItem:k=>isi.delete(k),clear:()=>isi.clear()};
  invalidateDbCache();
  const fase=phaseForClassId(kelas);
  const s={role:'teacher',classId:kelas,academicYear:ACADEMIC_YEAR,semester:`Ganjil ${ACADEMIC_YEAR}`};
  const berlaku=SUBJECTS_DEFAULT.filter(m=>m.id!=='seni'&&cpBerlaku(m.id,fase));
  saveSubjectMapping(s,SUBJECTS_DEFAULT.map((m,i)=>({...m,active:berlaku.some(b=>b.id===m.id),order:i+1})));
  const murid=[['Andi Saputra','Islam'],['Bunga, Lestari','Islam'],["Citra D'Ayu",'Kristen'],['Dodi Pratama','Islam']].map(([name,religion],i)=>
    createStudent(s,{classId:kelas,nis:`${kelas}0${i+1}`,nisn:`00${String(i+1).padStart(8,'0')}`,name,gender:i%2?'P':'L',religion,
      birthPlace:'Bekasi',birthDate:'2016-02-03',parentName:'Orang Tua',phone:'',address:'Jl. Satria',photo:''}));
  const mapel=listActiveSubjects(s).map(m=>m.id);
  for(const id of mapel){
    deactivateAllCpButir(s,id);
    listCpButir(s,id).slice(0,2).forEach(b=>setCpButirActive(s,id,b.id,true));
    saveAssessmentSettings(s,id,{...BOBOT,kktp:75});
    KOMPONEN.forEach(t=>saveAssessmentScores(s,id,t,Object.fromEntries(murid.map((m,i)=>[m.id,NILAI[i]]))));
    simpanOtomatisMapelDenganDeskripsi(s,id);
  }
  return {s,fase,murid,mapel};
}

for(const kelas of CLASSES){
  test(`Rombel ${kelas}: alur rapor lengkap tanpa galat`,()=>{
    const {s,fase,murid,mapel}=jalankanRombel(kelas);
    /* Mapel per fase */
    assert.equal(mapel.includes('bing'),fase!=='A',`${kelas} Bahasa Inggris`);
    assert.equal(mapel.includes('ipas'),fase!=='A',`${kelas} IPAS`);
    assert.equal(mapel.includes('koding'),fase==='C',`${kelas} Koding`);
    /* Agama mengikuti agama siswa */
    for(const id of mapel)for(const [i,m] of murid.entries()){
      const r=getReportScore(s,id,m.id);
      if((id==='agama'&&m.religion!=='Islam')||(id==='agama_kristen'&&m.religion!=='Kristen')){continue;}
      assert.ok(r,`${kelas} ${id} ${m.name} punya nilai`);
      assert.equal(r.finalScore,NILAI[i]);
      const d=getReportDescription(s,id,m.id);
      assert.ok(d?.text,`${kelas} ${id} ${m.name} punya deskripsi`);
      assert.equal(deskripsiBocorFase(d.text),false,`${kelas} ${id}: ${d.text}`);
      const kat=kategoriRapor(r.finalScore,getAssessmentSettings(s,id).rubric);
      assert.ok(d.text.startsWith(`Ananda ${m.name} `),d.text);
      assert.match(d.text,{'SANGAT BAIK':/sangat baik/,'BAIK':/capaian yang baik/,'CUKUP':/cukup/,'PERLU BIMBINGAN':/perlu meningkatkan/}[kat]);
    }
    /* Import Nilai Rapor Manual: PJOK, baris terakhir terpotong, nama berkoma/berapostrof */
    const csv=reportTemplateCsv(s,'pjok').split('\r\n').map((b,i)=>i===0||!b?b:b.replace(/^(\d+,("[^"]*"|[^,]+),[^,]+,[^,]+,)/,`$1${[90,80,70,60][i-1]}`)).join('\r\n').trimEnd();
    assert.equal(csv.split('\r\n')[0],REPORT_CSV_HEADERS.join(',').replace(/^/,'﻿'));
    const potong=csv.slice(0,csv.lastIndexOf('"Pendidikan')+12);
    const preview=previewReportImport(s,'pjok',potong);
    assert.equal(preview.invalidCount,0,`${kelas} ${JSON.stringify(preview.rows.map(r=>r.errors))}`);
    simpanImportNilaiDenganDeskripsi(s,preview);
    assert.deepEqual(murid.map(m=>getReportScore(s,'pjok',m.id).finalScore),[90,80,70,60]);
    assert.match(getReportDescription(s,'pjok',murid[3].id).text,/perlu meningkatkan/);
    /* CP manual + penggantian Butir CP pada Matematika */
    const elemen=listCpButir(s,'mtk')[0].elementId;
    saveReportDescription(s,'mtk',murid[1].id,{text:`${getReportDescription(s,'mtk',murid[1].id).text} Pertahankan.`});
    createCpButir(s,'mtk',{name:'Manual',elementId:elemen,teori:'menyelesaikan soal cerita kehidupan sehari-hari'});
    const hasil=selaraskanRaporTersimpan(s);
    assert.match(getReportDescription(s,'mtk',murid[0].id).text,/soal cerita kehidupan sehari-hari/);
    assert.equal(deskripsiCpBerubah(s,'mtk',getReportDescription(s,'mtk',murid[1].id)),true);
    assert.ok(hasil.deskripsi.perluDiperiksa.some(x=>x.jenis==='cp'));
    assert.equal(selaraskanRaporTersimpan(s).nilaiDiperbarui,0,'penyelarasan kedua tidak menulis');
    /* Pelengkap dan dokumen */
    for(const t of ['2026-07-14','2026-07-15'])saveAttendance(s,t,Object.fromEntries(murid.map(m=>[m.id,'Hadir'])));
    /* Kelas 6 memakai status kelulusan, kelas 1-5 status kenaikan kelas. */
    murid.forEach(m=>{saveHomeroomNote(s,m.id,'Terus semangat belajar.');if(kelas.startsWith('6'))saveGraduationStatus(s,m.id,'GRADUATED');else savePromotionStatus(s,m.id,'PROMOTED');});
    for(const [i,m] of murid.entries()){
      const dok=getReportDocument(s,m.id);
      assert.ok(dok.subjects.length>=mapel.length-1,`${kelas} ${m.name} mapel di rapor`);
      for(const baris of dok.subjects){
        assert.equal(baris.score,getReportScore(s,baris.subject.id,m.id).finalScore);
        assert.ok(baris.description);
      }
    }
    const leger=getLeger(s);
    assert.equal(leger.students.length,4);
    leger.students.forEach(row=>row.scores.forEach(item=>{if(item.score!==null&&item.score!==undefined)assert.equal(item.score,getReportScore(s,item.subject.id,row.student.id).finalScore);}));
  });
}
