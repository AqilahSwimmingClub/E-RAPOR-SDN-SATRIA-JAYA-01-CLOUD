import { CLASSES, SUBJECTS_DEFAULT } from '../data/constants.js';
import { ACCEPTED_BACKUP_APP_NAMES, APP_NAME } from '../data/app-identity.js';
import { getSchoolMaster } from './master.js';
import { saveFile } from './file-io.js';
import { APP_SCHEMA_VERSION, APP_VERSION } from '../data/version.js';
import { exportDb, invalidateDbCache, replaceDb, scopeKey, updateDb } from './storage.js';
import { runAppMigrations } from './migrations.js';

/* Berkas backup baru ditandai dengan nama produk generic. Berkas lama yang ditandai nama
   produk versi sebelumnya tetap diterima saat restore, tanpa melonggarkan satu pun
   pemeriksaan struktur, scope, maupun integritas lainnya. */
const SCHEMA_VERSION=1;
const BACKUP_VERSION='1.0';
const SCOPED_COLLECTIONS=[
  'subjectMappings','assessmentSettings','students','attendance','manualAttendance',
  'cpButir','cpButirScores',
  'learningObjectives','assessmentScores','cpEvidenceScores','reportScores','reportDescriptions',
  'extracurricularScores','cocurricularActivities','cocurricularScores','intracurricularActivities','intracurricularScores','publishedReports','attitudeProfiles','printSettings','homeroomNotes','promotionStatus','graduationStatus','transcriptScores'
];
const LATER_COLLECTIONS=['settings','teacherAssignments','teacherUsageActivation','reportDateDefaults','graduationDocuments','graduationSettings','manualAttendance','cpButir','cpButirScores','cpEvidenceScores','cocurricularActivities','cocurricularScores','intracurricularActivities','intracurricularScores','dapodikSyncState','dapodikSyncLogs','dapodikMappings','publishedReports','attitudeProfiles','printSettings','homeroomNotes','promotionStatus','graduationStatus','transcriptScores'];
/* Tanggal rapor bawaan sekolah per tahun pelajaran dan semester ditetapkan Admin dan berlaku
   untuk seluruh rombel, jadi ia data global - bukan data satu rombel. Backup Guru karena itu
   tidak membawanya, sama seperti akun dan pengaturan keamanan. */
/* Nomor surat, nomor peserta ujian, predikat SKKB, dan tanggal kelulusan TRANSKRIP-SKL-SKKB
   ditetapkan Admin untuk satu tahun pelajaran dan berlaku lintas rombel, jadi keduanya masuk
   koleksi global - bersama tanggal rapor - bukan koleksi milik satu rombel. */
/* `settings` DIPINDAH DARI KOLEKSI ROMBEL KE KOLEKSI GLOBAL, DAN ITU MEMANG TEMPATNYA.

   Isinya hanya dua hal, keduanya milik Admin dan berlaku untuk seluruh sekolah:
   `settings.diplomaNumbers` (Nomor Ijazah, berkunci `tahunPelajaran|studentId`) dan
   `settings.transcript` (tata letak cetak transkrip). Tak satu pun berkunci scope rombel.

   Selama ia terdaftar sebagai koleksi rombel, penyaring backup Guru membandingkan kunci
   `diplomaNumbers` dengan scope `2026/2027|Genap 2026/2027|6A` - perbandingan yang tidak akan
   pernah cocok - sehingga `settings` selalu menjadi objek kosong pada backup Guru. Perilakunya
   kebetulan benar (Nomor Ijazah memang data Admin dan tidak seharusnya dapat ditimpa lewat
   restore Guru), tetapi benarnya karena kebetulan, bukan karena dinyatakan.

   Sesudah dipindah, keadaan itu menjadi eksplisit dan diperiksa: backup Admin tetap membawa
   seluruh Nomor Ijazah apa adanya, backup Guru dilarang membawanya oleh pemeriksaan koleksi
   global, dan restore Guru tidak lagi menyentuh `db.settings` sama sekali. Ia juga masuk
   LATER_COLLECTIONS sehingga berkas backup lama yang belum memuat `settings` tetap dapat
   dipulihkan tanpa menghapus apa pun.

   CACAT LAMA YANG DITEMUKAN SAAT MENGUJI BACKUP MODUL INI, DAN DIPERBAIKI DI SINI.

   `teacherAssignments` ditulis Admin lewat menu Akun Guru & Penugasan dan merupakan satu-satunya
   sumber otorisasi Guru, tetapi ia tidak pernah terdaftar sebagai koleksi backup. Akibatnya
   backup Admin dari sekolah mana pun yang sudah menugaskan gurunya - yaitu setiap sekolah yang
   benar-benar dipakai - ditolak saat divalidasi dengan pesan "Bagian data.teacherAssignments
   tidak dikenal", sehingga tidak dapat dipulihkan sama sekali. Ia global seperti akun dan
   penugasan lain, dan berada pula di LATER_COLLECTIONS supaya berkas backup lama yang belum
   memuatnya tetap dapat dipulihkan. */
