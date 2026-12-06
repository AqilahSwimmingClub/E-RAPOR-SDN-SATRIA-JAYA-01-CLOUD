/* TP SEMESTER SEKOLAH (v1.4.46).

   Permintaan pemilik: TP yang disusun sekolah - Semester 1 DAN Semester 2, untuk SEMUA kelas
   dan SEMUA mata pelajaran - dapat dimasukkan sekaligus, lalu dipakai penilaian dan deskripsi
   rapor. Contoh TP diambil dari daftar "TP Semester 1 Kelas 5" yang dikirim pemilik. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { ACADEMIC_YEAR, SUBJECTS_DEFAULT } from '../src/data/constants.js';
import { aturTpSemester, listCpButir, listCpButirForSemester, listTpSekolah, setCpButirActive } from '../src/services/cp-butir.js';
import { getReportDescription } from '../src/services/descriptions.js';
import { assertCpButirDinilai, saveAssessmentScores, saveAssessmentSettings } from '../src/services/assessment.js';
import { selaraskanRaporTersimpan, simpanOtomatisMapelDenganDeskripsi } from '../src/services/report-bulk.js';
import { createStudent } from '../src/services/students.js';
import { invalidateDbCache } from '../src/services/storage.js';
import { commitTpImport, previewTpImport, ringkasanTpSekolah, TP_HEADERS, tpTemplateRows } from '../src/services/tp-semester.js';
import { saveSubjectMapping } from './helpers/penugasan.js';

const TP_KELAS5_S1={
  bindo:'Menentukan persamaan kata (sinonim) dan lawan kata (antonim) dari daftar kata sifat melalui latihan.',
  pancasila:'Menunjukkan dan menceritakan perilaku yang sesuai dengan nilai-nilai Pancasila sebagai suatu kesatuan dalam bentuk keimanan dan ketakwaan kepada Tuhan Yang Maha Esa.',
  ipas:'Memahami sifat-sifat bunyi dan cahaya melalui percobaan sederhana.',
  bing:'Mengenali manfaat dari bagian-bagian tubuh dalam kehidupan sehari-hari.',
  seni_rupa:'Menemukan minimal tiga unsur seni rupa yang terdapat dalam objek di lingkungan sekitar.',
  mtk:'Memahami cara menghitung penjumlahan dan pengurangan pecahan yang berbeda penyebut, serta mampu mengaplikasikannya.',
  koding:'Mengidentifikasi dan memperbaiki kesalahan dalam urutan menyelesaikan masalah sesuai dengan instruksi.',
};
const MAPEL=Object.keys(TP_KELAS5_S1);

function siapkan(classId='5B',semester='Ganjil'){
  const isi=new Map();
  globalThis.localStorage={getItem:k=>isi.has(k)?isi.get(k):null,setItem:(k,v)=>isi.set(k,String(v)),removeItem:k=>isi.delete(k),clear:()=>isi.clear()};
  invalidateDbCache();
  return sesiGuru(classId,semester,true);
}
function sesiGuru(classId,semester='Ganjil',petakan=false){
  const s={role:'teacher',classId,academicYear:ACADEMIC_YEAR,semester:`${semester} ${ACADEMIC_YEAR}`};
  if(petakan)saveSubjectMapping(s,SUBJECTS_DEFAULT.map((x,i)=>({...x,active:x.id!=='agama_kristen',order:i+1})));
  return s;
}
const admin=()=>({role:'admin',academicYear:ACADEMIC_YEAR,semester:`Ganjil ${ACADEMIC_YEAR}`,userName:'Admin'});
const csv=rows=>rows.map(row=>row.map(v=>/[",]/.test(String(v))?`"${String(v).replace(/"/g,'""')}"`:v).join(',')).join('\r\n');

test('A. Template Admin memuat Semester 1 dan 2 untuk kelas 1-6 dan seluruh mapel yang ber-CP',()=>{
  siapkan();
  const rows=tpTemplateRows(admin());
  assert.deepEqual(rows[0],TP_HEADERS);
  const kombinasi=new Set(rows.slice(1).map(r=>`${r[1]}|${r[2]}|${r[4]}`));
  for(const kelas of ['1','2','3','4','5','6'])for(const sem of [1,2]){
    for(const id of ['agama','agama_kristen','pancasila','bindo','mtk','pjok','seni_rupa','sunda'])
      assert.ok(kombinasi.has(`${kelas}|${sem}|${id}`),`${kelas}|${sem}|${id}`);
  }
  /* Mapel tanpa CP pada fase itu tidak ditawarkan. */
  assert.equal(kombinasi.has('1|1|ipas'),false);
  assert.equal(kombinasi.has('2|2|bing'),false);
  assert.equal(kombinasi.has('4|1|koding'),false);
  assert.ok(kombinasi.has('3|1|ipas')&&kombinasi.has('5|2|koding'));
});

