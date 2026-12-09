/* v1.5.0 - permintaan pemilik untuk Ambil Data Dapodik:
   1. Token Web Service cukup sekali; semester otomatis mengikuti Dapodik setiap ganti semester
      dan tahun pelajaran.
   2. Hanya data yang dipakai e-Rapor yang masuk: data siswa dan data guru.
   3. Dua pilihan data guru: "nama saja" (wali kelas rombel tidak diubah) atau "langsung ke
      rombel" (guru yang tercatat di dua rombel ditandai, bisa tidak dicentang, dan rombelnya
      diisi guru lain - termasuk guru yang belum terdaftar di Dapodik). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ACADEMIC_YEAR } from '../src/data/constants.js';
import { semesterDapodikDariSesi, validateSchoolContext } from '../src/services/dapodik-adapter.js';
import { MODE_GURU, applyDapodikPreview, buildDapodikPreview, daftarGuruDapodik, namaRombelAplikasi } from '../src/services/dapodik-sync.js';
import { getTeacherProfile, saveTeacherProfile } from '../src/services/master.js';
import { loadDb } from '../src/services/storage.js';

function useMemoryStorage(){const values=new Map();globalThis.localStorage={getItem:key=>values.has(key)?values.get(key):null,setItem:(key,value)=>values.set(key,String(value)),removeItem:key=>values.delete(key),clear:()=>values.clear()};globalThis.sessionStorage=globalThis.localStorage;}
const read=p=>readFileSync(new URL(`../${p}`,import.meta.url),'utf8');
const ganjil=`Ganjil ${ACADEMIC_YEAR}`;
const admin={role:'admin',accountId:'admin',academicYear:ACADEMIC_YEAR,semester:ganjil};
const kodeGanjil=`${ACADEMIC_YEAR.slice(0,4)}1`;
const otomatis={npsn:'20218098',semesterId:kodeGanjil,otomatis:true};

/* Sekolah kekurangan guru: Bu Sari tercatat di Dapodik sebagai wali kelas 1A dan 2A. */
function dataset(extra={}){
  return {
    school:{npsn:'20218098',name:'SDN CONTOH',semesterId:kodeGanjil},
    teachers:[
      {dapodikId:'ptk-sari',name:'Sari Wulandari, S.Pd.',nip:'198001012010012001',gender:'P',isActive:true},
      {dapodikId:'ptk-budi',name:'Budi Santoso, S.Pd.',nip:'',gender:'L',isActive:true},
      {dapodikId:'ptk-lama',name:'Guru Pensiun',nip:'',gender:'L',isActive:false}
    ],
    classes:[
      {dapodikId:'r-1a',name:'Kelas 1 A',grade:1,teacherDapodikId:'ptk-sari',isActive:true},
      {dapodikId:'r-2a',name:'II-A',grade:2,teacherDapodikId:'ptk-sari',isActive:true},
      {dapodikId:'r-3a',name:'3A',grade:3,teacherDapodikId:'ptk-budi',isActive:true}
    ],
    subjects:[],lessons:[],
    students:[{dapodikId:'pd-1',nisn:'0011111111',nis:'1',name:'Siswa Baru Kelas 1',gender:'L',classDapodikId:'r-1a',isActive:true}],
    ...extra
  };
}

test('A. semester otomatis: kode semester dari periode e-Rapor, cocok tanpa diketik',()=>{
  assert.equal(semesterDapodikDariSesi({academicYear:'2026/2027',semester:'Ganjil 2026/2027'}),'20261');
  assert.equal(semesterDapodikDariSesi({academicYear:'2027/2028',semester:'Genap 2027/2028'}),'20272');
  assert.equal(validateSchoolContext({npsn:'20218098',semesterId:'20261'},{npsn:'20218098',semesterId:'20261',otomatis:true}),true);
  assert.equal(validateSchoolContext({npsn:'20218098',semesterId:''},{npsn:'20218098',semesterId:'20261',otomatis:true}),true,'Dapodik tanpa semester: cukup NPSN');
  assert.throws(()=>validateSchoolContext({npsn:'20218098',semesterId:'20262'},{npsn:'20218098',semesterId:'20261',otomatis:true}),/Dapodik sedang di Genap 2026\/2027.*Ganjil 2026\/2027/);
  assert.throws(()=>validateSchoolContext({npsn:'99999999',semesterId:'20261'},otomatis),/NPSN Dapodik berbeda/,'sekolah lain tetap ditolak');
});

test('B. nama rombel Dapodik yang bermacam-macam dipetakan ke 1A-6D tanpa menebak',()=>{
  const cek=(name,grade=null)=>namaRombelAplikasi({name,grade});
  assert.equal(cek('1A'),'1A');assert.equal(cek('Kelas 1 A'),'1A');assert.equal(cek('I-A'),'1A');
  assert.equal(cek('kelas vi b'),'6B');assert.equal(cek('6 D'),'6D');
  assert.equal(cek('VII A'),'','kelas 7 bukan SD');assert.equal(cek('1E'),'','rombel E tidak ada di aplikasi');
});

