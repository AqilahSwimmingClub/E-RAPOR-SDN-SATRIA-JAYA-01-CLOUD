import test from 'node:test';
import assert from 'node:assert/strict';
import { ACADEMIC_YEAR, SUBJECTS_DEFAULT } from '../src/data/constants.js';
import { createStudent } from '../src/services/students.js';
import { invalidateDbCache } from '../src/services/storage.js';
import { getReportDescription } from '../src/services/descriptions.js';
import { aturTpSemester, listCpButirForSemester, MAKS_NAMA_BUTIR, rumusanDariNama } from '../src/services/cp-butir.js';
import { frasaKompetensiTp } from '../src/services/cp-descriptions.js';
import { daftarTpMapel, kalimatKetercapaian, MAKS_DESKRIPSI_CAPAIAN, simpanKetercapaianTp } from '../src/services/ketercapaian-tp.js';
import { saveSubjectMapping } from './helpers/penugasan.js';

/* v1.5.32 - permintaan pemilik: TP manual tidak dibatasi pendek, dan deskripsi mengikuti centang
   TP apa adanya (2 tercapai -> 2 disebut; 1 tercapai + 2 perlu -> 1 dan 2; dan sebaliknya),
   dengan kalimat positif ala Kurikulum Merdeka. */

const TP=['Membaca bilangan sampai 1.000','Menjumlah dua bilangan','Mengenal pecahan sederhana','Mengukur panjang benda'];

function siapkan(baris=TP){
  const nilai=new Map();
  globalThis.localStorage={getItem:k=>nilai.has(k)?nilai.get(k):null,setItem:(k,v)=>nilai.set(k,String(v)),removeItem:k=>nilai.delete(k),clear:()=>nilai.clear()};
  invalidateDbCache();
  const session={role:'teacher',classId:'5B',academicYear:ACADEMIC_YEAR,semester:`Ganjil ${ACADEMIC_YEAR}`};
  saveSubjectMapping(session,SUBJECTS_DEFAULT.map((item,index)=>({...item,active:item.id==='mtk',order:index+1})));
  const andi=createStudent(session,{classId:'5B',nis:'111',nisn:'0051234567',name:'Andi',gender:'L',religion:'Islam',photo:''});
  aturTpSemester(session,'mtk',1,baris);
  return {session,andi,tp:daftarTpMapel(session,'mtk')};
}
function simpan(session,andi,nilai,optimal,perlu){
  simpanKetercapaianTp(session,'mtk',[{studentId:andi.id,nilai,optimal:optimal.map(t=>t.id),perlu:perlu.map(t=>t.id)}]);
  return getReportDescription(session,'mtk',andi.id).text;
}
const kalimatTinggi=t=>t.split(/(?<=\.)\s+(?=Ananda)/)[0];

test('A. 2 TP tercapai, 0 perlu: dua-duanya disebut, tanpa kalimat perlu bimbingan',()=>{
  const {session,andi,tp}=siapkan();
  const d=simpan(session,andi,90,[tp[0],tp[1]],[]);
  assert.equal(d,'Ananda Andi menunjukkan penguasaan yang sangat baik dalam membaca bilangan sampai 1.000 dan menjumlah dua bilangan.');
});

test('B. 1 tercapai + 1 perlu: satu kalimat tercapai dan satu kalimat perlu bimbingan',()=>{
  const {session,andi,tp}=siapkan();
  const d=simpan(session,andi,82,[tp[0]],[tp[1]]);
  assert.match(d,/^Ananda Andi menunjukkan penguasaan yang [a-z ]+ dalam membaca bilangan sampai 1\.000\. Ananda Andi perlu bimbingan dalam menjumlah dua bilangan\.$/);
});

test('C. 1 tercapai + 2 perlu, dan 2 tercapai + 1 perlu: jumlah mengikuti centang',()=>{
  const {session,andi,tp}=siapkan();
  let d=simpan(session,andi,75,[tp[2]],[tp[0],tp[3]]);
  assert.match(d,/dalam mengenal pecahan sederhana\. Ananda Andi perlu bimbingan dalam membaca bilangan sampai 1\.000 dan mengukur panjang benda\.$/);
  d=simpan(session,andi,85,[tp[0],tp[3]],[tp[2]]);
  assert.match(kalimatTinggi(d),/dalam membaca bilangan sampai 1\.000 dan mengukur panjang benda\.$/);
  assert.match(d,/perlu bimbingan dalam mengenal pecahan sederhana\.$/);
});

test('D. 3 tercapai + 1 perlu: daftar memakai koma dan "dan" (EYD); hanya perlu: tanpa kalimat tercapai',()=>{
  const {session,andi,tp}=siapkan();
  let d=simpan(session,andi,92,[tp[0],tp[1],tp[2]],[tp[3]]);
  assert.match(d,/membaca bilangan sampai 1\.000, menjumlah dua bilangan, dan mengenal pecahan sederhana\./);
  d=simpan(session,andi,60,[],[tp[0],tp[1]]);
  assert.equal(d,'Ananda Andi perlu bimbingan dalam membaca bilangan sampai 1.000 dan menjumlah dua bilangan.');
});

