import { SUBJECTS_DEFAULT, ASSESSMENT_DEFAULT, CLASSES, DEFAULT_SCHOOL_NAME, ACADEMIC_YEAR, SEMESTERS, availableAcademicYears, semestersOf } from '../data/constants.js';
import { normalizeMappingGroups } from './mapping.js';
import { APP_SCHEMA_VERSION, APP_VERSION } from '../data/version.js';
import { bacaRawServer, penyimpananServerAktif, tulisRawServer } from './db-backend.js';
import { bacaRawLan, modeLanAktif, tandaiProyeksiLan, tulisRawLan } from './lan-client.js';
import { bacaRawAndroid, penyimpananAndroidAktif, tulisRawAndroid } from './native-db.js';

const DB_KEY = 'erapor_satria_jaya_01_v1';

function clone(value){ return JSON.parse(JSON.stringify(value)); }

function defaultReferenceData(){
  return {
    /* Tahun dasar, tahun berjalan, dan tahun berikutnya selalu disediakan. Tahun pelajaran yang
       sudah ada pada database guru tidak pernah dibuang: daftar ini hanya ditambahkan. */
    academicYears:availableAcademicYears().map(year=>({id:year,label:year,active:true})),
    semesters:availableAcademicYears().flatMap(year=>semestersOf(year).map(label=>({id:label,label,name:label.split(' ')[0],academicYear:year,active:true}))),
    subjects:clone(SUBJECTS_DEFAULT),
  };
}

function uniqueRecords(records,keyOf){
  const seen=new Set();return records.filter(record=>{const key=keyOf(record);if(!key||seen.has(key))return false;seen.add(key);return true;});
}

/* Pada klien LAN, server Windows adalah satu-satunya pemilik Data Referensi. Klien tidak boleh
   menambah tahun pelajaran atau semester bawaan: ia tidak dapat menuliskannya ke server, sehingga
   periode karangan itu hanya akan muncul pada daftar login lalu ditolak server saat dipakai. */
function periodeBawaanDipakai(){
  try{return !modeLanAktif();}catch{return true;}
}

function normalizeReferenceData(input){
  const defaults=defaultReferenceData();const source=input&&typeof input==='object'?input:{};
  const periode=periodeBawaanDipakai();
  const academicYears=uniqueRecords([...(Array.isArray(source.academicYears)?source.academicYears:[]),...(periode?defaults.academicYears:[])].map(item=>({id:String(item?.id||item?.label||'').trim(),label:String(item?.label||item?.id||'').trim(),active:item?.active!==false})),item=>item.id);
  const semesters=uniqueRecords([...(Array.isArray(source.semesters)?source.semesters:[]),...(periode?defaults.semesters:[])].map(item=>({id:String(item?.id||item?.label||'').trim(),label:String(item?.label||item?.id||'').trim(),name:String(item?.name||'').trim(),academicYear:String(item?.academicYear||'').trim(),active:item?.active!==false})),item=>item.id);
  /* Mapping tersimpan menang atas bawaan, TETAPI hanya untuk mapel yang memang ada di dalamnya.
     Mapel bawaan yang belum pernah dikenal Mapping sebuah sekolah memakai status bawaannya
     sendiri - itulah yang membuat mapel baru dapat ditambahkan dalam keadaan nonaktif tanpa
     mengubah konfigurasi sekolah yang sudah berjalan. */
  const savedSubjects=new Map((Array.isArray(source.subjects)?source.subjects:[]).map(item=>[item?.id,item]));
  const subjects=normalizeMappingGroups(SUBJECTS_DEFAULT.map(subject=>({...subject,...(savedSubjects.get(subject.id)||{}),id:subject.id,name:String(savedSubjects.get(subject.id)?.name||subject.name),active:savedSubjects.has(subject.id)?savedSubjects.get(subject.id)?.active!==false:subject.active!==false})));
  return {academicYears,semesters,subjects};
}

