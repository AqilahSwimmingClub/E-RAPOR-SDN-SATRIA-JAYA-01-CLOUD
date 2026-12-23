import { ASSESSMENT_DEFAULT } from '../data/constants.js';
import { listStudents } from './students.js';
import { bacaDenganWarisanGenap, kunciGanjilPasangan, loadDb, scopeKey, updateDb } from './storage.js';
import { requireActiveSubject } from './subjects.js';
import { listCpButirForSemester } from './cp-butir.js';
import { cpEvidenceKey, cpEvidenceKomponen, cpEvidenceLain, hapusCpEvidence, pindahkanEvidenceLama,
  rataBuktiKomponen, tulisCpEvidence } from './cp-evidence.js';
import { bacaKatrol, normalizeKatrol } from './katrol.js';
import { defaultReportRubric, normalizeReportRubric, readReportRubric, rubricConsistency,
  suggestReportRubricForKktp } from './report-rubric.js';

export const ASSESSMENT_TYPES=[
  {id:'formative',label:'Formatif'},
  {id:'daily',label:'Penilaian Kehadiran'},
  {id:'practice',label:'Penilaian Praktik'},
  {id:'scopeSummative',label:'Sumatif Lingkup Materi'},
  {id:'midSummative',label:'Sumatif Tengah Semester',opsional:true},
  {id:'semesterSummative',label:'Sumatif Akhir Semester'},
];

/* Sumatif Lingkup Materi diisi per bab seperti Daftar Nilai kertas: LM1 sampai LM5. Nilai tiap
   lingkup materi disimpan apa adanya, lalu RATA-RATA lingkup yang terisi menjadi nilai komponen
   Sumatif Lingkup Materi. Nilai komponen itulah yang digabung dengan empat komponen lain
   memakai Bobot Penilaian sehingga menjadi nilai rapor. Lingkup yang kosong tidak dihitung dan
   tidak pernah dianggap nol. Berlaku untuk seluruh mata pelajaran, Semester 1 dan Semester 2,
   karena kunci penyimpanan sudah memuat tahun pelajaran, semester, dan rombel. */
export const SCOPE_SUMMATIVE_TYPE='scopeSummative';
export const SCOPE_SUMMATIVE_PARTS=Object.freeze([
  {id:'lm1',label:'LM1'},{id:'lm2',label:'LM2'},{id:'lm3',label:'LM3'},{id:'lm4',label:'LM4'},{id:'lm5',label:'LM5'},
]);

/* FORMATIF = PENILAIAN HARIAN DI KELAS (v1.4.94).

   Untuk setiap Butir CP/TP guru boleh menilai berkali-kali - jumlahnya bebas, tidak dikunci.
   Setiap penilaian punya tanggal dan nilai. Rata-rata penilaian satu TP menjadi nilai bukti TP
   itu, lalu RATA-RATA SEMUA TP yang sudah dinilai menjadi nilai komponen Formatif yang dipakai
   Bobot Penilaian. Nilai Formatif lama (satu angka per TP) dibaca sebagai penilaian ke-1. */
export const FORMATIVE_TYPE='formative';

/* SUMATIF TENGAH SEMESTER (v1.4.95) - komponen OPSIONAL.

   Tidak semua sekolah mengadakan Sumatif Tengah Semester. Bobot bawaannya 0%, dan catatan
   pengaturan lama yang belum mengenal kolom ini dibaca 0% - sehingga nilai rapor sekolah yang
   sudah berjalan dihitung persis seperti kemarin. Komponen ini baru ikut nilai rapor (dan ikut
   syarat LENGKAP) bila DIPAKAI:
     - Bobot ON : bobot Sumatif Tengah Semester lebih dari 0%.
     - Bobot OFF (rata-rata polos): sudah ada nilai STS di mapel itu.
   Cara isi nilainya sama persis dengan komponen lain (per Butir CP, impor Excel, isi massal). */
export const MID_SUMMATIVE_TYPE='midSummative';
export function sumatifTengahDipakai(settings,adaNilai=false){
  if(settings?.useWeights===false)return Boolean(adaNilai);
  return Number(settings?.[MID_SUMMATIVE_TYPE])>0;
}
function bobotOpsional(type,input){
  return type.opsional&&(input?.[type.id]===undefined||input?.[type.id]===null||input?.[type.id]==='')?0:input?.[type.id];
}
export const MAKS_PENILAIAN_HARIAN=60;

const DEFAULT_KKTP=75;
const EPSILON=0.000001;

