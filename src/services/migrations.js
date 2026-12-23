import { APP_NAME } from '../data/app-identity.js';
import { APP_SCHEMA_VERSION, APP_VERSION, VERSION_CODE } from '../data/version.js';
import { SUBJECTS_DEFAULT } from '../data/constants.js';
import { bacaDbPerangkat, tulisDbPerangkat } from './storage.js';
import { normalizeMappingGroups } from './mapping.js';

const MIGRATION_SNAPSHOT_KEY='erapor_migration_safety_snapshots_v1';
const SCHEMA5_OBJECT_COLLECTIONS=['intracurricularActivities','intracurricularScores','dapodikSyncState','dapodikSyncLogs','dapodikMappings','publishedReports'];
const REQUIRED_OBJECT_COLLECTIONS=['settings','masterData','userAccounts','security','subjectMappings','assessmentSettings','students','attendance','learningObjectives','assessmentScores','reportScores','reportDescriptions','extracurricularScores','cocurricularActivities','cocurricularScores',...SCHEMA5_OBJECT_COLLECTIONS,'attitudeProfiles','printSettings','homeroomNotes','promotionStatus','graduationStatus','transcriptScores'];
const PRESERVED_COLLECTIONS=['students','attendance','manualAttendance','learningObjectives','cpButir','cpButirScores','assessmentScores','cpEvidenceScores','reportScores','subjectMappings','userAccounts','intracurricularActivities','intracurricularScores','dapodikSyncState','dapodikSyncLogs','dapodikMappings','publishedReports'];
function clone(value){return JSON.parse(JSON.stringify(value));}
function isObject(value){return value!==null&&typeof value==='object'&&!Array.isArray(value);}
function snapshots(){try{const parsed=JSON.parse(localStorage.getItem(MIGRATION_SNAPSHOT_KEY)||'[]');return Array.isArray(parsed)?parsed:[];}catch{return [];}}
/* Snapshot pengaman disimpan di localStorage (~5 MB), sedangkan database Android kini boleh
   lebih besar dari itu. Bila tidak muat, snapshot tertua dibuang lebih dulu; bila satu pun
   tidak muat, migrasi tetap berjalan karena salinan aslinya dipegang di memori dan dipulihkan
   bila migrasi gagal. */
function saveSnapshots(items){
  for(let n=Math.min(5,items.length);n>=0;n-=1){
    try{
      if(n===0){localStorage.removeItem(MIGRATION_SNAPSHOT_KEY);return;}
      localStorage.setItem(MIGRATION_SNAPSHOT_KEY,JSON.stringify(items.slice(0,n)));return;
    }catch{/* coba dengan lebih sedikit snapshot */}
  }
}
function id(){return globalThis.crypto?.randomUUID?.()||`migration-${Date.now()}-${Math.random().toString(36).slice(2,9)}`;}
function recordCounts(db){return Object.fromEntries(PRESERVED_COLLECTIONS.map(collection=>[collection,Object.keys(db?.[collection]||{}).length]));}
function assertPreserved(before,after){const counts=recordCounts(before);Object.entries(counts).forEach(([collection,count])=>{if(Object.keys(after?.[collection]||{}).length<count)throw new Error(`Migration mengurangi data ${collection}.`);});const oldYears=before?.masterData?.references?.academicYears||[],newYears=after?.masterData?.references?.academicYears||[];if(newYears.length<oldYears.length)throw new Error('Migration mengurangi arsip tahun pelajaran.');}
export function validateMigratedDatabase(db,{expectedSchemaVersion=APP_SCHEMA_VERSION,before=null}={}){if(!isObject(db))throw new Error('Database hasil migration tidak valid.');if(db.appSchemaVersion!==expectedSchemaVersion)throw new Error('appSchemaVersion hasil migration tidak sesuai.');REQUIRED_OBJECT_COLLECTIONS.filter(collection=>expectedSchemaVersion>=5||!SCHEMA5_OBJECT_COLLECTIONS.includes(collection)).forEach(collection=>{if(!isObject(db[collection]))throw new Error(`Koleksi ${collection} hasil migration tidak valid.`);});if(!Array.isArray(db.migrationHistory))throw new Error('Riwayat migration tidak valid.');const refs=db.masterData?.references;if(!isObject(refs)||!Array.isArray(refs.academicYears)||!Array.isArray(refs.semesters))throw new Error('Data Referensi hasil migration tidak valid.');for(const records of [refs.academicYears,refs.semesters]){const ids=records.map(item=>item?.id);if(new Set(ids).size!==ids.length)throw new Error('Migration membuat Data Referensi duplikat.');}/* Siswa Genap sengaja memakai ID yang sama dengan Ganjil, jadi keunikan diperiksa per periode. */const studentIds=Object.entries(db.students).filter(([,item])=>item?.id).map(([key,item])=>`${key.split('|').slice(0,2).join('|')}|${item.id}`);if(new Set(studentIds).size!==studentIds.length)throw new Error('Migration membuat siswa duplikat.');if(before)assertPreserved(before,db);return true;}
function migrate1To2(db){const next=clone(db);REQUIRED_OBJECT_COLLECTIONS.filter(collection=>collection!=='masterData'&&!SCHEMA5_OBJECT_COLLECTIONS.includes(collection)).forEach(collection=>{if(!Object.hasOwn(next,collection))next[collection]={};});Object.values(next.students||{}).forEach(student=>{if(!Object.hasOwn(student,'parentName'))student.parentName=String(student.fatherName||student.motherName||'');});if(!Object.hasOwn(next,'migrationHistory'))next.migrationHistory=[];next.appSchemaVersion=2;return next;}
/* Mapel yang belum ada pada daftar tersimpan diperlakukan sama seperti pada schema 4:
   masuk nonaktif untuk Mapping rombel, dan memakai status bawaan untuk master referensi. */
