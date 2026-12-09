import { CLASSES } from '../data/constants.js';
import { validateSchoolContext } from './dapodik-adapter.js';
import { exportDb, loadDb, replaceDb, updateDb } from './storage.js';
import { pastikanSiswaGenap } from './students.js';
import { validateMigratedDatabase } from './migrations.js';
import { APP_SCHEMA_VERSION } from '../data/version.js';

/* Preview tarik data Dapodik. Modul ini hanya MEMBACA basis data lokal; perubahan baru terjadi
   pada langkah apply setelah Admin menyetujui preview. Setiap baris preview dibekukan supaya
   langkah apply tidak dapat diam-diam menghitung ulang keputusan yang berbeda. */

const MANUAL_ORIGINS=['manual-admin','manual-teacher'];

function clean(value,max=180){return String(value??'').trim().replace(/\s+/g,' ').slice(0,max);}
function normalizeNisn(value){return String(value??'').replace(/\D/g,'');}
function assertAdmin(session){if(session?.role!=='admin')throw new Error('Hanya Admin yang dapat menjalankan sinkronisasi Dapodik.');}
function newPreviewId(){return globalThis.crypto?.randomUUID?.()||`dapodik-preview-${Date.now()}-${Math.random().toString(36).slice(2,10)}`;}

function periodStudents(session){
  return Object.entries(loadDb().students||{})
    .filter(([key])=>key.startsWith(`${session.academicYear}|${session.semester}|`))
    .map(([key,student])=>({key,...student}));
}

/* Rombel Dapodik dipetakan ke rombel aplikasi (1A sampai 6D) lewat nama. Penulisan nama di
   Dapodik bermacam-macam ("1A", "Kelas 1 A", "I-A", "Kelas 1"), sehingga dirapikan dulu.
   Nama yang tetap tidak dikenal tidak pernah ditebak: siswanya menjadi conflict agar Admin
   memutuskan sendiri. Dua rombel Dapodik yang jatuh ke rombel aplikasi yang sama juga tidak
   dipetakan, supaya siswa dua rombel tidak tercampur. */
const ROMAWI=[['VI','6'],['IV','4'],['V','5'],['III','3'],['II','2'],['I','1']];
export function namaRombelAplikasi(rombel){
  let nama=clean(rombel?.name,40).toUpperCase().replace(/\b(KELAS|ROMBEL|KLS)\b\.?/g,'').replace(/[\s.\-_/]+/g,'');
  for(const [romawi,angka] of ROMAWI){
    if(new RegExp(`^${romawi}([A-D]?)$`).test(nama)){nama=angka+nama.slice(romawi.length);break;}
  }
  if(CLASSES.includes(nama))return nama;
  const tingkat=Number(rombel?.grade);
  const huruf=nama.match(/([A-D])$/)?.[1];
  if(Number.isInteger(tingkat)&&tingkat>=1&&tingkat<=6&&huruf&&nama.startsWith(String(tingkat)))return `${tingkat}${huruf}`;
  if(/^[1-6]$/.test(nama))return `${nama}*`;
  return '';
}

function classMap(dataset){
  const calon=new Map();
  for(const rombel of dataset.classes||[]){
    if(rombel?.isActive===false)continue;
    const nama=namaRombelAplikasi(rombel);
    if(nama)calon.set(rombel.dapodikId,nama);
  }
  /* "Kelas 1" tanpa huruf menjadi 1A hanya bila rombel itu satu-satunya di tingkatnya. */
  const tingkatTunggal=new Map();
  for(const nama of calon.values()){const t=nama[0];tingkatTunggal.set(t,(tingkatTunggal.get(t)||0)+1);}
  for(const [id,nama] of calon){
    if(nama.endsWith('*'))calon.set(id,tingkatTunggal.get(nama[0])===1?`${nama[0]}A`:'');
  }
  const pakai=new Map();
  for(const nama of calon.values())if(nama)pakai.set(nama,(pakai.get(nama)||0)+1);
  const map=new Map();
  for(const [id,nama] of calon)if(nama&&pakai.get(nama)===1)map.set(id,nama);
  return map;
}