function clone(value){return JSON.parse(JSON.stringify(value));}
function settingsKey(session,subjectId){return `${scopeKey(session)}|${subjectId}`;}
function scorePrefix(session,subjectId,assessmentType){return `${scopeKey(session)}|${subjectId}|${assessmentType}|`;}
function scoreKey(session,subjectId,assessmentType,studentId){return `${scorePrefix(session,subjectId,assessmentType)}${studentId}`;}

function assertAssessmentType(assessmentType){
  if(!ASSESSMENT_TYPES.some(type=>type.id===assessmentType)) throw new Error('Jenis penilaian tidak valid.');
}
function numberInRange(value,label){
  if(value==='' || value===null || value===undefined) throw new Error(`${label} wajib diisi.`);
  const number=Number(value);
  if(!Number.isFinite(number) || number<0 || number>100) throw new Error(`${label} harus berupa angka 0 sampai 100.`);
  return number;
}
function normalizeWeights(input){
  const weights={};
  ASSESSMENT_TYPES.forEach(type=>{weights[type.id]=numberInRange(bobotOpsional(type,input),`Bobot ${type.label}`);});
  const total=Object.values(weights).reduce((sum,value)=>sum+value,0);
  if(Math.abs(total-100)>EPSILON) throw new Error(`Total bobot wajib 100%. Total saat ini ${total}%.`);
  return weights;
}
function parseScore(value){
  if(value===null || value===undefined || (typeof value==='string' && value.trim()==='')) return null;
  return numberInRange(value,'Nilai');
}

/* Nilai boleh dikirim sebagai satu angka, atau sebagai daftar nilai lingkup materi
   {parts:{lm1:80,lm3:90}}. Bentuk kedua menghitung rata-rata lingkup yang terisi. */
export function normalizeScopeSummativeParts(input){
  const sumber=input&&typeof input==='object'&&!Array.isArray(input)?(input.parts??input):null;
  if(!sumber||typeof sumber!=='object')return null;
  const parts={};
  SCOPE_SUMMATIVE_PARTS.forEach(part=>{
    if(!Object.hasOwn(sumber,part.id))return;
    const nilai=parseScore(sumber[part.id]);
    if(nilai!==null)parts[part.id]=nilai;
  });
  return parts;
}
export function scopeSummativeAverage(parts){
  const nilai=SCOPE_SUMMATIVE_PARTS.map(part=>parts?.[part.id]).filter(item=>item!==null&&item!==undefined);
  if(!nilai.length)return null;
  return Number((nilai.reduce((sum,item)=>sum+item,0)/nilai.length).toFixed(2));
}

/* RUBRIK KATEGORI DESKRIPSI RAPOR ikut di sini, pada catatan pengaturan penilaian mata
   pelajaran - tempat KKTP sudah tinggal sejak awal.

   PER MATA PELAJARAN, bukan global, karena di sinilah arsitektur aplikasi memang menyimpan
   ambang penilaian: kuncinya sudah memuat tahun | semester | kelas | subjectId, sehingga
   rubrik Matematika kelas 5B Semester Ganjil tidak pernah terbaca oleh mata pelajaran, rombel,
   maupun semester lain. Membuat penyimpanan global yang baru berarti dua tempat berbeda untuk
   dua ambang yang dibaca berdampingan pada kalimat yang sama.

   Guru yang menghendaki rubrik seragam cukup menyimpan angka yang sama; halaman Bobot
   Penilaian menyediakan tabel semua mapel sekaligus untuk itu. */
/* RUBRIK BAWAAN MENGIKUTI KKTP MATA PELAJARAN ITU.

   Rentang bawaan aplikasi adalah 90-100 / 80-89 / 70-79 / 0-69, tetapi batas antara PERLU
   BIMBINGAN dan CUKUP wajib berimpit dengan KKTP - jika tidak, satu murid dapat dinyatakan
   BELUM TUNTAS oleh KKTP sekaligus "cukup mencapai kompetensi" oleh rapornya. Karena itu
   rubrik bawaan diselaraskan dengan KKTP yang berlaku: dengan KKTP 75 ia menjadi
   90-100 / 80-89 / 75-79 / 0-74.

   Angka-angka ini nilai bawaan aplikasi, BUKAN ketentuan resmi, dan guru dapat menggantinya
   seluruhnya melalui halaman Bobot Penilaian. */
function rubrikBawaan(kktp){
  return suggestReportRubricForKktp(defaultReportRubric(),kktp)||defaultReportRubric();
}
export function defaultAssessmentSettings(){
  return {...ASSESSMENT_DEFAULT,kktp:DEFAULT_KKTP,useWeights:true,rubric:rubrikBawaan(DEFAULT_KKTP),katrol:bacaKatrol(null)};
}

