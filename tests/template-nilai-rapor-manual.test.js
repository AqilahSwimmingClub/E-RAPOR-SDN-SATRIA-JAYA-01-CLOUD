import test from 'node:test';
import assert from 'node:assert/strict';
import { ACADEMIC_YEAR, SUBJECTS_DEFAULT } from '../src/data/constants.js';
import { commitReportImport, previewReportImport, reportTemplateCsv } from '../src/services/report-import.js';
import { getReportScore } from '../src/services/report.js';
import { createStudent, listStudents } from '../src/services/students.js';
import { invalidateDbCache } from '../src/services/storage.js';
import { saveSubjectMapping } from './helpers/penugasan.js';

/* TEMPLATE NILAI RAPOR MANUAL YANG TERBACA GURU, DAN PENGAMAN TABRAKAN NILAI (v1.4.14).

   Template lama hanya berisi Rombel, NIS, NISN, dan kode mapel - guru tidak tahu baris mana
   milik siswa siapa. Kini nama siswa ada di samping kolom nilai, dan import menolak setiap
   keadaan yang dapat membuat nilai masuk ke siswa, mapel, atau semester yang salah. */

let tulis=0;
function siapkan(){
  const nilai=new Map();tulis=0;
  globalThis.localStorage={getItem:k=>nilai.has(k)?nilai.get(k):null,setItem:(k,v)=>{tulis+=1;nilai.set(k,String(v));},
    removeItem:k=>nilai.delete(k),clear:()=>nilai.clear()};
  invalidateDbCache();
  const session={role:'teacher',classId:'5B',academicYear:ACADEMIC_YEAR,semester:`Ganjil ${ACADEMIC_YEAR}`};
  saveSubjectMapping(session,SUBJECTS_DEFAULT.map((item,index)=>({...item,active:['mtk','bindo'].includes(item.id),order:index+1})));
  const data=[['Andi Saputra','222301035','0051234567'],['Bunga Lestari','-','9900000277'],['Citra Dewi','222301036','9900000989']];
  const siswa=data.map(([name,nis,nisn])=>createStudent(session,{classId:'5B',nis,nisn,name,gender:'L',religion:'Islam',photo:''}));
  return {session,siswa};
}
const genap=s=>({...s,semester:`Genap ${ACADEMIC_YEAR}`});
/* Mengisi kolom Nilai Manual (kolom ke-5) pada template sungguhan. */
function isi(csv,nilaiPerBaris){
  return csv.split('\r\n').map((baris,i)=>{
    if(i===0||!baris||nilaiPerBaris[i-1]===undefined)return baris;
    const sel=baris.split(',');sel[4]=nilaiPerBaris[i-1];return sel.join(',');
  }).join('\r\n');
}
const nilai=(s,id)=>getReportScore(s,'mtk',id)?.finalScore??null;

test('1. Template memuat nomor, nama siswa, nama mapel, dan semester; nilai di samping nama',()=>{
  const {session}=siapkan();
  const baris=reportTemplateCsv(session,'mtk').replace(/^﻿/,'').split('\r\n');
  assert.equal(baris[0],'No,Nama Siswa,NIS,NISN,Nilai Manual,Mata Pelajaran,Mapel ID,Rombel,Semester');
  assert.equal(baris[1],`1,Andi Saputra,222301035,0051234567,,Matematika,mtk,5B,Ganjil ${ACADEMIC_YEAR}`);
  assert.match(baris[2],/^2,Bunga Lestari,-,9900000277,,/);
});

test('2. Template yang diisi langsung tersimpan ke siswa yang benar',()=>{
  const {session,siswa}=siapkan();
  commitReportImport(session,previewReportImport(session,'mtk',isi(reportTemplateCsv(session,'mtk'),[90,80,70])));
  assert.deepEqual(siswa.map(s=>nilai(session,s.id)),[90,80,70]);
});

test('3. File semester Ganjil ditolak saat yang dibuka semester Genap',()=>{
  const {session,siswa}=siapkan();
  const csv=isi(reportTemplateCsv(session,'mtk'),[90,80,70]);
  const preview=previewReportImport(genap(session),'mtk',csv);
  assert.equal(preview.canCommit,false);
  assert.match(preview.rows[0].errors.join(' '),/File ini untuk Ganjil .* sedangkan yang dibuka Genap/);
  assert.equal(nilai(genap(session),siswa[0].id),null);
});