function matchStudent(remote,localStudents){
  const byId=remote.dapodikId&&localStudents.find(item=>clean(item.dapodikId,120)===remote.dapodikId);
  if(byId)return {kind:'dapodik-id',student:byId};
  const nisn=normalizeNisn(remote.nisn);
  if(!nisn)return {kind:'none'};
  const byNisn=localStudents.filter(item=>normalizeNisn(item.nisn)===nisn);
  if(byNisn.length===1)return {kind:'nisn',student:byNisn[0]};
  if(byNisn.length>1)return {kind:'conflict',candidates:byNisn};
  return {kind:'none'};
}

const COMPARED_FIELDS=['nisn','nis','name','gender','classId'];
function differs(local,remote,classId){
  if(remote.dapodikId&&clean(local.dapodikId,120)!==remote.dapodikId)return true;
  if(local.isActive===false&&remote.isActive!==false)return true;
  const target={nisn:normalizeNisn(remote.nisn),nis:clean(remote.nis,40),name:clean(remote.name,150),gender:clean(remote.gender,1).toUpperCase(),classId};
  return COMPARED_FIELDS.some(field=>{
    const lama=field==='nisn'?normalizeNisn(local[field]):clean(local[field],150);
    return lama!==target[field];
  });
}

let actionCounter=0;
function row(value){return Object.freeze({id:`aksi-${++actionCounter}-${Math.random().toString(36).slice(2,8)}`,...value});}

/* Dua cara memakai data guru Dapodik (pilihan Admin):
   - 'nama'   : hanya daftar nama guru yang disimpan. Wali kelas tiap rombel TIDAK diubah,
                karena di Dapodik satu guru bisa tercatat mengampu dua rombel saat sekolah
                kekurangan guru. Admin memilih nama dari daftar itu di Data Guru.
   - 'rombel' : daftar nama disimpan DAN wali kelas rombel diisi dari Dapodik. Guru yang
                tercatat di dua rombel atau lebih ditandai; Admin dapat tidak mencentangnya
                lalu mengisi rombel itu dengan guru lain (termasuk yang belum ada di Dapodik).
   Data lain yang tidak dipakai aplikasi (ekskul, kokurikuler, dsb.) tidak pernah disentuh. */
export const MODE_GURU=Object.freeze(['nama','rombel']);
const NAMA_GURU_BAWAAN=classId=>`Guru / Wali Kelas ${classId}`;

function daftarGuruDariDataset(dataset){
  return (dataset.teachers||[]).filter(guru=>guru?.isActive!==false&&clean(guru?.name,150))
    .map(guru=>({dapodikId:clean(guru.dapodikId,120),name:clean(guru.name,150),nip:clean(guru.nip,40),gender:clean(guru.gender,1).toUpperCase()}))
    .sort((a,b)=>a.name.localeCompare(b.name,'id'));
}

function waliRombelDariDataset(dataset,rombel){
  const guruById=new Map((dataset.teachers||[]).filter(guru=>guru?.isActive!==false).map(guru=>[clean(guru.dapodikId,120),guru]));
  const profil=loadDb().masterData?.teachers||{};
  const baris=[];
  for(const kelas of dataset.classes||[]){
    const classId=rombel.get(kelas.dapodikId);
    const guru=guruById.get(clean(kelas.teacherDapodikId,120));
    if(!classId||!guru)continue;
    baris.push({classId,dapodikTeacherId:clean(guru.dapodikId,120),name:clean(guru.name,150),nip:clean(guru.nip,40)});
  }
  const rombelPerGuru=new Map();
  for(const item of baris)rombelPerGuru.set(item.dapodikTeacherId,[...(rombelPerGuru.get(item.dapodikTeacherId)||[]),item.classId]);
  return baris.sort((a,b)=>a.classId.localeCompare(b.classId)).map(item=>{
    const lokal=profil[item.classId]||{};
    const namaLokal=clean(lokal.name,150);
    const lokalBawaan=!namaLokal||namaLokal===NAMA_GURU_BAWAAN(item.classId);
    const sama=namaLokal===item.name&&clean(lokal.nip,40)===item.nip;
    const ganda=(rombelPerGuru.get(item.dapodikTeacherId)||[]).filter(id=>id!==item.classId);
    return row({...item,localName:lokalBawaan?'':namaLokal,ganda,
      action:sama?'unchanged':'set',
      /* Nama wali kelas yang sudah diketik Admin tidak dicentang otomatis supaya tidak tertimpa. */
      defaultAccepted:!sama&&lokalBawaan,
      reason:ganda.length?`Guru ini juga tercatat di rombel ${ganda.join(', ')}. Hapus centang bila rombel ini diisi guru lain.`:(!sama&&!lokalBawaan?'Nama di e-Rapor berbeda. Centang bila ingin diganti dengan data Dapodik.':'')});
  });
}