/* Rubrik yang dipakai satu catatan pengaturan. Catatan lama yang belum punya kolom ini dibaca
   sebagai bawaan yang selaras dengan KKTP-nya sendiri - dibaca saja, tidak ditulis ulang dan
   tidak diubah. */
function rubrikCatatan(record){
  if(record?.rubric)return readReportRubric(record.rubric);
  return rubrikBawaan(record?.kktp??DEFAULT_KKTP);
}
/* v1.5.28: rubrik yang TIDAK dikirim pemanggil (mis. tab Semua Mapel Sekaligus) dipertahankan,
   kecuali rubrik itu masih rubrik bawaan untuk KKTP lamanya - maka ia ikut KKTP baru, sesuai
   aturan "rubrik bawaan mengikuti KKTP". Dulu KKTP 65 tersimpan dengan rubrik bawaan KKTP 75,
   sehingga nilai 65-74 sudah tuntas tetapi dideskripsikan Perlu Bimbingan. */
function rubrikTetap(sebelum,kktpBaru){
  const rubrik=rubrikCatatan(sebelum);
  const kktpLama=Number(sebelum?.kktp??DEFAULT_KKTP);
  const sama=(a,b)=>JSON.stringify(a.map(i=>[i.category,Number(i.min),Number(i.max)]))===JSON.stringify(b.map(i=>[i.category,Number(i.min),Number(i.max)]));
  if(Number(kktpBaru)!==kktpLama&&sama(rubrik,rubrikBawaan(kktpLama)))return rubrikBawaan(kktpBaru);
  return rubrik;
}

/* GUNAKAN BOBOT PENILAIAN - satu catatan pengaturan, satu mata pelajaran.

   Kolom ini menentukan CARA Nilai Akhir dihitung: ON memakai persentase bobot, OFF memakai
   rata-rata komponen yang terisi. Ia tidak menentukan SUMBER nilai mana pun - itu urusan
   "Penilaian Harian dari Absensi", yang tersimpan terpisah dan tetap berdiri sendiri.

   Catatan lama yang belum punya kolom ini dibaca sebagai ON. Itulah perilaku aplikasi sejak
   awal, sehingga database sekolah yang sudah berjalan menghitung nilainya persis seperti
   kemarin tanpa satu pun migrasi - dibaca saja, tidak ditulis ulang.

   Bobotnya sendiri tidak pernah ikut dimatikan: angkanya tetap tersimpan lengkap dan tetap
   divalidasi 100%, jadi menyalakannya kembali langsung memakai bobot yang sama. */
function bacaPemakaianBobot(record){
  return record?.useWeights===undefined||record?.useWeights===null?true:Boolean(record.useWeights);
}

/* Apakah rubrik satu mata pelajaran selaras dengan KKTP-nya. Dipakai halaman Bobot Penilaian
   untuk memperingatkan guru, dan oleh test. Tidak pernah mengubah apa pun. */
export function assessmentRubricConsistency(session,subjectId){
  const pengaturan=getAssessmentSettings(session,subjectId);
  return rubricConsistency(pengaturan.rubric,pengaturan.kktp);
}

export function getAssessmentSettings(session,subjectId){
  requireActiveSubject(session,subjectId);
  const record=bacaDenganWarisanGenap(loadDb().assessmentSettings,settingsKey(session,subjectId));
  if(!record)return defaultAssessmentSettings();
  return {...clone(record),[MID_SUMMATIVE_TYPE]:Number(record[MID_SUMMATIVE_TYPE])||0,useWeights:bacaPemakaianBobot(record),rubric:rubrikCatatan(record),katrol:bacaKatrol(record.katrol)};
}