test('B. Import Admin: TP kelas 5 masuk ke seluruh rombel 5A-5D, per semester',()=>{
  siapkan();
  const rows=[TP_HEADERS,...MAPEL.map((id,i)=>[i+1,'5','1','',id,TP_KELAS5_S1[id],'']),
    [99,'5','Genap','Matematika','','Menyelesaikan masalah KPK dan FPB dalam kehidupan sehari-hari.',''],
    [100,'3A','2','Bahasa Indonesia','','Menulis teks narasi sederhana tentang pengalaman pribadi.','Menulis'],
    [101,'5','1','','bindo','','']];
  const preview=previewTpImport(admin(),csv(rows));
  assert.equal(preview.salah,0,JSON.stringify(preview.rows.filter(r=>r.status==='salah')));
  assert.equal(preview.baru,9);
  assert.ok(preview.canCommit);
  const hasil=commitTpImport(admin(),preview);
  assert.equal(hasil.ditambah,7*4+4+1);
  for(const classId of ['5A','5B','5C','5D']){
    for(const id of MAPEL)
      assert.deepEqual(listTpSekolah(admin(),id,{classId,tpSemester:1}).map(t=>t.name),[TP_KELAS5_S1[id]],`${classId} ${id}`);
    assert.equal(listTpSekolah(admin(),'mtk',{classId,tpSemester:2}).length,1);
  }
  assert.equal(listTpSekolah(admin(),'bindo',{classId:'3A',tpSemester:2})[0].elementName,'Menulis');
  assert.equal(listTpSekolah(admin(),'bindo',{classId:'3B',tpSemester:2}).length,0);
  const ringkas=ringkasanTpSekolah(admin());
  assert.equal(ringkas.find(r=>r.classId==='5C').semester1,7);
  assert.equal(ringkas.find(r=>r.classId==='5C').semester2,1);
  /* Import ulang berkas yang sama tidak menggandakan TP. */
  const ulang=previewTpImport(admin(),csv(rows));
  assert.equal(ulang.baru,0);assert.equal(ulang.ada,9);assert.equal(ulang.canCommit,false);
});

test('C. Baris salah ditolak dengan pesan yang jelas, dan satu baris salah menahan seluruh import',()=>{
  siapkan();
  const rows=[TP_HEADERS,[1,'7','1','Matematika','','TP kelas tujuh',''],[2,'5','3','Matematika','','TP semester tiga',''],
    [3,'5','1','Fisika','','TP fisika',''],[4,'1','1','IPAS','','TP IPAS kelas 1',''],[5,'5','1','Matematika','','Pecahan','Elemen Tidak Ada'],
    [6,'5','1','Matematika','','TP yang benar','']];
  const p=previewTpImport(admin(),csv(rows));
  assert.equal(p.salah,5);assert.equal(p.baru,1);assert.equal(p.canCommit,false);
  assert.match(p.rows[0].pesan,/Kelas harus 1 sampai 6/);
  assert.match(p.rows[1].pesan,/Semester harus 1 atau 2/);
  assert.match(p.rows[2].pesan,/tidak dikenali/);
  assert.match(p.rows[3].pesan,/tidak memiliki CP di Kelas 1/);
  assert.match(p.rows[4].pesan,/Elemen CP/);
  assert.throws(()=>commitTpImport(admin(),p),/baris yang salah/);
  assert.equal(listTpSekolah(admin(),'mtk',{classId:'5A',tpSemester:1}).length,0);
});