test('4. NISN yang kehilangan nol di depan (dibuka Excel) tetap dikenali; NIS "-" dikenali lewat NISN',()=>{
  const {session,siswa}=siapkan();
  const csv=isi(reportTemplateCsv(session,'mtk'),[88,77]).replace(',0051234567,',',51234567,');
  const preview=previewReportImport(session,'mtk',csv);
  assert.equal(preview.invalidCount,0,JSON.stringify(preview.rows.map(r=>r.errors)));
  commitReportImport(session,preview);
  assert.equal(nilai(session,siswa[0].id),88);
  assert.equal(nilai(session,siswa[1].id),77);
});

test('5. Nilai yang dikosongkan dilewati dan nilai lama siswa itu tetap',()=>{
  const {session,siswa}=siapkan();
  commitReportImport(session,previewReportImport(session,'mtk',isi(reportTemplateCsv(session,'mtk'),[90,80,70])));
  const preview=previewReportImport(session,'mtk',isi(reportTemplateCsv(session,'mtk'),[95]));
  assert.equal(preview.validCount,1);assert.equal(preview.skippedCount,2);assert.equal(preview.canCommit,true);
  commitReportImport(session,preview);
  assert.deepEqual(siswa.map(s=>nilai(session,s.id)),[95,80,70]);
});

test('6. Nama yang sama sekali berbeda dengan NIS/NISN-nya ditolak (baris tertukar)',()=>{
  const {session}=siapkan();
  const csv=isi(reportTemplateCsv(session,'mtk'),[90]).replace('1,Andi Saputra,','1,Citra Dewi,');
  const preview=previewReportImport(session,'mtk',csv);
  assert.equal(preview.canCommit,false);
  assert.match(preview.rows[0].errors.join(' '),/tidak sesuai dengan siswa/);
  /* Salah ketik kecil pada nama tetap diterima. */
  const ketik=isi(reportTemplateCsv(session,'mtk'),[90]).replace('1,Andi Saputra,','1,Andi Saputera,');
  assert.equal(previewReportImport(session,'mtk',ketik).canCommit,true);
});

test('7. Siswa ganda, mapel lain, dan rombel lain ditolak',()=>{
  const {session}=siapkan();
  const baris=isi(reportTemplateCsv(session,'mtk'),[90,80,70]).split('\r\n');
  const ganda=[...baris.slice(0,2),baris[1].replace(/^1,/,'9,'),''].join('\r\n');
  assert.match(previewReportImport(session,'mtk',ganda).rows[1].errors.join(' '),/lebih dari satu kali/);
  assert.match(previewReportImport(session,'bindo',baris.join('\r\n')).rows[0].errors.join(' '),/Mapel ID harus bindo/);
  assert.match(previewReportImport(session,'mtk',baris.join('\r\n').replace(',mtk,5B,',',mtk,5C,')).rows[0].errors.join(' '),/Rombel harus 5B/);
});

test('8. CSV Excel Indonesia (titik koma, nilai berkoma) dapat diimpor',()=>{
  const {session,siswa}=siapkan();
  const s=listStudents(session,{classId:'5B'});
  const csv=`No;Nama Siswa;NIS;NISN;Nilai Manual;Mata Pelajaran;Mapel ID;Rombel;Semester\r\n1;${s[0].name};${s[0].nis};${s[0].nisn};85,6;Matematika;mtk;5B;Ganjil ${ACADEMIC_YEAR}\r\n`;
  commitReportImport(session,previewReportImport(session,'mtk',csv));
  assert.equal(nilai(session,siswa[0].id),86);
});

test('9. Template lama (tanpa nama dan semester) tetap dapat diimpor',()=>{
  const {session,siswa}=siapkan();
  const csv=`Rombel,NIS,NISN,Mapel ID,Nilai Manual\r\n5B,222301036,9900000989,mtk,66\r\n`;
  commitReportImport(session,previewReportImport(session,'mtk',csv));
  assert.equal(nilai(session,siswa[2].id),66);
});

test('10. Seluruh nilai disimpan dalam satu kali penulisan',()=>{
  const {session}=siapkan();
  const preview=previewReportImport(session,'mtk',isi(reportTemplateCsv(session,'mtk'),[90,80,70]));
  const sebelum=tulis;
  assert.equal(commitReportImport(session,preview).length,3);
  assert.equal(tulis-sebelum,1);
});

