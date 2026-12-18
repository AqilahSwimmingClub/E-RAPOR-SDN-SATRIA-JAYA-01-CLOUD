/* v1.5.29: nilai yang diimport lewat template Input Manual (kolom TP 1, TP 2, ...) atau dicentang
   di tab Nilai & TP HARUS mengikuti CP/TP yang aktif sesudah guru menggantinya. Kalimat TP lama
   tidak boleh menempel di rapor maupun cetak rapor. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { ACADEMIC_YEAR, SUBJECTS_DEFAULT } from '../src/data/constants.js';
import { createStudent } from '../src/services/students.js';
import { invalidateDbCache, updateDb } from '../src/services/storage.js';
import { getReportDescription, lockReportDescription } from '../src/services/descriptions.js';
import { aturTpSemester, listCpButir, listCpButirForSemester, setCpButirActive } from '../src/services/cp-butir.js';
import { reportImportText, reportTemplateXlsx, previewReportImport } from '../src/services/report-import.js';
import { selaraskanRaporTersimpan, simpanImportNilaiDenganDeskripsi } from '../src/services/report-bulk.js';
import { lembarKetercapaianTp, simpanDeskripsiCapaian, simpanKetercapaianTp } from '../src/services/ketercapaian-tp.js';
import { getReportDocument } from '../src/services/documents.js';
import { saveSubjectMapping } from './helpers/penugasan.js';

const TP_AWAL=['Membaca bilangan sampai 1.000','Menjumlah dua bilangan','Mengukur panjang benda'];

function siapkan({tpSekolah=true}={}){
  const nilai=new Map();
  globalThis.localStorage={getItem:k=>nilai.has(k)?nilai.get(k):null,setItem:(k,v)=>nilai.set(k,String(v)),removeItem:k=>nilai.delete(k),clear:()=>nilai.clear()};
  invalidateDbCache();
  const session={role:'teacher',classId:'4D',academicYear:ACADEMIC_YEAR,semester:`Ganjil ${ACADEMIC_YEAR}`};
  saveSubjectMapping(session,SUBJECTS_DEFAULT.map((item,index)=>({...item,active:true,order:index+1})));
  const andi=createStudent(session,{classId:'4D',nis:'1',nisn:'0000000001',name:'Andi',gender:'L',religion:'Islam',photo:''});
  if(tpSekolah)aturTpSemester(session,'mtk',1,TP_AWAL);
  return {session,andi};
}

/* Import template Input Manual: Nilai 88, TP 1 Optimal, TP 2 Perlu Peningkatan. */
function importTemplate(session){
  let teks=reportImportText({name:'nilai.xlsx',arrayBuffer:reportTemplateXlsx(session,'mtk')});
  const baris=teks.split('\r\n');const kolom=baris[baris.findIndex(b=>b.startsWith('No,'))].split(',');
  teks=baris.map(b=>{
    if(!b.includes('Andi'))return b;
    const sel=b.split(',');
    sel[kolom.indexOf('Nilai Rapor')]='88';sel[kolom.indexOf('TP 1')]='Optimal';sel[kolom.indexOf('TP 2')]='Perlu Peningkatan';
    return sel.join(',');
  }).join('\r\n');
  const preview=previewReportImport(session,'mtk',teks);
  assert.equal(preview.validCount,1);
  simpanImportNilaiDenganDeskripsi(session,preview);
}

/* Centang yang tersimpan sebelum v1.5.29 tidak punya urutan TP; jam simpannya dibuat lebih awal
   supaya TP pengganti jelas dibuat sesudahnya. */
function jadikanDataLama(){
  updateDb(db=>{
    for(const catatan of Object.values(db.reportDescriptions||{})){
      if(catatan.ketercapaian)delete catatan.ketercapaian.urutan;
      catatan.updatedAt='2020-01-01T00:00:00.000Z';
    }
    return db;
  });
}

function teksRapor(session,andi){return getReportDocument(session,andi.id).subjects.find(item=>item.subject.id==='mtk')?.description||'';}

