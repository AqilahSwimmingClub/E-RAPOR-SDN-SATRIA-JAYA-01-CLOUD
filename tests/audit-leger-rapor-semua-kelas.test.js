/* AUDIT v1.4.33: LEGER = REKAP RAPOR, untuk seluruh rombel 1A-6D.

   Untuk setiap siswa, mapel yang dihitung di Leger harus PERSIS mapel yang dicetak di rapornya
   (getReportDocument), dengan nilai yang sama, lalu Total, Rata-rata, Rank, rekap per mapel, dan
   Excel mengikuti angka-angka itu. Agama dibuat campuran dan "berantakan" seperti data sekolah
   sungguhan: Islam, Kristen, "islam " (huruf kecil + spasi), "Kristen Protestan", Katolik
   (tidak punya mapel bawaan), dan kosong. Semua siswa diberi nilai untuk SEMUA mapel aktif,
   termasuk mapel agama lain, persis seperti hasil "Simpan Semua Nilai Otomatis". */
import test from 'node:test';
import assert from 'node:assert/strict';
import { ACADEMIC_YEAR, CLASSES, SUBJECTS_DEFAULT } from '../src/data/constants.js';
import { phaseForClassId } from '../src/data/learning-objective-defaults.js';
import { cpBerlaku } from '../src/data/curriculum-cp.js';
import { listCpButir, setCpButirActive, deactivateAllCpButir } from '../src/services/cp-butir.js';
import { saveAssessmentScores } from '../src/services/assessment.js';
import { saveAllAutomaticReports } from '../src/services/report-bulk.js';
import { getLeger, getReportDocument, legerWorkbookRows } from '../src/services/documents.js';
import { tataLetakCetakLeger, KERTAS_A4_LANDSCAPE } from '../src/services/leger-layout.js';
import { createStudent } from '../src/services/students.js';
import { listActiveSubjects } from '../src/services/subjects.js';
import { invalidateDbCache } from '../src/services/storage.js';
import { saveSubjectMapping } from './helpers/penugasan.js';

const KOMPONEN=['formative','daily','practice','scopeSummative','semesterSummative'];
const AGAMA=['Islam','Kristen','islam ','Kristen Protestan','Katolik','','Islam','Kristen'];
const rata=v=>v.length?Math.round((v.reduce((a,b)=>a+b,0)/v.length+Number.EPSILON)*100)/100:null;

function rombel(kelas){
  const isi=new Map();
  globalThis.localStorage={getItem:k=>isi.has(k)?isi.get(k):null,setItem:(k,v)=>isi.set(k,String(v)),removeItem:k=>isi.delete(k),clear:()=>isi.clear()};
  invalidateDbCache();
  const s={role:'teacher',classId:kelas,academicYear:ACADEMIC_YEAR,semester:`Ganjil ${ACADEMIC_YEAR}`};
  const fase=phaseForClassId(kelas);
  saveSubjectMapping(s,SUBJECTS_DEFAULT.map((m,i)=>({...m,active:cpBerlaku(m.id,fase),order:i+1})));
  const murid=AGAMA.map((religion,i)=>createStudent(s,{classId:kelas,nis:`${kelas}${i+1}`,nisn:`99${String(i+1).padStart(8,'0')}`,
    name:`Siswa ${kelas} ${i+1}`,gender:i%2?'P':'L',religion,birthPlace:'Bekasi',birthDate:'2016-02-03',parentName:'Orang Tua',phone:'',address:'Jl. Satria',photo:''}));
  const mapel=listActiveSubjects(s).map(m=>m.id);
  for(const [j,id] of mapel.entries()){
    deactivateAllCpButir(s,id);listCpButir(s,id).slice(0,2).forEach(b=>setCpButirActive(s,id,b.id,true));
    /* Nilai berbeda per siswa & mapel; mapel agama lain diberi 0 seperti di lapangan. */
    KOMPONEN.forEach(t=>saveAssessmentScores(s,id,t,Object.fromEntries(murid.map((m,i)=>{
      const lain=(id==='agama'&&!/islam/i.test(m.religion))||(id==='agama_kristen'&&!/kristen/i.test(m.religion));
      return [m.id,lain?0:60+((i*7+j*5)%40)];
    }))));
  }
  saveAllAutomaticReports(s);
  return {s,murid,mapel};
}

