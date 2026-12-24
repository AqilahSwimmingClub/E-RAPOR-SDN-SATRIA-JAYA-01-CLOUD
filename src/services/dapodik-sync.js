import { CLASSES, SUBJECTS_DEFAULT, religionMatches, religionOfSubject } from '../data/constants.js';
import { validateSchoolContext } from './dapodik-adapter.js';
import { exportDb, loadDb, replaceDb, updateDb } from './storage.js';
import { bawaSiswaGenap } from './students.js';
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

function periodStudents(session,db=loadDb()){
  return Object.entries(db.students||{})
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

/* Nama rombel ("Kelas 4C", "6 A", "IV-B") menjadi rombel aplikasi; '' bila tidak pasti. */
export function localClassIdOf(name){
  const nama=namaRombelAplikasi({name});
  return CLASSES.includes(nama)?nama:'';
}

function classMap(dataset){
  const calon=new Map();
  for(const rombel of dataset.classes||[]){
    if(rombel?.isActive===false)continue;
    /* Rombel ekskul (Pramuka dsb.) bukan kelas: anggotanya dibaca sebagai ekskul. */
    if(rombel?.kind&&rombel.kind!=='regular')continue;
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

/* Kode mapel Dapodik untuk SD, direkam dari kiriman Matev e-Rapor SD 2025.1 resmi. Kandidat
   pertama dipakai bila rombel belum punya matev/pembelajaran untuk mapel itu. */
export const DAPODIK_SUBJECT_IDS=Object.freeze({
  agama:['100011070','100011000'],agama_kristen:['100012050','100012000'],
  pancasila:['200010300','200010000'],bindo:['300110000'],mtk:['401000000'],
  ipas:['401900000'],pjok:['500010000','999800408'],seni_rupa:['700121000'],
  sunda:['300311900']
});
const CADANGAN_MAPEL=Object.freeze({seni:['600020000']});
function subjectKey(name){
  return clean(name,200).toLowerCase().replace(/\(umum\)/g,' ').replace(/[^a-z\s]/g,' ')
    .split(/\s+/).filter(word=>word&&!['dan','budi','pekerti'].includes(word)).join(' ');
}
function subjectCandidates(subject,dapodikSubjects){
  const kunci=subjectKey(subject.name);
  const namaSama=(dapodikSubjects||[]).filter(item=>subjectKey(item.name)===kunci).map(item=>item.dapodikId);
  const daftar=[...(DAPODIK_SUBJECT_IDS[subject.id]||[]),...namaSama];
  if(!daftar.length)daftar.push(...(CADANGAN_MAPEL[subject.id]||[]));
  return [...new Set(daftar)];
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
/* Biodata yang disediakan Dapodik. Nilai Dapodik yang kosong tidak pernah menghapus isian lokal. */
const BIO_FIELDS=['birthPlace','birthDate','religion','parentName','fatherName','motherName','address','phone'];
function bioOf(remote){return Object.fromEntries(BIO_FIELDS.map(field=>[field,clean(remote?.[field],250)]));}
function differs(local,remote,classId){
  if(remote.dapodikId&&clean(local.dapodikId,120)!==remote.dapodikId)return true;
  if(local.isActive===false&&remote.isActive!==false)return true;
  /* Rombel Dapodik siswa dicatat (bukan untuk memindahkan rombel rapor) supaya Kirim Nilai tahu
     bila nilai yang dulu terkirim berada di rombel Dapodik lama. */
  if(clean(remote.classDapodikId,120)&&clean(local.dapodikRombelId,120)&&clean(local.dapodikRombelId,120)!==clean(remote.classDapodikId,120))return true;
  const target={nisn:normalizeNisn(remote.nisn),nis:clean(remote.nis,40),name:clean(remote.name,150),gender:clean(remote.gender,1).toUpperCase(),classId};
  if(COMPARED_FIELDS.some(field=>{
    const lama=field==='nisn'?normalizeNisn(local[field]):clean(local[field],150);
    /* Kolom kosong dari Dapodik tidak pernah dianggap perubahan. */
    return target[field]&&lama!==target[field];
  }))return true;
  return BIO_FIELDS.some(field=>{const baru=clean(remote[field],250);return baru&&baru!==clean(local[field],250);});
}

const SCHOOL_FIELDS=[['name','Nama Sekolah'],['npsn','NPSN'],['status','Status'],['address','Alamat'],['village','Desa/Kelurahan'],['district','Kecamatan'],['city','Kabupaten/Kota'],['province','Provinsi'],['postalCode','Kode Pos'],['phone','Telepon'],['email','Email'],['website','Website'],['principalName','Kepala Sekolah'],['principalNip','NIP Kepala Sekolah']];
function schoolPreview(dataset){
  const lokal=loadDb().masterData.school||{};
  const remote={...dataset.school};
  const kepsek=(dataset.teachers||[]).find(item=>item.isPrincipal&&item.isActive!==false);
  if(kepsek){if(!remote.principalName)remote.principalName=kepsek.name;if(!remote.principalNip)remote.principalNip=kepsek.nip;}
  const changes=SCHOOL_FIELDS
    .filter(([field])=>clean(remote[field],200)&&clean(remote[field],200)!==clean(lokal[field],200))
    .map(([field,label])=>Object.freeze({field,label,local:clean(lokal[field],200),remote:clean(remote[field],200)}));
  return changes.length?[row({action:'school',changes:Object.freeze(changes)})]:[];
}

function subjectPreview(dataset){
  const db=loadDb();
  return (db.masterData.references?.subjects||[]).map(subject=>{
    const candidates=subjectCandidates(subject,dataset.subjects);
    const lama=db.dapodikMappings?.[`subject|${subject.id}`];
    if(!candidates.length)return row({action:'unmatched',subjectId:subject.id,name:subject.name,candidates:Object.freeze([]),reason:'Kode mapel Dapodik tidak ditemukan.'});
    const sama=clean(lama?.dapodikId,120)===candidates[0]&&JSON.stringify(lama?.candidates||[])===JSON.stringify(candidates);
    return row({action:sama?'unchanged':'update',subjectId:subject.id,name:subject.name,candidates:Object.freeze(candidates),reason:''});
  });
}

function extracurricularPreview(dataset){
  return (dataset.extracurriculars||[]).filter(item=>item.isActive!==false)
    .map(item=>row({action:'extracurricular',dapodikId:item.dapodikId,name:clean(item.name,120),members:Object.freeze([...(item.members||[])])}));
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
                Bila keduanya tetap dicentang, guru itu masuk dengan satu akun lalu memilih
                kelas lewat "Pilih Kelas" (rombel ditautkan lewat dapodikId guru).
   Nilai, kokurikuler, dan data lain yang tidak berasal dari Dapodik tidak pernah disentuh. */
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
    /* Nama sudah sama tetapi tautan guru Dapodik belum tersimpan: saat Terapkan cukup ditautkan
       (nama tidak berubah), supaya guru yang memegang dua rombel dapat memakai Pilih Kelas. */
    const tautkan=sama&&clean(lokal.dapodikId,120)!==item.dapodikTeacherId;
    const ganda=(rombelPerGuru.get(item.dapodikTeacherId)||[]).filter(id=>id!==item.classId);
    return row({...item,localName:lokalBawaan?'':namaLokal,ganda,tautkan,
      action:sama?'unchanged':'set',
      /* Nama wali kelas yang sudah diketik Admin tidak dicentang otomatis supaya tidak tertimpa. */
      defaultAccepted:!sama&&lokalBawaan,
      reason:ganda.length?`Guru ini juga tercatat di rombel ${ganda.join(', ')}. Biarkan dicentang bila memang memegang keduanya (masuk satu akun, pilih kelas di atas), atau hapus centang bila rombel ini diisi guru lain.`:(!sama&&!lokalBawaan?'Nama di e-Rapor berbeda. Centang bila ingin diganti dengan data Dapodik.':'')});
  });
}

/* Pembelajaran mapel yang diampu guru SELAIN wali kelas rombelnya (v1.5.9) - kolom Guru Mapel
   pada Data Pembelajaran e-Rapor Kemendikbud, misalnya PJOK kelas 2A oleh guru olahraga.
   Pembelajaran Guru Kelas tidak punya mapel aplikasi, sehingga tidak ikut dengan sendirinya. */
function pembelajaranMapelDariDataset(dataset,rombel,petaMapel){
  const mapelLokal=new Map();
  for(const item of petaMapel||[])for(const kode of item.candidates||[])if(!mapelLokal.has(kode))mapelLokal.set(kode,item.subjectId);
  const wali=new Map((dataset.classes||[]).map(kelas=>[kelas.dapodikId,clean(kelas.teacherDapodikId,120)]));
  const guruById=new Map((dataset.teachers||[]).filter(guru=>guru?.isActive!==false).map(guru=>[clean(guru.dapodikId,120),guru]));
  const hasil=[],sudah=new Set();
  for(const ajar of dataset.lessons||[]){
    if(ajar?.isActive===false)continue;
    const classId=rombel.get(ajar.classDapodikId);
    const subjectId=mapelLokal.get(clean(ajar.subjectDapodikId,120));
    const guruId=clean(ajar.teacherDapodikId,120);
    const guru=guruById.get(guruId);
    if(!classId||!subjectId||!guru||guruId===wali.get(ajar.classDapodikId))continue;
    const kunci=`${classId}|${subjectId}|${guruId}`;
    if(sudah.has(kunci))continue;
    sudah.add(kunci);
    hasil.push(Object.freeze({classId,subjectId,teacherDapodikId:guruId,name:clean(guru.name,150),nip:clean(guru.nip,40)}));
  }
  return hasil;
}

export function buildDapodikPreview(session,dataset,expectedContext,{modeGuru='nama'}={}){
  if(!MODE_GURU.includes(modeGuru))throw new Error('Pilihan cara memakai data guru tidak dikenal.');
  assertAdmin(session);
  validateSchoolContext(dataset?.school,expectedContext);
  /* Siswa Ganjil dibawa ke Genap lebih dulu supaya Dapodik mencocokkan siswa yang sama.
     Hanya pada salinan di memori: pratinjau tidak pernah menulis ke database. */
  const dbLokal=loadDb();
  const salinan={...dbLokal,students:{...(dbLokal.students||{})}};
  bawaSiswaGenap(salinan,session,'ALL');
  const locals=periodStudents(session,salinan);
  const peringatan=[];
  const rombel=classMap(dataset);
  const namaRombelDapodik=new Map((dataset.classes||[]).map(kelas=>[kelas.dapodikId,clean(kelas.name,40)]));
  const students=[];
  const tersentuh=new Set();
  const bedaRombelDapodik=[];

  for(const remote of dataset.students||[]){
    const classId=rombel.get(remote.classDapodikId)||'';
    const cocok=matchStudent(remote,locals);
    const dasar={rombelDapodikId:clean(remote.classDapodikId,120),dapodikId:remote.dapodikId,nisn:normalizeNisn(remote.nisn),nis:clean(remote.nis,40),name:clean(remote.name,150),gender:clean(remote.gender,1).toUpperCase(),classId,remoteActive:remote.isActive!==false,bio:Object.freeze(bioOf(remote))};
    /* Siswa ini ADA pada respons Dapodik. Ditandai lebih dulu supaya baris yang perlu
       diperiksa tidak sekaligus diusulkan untuk dinonaktifkan. */
    for(const lokal of cocok.candidates||(cocok.student?[cocok.student]:[]))tersentuh.add(lokal.id);
    if(remote.isActive===false){
      const lokal=cocok.student;
      if(lokal&&lokal.origin==='dapodik'&&lokal.isActive!==false)students.push(row({...dasar,classId:clean(lokal.classId,4),action:'archive',localId:lokal.id,matchedBy:cocok.kind,reason:'Ditandai terhapus di Dapodik.'}));
      continue;
    }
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
    /* v1.5.37 - permintaan pemilik: siswa yang SUDAH ADA di rapor tidak pernah dipindah rombel
       oleh Tarik Data. Rombel di Dapodik bisa keliru (mis. tercatat 5D padahal belajar di 5B),
       dan nilai/deskripsi tersimpan per rombel, sehingga pemindahan membuat data rapornya hilang
       dari kelas aslinya. Siswa tetap di rombel rapor; biodata lain tetap diperbarui. Pindah rombel
       yang memang benar dilakukan Admin lewat Edit Data Siswa. */
    const rombelLokal=clean(cocok.student.classId,4);
    const bedaRombel=CLASSES.includes(rombelLokal)&&rombelLokal!==classId;
    const tetap=bedaRombel?rombelLokal:classId;
    if(bedaRombel)bedaRombelDapodik.push({nama:dasar.name,rapor:rombelLokal,dapodik:classId});
    const berubah=differs(cocok.student,remote,tetap);
    students.push(row({...dasar,classId:tetap,...(bedaRombel?{rombelDapodik:classId}:{}),action:berubah?'update':'unchanged',localId:cocok.student.id,matchedBy:cocok.kind,
      reason:bedaRombel?`Di Dapodik tercatat di rombel ${classId}. Tetap di ${rombelLokal} sesuai rapor; nilai dan deskripsi tidak berpindah.`:''}));
  }
  if(bedaRombelDapodik.length)peringatan.push(`${bedaRombelDapodik.length} siswa tercatat di rombel berbeda pada Dapodik (${bedaRombelDapodik.slice(0,5).map(item=>`${item.nama}: rapor ${item.rapor}, Dapodik ${item.dapodik}`).join('; ')}${bedaRombelDapodik.length>5?'; ...':''}). Siswa tersebut TETAP di rombel rapor beserta nilainya. Bila rombel Dapodik yang benar, pindahkan lewat Edit Data Siswa.`);

  /* Hanya record asal Dapodik yang boleh diarsipkan. Siswa manual dan record lama tanpa origin
     tidak pernah hilang hanya karena tidak muncul pada respons Dapodik. */
  /* Daftar siswa kosong hampir pasti gangguan atau salah semester, bukan sekolah tanpa siswa. */
  const adaSiswaDapodik=(dataset.students||[]).length>0;
  if(!adaSiswaDapodik)peringatan.push('Dapodik tidak mengirim satu pun siswa. Tidak ada siswa yang dinonaktifkan. Periksa semester dan data rombel di Dapodik.');
  for(const local of adaSiswaDapodik?locals:[]){
    if(tersentuh.has(local.id))continue;
    if(local.origin!=='dapodik')continue;
    if(local.isActive===false)continue;
    students.push(row({dapodikId:clean(local.dapodikId,120),nisn:normalizeNisn(local.nisn),nis:clean(local.nis,40),name:clean(local.name,150),gender:clean(local.gender,1).toUpperCase(),classId:clean(local.classId,4),remoteActive:false,action:'archive',localId:local.id,matchedBy:'local',reason:'Tidak ditemukan pada respons Dapodik.'}));
  }

  if(!clean(dataset.school.semesterId,20))peringatan.push(`Dapodik tidak menyebutkan semester datanya. Pastikan semester aktif di Dapodik sama dengan ${session.semester} sebelum menekan Terapkan Data.`);
  const counts={create:0,update:0,unchanged:0,archive:0,conflict:0};
  for(const item of students)counts[item.action]+=1;
  const daftarGuru=daftarGuruDariDataset(dataset);
  const waliRombel=modeGuru==='rombel'?waliRombelDariDataset(dataset,rombel):[];
  const petaMapel=subjectPreview(dataset);

  return Object.freeze({
    previewId:newPreviewId(),
    createdAt:new Date().toISOString(),
    context:Object.freeze({npsn:clean(dataset.school.npsn,10),semesterId:clean(dataset.school.semesterId,20),academicYear:session.academicYear,semester:session.semester}),
    peringatan:Object.freeze(peringatan),
    students:Object.freeze(students),
    teachers:Object.freeze([...(dataset.teachers||[])].map(row)),
    modeGuru,
    daftarGuru:Object.freeze(daftarGuru.map(item=>Object.freeze(item))),
    waliRombel:Object.freeze(waliRombel),
    classes:Object.freeze([...(dataset.classes||[])].map(row)),
    subjects:Object.freeze([...(dataset.subjects||[])].map(row)),
    lessons:Object.freeze([...(dataset.lessons||[])].map(row)),
    school:Object.freeze(schoolPreview(dataset)),
    subjectMappings:Object.freeze(petaMapel),
    pembelajaranMapel:Object.freeze(pembelajaranMapelDariDataset(dataset,rombel,petaMapel)),
    extracurriculars:Object.freeze(extracurricularPreview(dataset)),
    counts:Object.freeze(counts)
  });
}

/* Seluruh baris pratinjau yang dapat dicentang, dari semua bagian. */
export function selectableDapodikActions(preview){
  return [
    ...(preview?.students||[]).filter(item=>item.action!=='unchanged'),
    ...(preview?.school||[]),
    ...(preview?.waliRombel||[]).filter(item=>item.action==='set'),
    ...(preview?.subjectMappings||[]).filter(item=>item.action==='update'),
    ...(preview?.extracurriculars||[])
  ];
}

/* ------------------------------------------------------------ Penerapan transaksional */

const LOG_LIMIT=50;
function emptyCounts(){return {created:{students:0},updated:{students:0,school:0,subjects:0,extracurriculars:0},archived:{students:0},skipped:{students:0},teachers:{listed:0,assigned:0}};}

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
  /* ID siswa sama di Ganjil dan Genap, sehingga pencarian WAJIB dibatasi pada periode aktif. */
  const awalanPeriode=`${session.academicYear}|${session.semester}|`;
  const entries=Object.entries(database.students||{}).filter(([key])=>key.startsWith(awalanPeriode));
  for(const action of preview.students){
    /* Siswa yang datanya sama: hanya catatan teknis rombel Dapodik yang dilengkapi (tidak tampil
       di mana pun), supaya Kirim Nilai dapat mengenali bila rombel Dapodiknya kelak dibetulkan. */
    if(action.action==='unchanged'&&action.localId&&action.rombelDapodikId){
      const sama=entries.find(([,student])=>student.id===action.localId);
      if(sama&&!clean(sama[1].dapodikRombelId,120))database.students[sama[0]]={...sama[1],dapodikRombelId:action.rombelDapodikId};
    }
    if(!accepted.has(action.id)||action.action==='unchanged'){
      if(action.action!=='unchanged')counts.skipped.students+=1;
      continue;
    }
    if(!CLASSES.includes(action.classId))throw new Error(`Rombel ${action.classId||'(kosong)'} tidak dikenal pada preview.`);
    const bio=Object.fromEntries(Object.entries(action.bio||{}).filter(([,value])=>clean(value,250)));
    if(action.action==='create'){
      const id=newStudentId();
      database.students[studentKey(session,action.classId,id)]={
        id,classId:action.classId,academicYear:session.academicYear,semester:session.semester,
        dapodikId:action.dapodikId,dapodikRombelId:action.rombelDapodikId||'',nisn:action.nisn,nis:action.nis,name:action.name,gender:action.gender,
        religion:'',birthPlace:'',birthDate:'',parentName:'',phone:'',address:'',photo:'',...bio,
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
    const updated={...existing,...bio,dapodikId:action.dapodikId||existing.dapodikId,dapodikRombelId:action.rombelDapodikId||existing.dapodikRombelId||'',
      /* Kolom kosong dari Dapodik tidak menghapus isian lokal. */
      nisn:action.nisn||existing.nisn||'',nis:action.nis||existing.nis||'',
      name:action.name,gender:action.gender||existing.gender||'',classId:action.classId,origin:existing.origin||'dapodik',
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
  /* Pembelajaran guru mapel disimpan per periode sebagai bahan usulan Akun Guru Mapel. Tidak
     membuat akun apa pun; Admin yang memilih di Akun Guru & Penugasan. */
  if(Array.isArray(preview.pembelajaranMapel)&&preview.pembelajaranMapel.length){
    if(!database.dapodikSyncState||typeof database.dapodikSyncState!=='object')database.dapodikSyncState={};
    database.dapodikSyncState.pembelajaranMapel={...(database.dapodikSyncState.pembelajaranMapel||{}),
      [`${session.academicYear}|${session.semester}`]:{updatedAt:now,items:preview.pembelajaranMapel.map(item=>({...item}))}};
  }
  /* Mode 'rombel': hanya baris wali kelas yang dicentang Admin yang mengisi identitas
     wali kelas. Foto, kontak, akun, password, dan penugasan mapel tidak disentuh. */
  for(const wali of preview.modeGuru==='rombel'?(preview.waliRombel||[]):[]){
    /* Baris "sudah sama" hanya diberi tautan guru Dapodik; nama dan NIP tidak berubah. */
    if(wali.action==='unchanged'&&wali.tautkan&&CLASSES.includes(wali.classId)&&database.masterData?.teachers?.[wali.classId]){
      database.masterData.teachers[wali.classId]={...database.masterData.teachers[wali.classId],dapodikId:wali.dapodikTeacherId};
      continue;
    }
    if(wali.action!=='set'||!accepted.has(wali.id))continue;
    if(!CLASSES.includes(wali.classId))throw new Error(`Rombel ${wali.classId||'(kosong)'} tidak dikenal pada preview.`);
    const lama=database.masterData?.teachers?.[wali.classId];
    if(!lama)throw new Error('Profil wali kelas pada preview tidak ditemukan. Ulangi Ambil Data.');
    database.masterData.teachers[wali.classId]={...lama,classId:wali.classId,name:wali.name,nip:wali.nip,dapodikId:wali.dapodikTeacherId,updatedAt:now};
    counts.teachers.assigned+=1;
  }
  applyReferenceActions(database,session,preview,accepted,counts,now);
  return {database,counts};
}

const STATUS_SEKOLAH=['Negeri','Swasta'];
function applyReferenceActions(database,session,preview,accepted,counts,now){
  for(const action of preview.school||[]){
    if(!accepted.has(action.id))continue;
    const sekolah={...database.masterData.school};
    for(const change of action.changes||[]){
      const nilai=clean(change.remote,200);
      if(change.field==='status'&&!STATUS_SEKOLAH.includes(nilai))continue;
      if(change.field==='postalCode'&&!/^\d{5}$/.test(nilai))continue;
      if(change.field==='email'&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nilai))continue;
      sekolah[change.field]=nilai;
    }
    database.masterData.school={...sekolah,updatedAt:now};
    counts.updated.school+=1;
  }
  if(!database.dapodikMappings||typeof database.dapodikMappings!=='object')database.dapodikMappings={};
  for(const action of preview.subjectMappings||[]){
    if(!accepted.has(action.id)||action.action!=='update'||!action.candidates?.length)continue;
    database.dapodikMappings[`subject|${action.subjectId}`]={dapodikId:action.candidates[0],candidates:[...action.candidates],source:'dapodik-pull',updatedAt:now};
    counts.updated.subjects+=1;
  }
  const ekskul=(preview.extracurriculars||[]).filter(item=>accepted.has(item.id));
  if(ekskul.length){
    if(!database.dapodikSyncState||typeof database.dapodikSyncState!=='object')database.dapodikSyncState={};
    const semua={...(database.dapodikSyncState.extracurriculars||{})};
    semua[`${session.academicYear}|${session.semester}`]=ekskul.map(item=>({dapodikId:item.dapodikId,name:item.name,members:[...item.members]}));
    database.dapodikSyncState.extracurriculars=semua;
    counts.updated.extracurriculars+=ekskul.length;
  }
}

/* Nama ekstrakurikuler Dapodik yang diikuti seorang siswa pada periode aktif. Dipakai sebagai
   isian cepat pada Input Ekstrakurikuler; predikat dan deskripsi tetap diisi guru. */
export function dapodikExtracurricularsOf(session,student){
  const daftar=loadDb().dapodikSyncState?.extracurriculars?.[`${session?.academicYear}|${session?.semester}`];
  const id=clean(student?.dapodikId,120);
  if(!id||!Array.isArray(daftar))return [];
  return daftar.filter(item=>Array.isArray(item.members)&&item.members.includes(id)).map(item=>clean(item.name,120)).filter(Boolean);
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
    const kerja=JSON.parse(JSON.stringify(before));
    bawaSiswaGenap(kerja,session,'ALL');
    const result=applyAcceptedActions(kerja,session,preview,accepted);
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

/* Nilai mapel agama hanya boleh dikirim bila sesuai agama siswa di Data Siswa. Aturannya sama
   dengan rapor cetak. Hasil kosong = boleh dikirim. */
function alasanAgama(db,student,subjectId){
  const mapel=(db.masterData?.references?.subjects||[]).find(item=>item.id===subjectId)||SUBJECTS_DEFAULT.find(item=>item.id===subjectId)||{id:subjectId};
  const agamaMapel=religionOfSubject(mapel);
  if(!agamaMapel)return '';
  const agamaSiswa=clean(student?.religion,40);
  if(!agamaSiswa)return 'RELIGION_EMPTY';
  return religionMatches(agamaMapel,agamaSiswa)?'':'RELIGION_MISMATCH';
}

/* classId diisi = hanya nilai siswa rombel itu (Kirim Nilai per kelas). Rombel mengikuti Data
   Siswa sekarang, karena ke rombel itulah nilainya masuk di Dapodik. */
export function buildDapodikScoreQueue(session,{classId=''}={}){
  assertAdmin(session);
  const db=loadDb();
  const mappings=db.dapodikMappings&&typeof db.dapodikMappings==='object'?db.dapodikMappings:{};
  const students=new Map(periodStudents(session).map(student=>[student.id,student]));
  const state=pushState();
  const prefix=`${session.academicYear}|${session.semester}|`;
  const items=[],blocked=[],agamaTerkirim=[];
  let success=0,failed=0;
  /* Nilai agama yang telanjur terkirim dicari dari kunci nilainya, supaya tetap ketahuan walau
     nilainya disimpan ulang sesudah dikirim. */
  const pernahTerkirim=new Set(Object.values(state.items||{}).filter(item=>item?.status==='success').map(item=>String(item.queueId).slice(0,String(item.queueId).lastIndexOf('|'))));

  for(const [localKey,record] of Object.entries(db.reportScores||{})){
    if(!localKey.startsWith(prefix))continue;
    const student=students.get(record?.studentId);
    const kelas=clean(student?.classId||localKey.split('|')[2],4);
    if(classId&&kelas!==classId)continue;
    const queueId=scoreQueueId(localKey,record||{});
    const tersimpan=state.items?.[queueId];
    const agama=student?alasanAgama(db,student,record?.subjectId):'';
    if(agama&&pernahTerkirim.has(localKey))agamaTerkirim.push(Object.freeze({studentId:student.id,classId:kelas,subjectId:record.subjectId,subjectName:clean(SUBJECTS_DEFAULT.find(item=>item.id===record.subjectId)?.name||record.subjectName||record.subjectId,150),reasonCode:agama}));
    /* v1.5.37: nilai yang dulu berhasil dikirim ke rombel Dapodik LAIN (operator kemudian
       membetulkan rombel siswa) disiapkan untuk dikirim ulang ke rombel barunya. */
    const rombelBerubah=tersimpan?.status==='success'&&clean(tersimpan.rombelId,120)&&clean(student?.dapodikRombelId,120)
      &&clean(tersimpan.rombelId,120)!==clean(student.dapodikRombelId,120);
    if(tersimpan?.status==='success'&&!rombelBerubah){success+=1;continue;}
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
    /* Simpan Otomatis juga menyimpan catatan siswa yang belum punya nilai (finalScore null).
       Tanpa penjagaan ini catatan itu terkirim ke Dapodik sebagai nilai 0. */
    const nilaiAkhir=record?.finalScore;
    if(nilaiAkhir===null||nilaiAkhir===undefined||nilaiAkhir===''||!Number.isFinite(Number(nilaiAkhir))){
      blocked.push(Object.freeze({queueId,localKey,reasonCode:'NO_SCORE'}));
      continue;
    }
    if(agama){
      blocked.push(Object.freeze({queueId,localKey,reasonCode:agama}));
      continue;
    }
    if(tersimpan?.status==='failed')failed+=1;
    items.push(Object.freeze({
      queueId,localKey,classId:kelas,
      dapodikStudentId:clean(student.dapodikId,120),
      dapodikSubjectId,
      dapodikSubjectIds:Object.freeze((Array.isArray(mappings[`subject|${record?.subjectId}`]?.candidates)?mappings[`subject|${record?.subjectId}`].candidates:[dapodikSubjectId]).map(item=>clean(item,120)).filter(Boolean)),
      subjectName:clean(SUBJECTS_DEFAULT.find(item=>item.id===record?.subjectId)?.name,150),
      finalScore:Number(nilaiAkhir),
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
    agamaTerkirim:Object.freeze(agamaTerkirim),
    summary:Object.freeze({ready,success,failed,blocked:blocked.length})
  });
}

export function retryableDapodikScores(session,{classId=''}={}){
  assertAdmin(session);
  /* Diambil dari nilai yang berlaku sekarang pada periode ini, bukan salinan saat gagal, supaya
     nilai lama tidak menimpa nilai yang sudah direvisi. */
  return buildDapodikScoreQueue(session,{classId}).items.filter(item=>item.status==='failed');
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
        ...(status==='success'&&clean(entry?.rombelId,120)?{rombelId:clean(entry.rombelId,120)}:{}),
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