function mergeSchema3Subjects(subjects,{activateNew=false}={}){const saved=new Map((Array.isArray(subjects)?subjects:[]).map(item=>[item?.id,item]));return normalizeMappingGroups(SUBJECTS_DEFAULT.map(subject=>{const lama=saved.get(subject.id);return {...subject,...(lama||{}),id:subject.id,name:subject.id==='agama'?subject.name:String(lama?.name||subject.name),active:lama?lama.active!==false:(activateNew?subject.active!==false:false)};}));}
function migrate2To3(db){
  const next=clone(db);next.masterData=next.masterData||{};next.masterData.references=next.masterData.references||{};
  next.masterData.references.subjects=mergeSchema3Subjects(next.masterData.references.subjects,{activateNew:true});
  next.subjectMappings=Object.fromEntries(Object.entries(next.subjectMappings||{}).map(([key,mapping])=>[key,mergeSchema3Subjects(mapping)]));
  const grouped=new Map();Object.entries(next.learningObjectives||{}).forEach(([key,record])=>{const scope=key.split('|').slice(0,-1).join('|');if(!grouped.has(scope))grouped.set(scope,[]);grouped.get(scope).push([key,record]);});
  grouped.forEach(records=>records.sort((a,b)=>(Number(a[1].order)||0)-(Number(b[1].order)||0)).forEach(([key,record],index)=>{next.learningObjectives[key]={...record,code:String(record?.code||'').trim()||`TP-${index+1}`,order:index+1};}));
  next.appSchemaVersion=3;return next;
}
/* Schema 4: mapel baru pada SUBJECTS_DEFAULT (mis. Seni Rupa) disisipkan ke master dan ke
   setiap Mapping rombel yang sudah tersimpan, tanpa mengubah nama, urutan, kelompok, atau
   status aktif mapel yang sudah diatur guru.

   Pada Mapping yang sudah ada, mapel baru masuk dalam keadaan NONAKTIF. Bila langsung aktif,
   Leger rombel berjalan akan bertambah kolom kosong dan kelengkapan rapor seluruh siswa
   berubah menjadi belum lengkap sehingga cetak final terblokir. Guru cukup mengaktifkannya
   lewat Mapping saat siap. Master referensi tetap memakai status bawaan. */
