import test from 'node:test';
import assert from 'node:assert/strict';
import { ACADEMIC_YEAR, SUBJECTS_DEFAULT } from '../src/data/constants.js';
import { invalidateDbCache, saveSubjectMapping, updateDb } from '../src/services/storage.js';
import { setTeacherAssignment } from '../src/services/teacher-assignments.js';
import { ensureSecurityBootstrap } from '../src/services/auth.js';
import { tambahGuruMapel } from '../src/services/guru-mapel.js';
import { renderSavedScores } from '../src/pages/reports.js';

/* v1.5.34: Cek Nilai Rapor dan Cek Deskripsi Rapor gagal terbuka ("tidak termasuk penugasan Anda")
   bila rombel menyimpan data mapel di luar tugas guru yang belum mempunyai KKTP. */
const SEM=`Ganjil ${ACADEMIC_YEAR}`;
const admin={role:'admin',classId:null,accountId:'admin',academicYear:ACADEMIC_YEAR,semester:SEM};
const wali={role:'teacher',classId:'5B',classIds:['5B'],accountId:'guru-5b',academicYear:ACADEMIC_YEAR,semester:SEM};

/* Elemen tiruan secukupnya: menyimpan innerHTML dan anak per selektor. */
function elemen(){
  const anak=new Map();
  return {innerHTML:'',disabled:false,title:'',append(){},querySelector(s){if(!anak.has(s))anak.set(s,elemen());return anak.get(s);}};
}
globalThis.document={createElement:()=>({set innerHTML(_){this.content={firstElementChild:elemen()};}})};
const isi=(sesi,mode)=>renderSavedScores(sesi,mode).querySelector('[data-list]').innerHTML;

async function siapkan(){
  const nilai=new Map();
  const simpan=()=>({getItem:k=>nilai.has(k)?nilai.get(k):null,setItem:(k,v)=>nilai.set(k,String(v)),removeItem:k=>nilai.delete(k)});
  globalThis.localStorage=simpan();globalThis.sessionStorage=globalThis.localStorage;
  invalidateDbCache();await ensureSecurityBootstrap();
  saveSubjectMapping(wali,SUBJECTS_DEFAULT.map((item,i)=>({...item,active:['mtk','pjok'].includes(item.id),order:i+1})));
  updateDb(db=>{
    const awal=`${ACADEMIC_YEAR}|${SEM}|5B|`;
    db.students[`${awal}s1`]={id:'s1',nis:'1',nisn:'1',name:'Siswa Uji',gender:'L',religion:'Islam',classId:'5B',academicYear:ACADEMIC_YEAR,semester:SEM,isActive:true};
    for(const [id,n] of [['mtk',81],['pjok',92]])db.reportScores[`${awal}${id}|s1`]={studentId:'s1',subjectId:id,finalScore:n};
    return db;
  });
}

test('Wali kelas: nilai mapel yang tidak ditugaskan tetap tampil dan halaman tidak gagal',async()=>{
  await siapkan();
  setTeacherAssignment(admin,'5B',{subjectIds:['mtk'],active:true});
  for(const mode of ['scores','descriptions']){
    const html=isi(wali,mode);
    assert.match(html,/81/);
    assert.match(html,/92/,'nilai tersimpan tidak hilang dari layar wali kelas');
  }
  assert.match(isi(wali,'scores'),/<td>—<\/td>/,'KKTP mapel di luar tugas ditulis —');
});

test('Wali kelas: mapel yang dinonaktifkan tidak membuat halaman gagal',async()=>{
  await siapkan();
  setTeacherAssignment(admin,'5B',{subjectIds:['mtk','pjok'],active:true});
  saveSubjectMapping(wali,SUBJECTS_DEFAULT.map((item,i)=>({...item,active:item.id==='mtk',order:i+1})));
  assert.match(isi(wali,'scores'),/92/);
});

test('Guru Mapel hanya melihat nilai mapel tugasnya',async()=>{
  await siapkan();
  const akun=await tambahGuruMapel(admin,{name:'Guru Uji',username:'ujipjok',tugas:[{classId:'5B',subjectIds:['pjok']}]});
  const sesi={...wali,guruMapel:true,accountId:akun.id};
  for(const mode of ['scores','descriptions']){
    const html=isi(sesi,mode);
    assert.match(html,/92/);
    assert.doesNotMatch(html,/81/,'nilai Matematika milik guru lain tidak ikut tampil');
  }
});