function defaultMasterData(){
  return {
    /* Instalasi baru bersih dari identitas sekolah mana pun. Seluruh nilai diisi Admin
       lewat Setup Awal. Merge di loadDb() memastikan instalasi lama tetap memakai
       identitas sekolah yang sudah tersimpan. */
    school:{name:DEFAULT_SCHOOL_NAME,principalName:'',principalNip:'',npsn:'',registrationNumber:'',status:'',address:'',village:'',district:'',city:'',province:'',postalCode:'',phone:'',website:'',email:'',ministryLogo:'',regionLogo:'',schoolLogo:''},
    /* Profil akun Admin milik sekolah pengguna, bukan identitas pembuat aplikasi. */
    admin:{name:'Administrator',nip:'',phone:'',email:'',photo:''},
    classes:[...CLASSES],
    teachers:Object.fromEntries(CLASSES.map(classId=>[classId,{classId,name:`Guru / Wali Kelas ${classId}`,nip:'',phone:'',email:'',photo:'',updatedAt:null}])),
    references:defaultReferenceData(),
  };
}

function baseDb(){
  return {
    schemaVersion: 1,
    appSchemaVersion: APP_SCHEMA_VERSION,
    appVersion: APP_VERSION,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    settings: {},
    masterData: defaultMasterData(),
    userAccounts: {},
    security: {},
    subjectMappings: {},
    assessmentSettings: {},
    students: {}, attendance: {}, manualAttendance: {}, learningObjectives: {}, cpButir: {}, cpButirScores: {}, assessmentScores: {}, cpEvidenceScores: {},
    reportScores: {}, reportDescriptions: {}, extracurricularScores: {}, cocurricularActivities: {}, cocurricularScores: {},
    intracurricularActivities: {}, intracurricularScores: {}, dapodikSyncState: {}, dapodikSyncLogs: {}, dapodikMappings: {}, publishedReports: {},
    attitudeProfiles: {}, printSettings: {}, reportDateDefaults: {}, homeroomNotes: {}, promotionStatus: {}, graduationStatus: {}, transcriptScores: {},
    /* TRANSKRIP-SKL-SKKB. `graduationDocuments` menyimpan nomor surat, nomor peserta ujian, dan
       predikat kelakuan per siswa per tahun pelajaran; `graduationSettings` menyimpan tanggal
       kelulusan dan tanggal penerbitan per tahun pelajaran. Status LULUS/TIDAK LULUS TIDAK
       disalin ke sini - ia tetap milik `graduationStatus` supaya sumbernya tetap satu. */
    graduationDocuments: {}, graduationSettings: {},
    backupHistory: [], migrationHistory: []
  };
}

/* Hasil pembacaan database disimpan di memori dan dipakai ulang selama teks mentahnya belum
   berubah. Setiap penulisan mengganti teks itu sehingga cache otomatis kedaluwarsa; tidak ada
   data basi yang bisa terbaca. Tanpa ini, satu kali pindah mata pelajaran memicu puluhan
   JSON.parse database penuh sehingga terasa lambat. */
let cacheRaw=null,cacheDb=null;
export function invalidateDbCache(){cacheRaw=null;cacheDb=null;}

/* SATU-SATUNYA TEMPAT YANG TAHU DI MANA DATABASE TINGGAL.

   Sejak rilis ini ada dua kemungkinan letak, dan keduanya dilayani dua fungsi kecil di bawah
   ini saja. Itulah sebabnya seluruh aplikasi - 89 pembacaan dan 86 penulisan di 31 berkas -
   tidak perlu diubah satu baris pun: bentuk panggilannya tetap synchronous persis seperti
   sebelumnya.

   - KLIEN LAN (laptop guru, tablet, HP): tidak memegang database akademik sama sekali. Yang
     dibacanya adalah PROYEKSI dari server - hanya catatan yang menjadi haknya - dan yang
     dikirimkannya kembali hanya catatan yang benar-benar ia ubah.
   - WINDOWS KOMPUTER SERVER: berkas milik aplikasi di %APPDATA%. Penulisannya menunggu sampai
     berkasnya benar-benar ter-fsync ke piringan, dan MELEMPAR bila gagal.
   - ANDROID (APK v1.4.13 ke atas): berkas di folder data aplikasi lewat jembatan NativeDb
     (lihat native-db.js). Batas ~5 MB localStorage tidak berlaku lagi.
   - WEB DAN LAUNCHER VERSI LAMA: localStorage, persis seperti sebelumnya.

   localStorage TIDAK PERNAH DITULISI lagi saat penyimpanan aplikasi aktif. Isi lamanya
   ditinggalkan utuh sebagai jalur pemulihan terakhir, bukan sebagai salinan kedua yang
   ikut berubah - dua salinan yang sama-sama berubah justru membuat tidak ada yang tahu mana
   yang benar. */
