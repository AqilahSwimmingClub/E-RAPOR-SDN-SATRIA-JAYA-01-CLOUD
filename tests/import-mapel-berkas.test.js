import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ACADEMIC_YEAR, SUBJECTS_DEFAULT } from '../src/data/constants.js';
import { commitReportImport, mapelBerkasImport, previewReportImport, reportImportText, reportTemplateCsv, reportTemplateXlsx } from '../src/services/report-import.js';
import { getReportScore } from '../src/services/report.js';
import { createStudent } from '../src/services/students.js';
import { invalidateDbCache } from '../src/services/storage.js';
import { saveSubjectMapping } from './helpers/penugasan.js';

/* TEMPLATE AGAMA KRISTEN DIUPLOAD SAAT AGAMA ISLAM TERPILIH (v1.5.19).

   Laporan pemilik (v1.5.18, kelas 4D): seluruh 30 baris ditolak "Mapel ID harus agama."
   karena halaman Import selalu dibuka dengan mapel pertama (Agama Islam) terpilih, sedangkan
   berkasnya template Agama Kristen. Kini mapel dibaca dari berkas lebih dahulu. */

function siapkan(){
  const nilai=new Map();
  globalThis.localStorage={getItem:k=>nilai.has(k)?nilai.get(k):null,setItem:(k,v)=>nilai.set(k,String(v)),removeItem:k=>nilai.delete(k),clear:()=>nilai.clear()};
  invalidateDbCache();
  const session={role:'teacher',classId:'4D',academicYear:ACADEMIC_YEAR,semester:`Ganjil ${ACADEMIC_YEAR}`};
  saveSubjectMapping(session,SUBJECTS_DEFAULT.map((item,index)=>({...item,active:true,order:index+1})));
  const islam=createStudent(session,{classId:'4D',nis:'232401095',nisn:'3169799825',name:'ADI IBNU PUTRA',gender:'L',religion:'Islam',photo:''});
  const kristen=createStudent(session,{classId:'4D',nis:'232401096',nisn:'3164309810',name:'YOHANES',gender:'L',religion:'Kristen',photo:''});
  return {session,islam,kristen};
}
/* Template Excel sungguhan, diisi nilai untuk siswa Kristen saja (seperti guru mengisinya). */
function templateKristenTerisi(session,nilai){
  const teks=reportImportText({name:'TEMPLATE.xlsx',arrayBuffer:reportTemplateXlsx(session,'agama_kristen')});
  const baris=teks.split('\r\n');const kepala=baris.findIndex(b=>b.startsWith('No,'));
  const kolom=baris[kepala].split(',').indexOf('Nilai Rapor');
  return baris.map(b=>{if(!b.includes('YOHANES'))return b;const sel=b.split(',');sel[kolom]=String(nilai);return sel.join(',');}).join('\r\n');
}

test('A. Mapel berkas dibaca dari kolom Mapel ID template Excel',()=>{
  const {session}=siapkan();
  assert.equal(mapelBerkasImport(templateKristenTerisi(session,88)),'agama_kristen');
  assert.equal(mapelBerkasImport(reportTemplateCsv(session,'mtk')),'mtk');
});

test('B. Reproduksi laporan: dengan Agama Islam terpilih semua baris ditolak dan pesannya menyebut mapel berkas',()=>{
  const {session}=siapkan();
  const preview=previewReportImport(session,'agama',templateKristenTerisi(session,88));
  assert.equal(preview.validCount,0);
  assert.equal(preview.invalidCount,2);
  assert.match(preview.rows[1].errors.join(' '),/Mapel ID harus agama\. Berkas ini untuk mapel agama_kristen/);
});

test('C. Dengan mapel dari berkas, nilai siswa Kristen terbaca dan tersimpan ke Agama Kristen',()=>{
  const {session,islam,kristen}=siapkan();
  const teks=templateKristenTerisi(session,88);
  const preview=previewReportImport(session,mapelBerkasImport(teks),teks);
  assert.equal(preview.validCount,1);
  assert.equal(preview.skippedCount,1,'siswa Islam dikosongkan, dilewati');
  assert.equal(preview.invalidCount,0);
  commitReportImport(session,preview);
  assert.equal(getReportScore(session,'agama_kristen',kristen.id)?.finalScore,88);
  assert.equal(getReportScore(session,'agama',islam.id)?.finalScore??null,null,'Agama Islam tidak tersentuh');
});

test('D. Berkas dengan mapel campuran atau tanpa kolom Mapel ID tidak dipindahkan',()=>{
  const {session}=siapkan();
  const baris=reportTemplateCsv(session,'mtk').split('\r\n');
  baris[2]=baris[2].replace(',mtk,',',bindo,');
  assert.equal(mapelBerkasImport(baris.join('\r\n')),null);
  assert.equal(mapelBerkasImport('NIS,NISN,Nilai Manual\r\n1,2,90'),null);
  assert.equal(mapelBerkasImport('bukan template'),null);
});

test('E. Halaman Import memindahkan Mata Pelajaran Aktif ke mapel berkas hanya bila guru memegangnya',()=>{
  const kode=readFileSync(new URL('../src/pages/reports.js',import.meta.url),'utf8');
  const upload=kode.slice(kode.indexOf('async function uploadCsv'),kode.indexOf('function openImportPreview'));
  assert.ok(upload.indexOf('mapelBerkasImport(teks)')<upload.indexOf('previewReportImport(session,subjectId,teks)'));
  assert.match(upload,/subjects\.find\(subject=>subject\.id===mapelBerkas\)/);
  assert.match(upload,/tidak termasuk mata pelajaran Anda/);
});

test('F. Preview memperingatkan bila berkas belum berisi satu nilai pun (template kosong terpilih)',()=>{
  /* Laporan pemilik (v1.5.21, tablet): berkas Seni Rupa yang dipilih di tablet adalah template
     kosong bernama sama, sedangkan berkas terisi tersimpan di tempat lain. Preview dulu hanya
     menulis "30 dikosongkan" tanpa penjelasan. */
  const kode=readFileSync(new URL('../src/pages/reports.js',import.meta.url),'utf8');
  const pratinjau=kode.slice(kode.indexOf('function openImportPreview'),kode.indexOf('function openDescription'));
  assert.match(pratinjau,/preview\.skippedCount===preview\.rows\.length/);
  assert.match(pratinjau,/belum berisi satu nilai pun/);
});

test('G. Preview menampilkan waktu terakhir berkas disimpan (bila diketahui)',()=>{
  const io=readFileSync(new URL('../src/services/file-io.js',import.meta.url),'utf8');
  assert.match(io,/lastModified:file\.lastModified\|\|null/);
  const kode=readFileSync(new URL('../src/pages/reports.js',import.meta.url),'utf8');
  assert.match(kode,/openImportPreview\(previewReportImport\(session,subjectId,teks\),file\.name,catatan,file\.lastModified,sidikBerkas\(file\)\)/);
  assert.match(kode,/disimpan \$\{escapeHtml\(waktu\)\}/);
});

test('H. Peringatan berkas kosong menyebut berkas kiriman WhatsApp',()=>{
  /* Alur pemilik: template diunduh, dikirim ke rekan lewat WhatsApp, dikirim balik terisi dengan
     nama yang sama; berkas terisi ada di WhatsApp Documents, template kosong di Download. */
  const kode=readFileSync(new URL('../src/pages/reports.js',import.meta.url),'utf8');
  assert.match(kode,/WhatsApp Documents, bukan Download/);
});
