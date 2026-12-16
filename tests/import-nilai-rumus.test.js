import test from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from '../assets/vendor/xlsx.mjs';
import { ACADEMIC_YEAR, SUBJECTS_DEFAULT } from '../src/data/constants.js';
import { readWorkbookRows, SEL_RUMUS_TANPA_NILAI } from '../src/services/excel.js';
import { previewReportImport, reportImportText, reportTemplateXlsx } from '../src/services/report-import.js';
import { previewAssessmentImport } from '../src/services/assessment-import.js';
import { createStudent } from '../src/services/students.js';
import { invalidateDbCache } from '../src/services/storage.js';
import { saveSubjectMapping } from './helpers/penugasan.js';

/* NILAI BERUPA RUMUS TERBACA KOSONG (v1.5.19).

   Laporan pemilik: nilai manual yang diupload "tidak muncul" di semua mapel. Salah satu
   penyebab yang dapat direproduksi: nilai yang disalin dari berkas nilai guru ikut tersalin
   sebagai rumus yang merujuk ke berkas itu, atau aplikasi lembar kerja di tablet menyimpan
   rumus tanpa hasil hitungnya. Sel seperti itu dulu terbaca kosong sehingga semua baris
   "Kosong - dilewati" dan tombolnya "Simpan 0 Nilai" tanpa penjelasan. */

function siapkan(){
  const nilai=new Map();
  globalThis.localStorage={getItem:k=>nilai.has(k)?nilai.get(k):null,setItem:(k,v)=>nilai.set(k,String(v)),removeItem:k=>nilai.delete(k),clear:()=>nilai.clear()};
  invalidateDbCache();
  const session={role:'teacher',classId:'4D',academicYear:ACADEMIC_YEAR,semester:`Ganjil ${ACADEMIC_YEAR}`};
  saveSubjectMapping(session,SUBJECTS_DEFAULT.map((item,index)=>({...item,active:true,order:index+1})));
  createStudent(session,{classId:'4D',nis:'232401095',nisn:'3169799825',name:'ADI IBNU PUTRA',gender:'L',religion:'Islam',photo:''});
  createStudent(session,{classId:'4D',nis:'232401096',nisn:'0064309810',name:'BUDI',gender:'L',religion:'Islam',photo:''});
  createStudent(session,{classId:'4D',nis:'232401097',nisn:'0064309811',name:'CITRA',gender:'P',religion:'Islam',photo:''});
  return session;
}
/* Template Excel sungguhan; sel Nilai Rapor (kolom E, baris 4-6) diganti sesuai `sel`. */
function templateDenganSel(session,sel){
  const wb=XLSX.read(reportTemplateXlsx(session,'mtk'),{type:'array'});
  const ws=wb.Sheets[wb.SheetNames[0]];
  Object.entries(sel).forEach(([alamat,isi])=>{ws[alamat]=isi;});
  return XLSX.write(wb,{type:'array',bookType:'xlsx'});
}
const sebagaiBerkas=bytes=>({name:'TEMPLATE.xlsx',arrayBuffer:bytes});

test('A. Rumus tanpa hasil dan sel galat ditandai; rumus yang punya hasil tetap dibaca angkanya',()=>{
  const session=siapkan();
  const bytes=templateDenganSel(session,{
    E4:{t:'n',v:88,f:'80+8'},
    E5:{t:'n',f:"'[nilai guru.xlsx]Sheet1'!C5"},
    E6:{t:'e',v:0x17,w:'#REF!'}});
  const baris=readWorkbookRows(bytes,{tandaiRumus:true});
  const kepala=baris.findIndex(b=>b[0]==='No');
  assert.equal(baris[kepala+1][4],88);
  assert.equal(baris[kepala+2][4],SEL_RUMUS_TANPA_NILAI);
  assert.equal(baris[kepala+3][4],SEL_RUMUS_TANPA_NILAI);
  /* Tanpa opsi, pembaca tetap seperti dulu (dipakai impor siswa, transkrip, TP). */
  assert.notEqual(readWorkbookRows(bytes)[kepala+2][4],SEL_RUMUS_TANPA_NILAI);
});

test('B. Import Nilai Rapor: baris berumus ditolak dengan petunjuk, tidak diam-diam dilewati',()=>{
  const session=siapkan();
  const bytes=templateDenganSel(session,{E4:{t:'n',v:88,f:'80+8'},E5:{t:'n',f:"'[nilai guru.xlsx]Sheet1'!C5"}});
  const preview=previewReportImport(session,'mtk',reportImportText(sebagaiBerkas(bytes)));
  assert.equal(preview.rows[0].score,88);
  assert.equal(preview.rows[0].valid,true);
  assert.equal(preview.rows[1].valid,false);
  assert.equal(preview.rows[1].skipped,false);
  assert.match(preview.rows[1].errors.join(' '),/rumus yang tidak menghasilkan angka.*Tempel Khusus/);
  assert.equal(preview.rows[2].skipped,true,'sel yang memang kosong tetap dilewati');
  assert.equal(preview.canCommit,false);
});

test('C. Template kosong (kolom Validasi Nilai memang berumus) tidak memunculkan peringatan palsu',()=>{
  const session=siapkan();
  const preview=previewReportImport(session,'mtk',reportImportText(sebagaiBerkas(reportTemplateXlsx(session,'mtk'))));
  assert.equal(preview.invalidCount,0);
  assert.equal(preview.skippedCount,3);
});

test('D. Import Nilai penilaian juga menolak nilai berumus tanpa hasil',()=>{
  const session=siapkan();
  const baris=[['NIS','NISN','Nama','Formatif'],['232401095','3169799825','ADI IBNU PUTRA',SEL_RUMUS_TANPA_NILAI]];
  const preview=previewAssessmentImport(session,'mtk',baris);
  assert.equal(preview.rows[0].valid,false);
  assert.match(preview.rows[0].errors.join(' '),/rumus yang tidak menghasilkan angka/);
});
