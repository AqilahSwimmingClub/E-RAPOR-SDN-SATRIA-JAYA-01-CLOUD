/* v1.5.40 - Template Excel Transkrip-SKL-SKKB dan Nomor & Status Dokumen berformat rapi.
   Yang dijaga: berkas .xlsx sungguhan ditulis, dibaca kembali, diisi, lalu diimport lewat
   pembaca yang sama - isi kolom tetap sama dengan template lama, nomor dokumen tetap teks,
   dan berkas template lama (tanpa format) tetap bisa diimport. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { ACADEMIC_YEAR, SUBJECTS_DEFAULT } from '../src/data/constants.js';
import { saveSchoolMaster } from '../src/services/master.js';
import { createStudent, listStudents } from '../src/services/students.js';
import { invalidateDbCache } from '../src/services/storage.js';
import { saveSubjectMapping } from './helpers/penugasan.js';
import { createWorkbookBytes, readWorkbookRows } from '../src/services/excel.js';
import { getDiplomaNumber } from '../src/services/transcript-admin.js';
import { buildTranscriptDocument, commitDocumentImport, commitNumberStatusImport, documentImportTemplate,
  documentImportTemplateBytes, getStudentDocument, numberStatusTemplate, numberStatusTemplateBytes,
  previewDocumentImport, previewNumberStatusImport } from '../src/services/graduation-documents.js';

function siapkan(){
  const nilai=new Map();
  globalThis.localStorage={getItem:k=>nilai.has(k)?nilai.get(k):null,setItem:(k,v)=>nilai.set(k,String(v)),removeItem:k=>nilai.delete(k),clear:()=>nilai.clear()};
  globalThis.sessionStorage=globalThis.localStorage;invalidateDbCache();
  saveSchoolMaster(admin,{name:'SD Negeri Contoh 07',npsn:'11223344',status:'Negeri',address:'Jalan Contoh',village:'Desa',district:'Kec',city:'Kab',province:'Prov',postalCode:'11111',principalName:'Kepala Uji',principalNip:'197001012000012001'});
  const scope=guru;
  saveSubjectMapping(scope,SUBJECTS_DEFAULT.map((item,index)=>({...item,active:['agama','pancasila','mtk'].includes(item.id),order:index+1})));
  createStudent(scope,{classId:'6A',nis:'301',nisn:'0071234567',name:'Siswa Satu',gender:'P',religion:'Islam',birthPlace:'Kota',birthDate:'2013-01-05',parentName:'Wali'});
  createStudent(scope,{classId:'6A',nis:'302',nisn:'0089999888',name:'Siswa Dua',gender:'L',religion:'Islam',birthPlace:'Kota',birthDate:'2013-02-05',parentName:'Wali'});
  return listStudents(scope,{classId:'6A'});
}
const admin={role:'admin',classId:null,academicYear:ACADEMIC_YEAR,semester:`Genap ${ACADEMIC_YEAR}`};
const guru={role:'teacher',classId:'6A',academicYear:ACADEMIC_YEAR,semester:`Genap ${ACADEMIC_YEAR}`};
const baca=bytes=>readWorkbookRows(bytes.buffer?bytes.buffer:bytes);
const unzip=async bytes=>{const XLSX=await import('../assets/vendor/xlsx.mjs');const cfb=XLSX.CFB.read(bytes,{type:'array'});
  const ambil=nama=>{const i=cfb.FullPaths.findIndex(jalur=>jalur.endsWith(nama));assert.ok(i>=0,nama);return new TextDecoder().decode(cfb.FileIndex[i].content);};return {sheet:ambil('xl/worksheets/sheet1.xml'),styles:ambil('xl/styles.xml')};};

test('A. Template Transkrip berformat: isi kolom sama dengan template lama, plus judul sekolah',async()=>{
  siapkan();
  const lama=documentImportTemplate(admin,'6A');
  const bytes=documentImportTemplateBytes(admin,'6A');
  const rows=baca(bytes);
  const kepala=rows.findIndex(row=>row.some(cell=>String(cell).trim()==='NISN'));
  assert.equal(kepala,2,'baris kepala tetap di baris ke-3');
  assert.deepEqual(rows[kepala].map(String),lama.rows[2].map(String),'kolom dan urutannya sama persis');
  assert.match(String(rows[0][0]),/TEMPLATE TRANSKRIP, SKL, DAN SKKB - KELAS 6A - TAHUN PELAJARAN .* - SD NEGERI CONTOH 07/);
  assert.deepEqual(rows.slice(3).map(row=>String(row[0])).sort(),['0071234567','0089999888'],'NISN berawalan nol utuh');
  const {sheet,styles}=await unzip(bytes);
  assert.match(sheet,/<pane xSplit="3" ySplit="3"/,'NISN-NIS-Nama dan kepala dibekukan');
  assert.match(sheet,/<mergeCell ref="A1:/,'judul digabung selebar tabel');
  assert.match(sheet,/type="list"[^>]*>.*?<formula1>"LULUS,TIDAK LULUS"<\/formula1>/s,'pilihan Status SKL');
  assert.match(sheet,/<formula1>"SANGAT BAIK,BAIK,CUKUP"<\/formula1>/,'pilihan Predikat SKKB');
  assert.equal((sheet.match(/type="decimal"/g)||[]).length,lama.rows[2].length-10,'batas 0-100 di setiap kolom mapel');
  assert.match(sheet,/<c r="D4" s="8"/,'Nomor Ijazah: sel isian bertipe teks');
  assert.match(styles,/<cellXfs count="12">/); /* v1.5.43: +2 gaya teks panjang */
});