export function saveAssessmentSettings(session,subjectId,input){
  requireActiveSubject(session,subjectId);
  const weights=normalizeWeights(input);
  const kktp=numberInRange(input?.kktp,'KKTP');
  /* Rubrik yang tidak dikirim pemanggil TIDAK dianggap dihapus: yang tersimpan dipertahankan.
     Menyimpan bobot dari halaman lain karena itu tidak pernah membuang rubrik yang sudah
     disusun guru. */
  let saved;
  updateDb(db=>{
    const key=settingsKey(session,subjectId);
    const sebelum=bacaDenganWarisanGenap(db.assessmentSettings,key);
    const rubric=input?.rubric===undefined||input?.rubric===null
      ? rubrikTetap(sebelum,kktp)
      : normalizeReportRubric(input.rubric);
    /* Sama seperti rubrik: pemanggil yang tidak menyebut "Gunakan Bobot Penilaian" tidak
       dianggap mematikannya. Pilihan guru yang sudah tersimpan dipertahankan. */
    const useWeights=input?.useWeights===undefined||input?.useWeights===null
      ? bacaPemakaianBobot(sebelum)
      : Boolean(input.useWeights);
    /* Pilihan katrol yang sudah tersimpan ikut dipertahankan (v1.4.94). */
    saved={...weights,kktp,useWeights,rubric,...(sebelum?.katrol?{katrol:sebelum.katrol}:{}),subjectId,classId:session.classId,semester:session.semester,
      academicYear:session.academicYear,updatedAt:new Date().toISOString()};
    db.assessmentSettings[key]=saved;
    return db;
  });
  return clone(saved);
}

/* Simpan bobot dan KKTP seluruh mapel sekaligus. Divalidasi lebih dulu untuk semua mapel,
   baru ditulis, sehingga satu mapel yang salah tidak menyisakan penyimpanan separuh jalan.
   Bobot tiap mapel tetap tersimpan independen pada kuncinya masing-masing. */
export function saveAllAssessmentSettings(session,entries){
  const list=Array.isArray(entries)?entries:Object.entries(entries||{}).map(([subjectId,value])=>({subjectId,...value}));
  if(!list.length)throw new Error('Tidak ada bobot yang disimpan.');
  const prepared=list.map(entry=>{
    const subject=requireActiveSubject(session,entry.subjectId);
    try{
      return {subjectId:subject.id,weights:normalizeWeights(entry),kktp:numberInRange(entry?.kktp,'KKTP'),
        useWeights:entry?.useWeights===undefined||entry?.useWeights===null?null:Boolean(entry.useWeights),
        rubric:entry?.rubric===undefined||entry?.rubric===null?null:normalizeReportRubric(entry.rubric)};
    }catch(error){throw new Error(`${subject.name}: ${error.message}`);}
  });
  const now=new Date().toISOString();const saved=[];
  updateDb(db=>{
    prepared.forEach(item=>{
      const key=settingsKey(session,item.subjectId);
      /* Sama seperti penyimpanan satu mapel: rubrik dan pilihan pemakaian bobot yang tidak
         dikirim tetap dipertahankan. */
      const lama=bacaDenganWarisanGenap(db.assessmentSettings,key);
      const rubric=item.rubric||rubrikTetap(lama,item.kktp);
      const useWeights=item.useWeights===null?bacaPemakaianBobot(lama):item.useWeights;
      const record={...item.weights,kktp:item.kktp,useWeights,rubric,...(lama?.katrol?{katrol:lama.katrol}:{}),subjectId:item.subjectId,classId:session.classId,semester:session.semester,academicYear:session.academicYear,updatedAt:now};
      db.assessmentSettings[key]=record;saved.push(record);
    });
    return db;
  });
  return clone(saved);
}

/* KATROL NILAI RAPOR per mata pelajaran (v1.4.94). Disimpan pada catatan pengaturan yang
   sama dengan Bobot dan KKTP; bobot, KKTP, dan rubrik yang tersimpan tidak tersentuh. */
export function saveKatrolSettings(session,subjectId,input){
  requireActiveSubject(session,subjectId);
  const katrol=normalizeKatrol(input);
  let saved;
  updateDb(db=>{
    const key=settingsKey(session,subjectId);
    const sebelum=bacaDenganWarisanGenap(db.assessmentSettings,key);
    const dasar=sebelum?clone(sebelum):{...defaultAssessmentSettings(),subjectId,classId:session.classId,
      semester:session.semester,academicYear:session.academicYear};
    saved={...dasar,katrol,updatedAt:new Date().toISOString()};
    db.assessmentSettings[key]=saved;
    return db;
  });
  return clone(saved);
}
/* Satu cara katrol untuk SEMUA mata pelajaran aktif sekaligus. */
export function saveKatrolAllSubjects(session,subjectIds,input){
  const katrol=normalizeKatrol(input);
  const daftar=(Array.isArray(subjectIds)?subjectIds:[]).map(id=>requireActiveSubject(session,id).id);
  if(!daftar.length)throw new Error('Tidak ada mata pelajaran aktif.');
  const now=new Date().toISOString();
  updateDb(db=>{
    for(const subjectId of daftar){
      const key=settingsKey(session,subjectId);
      const sebelum=bacaDenganWarisanGenap(db.assessmentSettings,key);
      const dasar=sebelum?clone(sebelum):{...defaultAssessmentSettings(),subjectId,classId:session.classId,
        semester:session.semester,academicYear:session.academicYear};
      db.assessmentSettings[key]={...dasar,katrol,updatedAt:now};
    }
    return db;
  });
  return {katrol,jumlah:daftar.length};
}