/* `teacherUsageActivation` (Admin membuka menu Guru per tahun pelajaran|semester, lihat
   admin-readiness.js) juga global dan dulu tidak terdaftar: backup Admin sekolah yang sudah
   membuka menu Guru ditolak "Bagian data.teacherUsageActivation tidak dikenal" (v1.4.75). */
const GLOBAL_COLLECTIONS=['masterData','userAccounts','security','settings','teacherAssignments','teacherUsageActivation','reportDateDefaults','graduationDocuments','graduationSettings','dapodikSyncState','dapodikSyncLogs','dapodikMappings'];
const DATA_KEYS=new Set(['schemaVersion','appSchemaVersion','appVersion','createdAt','updatedAt',...GLOBAL_COLLECTIONS,...SCOPED_COLLECTIONS,'backupHistory','migrationHistory']);
const DANGEROUS_KEYS=new Set(['__proto__','prototype','constructor']);

function clone(value){ return JSON.parse(JSON.stringify(value)); }
function isPlainObject(value){ return value!==null && typeof value==='object' && !Array.isArray(value) && Object.getPrototypeOf(value)===Object.prototype; }
function assert(condition,message){ if(!condition) throw new Error(message); }
function isIsoDate(value){
  if(typeof value!=='string') return false;
  try{return new Date(value).toISOString()===value}catch{return false}
}
function belongsToScope(key,scope){ return key===scope || key.startsWith(`${scope}|`); }
function transcriptScopeFrom(scope){const [academicYear,,classId]=String(scope||'').split('|');return `${academicYear}|${classId}`;}
function belongsToCollectionScope(collection,key,scope){return collection==='transcriptScores'?belongsToScope(key,transcriptScopeFrom(scope)):belongsToScope(key,scope);}
function safeSegment(value){ return String(value||'').trim().replace(/[^a-zA-Z0-9]+/g,'-').replace(/^-|-$/g,'').toUpperCase(); }
function validAcademicYear(value){const match=String(value||'').match(/^(\d{4})\/(\d{4})$/);return Boolean(match&&Number(match[2])===Number(match[1])+1);}
function semesterMatchesYear(semester,academicYear){return validAcademicYear(academicYear)&&['Ganjil','Genap'].some(name=>semester===`${name} ${academicYear}`);}

function validateJsonValue(value,path,depth=0){
  assert(depth<=20,`Struktur ${path} terlalu dalam.`);
  if(value===null || typeof value==='string' || typeof value==='boolean') return;
  if(typeof value==='number'){
    assert(Number.isFinite(value),`Nilai angka pada ${path} tidak valid.`);
    return;
  }
  if(Array.isArray(value)){
    value.forEach((item,index)=>validateJsonValue(item,`${path}[${index}]`,depth+1));
    return;
  }
  assert(isPlainObject(value),`Struktur ${path} harus berupa data JSON biasa.`);
  Object.entries(value).forEach(([key,item])=>{
    assert(!DANGEROUS_KEYS.has(key),`Kunci ${path}.${key} tidak diizinkan.`);
    validateJsonValue(item,`${path}.${key}`,depth+1);
  });
}

