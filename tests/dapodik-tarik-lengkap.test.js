import test from 'node:test';
import assert from 'node:assert/strict';
import { ACADEMIC_YEAR } from '../src/data/constants.js';
import { normalizeDapodikDataset } from '../src/services/dapodik-adapter.js';
import { applyDapodikPreview, buildDapodikPreview, buildDapodikScoreQueue, dapodikExtracurricularsOf, localClassIdOf, selectableDapodikActions } from '../src/services/dapodik-sync.js';
import { linkedTeacherClassIds, switchTeacherClass } from '../src/services/auth.js';
import { loadDb, updateDb } from '../src/services/storage.js';

/* Tarik data Dapodik disamakan dengan e-Rapor resmi: sekolah + kepala sekolah, guru wali
   beberapa rombel, biodata siswa lengkap, kode mapel, dan ekstrakurikuler. */

function useMemoryStorage(){const values=new Map();globalThis.localStorage={getItem:key=>values.has(key)?values.get(key):null,setItem:(key,value)=>values.set(key,String(value)),removeItem:key=>values.delete(key),clear:()=>values.clear()};globalThis.sessionStorage=globalThis.localStorage;}
const ganjil=`Ganjil ${ACADEMIC_YEAR}`;
const admin={role:'admin',accountId:'admin',academicYear:ACADEMIC_YEAR,semester:ganjil};
const konteks={npsn:'20218098',semesterId:'20262'};
/* Pilihan centang bawaan halaman: konflik dan wali yang namanya sudah diketik Admin tidak ikut. */
const pilihanBawaan=preview=>selectableDapodikActions(preview).filter(item=>item.action!=='conflict'&&item.defaultAccepted!==false).map(item=>item.id);

/* Bentuk mentah seperti WebService Dapodik (nama kolom asli). */
function mentah(){
  return {
    school:{rows:[{npsn:'20218098',nama:'SDN SATRIA JAYA 01',semester_id:'20262',sekolah_id:'sek-1',status_sekolah_str:'Negeri',
      alamat_jalan:'Jl. Satria Jaya',desa_kelurahan:'Satria Jaya',kecamatan:'Tambun Utara',kabupaten_kota:'Kab. Bekasi',propinsi:'Prov. Jawa Barat',kode_pos:'17510',nomor_telepon:'021-123',email:'SD@contoh.sch.id'}]},
    teachers:{rows:[
      {ptk_id:'ptk-kepsek',nama:'Budi Kepala',nip:'1970',jenis_ptk_id_str:'Kepala Sekolah'},
      {ptk_id:'ptk-muanah',nama:'Muanah',nip:'1985',jenis_ptk_id_str:'Guru Kelas'}
    ]},
    students:{rows:[
      {peserta_didik_id:'pd-1',nisn:'0012345678',nis:'1001',nama:'Alya',jenis_kelamin:'P',tempat_lahir:'Bekasi',tanggal_lahir:'2015-03-04 00:00:00',agama_id_str:'Katholik',nama_ayah:'Ahmad',nama_ibu:'Siti',alamat_jalan:'Kp. Rawa'},
      {peserta_didik_id:'pd-2',nisn:'0012345679',nis:'1002',nama:'Bima',jenis_kelamin:'L',tanggal_lahir:'bukan tanggal',agama_id_str:'Islam'}
    ]},
    classes:{rows:[
      {rombongan_belajar_id:'r-4c',nama:'Kelas 4C',tingkat_pendidikan_id:'4',ptk_id:'ptk-muanah',jenis_rombel:'1',
        anggota_rombel:[{peserta_didik_id:'pd-1'}],pembelajaran:[{pembelajaran_id:'pb-1',mata_pelajaran_id:'401000000',ptk_id:'ptk-muanah'}]},
      {rombongan_belajar_id:'r-6a',nama:'6 A',tingkat_pendidikan_id:'6',ptk_id:'ptk-muanah',jenis_rombel:'1',anggota_rombel:[{peserta_didik_id:'pd-2'}]},
      {rombongan_belajar_id:'r-pramuka',nama:'Pramuka',jenis_rombel:'51',anggota_rombel:[{peserta_didik_id:'pd-1'},{peserta_didik_id:'pd-2'}]}
    ]},
    subjects:null,lessons:null
  };
}