test('E. Tingkat kalimat tertinggi mengikuti kategori nilai, selalu kalimat positif',()=>{
  const k=kat=>kalimatKetercapaian({nama:'Andi',kategori:kat,optimal:['membaca jam'],perlu:['mengukur panjang']});
  assert.equal(k('SANGAT BAIK').tertinggi,'Ananda Andi menunjukkan penguasaan yang sangat baik dalam membaca jam.');
  assert.equal(k('CUKUP').tertinggi,'Ananda Andi menunjukkan penguasaan yang cukup dalam membaca jam.');
  assert.equal(k('PERLU BIMBINGAN').tertinggi,'Ananda Andi mulai menunjukkan penguasaan dalam membaca jam.');
  assert.equal(k('BAIK').terendah,'Ananda Andi perlu bimbingan dalam mengukur panjang.');
  for(const kat of ['SANGAT BAIK','BAIK','CUKUP','PERLU BIMBINGAN'])assert.doesNotMatch(Object.values(k(kat)).join(' '),/\b(tidak|belum|kurang|gagal)\b/i);
});

test('F. TP manual panjang (lebih dari 300 huruf) tersimpan utuh dan masuk deskripsi utuh',()=>{
  const panjang='Menjelaskan '+'hubungan antara bilangan cacah, pecahan, dan desimal dalam kehidupan sehari-hari '.repeat(5).trim();
  assert.ok(panjang.length>300&&panjang.length<MAKS_NAMA_BUTIR);
  const {session,andi,tp}=siapkan([panjang,'Membaca jam']);
  assert.equal(listCpButirForSemester(session,'mtk').find(b=>b.active!==false&&b.name.startsWith('Menjelaskan'))?.name,panjang);
  const d=simpan(session,andi,88,[tp[0]],[tp[1]]);
  assert.ok(d.includes(panjang[0].toLowerCase()+panjang.slice(1)),'TP panjang tidak terpotong');
  assert.ok(rumusanDariNama(panjang).praktik.length===panjang.length);
});

test('G. Banyak TP dicentang tidak terpotong di bawah batas 700 huruf per bagian',()=>{
  assert.equal(MAKS_DESKRIPSI_CAPAIAN,700);
  const daftar=Array.from({length:8},(_,i)=>`menyelesaikan soal cerita jenis ke-${i+1}`);
  const k=kalimatKetercapaian({nama:'Andi',kategori:'BAIK',optimal:daftar,perlu:[]});
  for(const item of daftar)assert.ok(k.tertinggi.includes(item),item);
  assert.ok(k.tertinggi.length<=700);
});

test('H. Frasa kompetensi TP: kata kerja guru dipertahankan, kata benda diberi "memahami"',()=>{
  assert.equal(frasaKompetensiTp({name:'Mengenal pecahan sederhana',teori:'pecahan sederhana'}),'mengenal pecahan sederhana');
  assert.equal(frasaKompetensiTp({name:'Membaca jam',teori:'cara membaca jam',praktik:'membaca jam'}),'membaca jam');
  assert.equal(frasaKompetensiTp({name:'Pecahan senilai',teori:'pecahan senilai'}),'memahami pecahan senilai');
  assert.equal(frasaKompetensiTp({name:'Peserta didik dapat bertanya dan menjawab.'}),'bertanya dan menjawab');
  assert.equal(frasaKompetensiTp({name:'Berbagai bentuk bangun datar'}),'memahami berbagai bentuk bangun datar');
  assert.equal(frasaKompetensiTp({name:'Pancasila sebagai dasar negara'}),'memahami Pancasila sebagai dasar negara');
  assert.equal(frasaKompetensiTp({name:'Bilangan cacah sampai 100'}),'memahami bilangan cacah sampai 100');
});

test('I. TP tulisan guru yang memuat "melalui ..." masuk deskripsi UTUH; TP berkoma dipisah titik koma',()=>{
  const tpPanjang='Menjelaskan hubungan pecahan, desimal, dan persen melalui pengamatan benda konkret dan garis bilangan secara mandiri';
  const {session,andi,tp}=siapkan([tpPanjang,'Membaca jam','Mengukur panjang benda']);
  const d=simpan(session,andi,90,[tp[0],tp[1]],[tp[2]]);
  assert.equal(d,'Ananda Andi menunjukkan penguasaan yang sangat baik dalam menjelaskan hubungan pecahan, desimal, dan persen melalui pengamatan benda konkret dan garis bilangan secara mandiri; serta membaca jam. Ananda Andi perlu bimbingan dalam mengukur panjang benda.');
});

test('J. Daftar "Tujuan Pembelajaran yang diukur" menampilkan TP persis tulisan guru',()=>{
  const tpPanjang='Menjelaskan hubungan pecahan, desimal, dan persen melalui pengamatan benda konkret';
  const {tp}=siapkan([tpPanjang,'Mengenal pecahan senilai']);
  assert.deepEqual(tp.map(t=>t.teks),[tpPanjang,'Mengenal pecahan senilai']);
});
