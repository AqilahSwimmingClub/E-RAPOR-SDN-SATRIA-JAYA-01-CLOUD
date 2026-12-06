/* Leger Rapor v1.4.29:
   - kolom NO/NAMA yang menempel saat digulir tidak lagi mengenai kepala mapel ke-2 (PAK) dan
     tetap pekat saat baris disentuh (nama Annisa tidak lagi tertimpa angka);
   - nilai mapel agama lain (PAK untuk siswa Islam, dan sebaliknya) tidak ikut dihitung;
   - hasil cetak selalu SATU lembar A4 landscape. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ACADEMIC_YEAR, SUBJECTS_DEFAULT } from '../src/data/constants.js';
import { saveAssessmentScores } from '../src/services/assessment.js';
import { saveAllAutomaticReports } from '../src/services/report-bulk.js';
import { getLeger, legerWorkbookRows, mapelBerlakuUntuk } from '../src/services/documents.js';
import { createStudent } from '../src/services/students.js';
import { invalidateDbCache } from '../src/services/storage.js';
import { tataLetakCetakLeger, uraikanMargin, KERTAS_A4_LANDSCAPE } from '../src/services/leger-layout.js';
import { saveSubjectMapping } from './helpers/penugasan.js';
import { getReportDocument } from '../src/services/documents.js';

const read=p=>readFileSync(new URL(`../${p}`,import.meta.url),'utf8');
let simpanan=new Map();
function memori(){simpanan=new Map();globalThis.localStorage={getItem:k=>simpanan.has(k)?simpanan.get(k):null,setItem:(k,v)=>simpanan.set(k,String(v)),removeItem:k=>simpanan.delete(k),clear:()=>simpanan.clear()};invalidateDbCache();}
const guru=(classId='5B')=>({role:'teacher',classId,academicYear:ACADEMIC_YEAR,semester:`Ganjil ${ACADEMIC_YEAR}`});
function aktifkan(session,ids){saveSubjectMapping(session,SUBJECTS_DEFAULT.map((item,index)=>({...item,active:ids.includes(item.id),order:index+1})));}
function siswa(session,suffix,religion){return createStudent(session,{classId:session.classId,nis:`NIS-${suffix}`,nisn:`NISN-${suffix}`,name:`Siswa ${suffix}`,gender:'L',religion,birthPlace:'Bekasi',birthDate:'2015-01-02',parentName:'Orang Tua',phone:'0812',address:'Satria Jaya',photo:''});}

function kelasCampuran(){
  memori();const s=guru('5B');aktifkan(s,['agama','agama_kristen','mtk','bindo']);
  const islam=siswa(s,'ISL','Islam'),kristen=siswa(s,'KRS','Kristen');
  /* Seperti "Simpan Semua Nilai Otomatis": SEMUA siswa mendapat nilai SEMUA mapel aktif. */
  for(const id of ['agama','agama_kristen','mtk','bindo'])saveAssessmentScores(s,id,'formative',{[islam.id]:id==='agama_kristen'?0:80,[kristen.id]:id==='agama'?0:90});
  saveAllAutomaticReports(s);
  return {s,islam,kristen};
}
const baris=(leger,student)=>leger.students.find(row=>row.student.id===student.id);
const nilai=(row,id)=>row.scores.find(item=>item.subject.id===id);

test('A. kolom yang berlaku = mapel yang dicetak di rapor siswa; agama kosong tidak ditebak',()=>{
  memori();const s=guru('5B');aktifkan(s,['agama','agama_kristen','mtk']);
  const islam=siswa(s,'I','Islam'),kristen=siswa(s,'K','Kristen Protestan'),kosong=siswa(s,'X','');
  assert.deepEqual([...mapelBerlakuUntuk(s,islam)].sort(),['agama','mtk']);
  assert.deepEqual([...mapelBerlakuUntuk(s,kristen)].sort(),['agama_kristen','mtk'],'penulisan longgar tetap cocok');
  assert.deepEqual([...mapelBerlakuUntuk(s,kosong)].sort(),['mtk'],'sama dengan rapor: agama kosong belum memuat mapel agama');
});

test('B. nilai PAK siswa Islam (dan PAI siswa Kristen) tidak ikut Total, Rata-rata, maupun rekap mapel',()=>{
  const {s,islam,kristen}=kelasCampuran();const leger=getLeger(s);
  const a=baris(leger,islam),b=baris(leger,kristen);
  assert.equal(nilai(a,'agama_kristen').applicable,false);assert.equal(nilai(a,'agama_kristen').score,null);
  assert.equal(nilai(b,'agama').applicable,false);assert.equal(nilai(b,'agama').score,null);
  assert.equal(a.total,240);assert.equal(a.average,80,'3 mapel yang berlaku, bukan dibagi 4');
  assert.equal(b.total,270);assert.equal(b.average,90);
  assert.equal(a.applicableCount,3);assert.equal(a.completeCount,3);
  const rekap=id=>leger.subjectAverages.find(item=>item.subject.id===id);
  assert.deepEqual([rekap('agama').lowest,rekap('agama').highest,rekap('agama').average],[80,80,80],'0 milik siswa Kristen tidak masuk');
  assert.deepEqual([rekap('agama_kristen').lowest,rekap('agama_kristen').average],[90,90]);
  assert.equal(leger.classAverage,85);
});