test('D. Guru mengimpor berkas semua kelas: hanya baris kelasnya yang dipakai',()=>{
  const guru=siapkan('5B');
  const rows=[TP_HEADERS,[1,'5','1','Bahasa Indonesia','',TP_KELAS5_S1.bindo,''],[2,'4','1','Bahasa Indonesia','','TP kelas empat',''],
    [3,'5A','1','Matematika','','TP khusus 5A',''],[4,'5','2','IPAS','','Menjelaskan sistem tata surya.','']];
  const p=previewTpImport(guru,csv(rows));
  assert.equal(p.baru,2);assert.equal(p.dilewati,2);assert.equal(p.salah,0);
  assert.deepEqual(p.rombel,['5B']);
  commitTpImport(guru,p);
  assert.equal(listTpSekolah(guru,'bindo',{tpSemester:1}).length,1);
  assert.equal(listTpSekolah(admin(),'bindo',{classId:'5A',tpSemester:1}).length,0);
  /* Template Guru memuat kelasnya saja beserta TP yang sudah ada. */
  const t=tpTemplateRows(guru);
  assert.ok(t.slice(1).every(r=>r[1]==='5B'));
  assert.ok(t.some(r=>r[5]===TP_KELAS5_S1.bindo&&r[2]===1));
});

test('E. Semester berjalan memakai TP semester itu saja; TP semester lain tidak ikut',()=>{
  const ganjil=siapkan('5B','Ganjil');
  const sebelum=listCpButirForSemester(ganjil,'mtk');
  assert.ok(sebelum.length>3,'tanpa TP semester: Butir CP aktif tetap dipakai seperti biasa');
  aturTpSemester(ganjil,'mtk',1,[TP_KELAS5_S1.mtk]);
  aturTpSemester(ganjil,'mtk',2,['Menyelesaikan masalah KPK dan FPB.','Menentukan keliling dan luas bangun datar.']);
  assert.deepEqual(listCpButirForSemester(ganjil,'mtk').map(b=>b.name),[TP_KELAS5_S1.mtk]);
  const genap=sesiGuru('5B','Genap');
  assert.deepEqual(listCpButirForSemester(genap,'mtk').map(b=>b.name),['Menyelesaikan masalah KPK dan FPB.','Menentukan keliling dan luas bangun datar.']);
  /* Mapel lain tanpa TP semester tidak berubah. */
  assert.equal(listCpButirForSemester(ganjil,'bindo').length,listCpButir(ganjil,'bindo',{activeOnly:true}).length);
  /* Penilaian hanya menerima butir yang berlaku semester ini. */
  const tpGenap=listCpButirForSemester(genap,'mtk')[0];
  assert.throws(()=>assertCpButirDinilai(ganjil,'mtk',tpGenap.id));
  assert.equal(assertCpButirDinilai(genap,'mtk',tpGenap.id).id,tpGenap.id);
  assert.throws(()=>assertCpButirDinilai(ganjil,'mtk',sebelum[0].id),'Butir CP bawaan tidak dinilai bila TP semester sudah diisi');
});

test('F. Deskripsi rapor mengikuti TP semester berjalan, dan berganti saat Genap',()=>{
  const ganjil=siapkan('5B','Ganjil');
  const andi=createStudent(ganjil,{classId:'5B',nis:'51',nisn:'0000000051',name:'Andi Pratama',gender:'L',religion:'Islam',photo:''});
  saveAssessmentSettings(ganjil,'mtk',{formative:30,daily:20,practice:20,scopeSummative:15,semesterSummative:15,kktp:75});
  for(const t of ['formative','daily','practice','scopeSummative','semesterSummative'])saveAssessmentScores(ganjil,'mtk',t,{[andi.id]:92});
  simpanOtomatisMapelDenganDeskripsi(ganjil,'mtk');
  assert.doesNotMatch(getReportDescription(ganjil,'mtk',andi.id).text,/pecahan yang berbeda penyebut/);
  aturTpSemester(ganjil,'mtk',1,[TP_KELAS5_S1.mtk]);
  aturTpSemester(ganjil,'mtk',2,['Menyelesaikan masalah KPK dan FPB dalam kehidupan sehari-hari.']);
  selaraskanRaporTersimpan(ganjil);
  const teks=getReportDescription(ganjil,'mtk',andi.id).text;
  assert.match(teks,/Andi Pratama|Ananda/);
  assert.match(teks,/penjumlahan dan pengurangan pecahan yang berbeda penyebut/);
  assert.doesNotMatch(teks,/KPK/);
  const genap=sesiGuru('5B','Genap');
  for(const t of ['formative','daily','practice','scopeSummative','semesterSummative'])saveAssessmentScores(genap,'mtk',t,{[andi.id]:80});
  simpanOtomatisMapelDenganDeskripsi(genap,'mtk');
  const teksGenap=getReportDescription(genap,'mtk',andi.id).text;
  assert.match(teksGenap,/KPK dan FPB/);
  assert.doesNotMatch(teksGenap,/pecahan yang berbeda penyebut/);
});