test('A2. Kolom agama lain abu-abu pada baris siswa itu',async()=>{
  siapkan();
  createStudent(guru,{classId:'6A',nis:'303',nisn:'0093333222',name:'Siswa Tiga',gender:'L',religion:'Kristen',birthPlace:'Kota',birthDate:'2013-03-05',parentName:'Wali'});
  saveSubjectMapping(guru,SUBJECTS_DEFAULT.map((item,index)=>({...item,active:['agama','agama_kristen','mtk'].includes(item.id),order:index+1})));
  const bytes=documentImportTemplateBytes(admin,'6A');const rows=baca(bytes);const kepala=rows[2].map(String);
  const kIslam=kepala.indexOf('Pendidikan Agama Islam dan Budi Pekerti'),kKristen=kepala.indexOf('Pendidikan Agama Kristen dan Budi Pekerti'),kMtk=kepala.indexOf('Matematika');
  assert.ok(kIslam>0&&kKristen>0&&kMtk>0);
  assert.equal(kKristen,kIslam+1,'Agama Kristen tepat setelah Agama Islam (urutan Mapping), bukan di ujung kanan');
  const {sheet}=await unzip(bytes);
  const gaya=(baris,kolom)=>sheet.match(new RegExp(`<c r="${String.fromCharCode(65+kolom)}${baris}" s="(\\d+)"`))?.[1];
  rows.slice(3).forEach((row,n)=>{const r=4+n;const kristen=String(row[2])==='Siswa Tiga';
    assert.equal(gaya(r,kKristen),kristen?'6':'9');assert.equal(gaya(r,kIslam),kristen?'9':'6');assert.equal(gaya(r,kMtk),'6');});
  assert.equal(previewDocumentImport(admin,'6A',rows).invalidCount,0,'template kosong tetap valid diimport');
});