for(const kelas of CLASSES){
  test(`Rombel ${kelas}: Leger sama persis dengan rapor setiap siswa`,()=>{
    const {s,murid,mapel}=rombel(kelas);
    const leger=getLeger(s);
    assert.deepEqual(leger.subjects.map(x=>x.id),mapel,'kolom = mapel aktif, urutan Mapping');
    for(const m of murid){
      const dok=getReportDocument(s,m.id);
      const dicetak=new Map(dok.subjects.filter(x=>mapel.includes(x.subject.id)).map(x=>[x.subject.id,x.score]));
      const baris=leger.students.find(r=>r.student.id===m.id);
      const berlaku=baris.scores.filter(x=>x.applicable);
      assert.deepEqual(berlaku.map(x=>x.subject.id).sort(),[...dicetak.keys()].sort(),`${kelas} agama "${m.religion}": mapel Leger = mapel rapor`);
      for(const x of berlaku)assert.equal(x.score,dicetak.get(x.subject.id),`${kelas} ${x.subject.id} "${m.religion}"`);
      baris.scores.filter(x=>!x.applicable).forEach(x=>assert.equal(x.score,null));
      const nilai=[...dicetak.values()].filter(Number.isFinite);
      assert.equal(baris.total,nilai.reduce((a,b)=>a+b,0));
      assert.equal(baris.average,rata(nilai),`${kelas} rata-rata "${m.religion}"`);
      assert.ok(!berlaku.some(x=>x.score===0),`${kelas} "${m.religion}": nilai 0 agama lain tidak ikut`);
      /* Agama: tepat satu mapel agama untuk Islam/Kristen, tidak ada untuk Katolik/kosong. */
      const agama=berlaku.filter(x=>['agama','agama_kristen'].includes(x.subject.id)).map(x=>x.subject.id);
      const harap=/islam/i.test(m.religion)?['agama']:/kristen/i.test(m.religion)?['agama_kristen']:[];
      assert.deepEqual(agama,harap,`${kelas} "${m.religion}"`);
    }
    /* Rank: urut Total, nilai sama = peringkat sama. */
    const totals=leger.students.map(r=>r.total).filter(t=>t!==null).sort((a,b)=>b-a);
    leger.students.forEach(r=>assert.equal(r.rank,totals.indexOf(r.total)+1));
    /* Rekap per mapel hanya dari nilai yang berlaku. */
    for(const rekap of leger.subjectAverages){
      const v=leger.students.map(r=>r.scores.find(x=>x.subject.id===rekap.subject.id)).filter(x=>x.applicable&&Number.isFinite(x.score)).map(x=>x.score);
      assert.equal(rekap.average,rata(v));assert.equal(rekap.lowest,v.length?Math.min(...v):null);assert.equal(rekap.highest,v.length?Math.max(...v):null);
      assert.notEqual(rekap.lowest,0,`${kelas} ${rekap.subject.id}: 0 milik siswa agama lain tidak masuk`);
    }
    /* Excel: angka sama dengan layar, "-" untuk yang tidak berlaku. */
    const rows=legerWorkbookRows(s);const kepala=rows.find(r=>r[0]==='NO');
    leger.students.forEach((r,i)=>{const e=rows[rows.indexOf(kepala)+1+i];
      r.scores.forEach((x,k)=>assert.equal(e[4+k],x.applicable?(x.score??''):'-'));
      assert.equal(e[kepala.indexOf('TOTAL')],r.total??'');assert.equal(e[kepala.indexOf('RATA-RATA')],r.average??'');assert.equal(e[kepala.indexOf('RANK')],r.rank??'');});
    /* Cetak satu lembar untuk rombel ini, margin bawaan maupun 20mm. */
    for(const margin of ['8mm','20mm']){
      const t=tataLetakCetakLeger({jumlahSiswa:leger.students.length,namaMapel:leger.subjects.map(x=>x.name),namaSiswa:leger.students.map(r=>r.student.name),margin});
      assert.ok(t.perkiraanTinggi<=KERTAS_A4_LANDSCAPE.tinggi-2*parseFloat(margin));
    }
  });
}