export function buildDapodikPreview(session,dataset,expectedContext,{modeGuru='nama'}={}){
  if(!MODE_GURU.includes(modeGuru))throw new Error('Pilihan cara memakai data guru tidak dikenal.');
  assertAdmin(session);
  validateSchoolContext(dataset?.school,expectedContext);
  /* Siswa Ganjil dibawa ke Genap lebih dulu supaya Dapodik mencocokkan siswa yang sama. */
  pastikanSiswaGenap(session,'ALL');
  const locals=periodStudents(session);
  const rombel=classMap(dataset);
  const namaRombelDapodik=new Map((dataset.classes||[]).map(kelas=>[kelas.dapodikId,clean(kelas.name,40)]));
  const students=[];
  const tersentuh=new Set();

  for(const remote of dataset.students||[]){
    const classId=rombel.get(remote.classDapodikId)||'';
    const cocok=matchStudent(remote,locals);
    const dasar={dapodikId:remote.dapodikId,nisn:normalizeNisn(remote.nisn),nis:clean(remote.nis,40),name:clean(remote.name,150),gender:clean(remote.gender,1).toUpperCase(),classId,remoteActive:remote.isActive!==false};
    if(cocok.kind==='conflict'){
      students.push(row({...dasar,action:'conflict',localId:'',matchedBy:'nisn',reason:`NISN ${dasar.nisn} dipakai ${cocok.candidates.length} siswa lokal. Rapikan data lokal terlebih dahulu.`}));
      continue;
    }
    if(!classId){
      students.push(row({...dasar,action:'conflict',localId:cocok.student?.id||'',matchedBy:cocok.kind,reason:remote.classDapodikId?`Rombel Dapodik "${namaRombelDapodik.get(remote.classDapodikId)||remote.classDapodikId}" tidak cocok dengan rombel 1A sampai 6D, atau ada dua rombel Dapodik dengan nama yang sama.`:'Siswa belum masuk rombel di Dapodik.'}));
      continue;
    }
    if(cocok.kind==='none'){
      students.push(row({...dasar,action:'create',localId:'',matchedBy:'none',reason:''}));
      continue;
    }
    tersentuh.add(cocok.student.id);
    const berubah=differs(cocok.student,remote,classId);
    students.push(row({...dasar,action:berubah?'update':'unchanged',localId:cocok.student.id,matchedBy:cocok.kind,reason:''}));
  }

  /* Hanya record asal Dapodik yang boleh diarsipkan. Siswa manual dan record lama tanpa origin
     tidak pernah hilang hanya karena tidak muncul pada respons Dapodik. */
  for(const local of locals){
    if(tersentuh.has(local.id))continue;
    if(local.origin!=='dapodik')continue;
    if(local.isActive===false)continue;
    students.push(row({dapodikId:clean(local.dapodikId,120),nisn:normalizeNisn(local.nisn),nis:clean(local.nis,40),name:clean(local.name,150),gender:clean(local.gender,1).toUpperCase(),classId:clean(local.classId,4),remoteActive:false,action:'archive',localId:local.id,matchedBy:'local',reason:'Tidak ditemukan pada respons Dapodik.'}));
  }

  const counts={create:0,update:0,unchanged:0,archive:0,conflict:0};
  for(const item of students)counts[item.action]+=1;
  const daftarGuru=daftarGuruDariDataset(dataset);
  const waliRombel=modeGuru==='rombel'?waliRombelDariDataset(dataset,rombel):[];

  return Object.freeze({
    previewId:newPreviewId(),
    createdAt:new Date().toISOString(),
    context:Object.freeze({npsn:clean(dataset.school.npsn,10),semesterId:clean(dataset.school.semesterId,20),academicYear:session.academicYear,semester:session.semester}),
    students:Object.freeze(students),
    teachers:Object.freeze([...(dataset.teachers||[])].map(row)),
    modeGuru,
    daftarGuru:Object.freeze(daftarGuru.map(item=>Object.freeze(item))),
    waliRombel:Object.freeze(waliRombel),
    classes:Object.freeze([...(dataset.classes||[])].map(row)),
    subjects:Object.freeze([...(dataset.subjects||[])].map(row)),
    lessons:Object.freeze([...(dataset.lessons||[])].map(row)),
    counts:Object.freeze(counts)
  });
}

