/* TP BAWAAN (v1.4.47).

   Permintaan pemilik: TP disusun dari CP di PDF Kepka BSKAP 046/H/KR/2025 (dan CP Bahasa
   Sunda Jawa Barat) menjadi versi spesifik per kelas dan per semester yang bisa langsung
   dipakai sekolah - semua mata pelajaran, semua kelas, Semester 1 dan 2. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { ACADEMIC_YEAR, SUBJECTS_DEFAULT } from '../src/data/constants.js';
import { cpBerlaku, cpElements } from '../src/data/curriculum-cp.js';
import { jumlahTpBawaan, kelasTpBawaan, subjectsWithTpBawaan, tpBawaan } from '../src/data/tp-bawaan.js';
import { aturTpSemester, listCpButirForSemester, listTpSekolah, MAKS_NAMA_BUTIR } from '../src/services/cp-butir.js';
import { getReportDescription } from '../src/services/descriptions.js';
import { saveAssessmentScores, saveAssessmentSettings } from '../src/services/assessment.js';
import { simpanOtomatisMapelDenganDeskripsi } from '../src/services/report-bulk.js';
import { createStudent } from '../src/services/students.js';
import { invalidateDbCache } from '../src/services/storage.js';
import { pakaiTpBawaan, previewTpImport, rencanaTpBawaan, ringkasanTpSekolah, TP_HEADERS, tpBawaanRows } from '../src/services/tp-semester.js';
import { saveSubjectMapping } from './helpers/penugasan.js';

const FASE={1:'A',2:'A',3:'B',4:'B',5:'C',6:'C'};
const MAPEL_BER_CP=['agama','agama_kristen','pancasila','bindo','mtk','ipas','pjok','seni_rupa','bing','sunda','koding'];

function siapkan(classId='5B',semester='Ganjil'){
  const isi=new Map();
  globalThis.localStorage={getItem:k=>isi.has(k)?isi.get(k):null,setItem:(k,v)=>isi.set(k,String(v)),removeItem:k=>isi.delete(k),clear:()=>isi.clear()};
  invalidateDbCache();
  const s=sesiGuru(classId,semester);
  saveSubjectMapping(s,SUBJECTS_DEFAULT.map((x,i)=>({...x,active:true,order:i+1})));
  return s;
}
function sesiGuru(classId,semester='Ganjil'){
  return {role:'teacher',classId,academicYear:ACADEMIC_YEAR,semester:`${semester} ${ACADEMIC_YEAR}`};
}
const admin=()=>({role:'admin',academicYear:ACADEMIC_YEAR,semester:`Ganjil ${ACADEMIC_YEAR}`,userName:'Admin'});
const csv=rows=>rows.map(row=>row.map(v=>/[",]/.test(String(v))?`"${String(v).replace(/"/g,'""')}"`:v).join(',')).join('\r\n');

test('A. Semua mapel ber-CP, semua kelas yang berlaku, Semester 1 dan 2 punya 3-5 TP Bawaan',()=>{
  assert.deepEqual(subjectsWithTpBawaan().sort(),[...MAPEL_BER_CP].sort());
  for(const subjectId of MAPEL_BER_CP)for(const kelas of [1,2,3,4,5,6]){
    const berlaku=cpBerlaku(subjectId,FASE[kelas]);
    assert.equal(kelasTpBawaan(subjectId).includes(kelas),berlaku,`${subjectId} kelas ${kelas}`);
    if(!berlaku)continue;
    for(const semester of [1,2]){
      const daftar=tpBawaan(subjectId,kelas,semester);
      assert.ok(daftar.length>=3&&daftar.length<=5,`${subjectId} kelas ${kelas} semester ${semester}: ${daftar.length} TP`);
    }
  }
  assert.ok(jumlahTpBawaan()>=400,`total ${jumlahTpBawaan()}`);
});

test('B. Setiap TP Bawaan terikat ke elemen CP resmi fasenya, tidak kosong, tidak kembar',()=>{
  for(const subjectId of MAPEL_BER_CP)for(const kelas of kelasTpBawaan(subjectId)){
    const elemenFase=new Set(cpElements(subjectId,FASE[kelas]).map(item=>item.id));
    const kalimat=new Set();
    for(const semester of [1,2])for(const tp of tpBawaan(subjectId,kelas,semester)){
      assert.ok(tp.elementId&&elemenFase.has(tp.elementId),`${subjectId} ${kelas}: ${tp.name}`);
      assert.ok(tp.name.length>=15&&tp.name.length<=MAKS_NAMA_BUTIR,tp.name);
      assert.match(tp.name,/^[A-Z]/);
      const k=tp.name.toLowerCase();
      assert.equal(kalimat.has(k),false,`kembar: ${tp.name}`);kalimat.add(k);
    }
  }
  /* "5A" dibaca sebagai kelas 5. */
  assert.deepEqual(tpBawaan('mtk','5A',1),tpBawaan('mtk',5,1));
  assert.deepEqual(tpBawaan('ipas',1,1),[]);
});

test('C. Guru: Pakai TP Bawaan mengisi seluruh mapel kelasnya; Ganjil menilai TP Semester 1, Genap TP Semester 2',()=>{
  const ganjil=siapkan('5B','Ganjil');
  const hasil=pakaiTpBawaan(ganjil);
  assert.ok(hasil.ditambah>=60,`ditambah ${hasil.ditambah}`);
  assert.equal(hasil.kotakDilewati,0);
  for(const subjectId of MAPEL_BER_CP){
    const s1=tpBawaan(subjectId,5,1).map(tp=>tp.name);
    assert.deepEqual(listTpSekolah(ganjil,subjectId,{tpSemester:1}).map(tp=>tp.name),s1,subjectId);
    assert.deepEqual(listCpButirForSemester(ganjil,subjectId).map(tp=>tp.name),s1,subjectId);
  }
  const genap=sesiGuru('5B','Genap');
  assert.deepEqual(listCpButirForSemester(genap,'mtk').map(tp=>tp.name),tpBawaan('mtk',5,2).map(tp=>tp.name));
  /* Rombel lain tidak tersentuh. */
  assert.equal(listTpSekolah(sesiGuru('5A'),'mtk',{classId:'5A'}).length,0);
  /* Dijalankan ulang: tidak ada yang digandakan. */
  assert.equal(pakaiTpBawaan(ganjil).ditambah,0);
});

