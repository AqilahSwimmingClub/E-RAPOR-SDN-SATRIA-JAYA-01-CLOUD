import test from 'node:test';
import assert from 'node:assert/strict';
import { ACADEMIC_YEAR, SUBJECTS_DEFAULT } from '../src/data/constants.js';
import { getReferenceOverview, updateReferenceSubject } from '../src/services/references.js';
import { getSubjectMapping, invalidateDbCache, loadDb, updateDb } from '../src/services/storage.js';
import { saveSubjectMapping } from './helpers/penugasan.js';

/* v1.5.36 - permintaan pemilik: Kelompok A/B pada Master Mata Pelajaran dapat diubah Admin
   tanpa menggeser urutan mapel ataupun nama yang sudah diatur. */

function siapkan(){
  const nilai=new Map();
  globalThis.localStorage={getItem:k=>nilai.has(k)?nilai.get(k):null,setItem:(k,v)=>nilai.set(k,String(v)),removeItem:k=>nilai.delete(k),clear:()=>nilai.clear()};
  globalThis.sessionStorage=globalThis.localStorage;
  invalidateDbCache();
}
const ganjil=`Ganjil ${ACADEMIC_YEAR}`;
const admin={role:'admin',classId:null,accountId:'admin',academicYear:ACADEMIC_YEAR,semester:ganjil};
const guru={role:'teacher',classId:'5B',accountId:'teacher:5B',academicYear:ACADEMIC_YEAR,semester:ganjil};
const urutan=daftar=>daftar.map(item=>item.id);

test('A. Bahasa Sunda dipindah ke Kelompok A: master & Mapping ikut, urutan dan nama tetap',()=>{
  siapkan();
  saveSubjectMapping(guru,SUBJECTS_DEFAULT.map(item=>({...item})));
  const sebelumMaster=urutan(getReferenceOverview().subjects),sebelumMapping=urutan(getSubjectMapping(guru));
  const hasil=updateReferenceSubject(admin,'sunda',{name:'Bahasa Sunda',group:'A'});
  assert.equal(hasil.group,'A');assert.equal(hasil.groupLabel,'Kelompok Mata Pelajaran Wajib');
  const master=getReferenceOverview().subjects;
  assert.equal(master.find(item=>item.id==='sunda').group,'A');
  assert.deepEqual(urutan(master),sebelumMaster,'urutan master tidak bergeser');
  const mapping=getSubjectMapping(guru);
  assert.equal(mapping.find(item=>item.id==='sunda').group,'A');
  assert.deepEqual(urutan(mapping),sebelumMapping,'urutan Mapping rombel tidak bergeser');
  assert.equal(mapping.find(item=>item.id==='sunda').active,true,'status aktif tidak tersentuh');
});

test('B. Bisa dikembalikan ke B; nilai selain A/B ditolak; tanpa group hanya nama yang berubah',()=>{
  siapkan();
  updateReferenceSubject(admin,'bing',{name:'Bahasa Inggris',group:'A'});
  updateReferenceSubject(admin,'bing',{name:'Bahasa Inggris',group:'b'});
  assert.equal(getReferenceOverview().subjects.find(item=>item.id==='bing').group,'B');
  assert.throws(()=>updateReferenceSubject(admin,'bing',{name:'Bahasa Inggris',group:'C'}),/harus A atau B/);
  updateReferenceSubject(admin,'mtk',{name:'Matematika Uji'});
  const mtk=getReferenceOverview().subjects.find(item=>item.id==='mtk');
  assert.equal(mtk.name,'Matematika Uji');assert.equal(mtk.group,'A');
  assert.throws(()=>updateReferenceSubject(guru,'bing',{name:'Bahasa Inggris',group:'A'}));
});

test('C. Mapping lama bernomor kembar per kelompok: urutan yang dilihat guru tetap sama',()=>{
  siapkan();
  const lama=SUBJECTS_DEFAULT.map(item=>({...item}));
  let a=0,b=0;lama.forEach(item=>{item.order=item.group==='A'?++a:++b;});
  loadDb();
  const kunci=`${ACADEMIC_YEAR}|${ganjil}|5B`;
  updateDb(db=>{db.subjectMappings[kunci]=lama;return db;});
  const harapan=SUBJECTS_DEFAULT.map(item=>item.id);
  updateReferenceSubject(admin,'sunda',{name:'Bahasa Sunda',group:'A'});
  const tersimpan=loadDb().subjectMappings[kunci];
  assert.deepEqual(tersimpan.map(item=>item.id),harapan);
  assert.deepEqual(tersimpan.map(item=>item.order),harapan.map((_,i)=>i+1));
  assert.equal(tersimpan.find(item=>item.id==='sunda').group,'A');
});