export function resetAssessmentSettings(session,subjectId){
  requireActiveSubject(session,subjectId);
  updateDb(db=>{
    const key=settingsKey(session,subjectId);
    const ganjil=kunciGanjilPasangan(key);
    /* Di Genap, menghapus catatan saja akan memunculkan kembali pengaturan Ganjil. Reset berarti
       kembali ke BAWAAN, jadi bawaan itu disimpan eksplisit untuk Genap. */
    if(ganjil&&Object.hasOwn(db.assessmentSettings,ganjil))
      db.assessmentSettings[key]={...defaultAssessmentSettings(),subjectId,classId:session.classId,
        semester:session.semester,academicYear:session.academicYear,updatedAt:new Date().toISOString()};
    else delete db.assessmentSettings[key];
    return db;
  });
  return defaultAssessmentSettings();
}

/* Lembar nilai satu komponen.

   TANPA `cpButirId` - bentuk yang dipakai sejak awal, dan yang dipakai Nilai Akhir - isinya
   adalah NILAI KOMPONEN: satu angka per siswa, persis seperti sebelumnya.

   DENGAN `cpButirId`, isinya adalah BUKTI kompetensi itu pada komponen tersebut. Inilah yang
   membuat guru dapat berpindah dari satu Butir CP ke Butir CP lain pada komponen yang sama
   dan menemukan kembali angka yang memang milik masing-masing: berpindah ke Butir CP kedua
   menampilkan nilai butir kedua, dan kembali ke butir pertama menampilkan nilai butir pertama
   yang tersimpan - bukan angka komponen yang sudah berpindah tangan. */
export function getAssessmentSheet(session,subjectId,assessmentType,{cpButirId=null}={}){
  requireActiveSubject(session,subjectId);assertAssessmentType(assessmentType);
  const butirId=cpButirId===null||cpButirId===undefined
    ? null
    : assertCpButirDinilai(session,subjectId,cpButirId).id;
  const students=listStudents(session,{classId:session.classId});
  const db=loadDb();
  const prefix=scorePrefix(session,subjectId,assessmentType);
  const records=Object.entries(db.assessmentScores||{})
    .filter(([key])=>key.startsWith(prefix))
    .map(([,record])=>record);
  const byStudent=butirId
    ? cpEvidenceKomponen(db,session,subjectId,assessmentType,butirId)
    : new Map(records.map(record=>[record.studentId,record]));
  const rows=students.map(student=>{
    const record=byStudent.get(student.id);
    const parts=assessmentType===SCOPE_SUMMATIVE_TYPE?clone(record?.parts||{}):null;
    const harian=butirId&&assessmentType===FORMATIVE_TYPE
      ? (Array.isArray(record?.harian)&&record.harian.length?clone(record.harian)
        :record&&record.score!==null&&record.score!==undefined?[{id:'awal',date:'',score:record.score}]:[])
      : undefined;
    return {studentId:student.id,nis:student.nis,nisn:student.nisn,name:student.name,score:record?.score??null,parts,
      ...(harian?{harian}:{}),saved:Boolean(record)};
  });
  const filled=rows.filter(row=>row.score!==null);
  return {
    subjectId,assessmentType,cpButirId:butirId,classId:session.classId,semester:session.semester,academicYear:session.academicYear,
    rows,filledCount:filled.length,pendingCount:rows.length-filled.length,
    average:filled.length?filled.reduce((sum,row)=>sum+row.score,0)/filled.length:null,
  };
}

export const PESAN_TANPA_BUTIR_AKTIF_NILAI='Belum ada Butir CP aktif untuk mata pelajaran ini. Aktifkan atau tambahkan Butir CP terlebih dahulu.';
export const PESAN_BUTIR_NILAI_WAJIB='Pilih Butir CP aktif yang sedang dinilai.';

/* BUTIR CP YANG SEDANG DINILAI.

   Angka nilai tanpa keterangan kompetensi hanyalah angka: ia tidak dapat dipakai menyimpulkan
   apa pun tentang penguasaan murid. Karena itu setiap nilai BARU membawa satu Butir CP yang
   menjadi kompetensi yang sedang diukur.

   Validasinya berada di sini, bukan di halaman, sehingga memanggil layanan secara langsung -
   lewat konsol, state halaman, atau id yang diketik sendiri - tetap tertolak. Butir yang
   diterima hanyalah butir AKTIF milik mata pelajaran itu pada fase rombel yang sedang dibuka,
   dan mata pelajarannya sendiri sudah lebih dulu disaring `requireActiveSubject` menurut
   Penugasan Guru dari Admin. */