function bacaRaw(){
  /* Tiga kemungkinan letak, diperiksa dari yang paling khusus. Urutannya penting: klien LAN
     juga berjalan di browser, jadi kalau localStorage diperiksa lebih dulu ia akan memakai
     sisa data lama di laptop guru alih-alih data sekolah yang sah di server. */
  if(modeLanAktif())return bacaRawLan();
  if(penyimpananServerAktif())return bacaRawServer(DB_KEY);
  if(penyimpananAndroidAktif(DB_KEY))return bacaRawAndroid();
  return localStorage.getItem(DB_KEY);
}
function tulisRaw(raw){
  if(modeLanAktif())return tulisRawLan(raw);
  if(penyimpananServerAktif())return tulisRawServer(DB_KEY,raw);
  if(penyimpananAndroidAktif(DB_KEY))return tulisRawAndroid(raw);
  try{localStorage.setItem(DB_KEY,raw);}
  catch(error){
    /* Pesan bawaan browser ("exceeded the quota") tidak dimengerti guru. Data lama tetap utuh
       karena penulisan yang gagal tidak mengubah apa pun. */
    if(error?.name==='QuotaExceededError'||/quota/i.test(String(error?.message||''))){
      const mb=(raw.length*2/1048576).toFixed(1);
      throw new Error(`Penyimpanan perangkat penuh, perubahan ini BELUM tersimpan (data lama tetap aman). Ukuran data e-Rapor sekitar ${mb} MB. Perkecil logo/foto (unggah ulang), lalu coba simpan lagi.`);
    }
    throw error;
  }
  return raw;
}

/* SATU KALI TULIS UNTUK BANYAK PERUBAHAN (v1.4.48).

   Setiap updateDb menulis ulang SELURUH database (kelas 39 murid: +-1,7 MB, sekitar 30 ms per
   tulis). Proses yang menyimpan ratusan catatan berturut-turut - penyelarasan rapor setelah CP/TP
   diganti, Generate deskripsi semua siswa - dulu tersendat belasan detik karenanya.

   Di dalam satuTulis(fn) seluruh updateDb bekerja pada SATU salinan database, lalu salinan itu
   ditulis sekali saat fn selesai. Hasil akhirnya sama dengan menulis satu per satu:
   - loadDb() di dalamnya membaca salinan itu, jadi setiap langkah melihat perubahan langkah
     sebelumnya;
   - bila fn melempar, perubahan yang sudah terjadi TETAP ditulis lebih dulu (sama seperti dulu:
     simpanan sebelum galat sudah tersimpan), baru galatnya diteruskan;
   - bila tab/perangkat lain menulis lebih dulu (konflik revisi), fn diulang di atas data
     terbaru, sama dengan aturan pengulangan updateDb.
   satuTulis di dalam satuTulis cukup menumpang pada yang luar. */
let tulisTertunda=null;
export function satuTulis(fn){
  if(tulisTertunda)return fn();
  for(let percobaan=0;;percobaan+=1){
    tulisTertunda={db:null};
    let hasil,galat=null;
    try{hasil=fn();}catch(error){galat=error;}
    const tertunda=tulisTertunda;tulisTertunda=null;
    if(tertunda.db){
      try{saveDb(tertunda.db);}
      catch(error){
        if(error?.konflikRevisi&&percobaan<3){invalidateDbCache();continue;}
        throw error;
      }
    }
    if(galat)throw galat;
    return hasil;
  }
}