for(const lama of [false,true]){
  test(`A${lama?' (data lama)':''}: TP 1 diganti rumusan baru - rapor & cetak memakai TP 1 yang baru, TP lama hilang`,()=>{
    const {session,andi}=siapkan();
    importTemplate(session);
    if(lama)jadikanDataLama();
    assert.match(getReportDescription(session,'mtk',andi.id).text,/membaca bilangan sampai 1\.000/);
    aturTpSemester(session,'mtk',1,['Mengenal pecahan sederhana','Menjumlah dua bilangan','Membaca jam']);
    selaraskanRaporTersimpan(session);
    const d=getReportDescription(session,'mtk',andi.id);
    assert.doesNotMatch(d.text,/membaca bilangan sampai 1\.000/i,'kalimat TP lama tidak boleh menempel');
    assert.match(d.text,/sangat baik|baik/);
    assert.match(d.text,/pecahan sederhana/);
    assert.match(d.text,/perlu bimbingan dalam menjumlah dua bilangan/);
    assert.equal(teksRapor(session,andi),d.text,'Cetak Rapor sama dengan deskripsi tersimpan');
    const baris=lembarKetercapaianTp(session,'mtk').baris[0];
    const tp=lembarKetercapaianTp(session,'mtk').tp;
    assert.deepEqual(baris.optimal,[tp[0].id],'tab Nilai & TP: TP 1 baru tercentang Optimal');
    assert.deepEqual(baris.perlu,[tp[1].id]);
  });
}

test('B: seluruh TP diganti total - tidak ada kalimat TP lama, deskripsi mengikuti TP aktif',()=>{
  const {session,andi}=siapkan();
  importTemplate(session);
  jadikanDataLama();
  aturTpSemester(session,'mtk',2,['TP semester dua']);/* semester lain tidak berpengaruh */
  aturTpSemester(session,'mtk',1,['Mengenal pecahan sederhana','Membaca jam','Mengenal bangun datar']);
  /* Data lama tanpa urutan & TP pengganti dibuat sebelum centang: tidak bisa dipetakan. */
  updateDb(db=>{for(const b of Object.values(db.cpButir||{}))b.createdAt='2019-01-01T00:00:00.000Z';return db;});
  selaraskanRaporTersimpan(session);
  const d=getReportDescription(session,'mtk',andi.id);
  assert.doesNotMatch(d.text,/membaca bilangan sampai 1\.000|menjumlah dua bilangan/i);
  assert.ok(d.text.length>0,'deskripsi tetap terisi');
  const aktif=listCpButirForSemester(session,'mtk').map(b=>b.name.toLowerCase());
  assert.ok(aktif.some(nama=>d.text.toLowerCase().includes(nama.split(' ').slice(-2).join(' '))),'deskripsi memakai TP aktif');
  assert.equal(teksRapor(session,andi),d.text);
});

test('C: CP bawaan dinonaktifkan semua lalu butir lain diaktifkan - kalimat lama hilang',()=>{
  const {session,andi}=siapkan({tpSekolah:false});
  const semua=listCpButir(session,'mtk');
  const aktif=listCpButirForSemester(session,'mtk');
  for(const b of aktif.slice(2))setCpButirActive(session,'mtk',b.id,false);
  importTemplate(session);
  const sebelum=getReportDescription(session,'mtk',andi.id).text;
  for(const b of aktif.slice(0,2))setCpButirActive(session,'mtk',b.id,false);
  for(const b of semua.slice(2,4))setCpButirActive(session,'mtk',b.id,true);
  selaraskanRaporTersimpan(session);
  const d=getReportDescription(session,'mtk',andi.id);
  assert.notEqual(d.text,sebelum,'deskripsi berganti');
  for(const b of aktif.slice(0,2))assert.equal(d.butirRapor.includes(b.id),false,'butir lama tidak lagi dipakai');
  assert.equal(teksRapor(session,andi),d.text);
});

test('D: rumusan TP disunting di tempat - kalimat rapor ikut rumusan baru',()=>{
  const {session,andi}=siapkan();
  importTemplate(session);
  const tp1=listCpButirForSemester(session,'mtk')[0];
  /* Kalimat yang mirip dianggap dibetulkan: TP yang sama diperbarui di tempat (id tetap). */
  aturTpSemester(session,'mtk',1,['Membaca bilangan sampai 10.000','Menjumlah dua bilangan','Mengukur panjang benda']);
  assert.equal(listCpButirForSemester(session,'mtk')[0].id,tp1.id);
  selaraskanRaporTersimpan(session);
  const d=getReportDescription(session,'mtk',andi.id).text;
  assert.match(d,/10\.000/);
  assert.doesNotMatch(d,/sampai 1\.000\b/);
});

