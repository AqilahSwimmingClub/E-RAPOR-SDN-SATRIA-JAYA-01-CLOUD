import test from 'node:test';
import assert from 'node:assert/strict';
import { ACADEMIC_YEAR } from '../src/data/constants.js';
import { invalidateDbCache } from '../src/services/storage.js';
import { getSchoolMaster, saveSchoolMaster } from '../src/services/master.js';
import { saveReportDateDefault, statusCetakGuru, statusDokumenAdmin, savePrintSettings } from '../src/services/print-settings.js';
import { langkahAdmin, langkahGuru } from '../src/services/alur-rapor.js';

/* v1.5.56 - laporan pemilik: langkah "Logo, Tanda Tangan & Tanggal Rapor" di Dashboard Admin
   tetap bertuliskan "Periksa" walaupun logo sudah diunggah dan tanggal rapor sudah diisi.
   Sekarang langkah itu hijau begitu isiannya lengkap; hal yang sama untuk langkah "Tanggal
   Cetak & Penanda Tangan" serta KKTP/Penilaian di Dashboard Guru. */
function useMemoryStorage(){
  const nilai=new Map();
  globalThis.localStorage={getItem:k=>nilai.has(k)?nilai.get(k):null,
    setItem:(k,v)=>nilai.set(k,String(v)),removeItem:k=>nilai.delete(k),clear:()=>nilai.clear()};
  invalidateDbCache();
}
const semester=`Ganjil ${ACADEMIC_YEAR}`;
const admin={role:'admin',academicYear:ACADEMIC_YEAR,semester,userName:'Admin'};
const guru={role:'teacher',classId:'5B',academicYear:ACADEMIC_YEAR,semester};
const LOGO='data:image/png;base64,iVBORw0KGgo=';
const dokumen=langkah=>langkah.find(item=>item.id==='dokumen');

test('1. Admin: belum lengkap tetap Periksa dan menyebut yang kurang; lengkap menjadi Selesai',()=>{
  useMemoryStorage();
  let langkah=dokumen(langkahAdmin({kesiapan:{items:[]},dokumen:statusDokumenAdmin(admin)}));
  assert.equal(langkah.status,'info');
  assert.match(langkah.ket,/logo/);assert.match(langkah.ket,/tanggal rapor/);
  saveSchoolMaster(admin,{...getSchoolMaster(),name:'SD Contoh',schoolLogo:LOGO,principalName:'Kepala Contoh',principalNip:'1985'});
  langkah=dokumen(langkahAdmin({kesiapan:{items:[]},dokumen:statusDokumenAdmin(admin)}));
  assert.equal(langkah.status,'info');assert.doesNotMatch(langkah.ket,/logo/);
  assert.equal(langkah.route,'reference-report-date','tinggal tanggal: langsung ke menu Tanggal Rapor');
  saveReportDateDefault(admin,{reportDate:'2026-12-19',reportCity:'Bekasi'});
  langkah=dokumen(langkahAdmin({kesiapan:{items:[]},dokumen:statusDokumenAdmin(admin)}));
  assert.equal(langkah.status,'selesai');
});

test('2. Admin: tanggal semester lain tidak membuat semester ini hijau',()=>{
  useMemoryStorage();
  saveSchoolMaster(admin,{...getSchoolMaster(),name:'SD Contoh',schoolLogo:LOGO,principalName:'Kepala Contoh',principalNip:'1985'});
  saveReportDateDefault(admin,{semester:`Genap ${ACADEMIC_YEAR}`,reportDate:'2027-06-19'});
  assert.equal(statusDokumenAdmin(admin).tanggal,false);
});

test('3. Guru: mengikuti isian Admin; hijau tanpa harus menyimpan ulang',()=>{
  useMemoryStorage();
  assert.equal(dokumen(langkahGuru({report:{students:[]},cetak:statusCetakGuru(guru)})).status,'info');
  saveSchoolMaster(admin,{...getSchoolMaster(),name:'SD Contoh',principalName:'Kepala Contoh',principalNip:'1985'});
  saveReportDateDefault(admin,{reportDate:'2026-12-19'});
  /* Nama wali kelas belum ada: masih Periksa dan disebut. */
  let langkah=dokumen(langkahGuru({report:{students:[]},cetak:statusCetakGuru(guru)}));
  assert.equal(langkah.status,'info');assert.match(langkah.ket,/wali kelas/);
  savePrintSettings(guru,{principalName:'Kepala Contoh',principalNip:'1985',teacherName:'Guru Contoh',printDate:''});
  langkah=dokumen(langkahGuru({report:{students:[]},cetak:statusCetakGuru(guru)}));
  assert.equal(langkah.status,'selesai');
});

test('4. Guru: KKTP dan Penilaian hijau setelah nilai rapor seluruh siswa lengkap',()=>{
  const lengkap={students:[{categories:{}},{categories:{}}]};
  const belum={students:[{categories:{}},{categories:{scores:false}}]};
  const status=(report,id)=>langkahGuru({report}).find(item=>item.id===id).status;
  for(const id of ['kktp','penilaian']){
    assert.equal(status(lengkap,id),'selesai',id);
    assert.equal(status(belum,id),'info',id);
    assert.equal(status({students:[]},id),'info',`${id} tanpa siswa`);
  }
});

test('5. Pemanggil lama tanpa data dokumen tetap aman (Periksa)',()=>{
  assert.equal(dokumen(langkahAdmin({kesiapan:{items:[]}})).status,'info');
  assert.equal(dokumen(langkahGuru({report:{students:[]}})).status,'info');
});