const MAPEL_LAMA_DIIZINKAN=new Set(['seni']);
function validateSubjectMapping(mapping,path){
  assert(Array.isArray(mapping),`${path} harus berupa daftar mata pelajaran.`);
  /* Seni dan Budaya ('seni') dihapus dari daftar bawaan sejak v1.4.27, tetapi pada rombel yang
     sudah memakainya mapel itu sengaja hanya DINONAKTIFKAN (hapusMapelSeniDanBudaya) agar nilai
     lamanya tidak hilang. Mapping seperti itu sah dan wajib tetap dapat di-backup/dipulihkan;
     sebelum v1.4.75 backupnya ditolak "harus memuat 11 mata pelajaran". */
  const lama=mapping.filter(item=>isPlainObject(item)&&MAPEL_LAMA_DIIZINKAN.has(item.id)).length;
  assert(mapping.length===SUBJECTS_DEFAULT.length+lama,`${path} harus memuat ${SUBJECTS_DEFAULT.length} mata pelajaran.`);
  const expectedById=new Map(SUBJECTS_DEFAULT.map(item=>[item.id,item]));
  const diizinkan=id=>expectedById.has(id)||MAPEL_LAMA_DIIZINKAN.has(id);
  const ids=new Set();
  /* URUTAN TUNGGAL sejak 1.3.2. Dulu nomor diperiksa per kelompok - tiap kelompok wajib
     bernomor 1..n sendiri. Sekarang seluruh mapel berbagi satu deret 1..N.

     BERKAS BACKUP LAMA TETAP DITERIMA: `group` masih boleh ada dan nilainya tidak lagi
     dipersoalkan, karena kelompok bukan penentu urutan. Nomor lama yang kembar antar kelompok
     dirapikan secara deterministik oleh normalizeMappingOrder saat mapping dipulihkan, jadi
     yang diperiksa di sini cukup bentuk datanya. */
  const orders=new Set();
  let nomorKembar=false;
  mapping.forEach((item,index)=>{
    assert(isPlainObject(item),`${path}[${index}] tidak valid.`);
    assert(diizinkan(item.id) && !ids.has(item.id),`${path} memiliki ID mata pelajaran yang tidak valid atau duplikat.`);
    assert(typeof item.name==='string' && item.name.trim(),`${path}.${item.id} tidak memiliki nama yang valid.`);
    assert(typeof item.active==='boolean',`${path}.${item.id} harus memiliki status aktif boolean.`);
    assert(Number.isInteger(item.order) && item.order>=1,`${path}.${item.id} memiliki urutan yang tidak valid.`);
    if(orders.has(item.order))nomorKembar=true;
    ids.add(item.id);orders.add(item.order);
  });
  assert([...expectedById.keys()].every(id=>ids.has(id)),`${path} tidak memuat seluruh mata pelajaran wajib.`);
  /* Nomor yang sudah tunggal wajib benar-benar berderet 1..N.

     Nomor yang kembar HANYA dimaafkan bila bentuknya memang penomoran lama per kelompok:
     setiap mapel punya kelompok A/B yang sah, DAN nomor di dalam tiap kelompok berderet 1..n
     tanpa lompatan. Bentuk itu pasti hasil rilis lama dan akan dinormalkan ulang saat
     dipulihkan. Nomor kembar di luar bentuk tersebut tetap ditolak sebagai berkas rusak. */
  if(nomorKembar){
    assert(bentukPenomoranLamaPerKelompok(mapping),`${path} memiliki urutan yang tidak valid.`);
  }else{
    [...orders].sort((a,b)=>a-b).forEach((order,index)=>
      assert(order===index+1,`${path} memiliki urutan yang tidak valid.`));
  }
}

/* Bentuk penomoran rilis lama: dua kelompok, masing-masing bernomor 1..n sendiri. */
function bentukPenomoranLamaPerKelompok(mapping){
  if(!mapping.every(item=>['A','B'].includes(item.group)))return false;
  return ['A','B'].every(group=>{
    const nomor=mapping.filter(item=>item.group===group).map(item=>Number(item.order)).sort((a,b)=>a-b);
    return nomor.every((angka,index)=>angka===index+1);
  });
}