test('D. TP yang sudah diisi sekolah tidak ditimpa; hanya semester kosong yang diisi',()=>{
  const guru=siapkan('5B','Ganjil');
  aturTpSemester(guru,'mtk',1,['Menentukan KPK dua bilangan dengan faktorisasi prima.']);
  const rencana=rencanaTpBawaan(guru);
  assert.equal(rencana.kotakDilewati,1);
  assert.equal(rencana.entri.some(e=>e.subjectId==='mtk'&&e.tpSemester===1),false);
  pakaiTpBawaan(guru);
  assert.deepEqual(listTpSekolah(guru,'mtk',{tpSemester:1}).map(tp=>tp.name),['Menentukan KPK dua bilangan dengan faktorisasi prima.']);
  assert.equal(listTpSekolah(guru,'mtk',{tpSemester:2}).length,tpBawaan('mtk',5,2).length);
});

test('E. Admin: Pakai TP Bawaan mengisi 24 rombel kelas 1-6 sesuai kelas masing-masing',()=>{
  siapkan('1A');
  const hasil=pakaiTpBawaan(admin());
  assert.ok(hasil.ditambah>=1500,`ditambah ${hasil.ditambah}`);
  const ringkas=ringkasanTpSekolah(admin());
  assert.equal(ringkas.length,24);
  for(const item of ringkas)assert.ok(item.semester1>=20&&item.semester2>=20,`${item.classId} ${item.semester1}/${item.semester2}`);
  assert.deepEqual(listTpSekolah(admin(),'mtk',{classId:'2C',tpSemester:2}).map(tp=>tp.name),tpBawaan('mtk',2,2).map(tp=>tp.name));
  assert.deepEqual(listTpSekolah(admin(),'koding',{classId:'6D',tpSemester:1}).map(tp=>tp.name),tpBawaan('koding',6,1).map(tp=>tp.name));
  assert.equal(listTpSekolah(admin(),'ipas',{classId:'1A'}).length,0);
});

test('F. Berkas Excel TP Bawaan berformat Template TP dan dapat diimpor kembali tanpa salah',()=>{
  siapkan('1A');
  const rows=tpBawaanRows(admin());
  assert.deepEqual(rows[0],TP_HEADERS);
  assert.equal(rows.length-1,jumlahTpBawaan());
  const preview=previewTpImport(admin(),csv(rows));
  assert.equal(preview.salah,0);
  assert.equal(preview.baru,jumlahTpBawaan());
  /* Elemen CP di berkas dibaca kembali sebagai elemen yang sama. */
  for(const row of preview.rows.slice(0,40))assert.ok(row.elementId,row.tp);
  /* Guru hanya mendapat kelasnya sendiri. */
  const guruRows=tpBawaanRows(siapkan('3C'));
  assert.ok(guruRows.slice(1).every(row=>row[1]==='3C'));
  assert.ok(guruRows.some(row=>row[4]==='ipas')&&!guruRows.some(row=>row[4]==='koding'));
});

test('G. Deskripsi rapor memakai TP Bawaan semester berjalan',()=>{
  const ganjil=siapkan('5B','Ganjil');
  const andi=createStudent(ganjil,{classId:'5B',nis:'51',nisn:'0000000051',name:'Andi Pratama',gender:'L',religion:'Islam',photo:''});
  pakaiTpBawaan(ganjil);
  saveAssessmentSettings(ganjil,'mtk',{formative:30,daily:20,practice:20,scopeSummative:15,semesterSummative:15,kktp:75});
  for(const t of ['formative','daily','practice','scopeSummative','semesterSummative'])saveAssessmentScores(ganjil,'mtk',t,{[andi.id]:92});
  simpanOtomatisMapelDenganDeskripsi(ganjil,'mtk');
  const teks=getReportDescription(ganjil,'mtk',andi.id).text;
  assert.match(teks,/bilangan cacah sampai 1\.000\.000|100\.000|pecahan/);
  assert.doesNotMatch(teks,/KPK/);
});

test('H. Intrakurikuler yang masih memakai Butir CP setelah TP Bawaan dipasang diberi pesan yang benar',async()=>{
  const { previewAllIntracurricular, saveAllIntracurricular }=await import('../src/services/intracurricular.js');
  const { ringkasanDeskripsi, selaraskanRaporTersimpan }=await import('../src/services/report-bulk.js');
  const guru=siapkan('5B','Ganjil');
  createStudent(guru,{classId:'5B',nis:'51',nisn:'0000000051',name:'Andi Pratama',gender:'L',religion:'Islam',photo:''});
  const butir=listCpButirForSemester(guru,'mtk');
  saveAllIntracurricular(guru,{subjectId:'mtk',rows:previewAllIntracurricular(guru,{subjectId:'mtk',butirIds:[butir[0].id],predicate:'Baik'}).rows});
  pakaiTpBawaan(guru);
  const pesan=ringkasanDeskripsi(selaraskanRaporTersimpan(guru).deskripsi).join(' ');
  assert.match(pesan,/semester ini memakai TP sekolah/);
  assert.doesNotMatch(pesan,/sudah dinonaktifkan/);
});