export function loadDb(){
  if(tulisTertunda?.db)return tulisTertunda.db;
  try {
    const raw = bacaRaw();
    if (!raw) return baseDb();
    if(raw===cacheRaw&&cacheDb)return cacheDb;
    const parsed = JSON.parse(raw);
    const db={...baseDb(), ...parsed};
    const defaults=defaultMasterData();
    db.masterData={...defaults,...(parsed.masterData||{}),school:{...defaults.school,...(parsed.masterData?.school||{})},admin:{...defaults.admin,...(parsed.masterData?.admin||{})},classes:[...CLASSES],teachers:Object.fromEntries(CLASSES.map(classId=>[classId,{...defaults.teachers[classId],...(parsed.masterData?.teachers?.[classId]||{}),classId}])),references:normalizeReferenceData(parsed.masterData?.references)};
    db.subjectMappings=Object.fromEntries(Object.entries(db.subjectMappings||{}).map(([key,mapping])=>[
      key,Array.isArray(mapping)?normalizeMappingGroups(mapping):mapping
    ]));
    cacheRaw=raw;cacheDb=db;
    /* Pembanding klien LAN disetel ke dokumen SESUDAH normalisasi, sehingga penyimpanan
       berikutnya hanya mengirim catatan yang benar-benar diubah guru - bukan hasil
       normalisasi yang memang selalu dikerjakan ulang setiap pembacaan. */
    if(modeLanAktif())tandaiProyeksiLan(db);
    return db;
  } catch (error) {
    invalidateDbCache();
    /* Kegagalan penyimpanan aplikasi sudah membawa pesannya sendiri yang menjelaskan apa yang
       terjadi dan apa yang masih utuh. Membungkusnya lagi hanya akan menyembunyikan itu di
       balik kalimat umum. */
    if(error?.penyimpananAplikasi||error?.konflikRevisi)throw error;
    throw new Error(`Database lokal tidak dapat dibaca: ${error.message}`);
  }
}

export function saveDb(db){
  const next = {...db, updatedAt:new Date().toISOString()};
  const raw=JSON.stringify(next);
  /* Bila penulisan gagal, fungsi ini MELEMPAR dan tidak pernah mengembalikan apa pun. Seluruh
     pemanggilnya memakai pola `try{ simpan; toast('berhasil') }catch{ toast(pesan,'error') }`,
     sehingga kegagalan penyimpanan tidak pernah muncul sebagai pemberitahuan berhasil. */
  tulisRaw(raw);
  /* Cache diperbarui bersama penulisan agar pembacaan berikutnya tetap mutakhir. */
  invalidateDbCache();
  return next;
}

/* SELURUH PENULISAN APLIKASI LEWAT SINI, dan setiap penulisan adalah fungsi murni dari isi
   database saat itu - tidak ada satu pun pemanggil saveDb() di luar berkas ini. Sifat itulah
   yang membuat pengulangan di bawah aman: ketika tab lain menulis lebih dulu, mutator cukup
   dijalankan ULANG di atas data terbaru, dan hasilnya sama seperti bila kedua penyimpanan
   terjadi berurutan sejak awal. Tanpa pengulangan ini, tab yang membawa salinan basi akan
   menimpa pekerjaan tab sebelah tanpa seorang pun tahu.

   Batas tiga kali disengaja: konflik yang masih berulang setelah itu bukan lagi balapan biasa,
   dan lebih baik dilaporkan kepada guru daripada diulang tanpa akhir. */
export function updateDb(mutator){
  if(tulisTertunda){
    /* Di dalam satuTulis: salinan pribadi dibuat sekali, lalu setiap mutator mengubahnya
       langsung. Supaya mutator yang GAGAL di tengah jalan tidak meninggalkan setengah
       perubahan (sama seperti updateDb biasa yang membuang drafnya), setiap koleksi tingkat
       atas yang disentuh mutator disalin dangkal lebih dulu dan dikembalikan bila ia melempar. */
    if(!tulisTertunda.db)tulisTertunda.db=clone(loadDb());
    const draft=tulisTertunda.db;
    const cadangan=new Map();
    const catat=(target,prop)=>{
      if(cadangan.has(prop))return;
      const nilai=target[prop];
      cadangan.set(prop,{ada:Object.prototype.hasOwnProperty.call(target,prop),
        nilai:nilai&&typeof nilai==='object'?(Array.isArray(nilai)?[...nilai]:{...nilai}):nilai});
    };
    const pengawas=new Proxy(draft,{
      get(target,prop){if(typeof prop==='string')catat(target,prop);return target[prop];},
      set(target,prop,value){if(typeof prop==='string')catat(target,prop);target[prop]=value;return true;},
      deleteProperty(target,prop){if(typeof prop==='string')catat(target,prop);delete target[prop];return true;},
    });
    let result;
    try{result=mutator(pengawas);}
    catch(error){
      for(const [prop,{ada,nilai}] of cadangan){if(ada)draft[prop]=nilai;else delete draft[prop];}
      throw error;
    }
    if(result&&result!==pengawas&&result!==draft)tulisTertunda.db=result;
    return tulisTertunda.db;
  }
  for(let percobaan=0;;percobaan+=1){
    const db = loadDb();
    const draft = clone(db);
    const result = mutator(draft) || draft;
    try{
      return saveDb(result);
    }catch(error){
      if(error?.konflikRevisi&&percobaan<3){invalidateDbCache();continue;}
      throw error;
    }
  }
}

