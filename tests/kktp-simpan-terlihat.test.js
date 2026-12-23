import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ACADEMIC_YEAR, SUBJECTS_DEFAULT } from '../src/data/constants.js';
import { invalidateDbCache } from '../src/services/storage.js';
import { getAssessmentSettings, saveAllAssessmentSettings, saveAssessmentSettings } from '../src/services/assessment.js';
import { bacaMapelAktif, simpanMapelAktif } from '../src/ui/mapel-aktif.js';
import { saveSubjectMapping } from './helpers/penugasan.js';

/* LAPORAN PEMILIK (v1.5.27, tablet): rubrik KKTP yang sudah diisi dan disimpan "kembali ke
   bawaan", deskripsi tidak ikut. Audit aplikasi utuh di layar tablet menemukan:
   1. tombol Simpan hanya ada di atas halaman - tidak terlihat saat menyunting rubrik;
   2. halaman selalu dibuka dengan mapel PERTAMA, jadi yang tampil angka bawaan mapel lain;
   3. KKTP yang diubah lewat tab Semua Mapel tetap memakai rubrik bawaan KKTP lama. */

function siapkan(){
  const nilai=new Map();
  globalThis.localStorage={getItem:k=>nilai.has(k)?nilai.get(k):null,setItem:(k,v)=>nilai.set(k,String(v)),removeItem:k=>nilai.delete(k),clear:()=>nilai.clear()};
  invalidateDbCache();
  const session={role:'teacher',classId:'4D',academicYear:ACADEMIC_YEAR,semester:`Ganjil ${ACADEMIC_YEAR}`};
  saveSubjectMapping(session,SUBJECTS_DEFAULT.map((item,index)=>({...item,active:true,order:index+1})));
  return session;
}
const rentang=s=>s.rubric.map(item=>`${item.category} ${item.min}-${item.max}`);
const BOBOT={formative:30,daily:20,practice:20,scopeSummative:15,semesterSummative:15};

test('A. Mapel aktif diingat per rombel & semester, dan tetap setelah aplikasi dibuka ulang',()=>{
  const session=siapkan();
  const subjects=SUBJECTS_DEFAULT.map(item=>({id:item.id}));
  assert.equal(bacaMapelAktif(session,subjects),'agama','belum ada pilihan: mapel pertama');
  simpanMapelAktif(session,'mtk');
  assert.equal(bacaMapelAktif(session,subjects),'mtk');
  assert.equal(bacaMapelAktif({...session,classId:'4C'},subjects),'agama','rombel lain tidak ikut');
  assert.equal(bacaMapelAktif(session,subjects.filter(item=>item.id!=='mtk')),'agama','mapel yang sudah tidak aktif diabaikan');
  globalThis.localStorage.setItem('erapor_mapel_aktif','{rusak');
  assert.equal(bacaMapelAktif(session,subjects),'agama','data rusak tidak menggagalkan halaman');
});

test('B. KKTP diubah lewat Semua Mapel: rubrik yang masih bawaan ikut KKTP baru; rubrik guru tetap',()=>{
  const session=siapkan();
  const pakai=getAssessmentSettings(session,'bindo');
  saveAssessmentSettings(session,'bindo',{...pakai,kktp:75,rubric:[{category:'SANGAT BAIK',min:91,max:100},{category:'BAIK',min:81,max:90},{category:'CUKUP',min:75,max:80},{category:'PERLU BIMBINGAN',min:0,max:74}]});
  saveAllAssessmentSettings(session,[{subjectId:'mtk',kktp:65,...BOBOT},{subjectId:'bindo',kktp:65,...BOBOT}]);
  assert.deepEqual(rentang(getAssessmentSettings(session,'mtk')),['SANGAT BAIK 90-100','BAIK 80-89','CUKUP 65-79','PERLU BIMBINGAN 0-64']);
  assert.deepEqual(rentang(getAssessmentSettings(session,'bindo')),['SANGAT BAIK 91-100','BAIK 81-90','CUKUP 75-80','PERLU BIMBINGAN 0-74'],'rubrik susunan guru tidak diubah');
});

test('C. Halaman KKTP: tombol Simpan KKTP & Rubrik menempel di bawah, menandai perubahan belum disimpan',()=>{
  const kode=readFileSync(new URL('../src/pages/weights.js',import.meta.url),'utf8');
  assert.match(kode,/data-save-bawah/);
  assert.match(kode,/Ada perubahan yang BELUM disimpan/);
  assert.match(kode,/Perubahan belum disimpan/);
  assert.match(kode,/let subjectId=bacaMapelAktif\(session,subjects\)/);
  assert.match(kode,/simpanMapelAktif\(session,subjectId\)/);
  const css=readFileSync(new URL('../src/styles/app.css',import.meta.url),'utf8');
  assert.match(css,/\.kktp-simpan-bar\{position:sticky;bottom:0/);
});

test('D. Input Nilai Rapor, Penilaian, dan Capaian Pembelajaran membuka mapel yang terakhir dipakai',()=>{
  for(const berkas of ['reports.js','assessment.js','objectives.js']){
    const kode=readFileSync(new URL(`../src/pages/${berkas}`,import.meta.url),'utf8');
    assert.match(kode,/bacaMapelAktif\(session,subjects\)/,berkas);
    assert.match(kode,/simpanMapelAktif\(session,subjectId\)/,berkas);
  }
  assert.match(readFileSync(new URL('../sw.js',import.meta.url),'utf8'),/'\.\/src\/ui\/mapel-aktif\.js'/);
});
