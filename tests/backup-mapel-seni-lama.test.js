/* v1.4.75: Download Backup gagal "…5B harus memuat 11 mata pelajaran".

   Sejak v1.4.27 mapel Seni dan Budaya ('seni') dihapus dari daftar bawaan. Pada rombel yang
   SUDAH memakai mapel itu (ada nilai/TP), hapusMapelSeniDanBudaya() sengaja hanya
   MENONAKTIFKANNYA agar nilai lama tidak hilang, sehingga mapping rombel tetap berisi 12 mapel.
   Validasi backup masih menuntut tepat 11 id bawaan, jadi backup rombel itu selalu ditolak. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { ACADEMIC_YEAR, SUBJECTS_DEFAULT } from '../src/data/constants.js';
import { buildBackup, parseBackupText, restoreBackup, validateBackupPayload } from '../src/services/backup.js';
import { loadDb, updateDb, invalidateDbCache } from '../src/services/storage.js';
import { createStudent } from '../src/services/students.js';

let simpanan=new Map();
globalThis.localStorage={getItem:k=>simpanan.has(k)?simpanan.get(k):null,setItem:(k,v)=>simpanan.set(k,String(v)),removeItem:k=>simpanan.delete(k),clear:()=>simpanan.clear()};
const sesiAdmin={role:'admin',classId:null,academicYear:ACADEMIC_YEAR,semester:`Ganjil ${ACADEMIC_YEAR}`};
const sesiGuru={role:'teacher',classId:'5B',academicYear:ACADEMIC_YEAR,semester:`Ganjil ${ACADEMIC_YEAR}`};
const SENI={id:'seni',group:'A',groupLabel:'Kelompok Mata Pelajaran Wajib',name:'Seni dan Budaya',active:false};

function siapkan(){
  simpanan=new Map();invalidateDbCache();
  createStudent(sesiGuru,{classId:'5B',nis:'1',nisn:'9900000001',name:'Siswa Satu',gender:'L',religion:'Islam',birthPlace:'Kota',birthDate:'2015-01-02',parentName:'Ortu',address:'Jl'});
  /* Mapping 5B seperti di perangkat lama: 11 mapel bawaan + Seni dan Budaya nonaktif. */
  updateDb(db=>{const kunci=`${ACADEMIC_YEAR}|Ganjil ${ACADEMIC_YEAR}|5B`;
    db.subjectMappings[kunci]=[...SUBJECTS_DEFAULT.slice(0,7),SENI,...SUBJECTS_DEFAULT.slice(7)].map((m,i)=>({...m,order:i+1}));return db;});
}

for(const [nama,sesi] of [['Admin',sesiAdmin],['Guru',sesiGuru]]){
  test(`Backup ${nama} berhasil walau mapping masih memuat Seni dan Budaya nonaktif`,()=>{
    siapkan();
    const payload=buildBackup(sesi);
    assert.doesNotThrow(()=>validateBackupPayload(payload));
    const dibaca=parseBackupText(JSON.stringify(payload));
    /* Dan dapat dipulihkan kembali tanpa kehilangan mapel lama itu. */
    restoreBackup(dibaca,sesi);
    const mapping=Object.values(loadDb().subjectMappings).find(list=>list.some(m=>m.id==='seni'));
    assert.ok(mapping,'Seni dan Budaya lama tetap ada setelah restore');
    assert.equal(mapping.length,SUBJECTS_DEFAULT.length+1);
  });
}

test('Validasi tetap menolak mapel asing, duplikat, atau mapel bawaan yang hilang',()=>{
  siapkan();
  const payload=buildBackup(sesiAdmin);
  const kunci=Object.keys(payload.data.subjectMappings)[0];
  const salin=()=>JSON.parse(JSON.stringify(payload));
  let p=salin();p.data.subjectMappings[kunci].push({...SENI,id:'asing',order:99});
  assert.throws(()=>validateBackupPayload(p));
  p=salin();p.data.subjectMappings[kunci].push({...SENI,order:13});
  assert.throws(()=>validateBackupPayload(p),/duplikat/);
  p=salin();p.data.subjectMappings[kunci]=p.data.subjectMappings[kunci].filter(m=>m.id!=='mtk').map((m,i)=>({...m,order:i+1}));
  assert.throws(()=>validateBackupPayload(p));
});

/* Bug kedua yang ditemukan saat menguji tombol Download Backup di browser: backup Admin
   ditolak "Bagian data.teacherUsageActivation tidak dikenal" begitu Admin pernah membuka
   menu Guru (admin-readiness.js menyimpan koleksi global itu). */
test('Backup Admin berhasil setelah Admin membuka menu Guru, dan pulih utuh',()=>{
  siapkan();
  const nilai={[`${ACADEMIC_YEAR}|Ganjil ${ACADEMIC_YEAR}`]:{active:true,history:[]}};
  updateDb(db=>{db.teacherUsageActivation=nilai;return db;});
  const payload=buildBackup(sesiAdmin);
  assert.deepEqual(payload.data.teacherUsageActivation,nilai);
  restoreBackup(parseBackupText(JSON.stringify(payload)),sesiAdmin);
  assert.deepEqual(loadDb().teacherUsageActivation,nilai);
  /* Backup Guru tidak membawa koleksi global ini. */
  assert.deepEqual(buildBackup(sesiGuru).data.teacherUsageActivation,{});
});

test('Berkas backup lama tanpa teacherUsageActivation tetap dapat dipulihkan',()=>{
  siapkan();
  const payload=buildBackup(sesiAdmin);delete payload.data.teacherUsageActivation;
  assert.doesNotThrow(()=>validateBackupPayload(payload));
});