test('11. Template yang disimpan sebagai Excel (.xlsx) di WPS/Excel tetap dapat diimpor',async()=>{
  const { createWorkbookBytes } = await import('../src/services/excel.js');
  const { reportImportText } = await import('../src/services/report-import.js');
  const {session,siswa}=siapkan();
  const baris=reportTemplateCsv(session,'mtk').replace(/^﻿/,'').trim().split('\r\n').map(b=>b.split(','));
  /* Seperti Excel: angka disimpan sebagai bilangan, nol di depan NISN hilang. */
  const rows=baris.map((b,i)=>i===0?b:b.map((v,k)=>k===4?[91,82,73][i-1]:(/^\d+$/.test(v)?Number(v):v)));
  const bytes=createWorkbookBytes('Nilai',rows);
  const teks=reportImportText({name:'TEMPLATE.xlsx',arrayBuffer:bytes.buffer||bytes});
  const preview=previewReportImport(session,'mtk',teks);
  assert.equal(preview.invalidCount,0,JSON.stringify(preview.rows.map(r=>r.errors)));
  commitReportImport(session,preview);
  assert.deepEqual(siswa.map(s=>nilai(session,s.id)),[91,82,73]);
});

test('12. PATEN: kolom Nama Siswa selalu ada di kolom B, di samping Nilai Manual, terisi nama setiap siswa',async()=>{
  const { REPORT_CSV_HEADERS, reportTemplateFileName } = await import('../src/services/report-import.js');
  assert.equal(REPORT_CSV_HEADERS[1],'Nama Siswa');
  assert.equal(REPORT_CSV_HEADERS.indexOf('Nilai Manual'),4);
  const {session,siswa}=siapkan();
  const baris=reportTemplateCsv(session,'mtk').replace(/^﻿/,'').trim().split('\r\n');
  assert.equal(baris[0].split(',')[1],'Nama Siswa');
  siswa.forEach((s,i)=>assert.equal(baris[i+1].split(',')[1],s.name,`baris ${i+2} memuat nama ${s.name}`));
  /* Nama berkas berbeda dari template lama, sehingga tidak tertukar saat dibuka. */
  const nama=reportTemplateFileName(session,'mtk',new Date(2026,11,4,9,5));
  assert.equal(nama,`TEMPLATE-NILAI-RAPOR-NAMA-SISWA-5B-mtk-GANJIL-${ACADEMIC_YEAR.replace('/','-')}-20261204-0905.xlsx`);
  const { readFileSync } = await import('node:fs');
  assert.match(readFileSync(new URL('../CLAUDE.md',import.meta.url),'utf8'),/kolom Nama Siswa wajib tetap ada/);
});