function mergeNewDefaultSubjects(subjects,{activateNew=false}={}){
  const saved=Array.isArray(subjects)?subjects.filter(item=>item&&item.id):[];
  const known=new Set(saved.map(item=>item.id));
  const tambahan=SUBJECTS_DEFAULT.filter(subject=>!known.has(subject.id))
    .map(subject=>({...subject,active:activateNew?subject.active:false}));
  return normalizeMappingGroups([...saved,...tambahan]);
}
function migrate3To4(db){
  const next=clone(db);next.masterData=next.masterData||{};next.masterData.references=next.masterData.references||{};
  next.masterData.references.subjects=mergeNewDefaultSubjects(next.masterData.references.subjects,{activateNew:true});
  next.subjectMappings=Object.fromEntries(Object.entries(next.subjectMappings||{}).map(([key,mapping])=>[key,Array.isArray(mapping)?mergeNewDefaultSubjects(mapping):mapping]));
  next.appSchemaVersion=4;return next;
}
function migrate4To5(db){
  const next=clone(db);
  for(const collection of SCHEMA5_OBJECT_COLLECTIONS){
    if(!isObject(next[collection]))next[collection]={};
  }
  next.appSchemaVersion=5;
  return next;
}
export const APP_MIGRATIONS=Object.freeze({1:migrate1To2,2:migrate2To3,3:migrate3To4,4:migrate4To5});
export function listMigrationSafetySnapshots(){return snapshots().map(item=>({...item,database:undefined}));}
export function migrationSnapshotStorageKey(){return MIGRATION_SNAPSHOT_KEY;}
export function getApplicationInfo(){let schemaVersion=APP_SCHEMA_VERSION,lastMigration=null;try{const raw=bacaDbPerangkat();if(raw){const db=JSON.parse(raw);schemaVersion=Number(db.appSchemaVersion||1);lastMigration=Array.isArray(db.migrationHistory)?db.migrationHistory.at(-1)||null:null;}}catch{}return {name:APP_NAME,versionName:APP_VERSION,versionCode:VERSION_CODE,schemaVersion,lastMigration};}
/* Rilis baru yang tidak mengubah schema tetap harus mencatat versinya pada database pengguna.
   Sebelumnya penanda berhenti di versi rilis lama, sehingga snapshot migrasi berikutnya
   mencatat asal yang keliru. Hanya penanda versi yang ditulis; data pengguna tidak disentuh. */
function stampAppVersion(original,schemaVersion,targetAppVersion){
  const fromAppVersion=String(original.appVersion||'legacy');
  const changed=fromAppVersion!==targetAppVersion;
  if(changed)tulisDbPerangkat(JSON.stringify({...original,appVersion:targetAppVersion}));
  return {migrated:false,fromSchemaVersion:schemaVersion,toSchemaVersion:schemaVersion,fromAppVersion,toAppVersion:targetAppVersion,appVersionUpdated:changed};
}

export function runAppMigrations({targetSchemaVersion=APP_SCHEMA_VERSION,targetAppVersion=APP_VERSION,migrations=APP_MIGRATIONS,now=()=>new Date()}={}){
  const raw=bacaDbPerangkat();if(!raw)return {migrated:false,fromSchemaVersion:targetSchemaVersion,toSchemaVersion:targetSchemaVersion};let original;try{original=JSON.parse(raw);}catch{throw new Error('Database lokal tidak dapat dibaca. Data lama tidak diubah.');}if(!isObject(original))throw new Error('Database lokal tidak valid. Data lama tidak diubah.');const fromSchema=Number(original.appSchemaVersion||1);if(!Number.isInteger(fromSchema)||fromSchema<1)throw new Error('appSchemaVersion lama tidak valid.');if(fromSchema>targetSchemaVersion)throw new Error('Versi data lebih baru daripada aplikasi ini. Gunakan APK versi yang sesuai.');if(fromSchema===targetSchemaVersion)return stampAppVersion(original,fromSchema,targetAppVersion);
  const migratedAt=now().toISOString();const metadata={id:id(),fromAppVersion:String(original.appVersion||'legacy'),toAppVersion:targetAppVersion,fromSchemaVersion:fromSchema,toSchemaVersion:targetSchemaVersion,migratedAt,status:'PENDING'};const snapshot={...metadata,database:clone(original)};saveSnapshots([snapshot,...snapshots()]);let working=clone(original),current=fromSchema;
  try{while(current<targetSchemaVersion){const migrate=migrations[current];if(typeof migrate!=='function')throw new Error(`Migration schema ${current} ke ${current+1} tidak tersedia.`);const before=clone(working);working=migrate(working);current+=1;working.appSchemaVersion=current;validateMigratedDatabase(working,{expectedSchemaVersion:current,before});}const completed={...metadata,status:'SUCCESS'};working.appVersion=targetAppVersion;working.migrationHistory=[...(Array.isArray(working.migrationHistory)?working.migrationHistory:[]),completed];validateMigratedDatabase(working,{expectedSchemaVersion:targetSchemaVersion,before:original});tulisDbPerangkat(JSON.stringify(working));saveSnapshots(snapshots().map(item=>item.id===metadata.id?{...item,status:'SUCCESS'}:item));return {migrated:true,...completed};}
  catch(error){tulisDbPerangkat(raw);saveSnapshots(snapshots().map(item=>item.id===metadata.id?{...item,status:'ROLLED_BACK',error:String(error.message||error).slice(0,300)}:item));throw new Error(`Migration gagal dan data lama sudah dipulihkan: ${error.message}`);}
}