test('G. Isi TP Semester: ubah kalimat menjaga id, hapus baris hanya menonaktifkan',()=>{
  const guru=siapkan('5B');
  aturTpSemester(guru,'bindo',1,['1. Menentukan sinonim kata sifat.','2. Menulis teks deskripsi.','3. Membaca puisi.']);
  const awal=listTpSekolah(guru,'bindo',{tpSemester:1});
  assert.deepEqual(awal.map(t=>t.name),['Menentukan sinonim kata sifat.','Menulis teks deskripsi.','Membaca puisi.']);
  /* Salah ketik dibetulkan, satu baris dihapus. */
  const hasil=aturTpSemester(guru,'bindo',1,'Menentukan sinonim kata sifat.\nMenulis teks deskripsi sederhana.');
  assert.deepEqual(hasil,{ditambah:0,diubah:1,diaktifkan:0,dinonaktifkan:1,tetap:1});
  const akhir=listTpSekolah(guru,'bindo',{tpSemester:1});
  assert.equal(akhir.length,3,'tidak ada TP yang dihapus');
  assert.equal(akhir.find(t=>t.id===awal[1].id).name,'Menulis teks deskripsi sederhana.');
  assert.equal(akhir.find(t=>t.id===awal[2].id).active,false);
  assert.equal(listCpButirForSemester(guru,'bindo').length,2);
  /* Mengetik ulang kalimat lama mengaktifkannya kembali dengan id yang sama. */
  aturTpSemester(guru,'bindo',1,'Menentukan sinonim kata sifat.\nMenulis teks deskripsi sederhana.\nMembaca puisi.');
  assert.equal(listTpSekolah(guru,'bindo',{tpSemester:1}).find(t=>t.id===awal[2].id).active,true);
  /* Mengosongkan daftar mengembalikan semester itu ke Butir CP aktif. */
  aturTpSemester(guru,'bindo',1,'');
  assert.ok(listCpButirForSemester(guru,'bindo').every(b=>!b.tpSemester));
  assert.ok(listCpButirForSemester(guru,'bindo').length>3);
});

test('H. TP sekolah memilih elemen CP yang dekat dengan kalimatnya',()=>{
  const guru=siapkan('5B');
  aturTpSemester(guru,'ipas',1,[TP_KELAS5_S1.ipas]);
  aturTpSemester(guru,'mtk',1,[TP_KELAS5_S1.mtk,'Menentukan keliling dan luas bangun datar.']);
  assert.equal(listTpSekolah(guru,'ipas')[0].elementName,'Pemahaman IPAS');
  assert.deepEqual(listTpSekolah(guru,'mtk').map(t=>t.elementName),['Bilangan','Pengukuran']);
});

test('I. Butir CP bawaan tidak dapat diberi semester TP dan sekolah tanpa TP tidak berubah',()=>{
  const guru=siapkan('5B');
  const bawaan=listCpButir(guru,'mtk')[0];
  setCpButirActive(guru,'mtk',bawaan.id,true);
  assert.equal(listCpButir(guru,'mtk')[0].tpSemester??null,null);
  for(const id of MAPEL)assert.deepEqual(listCpButirForSemester(guru,id),listCpButir(guru,id,{activeOnly:true}));
});