export function assertCpButirDinilai(session,subjectId,cpButirId){
  const id=String(cpButirId||'').trim();
  /* Butir yang berlaku pada semester berjalan - termasuk TP Semester sekolah (v1.4.46). */
  const aktif=listCpButirForSemester(session,subjectId);
  if(!aktif.length)throw new Error(PESAN_TANPA_BUTIR_AKTIF_NILAI);
  if(!id)throw new Error(PESAN_BUTIR_NILAI_WAJIB);
  const butir=aktif.find(item=>item.id===id);
  if(!butir)throw new Error(PESAN_BUTIR_NILAI_WAJIB);
  return butir;
}

/* `replaceInheritedEvidence` menyatakan bahwa penyimpanan ini MENGGANTI angka yang sudah ada,
   termasuk bukti Butir CP yang selama ini menopang angka tersebut.

   Ia dipakai Import Nilai, dan alasannya ada pada bentuk templatenya sendiri: Template Nilai
   dibangkitkan DARI nilai komponen yang tersimpan sekarang. Guru mengunduhnya, menyunting
   angkanya, lalu mengunggahnya kembali - jadi angka yang masuk adalah KOREKSI atas pengukuran
   yang sama, bukan kegiatan penilaian baru yang berdiri sendiri. Membiarkan buktinya memegang
   angka lama membuat halaman Penilaian menampilkan angka lama sementara Nilai Akhir memakai
   angka baru: satu nilai, dua tampilan yang bertentangan.

   Penyimpanan biasa TIDAK memakainya. Menyimpan ulang tanpa menyebut butir - misalnya kegiatan
   penilaian lain pada komponen yang sama - tetap membiarkan bukti butir apa adanya, sebab
   angka itu memang pernah diukur sebagai bukti butir tersebut. Perbedaan inilah yang membuat
   keduanya dapat hidup berdampingan. */