/* ------------------------------------------------------------ Penerapan transaksional */

const LOG_LIMIT=50;
function emptyCounts(){return {created:{students:0},updated:{students:0},archived:{students:0},skipped:{students:0},teachers:{listed:0,assigned:0}};}

/* Log sinkronisasi hanya menyimpan angka dan pesan aman. Tidak ada token, NISN, nama, alamat,
   atau potongan payload mentah yang boleh masuk ke sini karena log ikut tercadangkan. */
function appendSafeLog(operation,status,counts,session,startedAt){
  const record={
    id:newPreviewId(),
    operation:clean(operation,20),
    status:clean(status,20),
    counts,
    startedAt,
    finishedAt:new Date().toISOString(),
    actor:clean(session.username||session.accountId||session.role,60)
  };
  updateDb(db=>{
    if(!db.dapodikSyncLogs)db.dapodikSyncLogs={};
    db.dapodikSyncLogs[record.id]=record;
    const semua=Object.entries(db.dapodikSyncLogs).sort((a,b)=>String(a[1].finishedAt).localeCompare(String(b[1].finishedAt)));
    for(const [key] of semua.slice(0,Math.max(0,semua.length-LOG_LIMIT)))delete db.dapodikSyncLogs[key];
    return db;
  });
  return record;
}

export function listDapodikSyncLogs(session){
  assertAdmin(session);
  return Object.values(loadDb().dapodikSyncLogs||{})
    .map(item=>JSON.parse(JSON.stringify(item)))
    .sort((a,b)=>String(a.finishedAt).localeCompare(String(b.finishedAt)));
}

function validatePreviewContext(session,preview){
  if(!preview?.previewId||!Array.isArray(preview.students))throw new Error('Preview Dapodik tidak valid.');
  if(preview.context?.academicYear!==session.academicYear||preview.context?.semester!==session.semester){
    throw new Error('Preview Dapodik dibuat untuk periode lain. Ulangi Ambil Data pada periode aktif.');
  }
}

function studentKey(session,classId,id){return `${session.academicYear}|${session.semester}|${classId}|${id}`;}
function newStudentId(){return globalThis.crypto?.randomUUID?.()||`student-${Date.now()}-${Math.random().toString(36).slice(2,10)}`;}