test('Adapter membaca biodata siswa, sekolah, kepala sekolah, rombel ekskul, dan pembelajaran bersarang',()=>{
  const data=normalizeDapodikDataset(mentah());
  assert.equal(data.school.status,'Negeri');
  assert.equal(data.school.postalCode,'17510');
  assert.equal(data.school.email,'sd@contoh.sch.id');
  const alya=data.students.find(item=>item.dapodikId==='pd-1');
  assert.equal(alya.birthDate,'2015-03-04');
  assert.equal(alya.religion,'Katolik');
  assert.equal(alya.parentName,'Ahmad');
  assert.equal(alya.motherName,'Siti');
  assert.equal(alya.classDapodikId,'r-4c','rombel diambil dari anggota rombel');
  assert.equal(data.students.find(item=>item.dapodikId==='pd-2').birthDate,'','tanggal tidak sah tidak ditebak');
  assert.equal(data.teachers.find(item=>item.dapodikId==='ptk-kepsek').isPrincipal,true);
  assert.deepEqual(data.extracurriculars.map(item=>item.name),['Pramuka']);
  assert.equal(data.lessons[0].classDapodikId,'r-4c');
});

test('Nama rombel Dapodik ditulis bebas tetap dipetakan, yang asing tidak ditebak',()=>{
  assert.equal(localClassIdOf('Kelas 4C'),'4C');
  assert.equal(localClassIdOf('6 A'),'6A');
  assert.equal(localClassIdOf('IV-B'),'4B');
  assert.equal(localClassIdOf('5B'),'5B');
  assert.equal(localClassIdOf('Pramuka'),'');
  assert.equal(localClassIdOf('7A'),'');
});

test('Pratinjau lalu Terapkan: sekolah, wali 2 rombel, biodata siswa, mapel, ekskul masuk sekaligus',()=>{
  useMemoryStorage();
  const data=normalizeDapodikDataset(mentah());
  const preview=buildDapodikPreview(admin,data,konteks,{modeGuru:'rombel'});
  const sekolah=preview.school[0];
  assert.ok(sekolah.changes.some(item=>item.field==='principalName'&&item.remote==='Budi Kepala'));
  assert.deepEqual(preview.waliRombel.map(item=>[item.classId,item.name,item.action,item.ganda]),[['4C','Muanah','set',['6A']],['6A','Muanah','set',['4C']]]);
  const mtk=preview.subjectMappings.find(item=>item.subjectId==='mtk');
  assert.equal(mtk.candidates[0],'401000000');
  assert.equal(preview.extracurriculars.length,1);

  const ids=pilihanBawaan(preview);
  const hasil=applyDapodikPreview(admin,preview,{acceptedActionIds:ids});
  assert.equal(hasil.created.students,2);
  assert.equal(hasil.updated.school,1);
  assert.equal(hasil.teachers.assigned,2);
  assert.ok(hasil.updated.subjects>=8);
  assert.equal(hasil.updated.extracurriculars,1);

  const db=loadDb();
  assert.equal(db.masterData.school.principalName,'Budi Kepala');
  assert.equal(db.masterData.school.postalCode,'17510');
  assert.equal(db.masterData.teachers['4C'].name,'Muanah');
  assert.equal(db.masterData.teachers['6A'].dapodikId,'ptk-muanah');
  assert.equal(db.dapodikMappings['subject|mtk'].dapodikId,'401000000');
  const alya=Object.values(db.students).find(item=>item.dapodikId==='pd-1');
  assert.equal(alya.classId,'4C');
  assert.equal(alya.birthPlace,'Bekasi');
  assert.equal(alya.religion,'Katolik');
  assert.equal(alya.parentName,'Ahmad');
  assert.deepEqual(dapodikExtracurricularsOf(admin,alya),['Pramuka']);

  /* Tarik ulang tanpa perubahan: tidak ada yang perlu diterapkan lagi. */
  const ulang=buildDapodikPreview(admin,data,konteks,{modeGuru:'rombel'});
  assert.equal(ulang.school.length,0);
  assert.ok(ulang.waliRombel.every(item=>item.action==='unchanged'));
  assert.ok(ulang.subjectMappings.every(item=>item.action!=='update'));
  assert.ok(ulang.students.every(item=>item.action==='unchanged'));
});

test('Isian lokal tidak dihapus oleh kolom Dapodik yang kosong, dan gelar lokal dipertahankan',()=>{
  useMemoryStorage();
  updateDb(db=>{db.masterData.teachers['4C']={...db.masterData.teachers['4C'],name:'Muanah, S.Pd.'};return db;});
  const data=normalizeDapodikDataset(mentah());
  const pertama=buildDapodikPreview(admin,data,konteks,{modeGuru:'rombel'});
  assert.equal(pertama.waliRombel.find(item=>item.classId==='4C').defaultAccepted,false,'nama bergelar tidak dicentang otomatis');
  applyDapodikPreview(admin,pertama,{acceptedActionIds:pilihanBawaan(pertama)});
  assert.equal(loadDb().masterData.teachers['4C'].name,'Muanah, S.Pd.');
  updateDb(db=>{const bima=Object.values(db.students).find(item=>item.dapodikId==='pd-2');bima.birthPlace='Jakarta';return db;});
  const kedua=buildDapodikPreview(admin,data,konteks);
  assert.equal(kedua.students.find(item=>item.dapodikId==='pd-2').action,'unchanged');
  applyDapodikPreview(admin,kedua,{acceptedActionIds:selectableDapodikActions(kedua).map(item=>item.id)});
  assert.equal(Object.values(loadDb().students).find(item=>item.dapodikId==='pd-2').birthPlace,'Jakarta');
});