test('C. Rank tidak lagi dirugikan oleh nilai agama lain',()=>{
  const {s,islam,kristen}=kelasCampuran();const leger=getLeger(s);
  assert.equal(baris(leger,kristen).rank,1);assert.equal(baris(leger,islam).rank,2);
});

test('D. Excel Leger memakai aturan yang sama ("-" untuk mapel agama lain)',()=>{
  const {s}=kelasCampuran();const rows=legerWorkbookRows(s);
  const kepala=rows.find(row=>row[0]==='NO');const iPak=kepala.indexOf('Pendidikan Agama Kristen dan Budi Pekerti'),iPai=kepala.indexOf('Pendidikan Agama Islam dan Budi Pekerti');
  const isl=rows.find(row=>row[1]==='Siswa ISL'),krs=rows.find(row=>row[1]==='Siswa KRS');
  assert.equal(isl[iPak],'-');assert.equal(krs[iPai],'-');
  assert.equal(isl[kepala.indexOf('RATA-RATA')],80);
});

test('E. kolom Leger tetap mengikuti mapel aktif Mapping, urutannya tidak berubah',()=>{
  const {s}=kelasCampuran();
  assert.deepEqual(getLeger(s).subjects.map(x=>x.id),['agama','agama_kristen','bindo','mtk'].sort((a,b)=>SUBJECTS_DEFAULT.findIndex(x=>x.id===a)-SUBJECTS_DEFAULT.findIndex(x=>x.id===b)));
});

test('F. margin dibaca dari aturan @page Leger',()=>{
  assert.deepEqual(uraikanMargin('8mm'),{top:8,right:8,bottom:8,left:8});
  assert.deepEqual(uraikanMargin('20mm 15mm 10mm 5mm'),{top:20,right:15,bottom:10,left:5});
  assert.deepEqual(uraikanMargin('20mm 15mm'),{top:20,right:15,bottom:20,left:15});
});

test('G. tata letak cetak muat satu lembar untuk 1-60 siswa dan margin 0-35mm',()=>{
  const mapel=SUBJECTS_DEFAULT.map(x=>x.name);
  for(const n of [1,6,20,33,39,45,60])for(const m of [0,8,20,35]){
    const t=tataLetakCetakLeger({jumlahSiswa:n,namaMapel:mapel,namaSiswa:['Muhammad Rafa Alfarizqi Pratama Putra'],nomorInduk:['3150000000123'],margin:`${m}mm`});
    assert.ok(t.perkiraanTinggi<=KERTAS_A4_LANDSCAPE.tinggi-2*m,`n=${n} margin=${m}: ${t.perkiraanTinggi}mm`);
    assert.ok(t.baris<=6.5&&t.huruf>=4,`n=${n} margin=${m}`);
    const total=t.kolom.no+t.kolom.nama+t.kolom.nisn+t.kolom.nis+t.kolom.total+t.kolom.rata+t.kolom.rank+t.kolom.absen*3+t.kolom.mapel*mapel.length;
    assert.ok(Math.abs(total-100)<0.1,'lebar kolom tepat 100%');
  }
});

test('H. kelas kecil tidak memakai huruf raksasa; kelas besar mengecilkan baris',()=>{
  const kecil=tataLetakCetakLeger({jumlahSiswa:5,namaMapel:['Matematika']});
  const besar=tataLetakCetakLeger({jumlahSiswa:45,namaMapel:['Matematika'],margin:'20mm'});
  assert.equal(kecil.baris,6.5);assert.ok(kecil.huruf<=8.5);
  assert.ok(besar.baris<kecil.baris);
});

test('I. CSS: kolom menempel memakai kelas eksplisit, pekat saat hover, cetak memakai variabel tata letak',()=>{
  const css=read('src/styles/app.css'),tema=read('src/styles/tema.css'),page=read('src/pages/print.js');
  assert.doesNotMatch(css,/\.leger-table th:nth-child\(2\)/,'nth-child(2) ikut mengenai kepala PAK');
  assert.match(css,/\.leger-table \.leger-no\{position:sticky;left:0/);
  assert.match(css,/\.leger-table \.leger-name\{position:sticky;left:52px/);
  assert.match(css,/\.leger-table tbody tr:hover td\.leger-no,\.leger-table tbody tr:hover td\.leger-name\{background:#eaf8f8\}/);
  assert.match(tema,/tr:hover td\.leger-name\{background:linear-gradient\(var\(--t-rona\),var\(--t-rona\)\),linear-gradient\(var\(--t-kartu\),var\(--t-kartu\)\),var\(--t-isian\)\}/);
  assert.match(tema,/html\[data-tema\]\[data-di-aplikasi\] \.document-leger \.leger-heading\{background:var\(--t-papan\)/,'judul Leger terbaca di tema gelap');
  assert.match(css,/\.leger-table\{min-width:0!important;width:100%!important;table-layout:fixed!important/);
  assert.match(css,/height:var\(--lg-baris,4mm\);font-size:var\(--lg-huruf,7pt\)!important/);
  assert.match(page,/tataLetakCetakLeger\(\{jumlahSiswa:data\.students\.length/);
  assert.match(page,/margin:marginRule\('leger'\)\}\)/,'margin cetak yang sama dengan @page');
  assert.match(page,/<td class="leger-no">/);assert.match(page,/class="leger-na"/);
});