export function saveAssessmentScores(session,subjectId,assessmentType,values,{cpButirId=null,replaceInheritedEvidence=false}={}){
  requireActiveSubject(session,subjectId);assertAssessmentType(assessmentType);
  /* Butir CP hanya diperiksa bila pemanggil memang menyebutkannya. Pemanggil lama - termasuk
     import nilai dan test yang menguji perhitungan - tetap berjalan apa adanya, dan nilainya
     tersimpan tanpa keterangan kompetensi seperti sebelumnya. */
  const butir=cpButirId===null||cpButirId===undefined
    ? null
    : assertCpButirDinilai(session,subjectId,cpButirId);
  if(!values || typeof values!=='object' || Array.isArray(values)) throw new Error('Data nilai tidak valid.');
  const students=listStudents(session,{classId:session.classId});
  const studentById=new Map(students.map(student=>[student.id,student]));
  const unknown=Object.keys(values).filter(studentId=>!studentById.has(studentId));
  if(unknown.length) throw new Error('Data nilai memuat siswa di luar scope rombel aktif.');
  /* Khusus Sumatif Lingkup Materi, nilai boleh berupa daftar nilai per lingkup materi.
     Angka tunggal tetap diterima dan menggantikan rincian lingkup materi sebelumnya. */
  const normalized=Object.entries(values).map(([studentId,value])=>{
    if(assessmentType!==SCOPE_SUMMATIVE_TYPE)return [studentId,parseScore(value),null];
    const parts=normalizeScopeSummativeParts(value);
    if(parts)return [studentId,scopeSummativeAverage(parts),parts];
    return [studentId,parseScore(value),null];
  });
  const now=new Date().toISOString();
  updateDb(db=>{
    /* Bukti yang sudah tersimpan sejak 4087ede dipindahkan lebih dulu ke koleksi bukti, sebab
       inilah satu-satunya saat ia dapat tertimpa: nilai komponen di bawah akan segera ditulis
       ulang oleh penyimpanan yang sedang berjalan. Perpindahannya non-destruktif dan
       idempotent, jadi aman dijalankan setiap kali - termasuk pada penyimpanan yang TIDAK
       menyebut Butir CP, seperti Import Nilai, yang justru paling mungkin menimpanya. */
    pindahkanEvidenceLama(db,session,subjectId);
    normalized.forEach(([studentId,score,parts])=>{
      const key=scoreKey(session,subjectId,assessmentType,studentId);
      const rincian=parts&&Object.keys(parts).length?parts:null;
      /* BUKTI BUTIR CP - catatan tersendiri per komponen PER BUTIR. Menyimpan butir kedua
         menambah catatan baru; catatan butir pertama tidak tersentuh. */
      if(butir){
        if(score===null)hapusCpEvidence(db,session,{subjectId,studentId,assessmentType,cpButirId:butir.id});
        else tulisCpEvidence(db,session,{subjectId,studentId,assessmentType,cpButirId:butir.id,score,parts:rincian,now});
        /* Formatif: nilai komponen = rata-rata semua TP yang sudah dinilai (v1.4.94). */
        if(assessmentType===FORMATIVE_TYPE){tulisKomponenFormatif(db,session,subjectId,studentId,butir.id,now);return;}
      }
      /* NILAI KOMPONEN - satu angka per siswa, sumber tunggal Nilai Akhir. Bentuk catatannya,
         cara menulisnya, dan cara Bobot membacanya sama persis seperti sebelum koleksi bukti
         ada; menambah bukti sebanyak apa pun tidak menambah satu pun komponen di sini. */
      if(score===null){
        /* Mengosongkan nilai satu Butir CP tidak boleh ikut menghapus nilai komponen yang
           masih didukung kegiatan penilaian lain pada komponen yang sama. Bila masih ada bukti
           tersisa, nilai komponen diisi kembali dari bukti tersebut; bila tidak ada lagi,
           catatannya dihapus seperti biasa. */
        const tersisa=butir?cpEvidenceLain(db,session,subjectId,assessmentType,studentId,butir.id)[0]||null:null;
        if(!tersisa){delete db.assessmentScores[key];return;}
        const sebelum=db.assessmentScores[key];
        db.assessmentScores[key]={
          studentId,classId:session.classId,subjectId,semester:session.semester,academicYear:session.academicYear,
          assessmentType,score:tersisa.score,createdAt:sebelum?.createdAt||now,updatedAt:now,
          ...(tersisa.parts&&Object.keys(tersisa.parts).length?{parts:tersisa.parts}:{}),
          cpButirId:tersisa.cpButirId,
        };
        return;
      }
      const previous=db.assessmentScores[key];
      /* Bukti yang selama ini menopang angka lama ikut diperbarui HANYA bila pemanggil memang
         menyatakan penggantian. Butir yang diwarisi dibaca dari catatan sebelumnya, jadi ini
         berlaku sama untuk mata pelajaran apa pun - tidak ada satu pun mapel yang diperlakukan
         khusus. Bukti milik butir LAIN tidak pernah tersentuh. */
      const butirWarisan=!butir&&replaceInheritedEvidence
        ? String(previous?.cpButirId||'').trim()||null
        : null;
      if(butirWarisan)tulisCpEvidence(db,session,{subjectId,studentId,assessmentType,cpButirId:butirWarisan,score,parts:rincian,now});
      db.assessmentScores[key]={
        studentId,classId:session.classId,subjectId,semester:session.semester,academicYear:session.academicYear,
        assessmentType,score,createdAt:previous?.createdAt||now,updatedAt:now,
        ...(rincian?{parts:rincian}:{}),
        /* Keterangan kompetensi ikut tersimpan bersama angkanya. Bila pemanggil tidak
           menyebutkan butir, keterangan yang sudah ada dipertahankan - menimpanya dengan
           kosong akan memutus hubungan yang sudah benar. */
        ...(butir?{cpButirId:butir.id}:previous?.cpButirId?{cpButirId:previous.cpButirId}:{}),
      };
    });
    return db;
  });
  return getAssessmentSheet(session,subjectId,assessmentType,{cpButirId:butir?butir.id:null});
}

/* Nilai komponen Formatif satu siswa = rata-rata semua bukti TP-nya. Dipanggil DI DALAM
   updateDb. Bila tidak ada lagi bukti, catatan komponennya dihapus seperti biasa. */