/* v1.5.10: yang diunduh guru adalah Excel berformat (seperti format impor Kemendikbud). */
test('13. Template Excel rapi: judul, tabel bergaris, Nama Siswa di kolom B, NISN tetap teks, dan dapat diimpor kembali',async()=>{
  const XLSX=await import('../assets/vendor/xlsx.mjs');
  const { reportTemplateXlsx, reportImportText } = await import('../src/services/report-import.js');
  const {session,siswa}=siapkan();
  const bytes=reportTemplateXlsx(session,'mtk');
  const wb=XLSX.read(bytes,{type:'array',cellStyles:true});
  const ws=wb.Sheets[wb.SheetNames[0]];
  assert.equal(wb.SheetNames[0],'Nilai Rapor');
  assert.match(ws.A1.v,/^FORMAT IMPORT NILAI RAPOR MATEMATIKA - KELAS 5B$/);
  assert.match(ws.A2.v,/Ganjil/);
  assert.deepEqual(['A3','B3','C3','D3','E3'].map(a=>ws[a].v),['No','Nama Siswa','NIS','NISN','Nilai Rapor']);
  /* Seperti format Kemendikbud: kolom ketercapaian per TP, lalu VALIDASI NILAI. */
  const { daftarTpMapel } = await import('../src/services/ketercapaian-tp.js');
  const tp=daftarTpMapel(session,'mtk');const n=tp.length;
  assert.ok(n>=2);
  const huruf=i=>XLSX.utils.encode_col(i);
  assert.deepEqual(tp.map((_,i)=>ws[huruf(5+i)+'3'].v),tp.map(item=>item.kode));
  assert.equal(ws[huruf(5+n)+'3'].v,'Validasi Nilai');
  assert.equal(wb.SheetNames[1],'Daftar TP');assert.equal(wb.Sheets['Daftar TP'].B4.v,tp[0].teks);
  assert.equal(ws.B4.v,'Andi Saputra');
  assert.equal(ws.D4.t,'s');assert.equal(ws.D4.v,'0051234567','nol di depan NISN tidak hilang');
  assert.deepEqual(ws['!cols'].slice(6+n).map(c=>Boolean(c.hidden)),[true,true,true,true],'kolom identitas disembunyikan');
  assert.ok(ws['!merges'].some(m=>m.s.r===0&&m.e.c===5+n),'judul digabung selebar tabel');
  const zip=XLSX.CFB.read(bytes,{type:'array'});
  const isiBerkas=jalur=>new TextDecoder().decode(zip.FileIndex[zip.FullPaths.findIndex(p=>p.endsWith(`/${jalur}`))].content);
  const lembar=isiBerkas('xl/worksheets/sheet1.xml');
  assert.match(lembar,/state="frozen"/);assert.match(lembar,/<dataValidation type="decimal"[^>]*sqref="E4:E6"><formula1>0<\/formula1><formula2>100<\/formula2>/);
  assert.match(isiBerkas('xl/styles.xml'),/FF4F81BD/);
  assert.match(lembar,/<dataValidation type="list"[^>]*sqref="F4:F6"><formula1>"Optimal,Perlu Peningkatan"<\/formula1>/);
  assert.match(lembar,/<f>IF\(E4=&quot;&quot;/);
  /* Guru mengisi nilai di Excel lalu mengupload berkas yang sama. */
  ws.E4={t:'n',v:91};ws.E6={t:'n',v:73};ws.F4={t:'s',v:'Optimal'};ws.G4={t:'s',v:'Perlu Peningkatan'};
  const terisi=XLSX.write(wb,{bookType:'xlsx',type:'array'});
  const preview=previewReportImport(session,'mtk',reportImportText({name:'TEMPLATE.xlsx',arrayBuffer:terisi}));
  assert.equal(preview.invalidCount,0,JSON.stringify(preview.rows.map(r=>r.errors)));
  assert.deepEqual(preview.rows.map(r=>r.rowNumber),[4,5,6],'nomor baris sama dengan di Excel');
  commitReportImport(session,preview);
  assert.deepEqual(siswa.map(s=>nilai(session,s.id)),[91,null,73]);
  const { getReportDescription } = await import('../src/services/descriptions.js');
  const desk=getReportDescription(session,'mtk',siswa[0].id);
  assert.equal(desk.sumber,'KETERCAPAIAN_TP');assert.deepEqual({optimal:desk.ketercapaian.optimal,perlu:desk.ketercapaian.perlu},{optimal:[tp[0].id],perlu:[tp[1].id]});
  assert.deepEqual(desk.ketercapaian.urutan,tp.map(item=>item.id),'v1.5.29: urutan TP saat diimport ikut disimpan');
  /* Isi TP yang tidak dikenal ditolak. */
  ws.F5={t:'s',v:'Bagus'};
  const salah=previewReportImport(session,'mtk',reportImportText({name:'T.xlsx',arrayBuffer:XLSX.write(wb,{bookType:'xlsx',type:'array'})}));
  assert.match(salah.rows[1].errors.join(' '),/TP 1: isi "Bagus" tidak dikenal/);
});

test('14. Template Excel yang disimpan ulang sebagai CSV (judul ikut) tetap dapat diimpor',async()=>{
  const {session,siswa}=siapkan();
  const csv=isi(reportTemplateCsv(session,'mtk'),[88]);
  const denganJudul=`FORMAT IMPORT NILAI RAPOR MATEMATIKA - KELAS 5B,,,,\r\nGanjil. Isi kolom Nilai Manual,,,,\r\n${csv.replace(/^﻿/,'')}`;
  const preview=previewReportImport(session,'mtk',denganJudul);
  assert.equal(preview.invalidCount,0,JSON.stringify(preview.rows.map(r=>r.errors)));
  commitReportImport(session,preview);
  assert.equal(nilai(session,siswa[0].id),88);
});
