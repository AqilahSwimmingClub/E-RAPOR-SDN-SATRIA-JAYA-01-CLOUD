/* v1.5.37 - permintaan pemilik: siswa yang sudah ada di rapor TIDAK dipindah rombel oleh
   Tarik Data Dapodik. Contoh nyata: siswa belajar di 5B, tetapi Dapodik keliru mencatatnya di
   5D. Sesudah Tarik Data siswa harus tetap di 5B beserta nilainya. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { ACADEMIC_YEAR, SUBJECTS_DEFAULT } from '../src/data/constants.js';
import { applyDapodikPreview, buildDapodikPreview } from '../src/services/dapodik-sync.js';
import { getReportScore, saveManualReportScore } from '../src/services/report.js';
import { createStudent, listStudents } from '../src/services/students.js';
import { invalidateDbCache } from '../src/services/storage.js';
import { saveSubjectMapping } from './helpers/penugasan.js';

function siapkan(){
  const nilai=new Map();
  globalThis.localStorage={getItem:k=>nilai.has(k)?nilai.get(k):null,setItem:(k,v)=>nilai.set(k,String(v)),removeItem:k=>nilai.delete(k),clear:()=>nilai.clear()};
  globalThis.sessionStorage=globalThis.localStorage;
  invalidateDbCache();
}
const ganjil=`Ganjil ${ACADEMIC_YEAR}`;
const admin={role:'admin',accountId:'admin',academicYear:ACADEMIC_YEAR,semester:ganjil};
const guru5B={role:'teacher',classId:'5B',accountId:'teacher:5B',academicYear:ACADEMIC_YEAR,semester:ganjil};
const kode=`${ACADEMIC_YEAR.slice(0,4)}1`;
const konteks={npsn:'20218098',semesterId:kode,otomatis:true};

function dataset(siswa){
  return {
    school:{npsn:'20218098',name:'SDN CONTOH',semesterId:kode},
    teachers:[],subjects:[],lessons:[],
    classes:[{dapodikId:'r-5b',name:'5B',grade:5,isActive:true},{dapodikId:'r-5d',name:'5D',grade:5,isActive:true}],
    students:siswa
  };
}
function terapkanSemua(preview){
  return applyDapodikPreview(admin,preview,{acceptedActionIds:preview.students.filter(item=>item.action!=='unchanged').map(item=>item.id)});
}

test('A. Siswa 5B yang di Dapodik tercatat 5D tetap di 5B, nilainya tetap terbaca guru 5B',()=>{
  siapkan();
  saveSubjectMapping(guru5B,SUBJECTS_DEFAULT.map(item=>({...item})));
  const siswa=createStudent(guru5B,{classId:'5B',nis:'101',nisn:'0123456789',name:'Siswa Salah Rombel',gender:'P',religion:'Islam',photo:''});
  const teman=createStudent(guru5B,{classId:'5B',nis:'102',nisn:'0123456780',name:'Siswa Rombel Benar',gender:'L',religion:'Islam',photo:''});
  saveManualReportScore(guru5B,'mtk',siswa.id,88);
  const preview=buildDapodikPreview(admin,dataset([
    {dapodikId:'pd-1',nisn:'0123456789',nis:'101',name:'Siswa Salah Rombel',gender:'P',birthPlace:'Bekasi',classDapodikId:'r-5d',isActive:true},
    {dapodikId:'pd-2',nisn:'0123456780',nis:'102',name:'Siswa Rombel Benar',gender:'L',classDapodikId:'r-5b',isActive:true}
  ]),konteks);
  const baris=preview.students.find(item=>item.localId===siswa.id);
  assert.equal(baris.classId,'5B','pratinjau tidak memindahkan ke 5D');
  assert.equal(baris.rombelDapodik,'5D');
  assert.match(baris.reason,/Dapodik tercatat di rombel 5D\. Tetap di 5B/);
  assert.ok(preview.peringatan.some(teks=>/1 siswa tercatat di rombel berbeda/.test(teks)));
  assert.equal(preview.students.filter(item=>item.action==='archive').length,0,'tidak ada siswa yang dinonaktifkan');
  terapkanSemua(preview);
  const kelas5B=listStudents(guru5B,{classId:'5B'});
  const tersimpan=kelas5B.find(item=>item.id===siswa.id);
  assert.ok(tersimpan,'siswa masih ada di 5B');
  assert.equal(tersimpan.classId,'5B');assert.equal(tersimpan.isActive,true);
  assert.equal(tersimpan.dapodikId,'pd-1','tetap terhubung ke Dapodik untuk Kirim Nilai');
  assert.equal(tersimpan.birthPlace,'Bekasi','biodata lain tetap diperbarui');
  assert.ok(kelas5B.some(item=>item.id===teman.id));
  assert.equal(getReportScore(guru5B,'mtk',siswa.id).finalScore,88,'nilai rapor 5B tetap ada');
  assert.equal(listStudents(admin,{classId:'5D'}).length,0,'tidak muncul di 5D');
});

test('B. Tarik ulang sesudahnya: tidak ada perubahan berulang; siswa baru tetap masuk rombel Dapodik',()=>{
  siapkan();
  const siswa=createStudent(guru5B,{classId:'5B',nis:'101',nisn:'0123456789',name:'Siswa Salah Rombel',gender:'P',religion:'Islam',photo:''});
  const data=dataset([
    {dapodikId:'pd-1',nisn:'0123456789',nis:'101',name:'Siswa Salah Rombel',gender:'P',classDapodikId:'r-5d',isActive:true},
    {dapodikId:'pd-3',nisn:'0123456781',nis:'103',name:'Siswa Baru',gender:'L',classDapodikId:'r-5d',isActive:true}
  ]);
  terapkanSemua(buildDapodikPreview(admin,data,konteks));
  const ulang=buildDapodikPreview(admin,data,konteks);
  assert.equal(ulang.students.find(item=>item.localId===siswa.id).action,'unchanged','beda rombel saja bukan perubahan');
  assert.equal(listStudents(admin,{classId:'5D'}).map(item=>item.name).join(),'Siswa Baru','siswa baru masuk rombel Dapodik');
  assert.equal(listStudents(admin,{classId:'5B'}).map(item=>item.id).join(),siswa.id);
});

test('C. Nilai yang dulu terkirim ke rombel Dapodik keliru dikirim ulang sesudah operator membetulkan rombel',async()=>{
  siapkan();
  saveSubjectMapping(guru5B,SUBJECTS_DEFAULT.map(item=>({...item})));
  const { buildDapodikScoreQueue, recordDapodikPushResult } = await import('../src/services/dapodik-sync.js');
  const { updateDb } = await import('../src/services/storage.js');
  const siswa=createStudent(guru5B,{classId:'5B',nis:'101',nisn:'0123456789',name:'Siswa Salah Rombel',gender:'P',religion:'Islam',photo:''});
  saveManualReportScore(guru5B,'mtk',siswa.id,88);
  updateDb(db=>{db.dapodikMappings={'subject|mtk':{dapodikId:'mtk-d',candidates:['mtk-d']}};return db;});
  const tarik=rombel=>terapkanSemua(buildDapodikPreview(admin,dataset([{dapodikId:'pd-1',nisn:'0123456789',nis:'101',name:'Siswa Salah Rombel',gender:'P',classDapodikId:rombel,isActive:true}]),konteks));
  tarik('r-5d');
  let antre=buildDapodikScoreQueue(admin,{classId:'5B'});
  assert.equal(antre.items.length,1,'nilai siswa ikut antrean kelas 5B rapor');
  recordDapodikPushResult(admin,{items:[{queueId:antre.items[0].queueId,status:'success',rombelId:'r-5d'}]});
  assert.equal(buildDapodikScoreQueue(admin,{classId:'5B'}).items.length,0,'sudah terkirim, tidak dobel');
  tarik('r-5d');
  assert.equal(buildDapodikScoreQueue(admin,{classId:'5B'}).items.length,0,'rombel Dapodik sama: tetap tidak dikirim ulang');
  tarik('r-5b');
  antre=buildDapodikScoreQueue(admin,{classId:'5B'});
  assert.equal(antre.items.length,1,'operator membetulkan rombel: nilai disiapkan kirim ulang');
  recordDapodikPushResult(admin,{items:[{queueId:antre.items[0].queueId,status:'success',rombelId:'r-5b'}]});
  assert.equal(buildDapodikScoreQueue(admin,{classId:'5B'}).items.length,0);
  assert.equal(listStudents(guru5B,{classId:'5B'})[0].id,siswa.id);
});

test('D. Data lama tanpa catatan rombel Dapodik tidak memicu kirim ulang',async()=>{
  siapkan();
  saveSubjectMapping(guru5B,SUBJECTS_DEFAULT.map(item=>({...item})));
  const { buildDapodikScoreQueue, recordDapodikPushResult } = await import('../src/services/dapodik-sync.js');
  const { updateDb } = await import('../src/services/storage.js');
  const siswa=createStudent(guru5B,{classId:'5B',nis:'101',nisn:'0123456789',name:'Siswa Lama',gender:'P',religion:'Islam',photo:''});
  updateDb(db=>{for(const r of Object.values(db.students))if(r.id===siswa.id)r.dapodikId='pd-1';db.dapodikMappings={'subject|mtk':{dapodikId:'mtk-d',candidates:['mtk-d']}};return db;});
  saveManualReportScore(guru5B,'mtk',siswa.id,80);
  const antre=buildDapodikScoreQueue(admin,{classId:'5B'});
  recordDapodikPushResult(admin,{items:[{queueId:antre.items[0].queueId,status:'success'}]});
  terapkanSemua(buildDapodikPreview(admin,dataset([{dapodikId:'pd-1',nisn:'0123456789',nis:'101',name:'Siswa Lama',gender:'P',classDapodikId:'r-5b',isActive:true}]),konteks));
  assert.equal(buildDapodikScoreQueue(admin,{classId:'5B'}).items.length,0,'kiriman lama tanpa rombelId dianggap tetap berhasil');
});