function applyAcceptedActions(database,session,preview,accepted){
  const counts=emptyCounts();
  const now=new Date().toISOString();
  const actor=clean(session.username||session.accountId||session.role,60);
  const entries=Object.entries(database.students||{});
  for(const action of preview.students){
    if(!accepted.has(action.id)||action.action==='unchanged'){
      if(action.action!=='unchanged')counts.skipped.students+=1;
      continue;
    }
    if(!CLASSES.includes(action.classId))throw new Error(`Rombel ${action.classId||'(kosong)'} tidak dikenal pada preview.`);
    if(action.action==='create'){
      const id=newStudentId();
      database.students[studentKey(session,action.classId,id)]={
        id,classId:action.classId,academicYear:session.academicYear,semester:session.semester,
        dapodikId:action.dapodikId,nisn:action.nisn,nis:action.nis,name:action.name,gender:action.gender,
        religion:'',birthPlace:'',birthDate:'',parentName:'',phone:'',address:'',photo:'',
        origin:'dapodik',createdBy:actor,createdAt:now,updatedAt:now,syncState:'synced',isActive:true
      };
      counts.created.students+=1;
      continue;
    }
    const found=entries.find(([,student])=>student.id===action.localId);
    if(!found)throw new Error('Record siswa pada preview sudah tidak ada. Ulangi Ambil Data.');
    const [oldKey,existing]=found;
    if(action.action==='archive'){
      database.students[oldKey]={...existing,isActive:false,syncState:'archived',updatedAt:now};
      counts.archived.students+=1;
      continue;
    }
    const updated={...existing,dapodikId:action.dapodikId||existing.dapodikId,nisn:action.nisn,nis:action.nis,
      name:action.name,gender:action.gender,classId:action.classId,origin:existing.origin||'dapodik',
      syncState:'synced',isActive:true,updatedAt:now};
    delete database.students[oldKey];
    database.students[studentKey(session,action.classId,updated.id)]=updated;
    counts.updated.students+=1;
  }
  /* Daftar nama guru Dapodik disimpan di dapodikSyncState (koleksi yang sudah ada), hanya
     sebagai pilihan nama di Data Guru. Tidak membuat akun dan tidak mengubah penugasan. */
  if(Array.isArray(preview.daftarGuru)&&preview.daftarGuru.length){
    if(!database.dapodikSyncState||typeof database.dapodikSyncState!=='object')database.dapodikSyncState={};
    database.dapodikSyncState.daftarGuru={updatedAt:now,items:preview.daftarGuru.map(item=>({...item}))};
    counts.teachers.listed=preview.daftarGuru.length;
  }
  /* Mode 'rombel': hanya baris wali kelas yang dicentang Admin yang mengisi identitas
     wali kelas. Foto, kontak, akun, password, dan penugasan mapel tidak disentuh. */
  for(const wali of preview.modeGuru==='rombel'?(preview.waliRombel||[]):[]){
    if(wali.action!=='set'||!accepted.has(wali.id))continue;
    if(!CLASSES.includes(wali.classId))throw new Error(`Rombel ${wali.classId||'(kosong)'} tidak dikenal pada preview.`);
    const lama=database.masterData?.teachers?.[wali.classId];
    if(!lama)throw new Error('Profil wali kelas pada preview tidak ditemukan. Ulangi Ambil Data.');
    database.masterData.teachers[wali.classId]={...lama,classId:wali.classId,name:wali.name,nip:wali.nip,dapodikId:wali.dapodikTeacherId,updatedAt:now};
    counts.teachers.assigned+=1;
  }
  return {database,counts};
}

/* Pola clone-validate-save: seluruh perubahan disusun pada salinan, divalidasi, lalu disimpan
   sekali. Kegagalan apa pun memulihkan basis data apa adanya sebelum sinkronisasi dimulai. */
export function applyDapodikPreview(session,preview,{acceptedActionIds=[]}={}){
  assertAdmin(session);
  validatePreviewContext(session,preview);
  const accepted=new Set(acceptedActionIds);
  if(preview.students.some(item=>accepted.has(item.id)&&item.action==='conflict')){
    throw new Error('Konflik Dapodik harus diselesaikan sebelum penerapan.');
  }
  const startedAt=new Date().toISOString();
  const before=exportDb();
  try{
    const result=applyAcceptedActions(JSON.parse(JSON.stringify(before)),session,preview,accepted);
    validateMigratedDatabase(result.database,{expectedSchemaVersion:APP_SCHEMA_VERSION,before});
    replaceDb(result.database);
    appendSafeLog('pull','SUCCESS',result.counts,session,startedAt);
    return {previewId:preview.previewId,...result.counts};
  }catch(error){
    replaceDb(before);
    appendSafeLog('pull','ROLLED_BACK',emptyCounts(),session,startedAt);
    if(/Konflik Dapodik|periode lain|tidak valid/.test(error.message))throw error;
    throw new Error('Sinkronisasi dibatalkan dan data lama dipulihkan.');
  }
}

/* Daftar nama guru hasil Ambil Data terakhir, untuk pilihan nama di Data Guru. */
export function daftarGuruDapodik(){
  const items=loadDb().dapodikSyncState?.daftarGuru?.items;
  return Array.isArray(items)?items.map(item=>({dapodikId:clean(item?.dapodikId,120),name:clean(item?.name,150),nip:clean(item?.nip,40)})).filter(item=>item.name):[];
}

/* ------------------------------------------------- Antrean kirim Nilai Rapor ke Dapodik */

/* ID antrean menyertakan cap perubahan nilai, sehingga nilai yang direvisi setelah terkirim
   otomatis mendapat ID baru dan wajib dikirim ulang, sedangkan nilai yang tidak berubah tidak
   pernah dikirim dua kali. */
function scoreQueueId(localKey,record){return `${localKey}|${record.updatedAt||record.finalScore}`;}

function pushState(){
  const state=loadDb().dapodikSyncState?.scorePush;
  return state&&typeof state==='object'?state:{items:{}};
}