function validateBackupData(data,teacherScope=null){
  assert(isPlainObject(data),'Bagian data backup harus berupa object.');
  if(!Object.hasOwn(data,'appSchemaVersion'))data.appSchemaVersion=1;
  if(!Object.hasOwn(data,'appVersion'))data.appVersion='legacy';
  if(!Object.hasOwn(data,'migrationHistory'))data.migrationHistory=[];
  if(!Object.hasOwn(data,'backupHistory'))data.backupHistory=[];
  GLOBAL_COLLECTIONS.forEach(collection=>{if(!Object.hasOwn(data,collection))data[collection]={};});
  /* Koleksi yang baru ada pada rilis berikutnya boleh tidak tersedia pada backup lama sehingga
     berkas lama tetap dapat direstore. Koleksi inti tetap wajib ada supaya berkas terpotong
     tidak diterima dan tidak mengosongkan data. */
  LATER_COLLECTIONS.forEach(collection=>{if(!Object.hasOwn(data,collection))data[collection]={};});
  Object.keys(data).forEach(key=>assert(DATA_KEYS.has(key),`Bagian data.${key} tidak dikenal.`));
  DATA_KEYS.forEach(key=>assert(Object.hasOwn(data,key),`Bagian data.${key} tidak tersedia.`));
  assert(data.schemaVersion===SCHEMA_VERSION,'Versi database pada backup tidak kompatibel.');
  assert(Number.isInteger(data.appSchemaVersion)&&data.appSchemaVersion>=1,'appSchemaVersion pada backup tidak valid.');
  assert(typeof data.appVersion==='string'&&data.appVersion.trim(),'Versi aplikasi pada backup tidak valid.');
  assert(isIsoDate(data.createdAt) && isIsoDate(data.updatedAt),'Timestamp database pada backup tidak valid.');
  SCOPED_COLLECTIONS.forEach(collection=>{
    const records=data[collection];
    assert(isPlainObject(records),`Bagian data.${collection} harus berupa object.`);
    Object.entries(records).forEach(([key,value])=>{
      assert(key.length>0 && !DANGEROUS_KEYS.has(key),`Kunci data.${collection} tidak valid.`);
      if(teacherScope) assert(belongsToCollectionScope(collection,key,teacherScope),`Backup Guru memuat data di luar scope ${teacherScope}.`);
      validateJsonValue(value,`data.${collection}.${key}`);
      if(collection==='subjectMappings') validateSubjectMapping(value,`data.${collection}.${key}`);
    });
  });
  GLOBAL_COLLECTIONS.forEach(collection=>{
    assert(isPlainObject(data[collection]),`Bagian data.${collection} harus berupa object.`);
    validateJsonValue(data[collection],`data.${collection}`);
    /* Backup Guru boleh membawa identitas sekolah dan profil wali kelasnya sendiri, tetapi
       tidak boleh membawa akun maupun pengaturan keamanan. */
    if(teacherScope&&collection!=='masterData')assert(Object.keys(data[collection]).length===0,`Backup Guru tidak boleh memuat data global ${collection}.`);
  });
  if(teacherScope&&Object.keys(data.masterData).length){
    const allowed=new Set(['school','references','teachers']);
    Object.keys(data.masterData).forEach(key=>assert(allowed.has(key),`Backup Guru tidak boleh memuat masterData.${key}.`));
    const classId=String(teacherScope).split('|')[2];
    Object.keys(data.masterData.teachers||{}).forEach(key=>assert(key===classId,`Backup Guru hanya boleh memuat profil wali kelas ${classId}.`));
  }
  assert(Array.isArray(data.backupHistory),'Bagian data.backupHistory harus berupa array.');
  validateJsonValue(data.backupHistory,'data.backupHistory');
  assert(Array.isArray(data.migrationHistory),'Bagian data.migrationHistory harus berupa array.');
  validateJsonValue(data.migrationHistory,'data.migrationHistory');
}

function teacherDb(db,session){
  const teacherScope=scopeKey(session);
  const data={
    schemaVersion:SCHEMA_VERSION,
    appSchemaVersion:db.appSchemaVersion,
    appVersion:db.appVersion,
    createdAt:db.createdAt,
    updatedAt:db.updatedAt,
    backupHistory:[],migrationHistory:clone(db.migrationHistory||[]),
  };
  SCOPED_COLLECTIONS.forEach(collection=>{
    data[collection]=Object.fromEntries(Object.entries(db[collection]||{}).filter(([key])=>belongsToCollectionScope(collection,key,teacherScope)));
  });
  GLOBAL_COLLECTIONS.forEach(collection=>{data[collection]={};});
  /* Identitas sekolah, kepala sekolah, Data Referensi, dan profil wali kelas ikut dicadangkan
     karena termasuk data yang diisi pengguna. Akun dan credential tidak pernah ikut. */
  const master=db.masterData||{};
  data.masterData={
    school:clone(master.school||{}),
    references:clone(master.references||{}),
    teachers:{[session.classId]:clone(master.teachers?.[session.classId]||{})},
  };
  return data;
}