test('E: TP dinonaktifkan tanpa pengganti - centangnya dilepas, tidak pindah ke TP lain',()=>{
  const {session,andi}=siapkan();
  importTemplate(session);
  aturTpSemester(session,'mtk',1,['Menjumlah dua bilangan','Mengukur panjang benda']);
  selaraskanRaporTersimpan(session);
  const d=getReportDescription(session,'mtk',andi.id).text;
  assert.doesNotMatch(d,/membaca bilangan/i);
  assert.doesNotMatch(d,/mengukur panjang/i,'TP yang tidak pernah dinilai tidak boleh ikut tercantum');
  assert.match(d,/perlu bimbingan dalam menjumlah dua bilangan/);
});

test('F: deskripsi terkunci dan deskripsi tulisan guru tidak diubah',()=>{
  const {session,andi}=siapkan();
  const budi=createStudent(session,{classId:'4D',nis:'2',nisn:'0000000002',name:'Budi',gender:'L',religion:'Islam',photo:''});
  importTemplate(session);
  simpanDeskripsiCapaian(session,'mtk',[{studentId:budi.id,nilai:80,tertinggi:'Budi hebat membaca bilangan.',terendah:'Budi perlu berlatih menjumlah.'}]);
  lockReportDescription(session,'mtk',andi.id);
  const kunci=getReportDescription(session,'mtk',andi.id).text;
  aturTpSemester(session,'mtk',1,['Mengenal pecahan sederhana','Membaca jam']);
  const h=selaraskanRaporTersimpan(session);
  assert.equal(getReportDescription(session,'mtk',andi.id).text,kunci);
  assert.equal(getReportDescription(session,'mtk',budi.id).text,'Budi hebat membaca bilangan. Budi perlu berlatih menjumlah.');
  const diperiksa=h.deskripsi.perluDiperiksa.map(item=>item.studentId);
  assert.ok(diperiksa.includes(andi.id),'guru diberi tahu untuk memeriksa deskripsi terkunci yang memakai TP lama');
});

test('G: centang baru di tab Nilai & TP sesudah ganti TP tetap tersimpan apa adanya',()=>{
  const {session,andi}=siapkan();
  importTemplate(session);
  aturTpSemester(session,'mtk',1,['Mengenal pecahan sederhana','Membaca jam']);
  selaraskanRaporTersimpan(session);
  const tp=lembarKetercapaianTp(session,'mtk').tp;
  simpanKetercapaianTp(session,'mtk',[{studentId:andi.id,nilai:88,optimal:[tp[1].id],perlu:[tp[0].id]}]);
  selaraskanRaporTersimpan(session);
  const d=getReportDescription(session,'mtk',andi.id).text;
  assert.match(d,/baik dalam (cara )?membaca jam/);
  assert.match(d,/perlu bimbingan dalam pecahan sederhana|perlu bimbingan dalam mengenal pecahan sederhana/);
  /* Penyelarasan kedua tidak menulis apa pun lagi. */
  assert.equal(selaraskanRaporTersimpan(session).deskripsi.diperbarui,0);
});

test('H: import ulang yang mengubah kategori nilai tidak memunculkan peringatan "Periksa deskripsi" palsu',()=>{
  const {session,andi}=siapkan();
  importTemplate(session);
  /* Nilai turun ke kategori lain lewat Input Manual / import berikutnya. */
  const tp=lembarKetercapaianTp(session,'mtk').tp;
  const {deskripsi}=simpanImportUlang(session,60);
  assert.deepEqual(deskripsi.perluDiperiksa,[],'deskripsi centang TP diperbarui sendiri, bukan dilaporkan');
  const d=getReportDescription(session,'mtk',andi.id).text;
  assert.match(d,/mulai menunjukkan penguasaan/);
  assert.match(d,new RegExp(tp[0].teks.split(' ').slice(-2).join(' ')));
});

function simpanImportUlang(session,nilai){
  let teks=reportImportText({name:'nilai.xlsx',arrayBuffer:reportTemplateXlsx(session,'mtk')});
  const baris=teks.split('\r\n');const kolom=baris[baris.findIndex(b=>b.startsWith('No,'))].split(',');
  teks=baris.map(b=>{if(!b.includes('Andi'))return b;const sel=b.split(',');sel[kolom.indexOf('Nilai Rapor')]=String(nilai);return sel.join(',');}).join('\r\n');
  return simpanImportNilaiDenganDeskripsi(session,previewReportImport(session,'mtk',teks));
}