function mappedDapodikId(mappings,kind,localId){
  const record=mappings[`${kind}|${localId}`];
  return clean(record?.dapodikId,120);
}

export function buildDapodikScoreQueue(session){
  assertAdmin(session);
  const db=loadDb();
  const mappings=db.dapodikMappings&&typeof db.dapodikMappings==='object'?db.dapodikMappings:{};
  const students=new Map(periodStudents(session).map(student=>[student.id,student]));
  const state=pushState();
  const prefix=`${session.academicYear}|${session.semester}|`;
  const items=[],blocked=[];
  let success=0,failed=0;

  for(const [localKey,record] of Object.entries(db.reportScores||{})){
    if(!localKey.startsWith(prefix))continue;
    const student=students.get(record?.studentId);
    const queueId=scoreQueueId(localKey,record||{});
    const tersimpan=state.items?.[queueId];
    if(tersimpan?.status==='success'){success+=1;continue;}
    /* Alasan blokir hanya memuat kode dan ID internal; tidak ada NISN, nama, atau alamat. */
    if(!student||!clean(student.dapodikId,120)){
      blocked.push(Object.freeze({queueId,localKey,reasonCode:'STUDENT_NOT_MAPPED'}));
      continue;
    }
    const dapodikSubjectId=mappedDapodikId(mappings,'subject',record?.subjectId);
    if(!dapodikSubjectId){
      blocked.push(Object.freeze({queueId,localKey,reasonCode:'SUBJECT_NOT_MAPPED'}));
      continue;
    }
    if(tersimpan?.status==='failed')failed+=1;
    items.push(Object.freeze({
      queueId,localKey,
      dapodikStudentId:clean(student.dapodikId,120),
      dapodikSubjectId,
      finalScore:Number(record?.finalScore??0),
      kktp:Number(record?.kktp??0),
      masteryStatus:clean(record?.masteryStatus,30),
      status:tersimpan?.status||'ready',
      reasonCode:clean(tersimpan?.reasonCode,40)
    }));
  }

  const ready=items.filter(item=>item.status!=='failed').length;
  return Object.freeze({
    items:Object.freeze(items),
    blocked:Object.freeze(blocked),
    summary:Object.freeze({ready,success,failed,blocked:blocked.length})
  });
}

export function retryableDapodikScores(session){
  assertAdmin(session);
  const state=pushState();
  return Object.values(state.items||{})
    .filter(item=>item.status==='failed'&&item.payload)
    .map(item=>JSON.parse(JSON.stringify(item.payload)));
}

/* Hanya kode alasan yang disimpan. Pesan mentah dari Dapodik dapat memuat token maupun
   identitas siswa, sehingga tidak pernah ikut tersimpan atau tercatat di log. */
export function recordDapodikPushResult(session,result){
  assertAdmin(session);
  const startedAt=new Date().toISOString();
  const daftar=Array.isArray(result?.items)?result.items:[];
  const queue=buildDapodikScoreQueue(session);
  const byId=new Map(queue.items.map(item=>[item.queueId,item]));
  let sent=0,gagal=0;
  updateDb(db=>{
    if(!db.dapodikSyncState||typeof db.dapodikSyncState!=='object')db.dapodikSyncState={};
    const state=db.dapodikSyncState.scorePush&&typeof db.dapodikSyncState.scorePush==='object'?db.dapodikSyncState.scorePush:{items:{}};
    if(!state.items)state.items={};
    for(const entry of daftar){
      const queueId=clean(entry?.queueId,300);
      if(!queueId)continue;
      const status=entry?.status==='success'?'success':'failed';
      if(status==='success')sent+=1;else gagal+=1;
      state.items[queueId]={
        queueId,status,
        reasonCode:status==='failed'?clean(entry?.reasonCode,40)||'UNKNOWN':'',
        updatedAt:new Date().toISOString(),
        payload:status==='failed'?(byId.get(queueId)||{queueId}):undefined
      };
    }
    state.lastPushAt=new Date().toISOString();
    db.dapodikSyncState.scorePush=state;
    return db;
  });
  const counts={sent:{scores:sent},failed:{scores:gagal}};
  appendSafeLog('push',gagal?'PARTIAL':'SUCCESS',counts,session,startedAt);
  return {sent,failed:gagal};
}