export function buildBackup(session){
  assert(session?.role==='admin' || session?.role==='teacher','Session backup tidak valid.');
  const db=exportDb();
  const data=session.role==='teacher'?teacherDb(db,session):db;
  const payload={
    app:APP_NAME,
    schemaVersion:SCHEMA_VERSION,
    backupVersion:BACKUP_VERSION,
    appVersion:APP_VERSION,
    appSchemaVersion:db.appSchemaVersion,
    exportedAt:new Date().toISOString(),
    scope:{ role:session.role, classId:session.classId, semester:session.semester, academicYear:session.academicYear },
    counts:countData(data),
    data,
  };
  validateBackupPayload(payload);
  return payload;
}

/* Nama berkas mengikuti sekolah pengguna. Bila identitas sekolah belum diisi, berkas tetap
   dapat diunduh dengan awalan generic. */
export function backupFilename(session){
  const klass=session.role==='admin'?'ADMIN':`KELAS-${safeSegment(session.classId)}`;
  const semester=safeSegment(String(session.semester||'').split(/\s+/)[0]);
  const academicYear=safeSegment(session.academicYear);
  const school=safeSegment(String(getSchoolMaster().name||'').trim());
  return `ERAPOR${school?`-${school}`:''}-${klass}-${semester}-${academicYear}.backup.json`;
}

export function downloadBackup(session){
  const payload=buildBackup(session);
  /* Lewat saveFile supaya berfungsi juga di aplikasi Android dan Windows. */
  saveFile({name:backupFilename(session),mime:'application/json',data:JSON.stringify(payload,null,2)});
  return payload;
}

export function validateBackupPayload(payload){
  assert(isPlainObject(payload),'Struktur utama backup harus berupa object.');
  const envelopeKeys=new Set(['app','schemaVersion','backupVersion','exportedAt','scope','data']);
  /* Metadata tambahan bersifat opsional supaya berkas backup rilis lama tetap diterima. */
  const optionalKeys=new Set(['appVersion','appSchemaVersion','counts']);
  Object.keys(payload).forEach(key=>assert(envelopeKeys.has(key)||optionalKeys.has(key),`Bagian backup.${key} tidak dikenal.`));
  envelopeKeys.forEach(key=>assert(Object.hasOwn(payload,key),`Bagian backup.${key} tidak tersedia.`));
  if(Object.hasOwn(payload,'appVersion'))assert(typeof payload.appVersion==='string'&&payload.appVersion.trim(),'Versi aplikasi pada backup tidak valid.');
  if(Object.hasOwn(payload,'appSchemaVersion'))assert(Number.isInteger(payload.appSchemaVersion)&&payload.appSchemaVersion>=1,'appSchemaVersion pada backup tidak valid.');
  if(Object.hasOwn(payload,'counts'))assert(isPlainObject(payload.counts),'Ringkasan jumlah data pada backup tidak valid.');
  assert(ACCEPTED_BACKUP_APP_NAMES.includes(payload.app),'File bukan backup e-Rapor.');
  assert(payload.schemaVersion===SCHEMA_VERSION && payload.backupVersion===BACKUP_VERSION,'Versi backup tidak kompatibel.');
  assert(isIsoDate(payload.exportedAt),'Waktu ekspor backup tidak valid.');
  assert(isPlainObject(payload.scope),'Scope backup tidak valid.');
  const scopeKeys=new Set(['role','classId','semester','academicYear']);
  Object.keys(payload.scope).forEach(key=>assert(scopeKeys.has(key),`Bagian scope.${key} tidak dikenal.`));
  scopeKeys.forEach(key=>assert(Object.hasOwn(payload.scope,key),`Bagian scope.${key} tidak tersedia.`));
  assert(['admin','teacher'].includes(payload.scope.role),'Peran pada scope backup tidak valid.');
  assert(semesterMatchesYear(payload.scope.semester,payload.scope.academicYear),'Semester atau tahun pelajaran backup tidak kompatibel.');
  if(payload.scope.role==='teacher') assert(CLASSES.includes(payload.scope.classId),'Rombel pada scope backup tidak valid.');
  if(payload.scope.role==='admin') assert(payload.scope.classId===null,'Backup Admin tidak boleh memiliki scope rombel.');
  const expectedScope=payload.scope.role==='teacher'
    ? `${payload.scope.academicYear}|${payload.scope.semester}|${payload.scope.classId}`
    : null;
  validateBackupData(payload.data,expectedScope);
  return payload;
}

export function parseBackupText(text){
  let parsed;
  try{parsed=JSON.parse(text)}catch{throw new Error('Berkas yang dipilih bukan file backup e-Rapor (isinya bukan JSON yang valid). Pilih berkas cadangan berakhiran .erapor (atau .backup.json versi lama).');}
  return validateBackupPayload(parsed);
}