export function scopeKey(session){
  const klass = session.role === 'admin' ? 'ALL' : session.classId;
  return `${session.academicYear}|${session.semester}|${klass}`;
}

export function mappingKey(session){ return scopeKey(session); }

/* SEMESTER GENAP MEWARISI PENGATURAN GANJIL TAHUN PELAJARAN YANG SAMA.

   Mapping Mata Pelajaran dan Bobot/KKTP disimpan per semester. Dulu Genap yang belum diatur
   jatuh ke pengaturan BAWAAN: mapel tambahan/nonaktif dari Ganjil hilang, KKTP kembali 75, dan
   mapel yang ditugaskan kepada guru tidak lagi cocok sehingga penilaian terkunci. Sekarang
   catatan Genap yang belum ada dibaca dari catatan Ganjil tahun pelajaran yang sama. Begitu
   pengaturan Genap disimpan, catatan Genap itulah yang dipakai. Tahun pelajaran baru tidak
   mewarisi apa pun. */
export function kunciGanjilPasangan(key){
  const teks=String(key||'');
  return /\|Genap \d{4}\/\d{4}\|/.test(teks)?teks.replace(/\|Genap (\d{4}\/\d{4})\|/,'|Ganjil $1|'):null;
}
export function bacaDenganWarisanGenap(koleksi,key){
  const sumber=koleksi||{};
  if(Object.hasOwn(sumber,key))return sumber[key];
  const ganjil=kunciGanjilPasangan(key);
  return ganjil&&Object.hasOwn(sumber,ganjil)?sumber[ganjil]:undefined;
}

export function getSubjectMapping(session){
  const db = loadDb();
  return clone(bacaDenganWarisanGenap(db.subjectMappings,mappingKey(session)) || db.masterData.references.subjects);
}

export function saveSubjectMapping(session, mapping){
  return updateDb(db => {
    db.subjectMappings[mappingKey(session)] = normalizeMappingGroups(mapping);
    return db;
  });
}

export function resetSubjectMapping(session){
  return updateDb(db => {
    db.subjectMappings[mappingKey(session)] = clone(db.masterData.references.subjects);
    return db;
  });
}

export function getAssessmentWeights(session, subjectId){
  const db = loadDb();
  const key = `${scopeKey(session)}|${subjectId}`;
  return clone(bacaDenganWarisanGenap(db.assessmentSettings,key) || {...ASSESSMENT_DEFAULT, kktp:75});
}

export function exportDb(){ return clone(loadDb()); }
export function replaceDb(data){ return saveDb(data); }
export function storageKey(){ return DB_KEY; }
/* Dipakai migrasi schema saat startup. Di Android migrasi harus mengenai berkas aplikasi,
   bukan salinan lama di localStorage; Windows dan web tetap seperti sebelumnya. */
export function bacaDbPerangkat(){
  if(!penyimpananServerAktif()&&penyimpananAndroidAktif(DB_KEY))return bacaRawAndroid();
  return localStorage.getItem(DB_KEY);
}
export function tulisDbPerangkat(raw){
  if(!penyimpananServerAktif()&&penyimpananAndroidAktif(DB_KEY)){tulisRawAndroid(raw);invalidateDbCache();return;}
  localStorage.setItem(DB_KEY,raw);
}