test('Baris yang tidak dicentang Admin tidak diterapkan',()=>{
  useMemoryStorage();
  const preview=buildDapodikPreview(admin,normalizeDapodikDataset(mentah()),konteks,{modeGuru:'rombel'});
  const hasil=applyDapodikPreview(admin,preview,{acceptedActionIds:preview.students.map(item=>item.id)});
  assert.equal(hasil.updated.school,0);
  assert.equal(hasil.teachers.assigned,0);
  assert.equal(loadDb().masterData.teachers['4C'].dapodikId,undefined);
  assert.deepEqual(loadDb().dapodikMappings,{});
});

test('Guru wali dua rombel: Pilih Kelas hanya untuk rombel PTK yang sama dan akunnya aktif',()=>{
  useMemoryStorage();
  updateDb(db=>{
    for(const classId of ['4C','6A','5B'])db.userAccounts[`teacher:${classId}`]={id:`teacher:${classId}`,role:'teacher',classId,username:`Guru${classId}`,active:classId!=='5B'};
    db.masterData.teachers['4C'].dapodikId='ptk-muanah';
    db.masterData.teachers['6A'].dapodikId='ptk-muanah';
    db.masterData.teachers['5B'].dapodikPtkId='ptk-muanah'; /* bentuk lama tetap dikenali */
    return db;
  });
  assert.deepEqual(linkedTeacherClassIds('4C'),['4C','6A'],'5B belum aktif sehingga tidak ditawarkan');
  assert.deepEqual(linkedTeacherClassIds('1A'),['1A'],'guru tanpa hubungan Dapodik tetap satu rombel');
  const sesi={role:'teacher',classId:'4C',accountId:'teacher:4C',semester:ganjil,academicYear:ACADEMIC_YEAR,loggedInAt:'2026-12-12T00:00:00.000Z',expiresAt:'2026-12-12T08:00:00.000Z'};
  const pindah=switchTeacherClass(sesi,'6A');
  assert.equal(pindah.classId,'6A');
  assert.equal(pindah.accountId,'teacher:6A');
  assert.equal(pindah.expiresAt,sesi.expiresAt,'masa sesi tidak diperpanjang');
  assert.throws(()=>switchTeacherClass(sesi,'5B'),/tidak terhubung/);
  assert.throws(()=>switchTeacherClass(sesi,'1A'),/tidak terhubung/);
  assert.throws(()=>switchTeacherClass({...sesi,role:'admin'},'6A'),/hanya untuk akun Guru/);
});

test('Setelah tarik data, antrean Kirim Nilai membawa semua kode mapel kandidat',()=>{
  useMemoryStorage();
  const preview=buildDapodikPreview(admin,normalizeDapodikDataset(mentah()),konteks);
  applyDapodikPreview(admin,preview,{acceptedActionIds:pilihanBawaan(preview)});
  const mapping=loadDb().dapodikMappings['subject|agama'];
  assert.deepEqual(mapping.candidates,['100011070','100011000']);
  assert.equal(typeof buildDapodikScoreQueue,'function');
});

test('Wali yang namanya sudah sama hanya ditautkan, supaya Pilih Kelas aktif tanpa mengubah nama',()=>{
  useMemoryStorage();
  updateDb(db=>{db.masterData.teachers['4C']={...db.masterData.teachers['4C'],name:'Muanah',nip:'1985'};db.masterData.teachers['6A']={...db.masterData.teachers['6A'],name:'Muanah',nip:'1985'};return db;});
  const preview=buildDapodikPreview(admin,normalizeDapodikDataset(mentah()),konteks,{modeGuru:'rombel'});
  assert.ok(preview.waliRombel.every(item=>item.action==='unchanged'&&item.tautkan));
  applyDapodikPreview(admin,preview,{acceptedActionIds:[]});
  const guru=loadDb().masterData.teachers;
  assert.equal(guru['4C'].dapodikId,'ptk-muanah');
  assert.equal(guru['6A'].name,'Muanah');
});