export function validateBackupForSession(payload,session){
  validateBackupPayload(payload);
  assert(session?.role==='admin' || session?.role==='teacher','Session restore tidak valid.');
  if(session.role==='teacher'){
    const matches=payload.scope.role==='teacher'
      && payload.scope.classId===session.classId
      && payload.scope.semester===session.semester
      && payload.scope.academicYear===session.academicYear;
    assert(matches,'Scope backup tidak cocok dengan kelas, semester, dan tahun pelajaran Guru yang sedang login.');
  }
  return payload;
}

function countData(data){
  const count=obj=>Object.keys(obj||{}).length;
  return {
    students:count(data.students),
    assessmentScores:count(data.assessmentScores),
    reportScores:count(data.reportScores),
    reportDescriptions:count(data.reportDescriptions),
    attendance:count(data.attendance),
    learningObjectives:count(data.learningObjectives),
    assessmentSettings:count(data.assessmentSettings),
    subjectMappings:count(data.subjectMappings),
    extracurricularScores:count(data.extracurricularScores),
    cocurricularScores:count(data.cocurricularScores),
    attitudeProfiles:count(data.attitudeProfiles),
    homeroomNotes:count(data.homeroomNotes),
    promotionStatus:count(data.promotionStatus),
    graduationStatus:count(data.graduationStatus),
    transcriptScores:count(data.transcriptScores),
    printSettings:count(data.printSettings),
    settings:count(data.settings),
  };
}

export function summarizeBackup(payload){
  const d=payload.data||{};
  const counts=countData(d);
  return {
    classId:payload.scope?.classId || 'Semua Rombel',
    semester:payload.scope?.semester || '-',
    academicYear:payload.scope?.academicYear || '-',
    appVersion:payload.appVersion||d.appVersion||'-',
    schemaVersion:payload.appSchemaVersion||d.appSchemaVersion||1,
    backupVersion:payload.backupVersion||'-',
    students:counts.students, attendance:counts.attendance,
    scores:counts.assessmentScores+counts.reportScores,
    assessmentScores:counts.assessmentScores, reportScores:counts.reportScores,
    descriptions:counts.reportDescriptions,
    objectives:counts.learningObjectives, mappings:counts.subjectMappings,
    weights:counts.assessmentSettings,
    extracurricular:counts.extracurricularScores, cocurricular:counts.cocurricularScores,
    attitudes:counts.attitudeProfiles, homeroomNotes:counts.homeroomNotes,
    transcripts:counts.transcriptScores,
    counts,
    exportedAt:payload.exportedAt
  };
}

/* Backup dari rilis lama dibawa ke schema aplikasi sekarang lewat migration resmi, dengan
   snapshot dan rollback bawaannya, sehingga berkas lama tetap dapat dipulihkan tanpa
   menurunkan schema aplikasi. */
function migrateAfterRestore(payload){
  const schema=Number(payload.data?.appSchemaVersion||1);
  if(!Number.isInteger(schema)||schema>=APP_SCHEMA_VERSION)return null;
  invalidateDbCache();
  return runAppMigrations();
}

export function restoreBackup(payload,session){
  validateBackupForSession(payload,session);
  if(payload.scope.role==='admin'){const hasil=replaceDb(clone(payload.data));migrateAfterRestore(payload);return hasil;}
  const restoredScope=`${payload.scope.academicYear}|${payload.scope.semester}|${payload.scope.classId}`;
  const master=payload.data.masterData||{};
  const hasil=updateDb(db=>{
    SCOPED_COLLECTIONS.forEach(collection=>{
      const preserved=Object.fromEntries(Object.entries(db[collection]||{}).filter(([key])=>!belongsToCollectionScope(collection,key,restoredScope)));
      db[collection]={...preserved,...clone(payload.data[collection])};
    });
    /* Identitas sekolah, referensi, dan profil wali kelas rombel itu saja yang dipulihkan;
       profil rombel lain serta akun tidak disentuh. */
    if(Object.keys(master).length){
      db.masterData={
        ...db.masterData,
        school:{...db.masterData.school,...clone(master.school||{})},
        references:{...db.masterData.references,...clone(master.references||{})},
        teachers:{...db.masterData.teachers,...clone(master.teachers||{})},
      };
    }
    return db;
  });
  migrateAfterRestore(payload);
  return hasil;
}