function tulisKomponenFormatif(db,session,subjectId,studentId,cpButirId,now){
  const key=scoreKey(session,subjectId,FORMATIVE_TYPE,studentId);
  const rata=rataBuktiKomponen(db,session,subjectId,FORMATIVE_TYPE,studentId);
  if(rata===null){delete db.assessmentScores[key];return;}
  /* Keterangan butir pada nilai komponen harus butir yang MEMANG masih punya bukti, supaya
     pembaca bukti lama (catatan komponen ber-butir) tidak pernah melihat rata-rata ini sebagai
     nilai satu butir. Butir yang sedang disimpan dipakai bila buktinya ada; kalau tidak, butir
     lain yang terbaru. */
  const masihAda=db.cpEvidenceScores?.[cpEvidenceKey(session,subjectId,studentId,FORMATIVE_TYPE,cpButirId)];
  const butirKomponen=masihAda?cpButirId:cpEvidenceLain(db,session,subjectId,FORMATIVE_TYPE,studentId,cpButirId)[0]?.cpButirId;
  const sebelum=db.assessmentScores[key];
  db.assessmentScores[key]={
    studentId,classId:session.classId,subjectId,semester:session.semester,academicYear:session.academicYear,
    assessmentType:FORMATIVE_TYPE,score:rata,createdAt:sebelum?.createdAt||now,updatedAt:now,
    ...(butirKomponen?{cpButirId:butirKomponen}:{}),
  };
}

function tanggalHarian(value){
  const teks=String(value??'').trim();
  if(!teks)return '';
  if(!/^\d{4}-\d{2}-\d{2}$/.test(teks)||Number.isNaN(Date.parse(`${teks}T00:00:00Z`)))throw new Error('Tanggal penilaian tidak valid.');
  return teks;
}

/* SIMPAN PENILAIAN HARIAN FORMATIF satu Butir CP/TP untuk seluruh kelas.

     kolom: [{id,date}]                    daftar penilaian (ke-1, ke-2, ...), jumlahnya bebas
     nilai: {studentId:{kolomId:angka}}     nilai tiap siswa pada tiap penilaian

   Untuk setiap siswa yang dikirim: penilaian yang kosong tidak dihitung dan tidak dianggap nol;
   rata-ratanya menjadi nilai bukti TP ini, lalu nilai komponen Formatif dihitung ulang dari
   rata-rata semua TP. Siswa yang seluruh penilaiannya dikosongkan kehilangan bukti TP ini saja;
   bukti TP lain tidak tersentuh. */
export function saveFormativeHarian(session,subjectId,cpButirId,{kolom=[],nilai={}}={}){
  requireActiveSubject(session,subjectId);
  const butir=assertCpButirDinilai(session,subjectId,cpButirId);
  if(!Array.isArray(kolom))throw new Error('Daftar penilaian harian tidak valid.');
  if(kolom.length>MAKS_PENILAIAN_HARIAN)throw new Error(`Paling banyak ${MAKS_PENILAIAN_HARIAN} kali penilaian untuk satu TP.`);
  const daftar=kolom.map((item,index)=>({id:String(item?.id||`h${index+1}`).trim().slice(0,40),date:tanggalHarian(item?.date)}));
  if(new Set(daftar.map(item=>item.id)).size!==daftar.length)throw new Error('Daftar penilaian harian tidak valid.');
  if(!nilai||typeof nilai!=='object'||Array.isArray(nilai))throw new Error('Data nilai tidak valid.');
  const students=listStudents(session,{classId:session.classId});
  const ids=new Set(students.map(student=>student.id));
  if(Object.keys(nilai).some(id=>!ids.has(id)))throw new Error('Data nilai memuat siswa di luar scope rombel aktif.');
  const siap=Object.entries(nilai).map(([studentId,perKolom])=>{
    const harian=daftar.map(item=>({...item,score:parseScore(perKolom?.[item.id])})).filter(item=>item.score!==null);
    return [studentId,harian];
  });
  const now=new Date().toISOString();
  updateDb(db=>{
    pindahkanEvidenceLama(db,session,subjectId);
    for(const [studentId,harian] of siap){
      if(!harian.length)hapusCpEvidence(db,session,{subjectId,studentId,assessmentType:FORMATIVE_TYPE,cpButirId:butir.id});
      else{
        const score=Number((harian.reduce((sum,item)=>sum+item.score,0)/harian.length).toFixed(2));
        tulisCpEvidence(db,session,{subjectId,studentId,assessmentType:FORMATIVE_TYPE,cpButirId:butir.id,score,harian,now});
      }
      tulisKomponenFormatif(db,session,subjectId,studentId,butir.id,now);
    }
    return db;
  });
  return getAssessmentSheet(session,subjectId,FORMATIVE_TYPE,{cpButirId:butir.id});
}

/* Nilai komponen Formatif yang sedang dipakai rapor untuk seluruh siswa (rata-rata semua TP). */
export function formativeComponentScores(session,subjectId){
  return new Map(getAssessmentSheet(session,subjectId,FORMATIVE_TYPE).rows.map(row=>[row.studentId,row.score]));
}