test('C. pilihan "nama saja": daftar nama guru disimpan, wali kelas rombel TIDAK diubah',()=>{
  useMemoryStorage();
  assert.deepEqual([...MODE_GURU],['nama','rombel']);
  const sebelum=JSON.stringify(loadDb().masterData.teachers);
  const preview=buildDapodikPreview(admin,dataset(),otomatis,{modeGuru:'nama'});
  assert.equal(preview.waliRombel.length,0);
  assert.deepEqual(preview.daftarGuru.map(item=>item.name),['Budi Santoso, S.Pd.','Sari Wulandari, S.Pd.'],'guru nonaktif tidak ikut');
  const hasil=applyDapodikPreview(admin,preview,{acceptedActionIds:preview.students.map(item=>item.id)});
  assert.equal(hasil.created.students,1,'siswa baru kelas 1 masuk');
  assert.equal(hasil.teachers.listed,2);
  assert.equal(hasil.teachers.assigned,0);
  assert.equal(JSON.stringify(loadDb().masterData.teachers),sebelum,'wali kelas tidak tersentuh');
  assert.deepEqual(daftarGuruDapodik().map(item=>item.name),['Budi Santoso, S.Pd.','Sari Wulandari, S.Pd.']);
  assert.equal(daftarGuruDapodik()[1].nip,'198001012010012001');
});

test('D. pilihan "langsung ke rombel": guru di 2 rombel ditandai, Admin bisa tidak mencentang salah satunya',()=>{
  useMemoryStorage();
  const preview=buildDapodikPreview(admin,dataset(),otomatis,{modeGuru:'rombel'});
  const per=Object.fromEntries(preview.waliRombel.map(item=>[item.classId,item]));
  assert.deepEqual(Object.keys(per).sort(),['1A','2A','3A']);
  assert.deepEqual(per['1A'].ganda,['2A']);assert.deepEqual(per['2A'].ganda,['1A']);
  assert.match(per['2A'].reason,/juga tercatat di rombel 1A/);
  assert.equal(per['3A'].ganda.length,0);
  /* Admin mengisi 2A dengan guru lain, jadi baris 2A tidak dicentang. */
  const dipilih=[...preview.students.map(item=>item.id),per['1A'].id,per['3A'].id];
  const hasil=applyDapodikPreview(admin,preview,{acceptedActionIds:dipilih});
  assert.equal(hasil.teachers.assigned,2);
  assert.equal(getTeacherProfile('1A').name,'Sari Wulandari, S.Pd.');
  assert.equal(getTeacherProfile('1A').nip,'198001012010012001');
  assert.equal(getTeacherProfile('3A').name,'Budi Santoso, S.Pd.');
  assert.equal(getTeacherProfile('2A').name,'Guru / Wali Kelas 2A','rombel yang tidak dicentang tetap seperti semula');
  /* Guru yang belum ada di Dapodik diketik manual untuk 2A. */
  saveTeacherProfile(admin,'2A',{...getTeacherProfile('2A'),name:'Rina (honorer)',nip:''});
  assert.equal(getTeacherProfile('2A').name,'Rina (honorer)');
});

test('E. nama wali kelas yang sudah diketik Admin tidak dicentang otomatis (tidak tertimpa)',()=>{
  useMemoryStorage();
  saveTeacherProfile(admin,'3A',{...getTeacherProfile('3A'),name:'Dewi Lestari',nip:''});
  saveTeacherProfile(admin,'1A',{...getTeacherProfile('1A'),name:'Sari Wulandari, S.Pd.',nip:'198001012010012001'});
  const preview=buildDapodikPreview(admin,dataset(),otomatis,{modeGuru:'rombel'});
  const per=Object.fromEntries(preview.waliRombel.map(item=>[item.classId,item]));
  assert.equal(per['3A'].defaultAccepted,false);
  assert.equal(per['3A'].localName,'Dewi Lestari');
  assert.equal(per['1A'].action,'unchanged','sudah sama, tidak perlu diterapkan');
  assert.equal(per['2A'].defaultAccepted,true,'rombel yang masih bawaan dicentang otomatis');
  applyDapodikPreview(admin,preview,{acceptedActionIds:[]});
  assert.equal(getTeacherProfile('3A').name,'Dewi Lestari');
});

test('F. pilihan guru yang tidak dikenal ditolak; data lain (ekskul, kokurikuler, nilai) tidak disentuh',()=>{
  useMemoryStorage();
  assert.throws(()=>buildDapodikPreview(admin,dataset(),otomatis,{modeGuru:'semua'}),/tidak dikenal/);
  const db=loadDb();
  const kunci=['extracurricularScores','cocurricularActivities','reportScores','assessmentScores','teacherAssignments','userAccounts'];
  const sebelum=Object.fromEntries(kunci.map(k=>[k,JSON.stringify(db[k]??null)]));
  const preview=buildDapodikPreview(admin,dataset(),otomatis,{modeGuru:'rombel'});
  applyDapodikPreview(admin,preview,{acceptedActionIds:[...preview.students,...preview.waliRombel].map(item=>item.id)});
  const sesudah=loadDb();
  for(const k of kunci)assert.equal(JSON.stringify(sesudah[k]??null),sebelum[k],`${k} tidak berubah`);
});

test('G. halaman: semester boleh kosong, dua pilihan guru, Data Guru punya daftar nama Dapodik & Kosongkan',()=>{
  const page=read('src/pages/dapodik.js');
  assert.doesNotMatch(page,/name="semesterId"[^>]*required/,'semester tidak wajib');
  assert.match(page,/Kosongkan = otomatis/);
  assert.match(page,/data-mode-guru/);
  assert.match(page,/Nama guru saja/);assert.match(page,/Guru langsung ke rombel/);
  assert.match(page,/buildDapodikPreview\(session,dataset,konteksHarapan\(\),\{modeGuru\}\)/);
  /* Ambil Data & Kirim Nilai menguji koneksi sendiri saat dibuka (token tersimpan dipakai),
     supaya refresh data cukup satu tombol. */
  assert.match(page,/if\(bagian!=='service'\)await ujiOtomatis\(\)/);
  const users=read('src/pages/users.js');
  assert.match(users,/list="daftarGuruDapodik"/);
  assert.match(users,/data-kosongkan-guru/);
  assert.match(users,/data-guru-ganda/);
});