test('B. Template berformat diisi lalu diimport: nomor panjang tetap teks, nilai tersimpan',()=>{
  const siswa=siapkan();
  const rows=baca(documentImportTemplateBytes(admin,'6A'));
  const kepala=rows[2];const isi=rows.map(row=>[...row]);
  const kol=nama=>kepala.indexOf(nama);
  const b=isi.findIndex(row=>String(row[0])==='0071234567');
  isi[b][kol('Nomor Ijazah')]='DN-11 D0-0011223344';isi[b][kol('No. Peserta Ujian')]='0120031002345678';
  isi[b][kol('Status SKL')]='LULUS';isi[b][kol('Predikat SKKB')]='SANGAT BAIK';isi[b][kol('Matematika')]=88.5;
  const terbaca=baca(createWorkbookBytes('UJI',isi,{textColumns:[0,1,3,4,5,6,7]}));
  const preview=previewDocumentImport(admin,'6A',terbaca);
  assert.equal(preview.invalidCount,0,JSON.stringify(preview.rows.filter(r=>!r.valid)));
  commitDocumentImport(admin,'6A',preview);
  const pertama=siswa.find(s=>s.nisn==='0071234567');
  assert.equal(getStudentDocument(admin,pertama.id).examNumber,'0120031002345678');
  assert.equal(getDiplomaNumber(admin,pertama.id)?.number,'DN-11 D0-0011223344');
  assert.equal(buildTranscriptDocument(admin,'6A',pertama.id).rows.find(r=>r.subjectId==='mtk').score,88.5);
});

test('C. Berkas template LAMA (tanpa format) tetap bisa diimport',()=>{
  siapkan();
  const lama=documentImportTemplate(admin,'6A');
  const preview=previewDocumentImport(admin,'6A',baca(createWorkbookBytes(lama.sheetName,lama.rows,{columnWidths:lama.columnWidths})));
  assert.equal(preview.invalidCount,0);
});

test('D. Template Nomor & Status berformat: kolom sama, bisa diisi dan diimport',async()=>{
  const siswa=siapkan();
  const lama=numberStatusTemplate(admin,'6A');
  const bytes=numberStatusTemplateBytes(admin,'6A');
  const rows=baca(bytes);
  const kepala=rows.findIndex(row=>row.some(cell=>String(cell).trim()==='NIS/NISN'));
  const kepalaLama=lama.rows.findIndex(row=>row[1]==='NIS/NISN');
  assert.deepEqual(rows[kepala].map(String),lama.rows[kepalaLama].map(String));
  assert.match(String(rows[0][0]),/TEMPLATE NOMOR DAN STATUS DOKUMEN - KELAS 6A/);
  const {sheet}=await unzip(bytes);
  assert.match(sheet,/<pane xSplit="3" ySplit="3"/);
  const isi=rows.map(row=>[...row]);const b=isi.findIndex(row=>String(row[1])==='0071234567');isi[b][4]='400.3.11.1/278/SDN/VI/2026';isi[b][8]='LULUS';
  const preview=previewNumberStatusImport(admin,'6A',baca(createWorkbookBytes('UJI',isi,{textColumns:[1,3,4,5,6,7]})));
  assert.equal(preview.invalidCount,0,JSON.stringify(preview.rows.filter(r=>!r.valid)));
  commitNumberStatusImport(admin,'6A',preview);
  assert.equal(getStudentDocument(admin,siswa.find(s=>s.nisn==='0071234567').id).transcriptNumber,'400.3.11.1/278/SDN/VI/2026');
});

test('E. Template Nilai Rapor Manual tidak ikut berubah gayanya (kolom isian angka tetap gaya 6)',async()=>{
  const sumber=(await import('node:fs')).readFileSync(new URL('../src/services/excel.js',import.meta.url),'utf8');
  /* v1.5.43: gaya teks panjang hanya untuk kolom bertanda panjang (TP); kolom lain tetap seperti dulu. */
  assert.match(sumber,/const gaya=k\.panjang\?\(k\.isian\?GAYA\.isianPanjang:GAYA\.teksPanjang\):k\.isian\?\(k\.teks\?GAYA\.isianTeks:GAYA\.isian\)/);
  assert.doesNotMatch((await import('node:fs')).readFileSync(new URL('../src/services/report-import.js',import.meta.url),'utf8'),/panjang:true/);
});
