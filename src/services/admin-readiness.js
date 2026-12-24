import { CLASSES, SUBJECTS_DEFAULT } from '../data/constants.js';
import { defaultAssessmentSettings } from './assessment.js';
import { cpBerlaku } from '../data/curriculum-cp.js';
import { phaseForClassId } from '../data/learning-objective-defaults.js';
import { listObjectivesForAssessment } from './learning-objectives.js';
import { listCpButirForSemester } from './cp-butir.js';
import { hasCpButir } from '../data/cp-butir-defaults.js';
import { getSchoolMaster, getTeacherProfile } from './master.js';
import { listStudents } from './students.js';
import { bacaDenganWarisanGenap, getSubjectMapping, loadDb, scopeKey, updateDb } from './storage.js';
import { assignedSubjectIds, getTeacherAssignment } from './teacher-assignments.js';

/* Kesiapan penggunaan e-Rapor oleh Guru, dikendalikan Admin lokal per tahun pelajaran dan
   semester pada perangkat ini.

   Statusnya murni urusan operasional sekolah: tersimpan di database sekolah, ikut backup
   akademik seperti data lain, dan sama sekali tidak bersinggungan dengan lisensi perangkat.
   Menonaktifkan penggunaan tidak pernah menghapus satu pun data. */

export const READINESS_ITEMS=Object.freeze([
  'school-identity','principal','period','class-teachers','students','subject-mapping',
  'assessment-settings','learning-objectives','teacher-accounts','teacher-assignments',
]);

const COLLECTION='teacherUsageActivation';

/* Sebuah mata pelajaran hanya dapat dituntut mempunyai Capaian Pembelajaran bila ia memang
   mempunyai CP pada fase rombel itu. Koding dan Kecerdasan Artifisial baru berlaku mulai Fase C,
   sehingga menuntutnya di kelas 1-4 akan menjadi syarat yang mustahil dipenuhi: Admin tidak akan
   pernah bisa membuka menu Guru selama mapel itu aktif di Mapping rombel tersebut. */
function wajibPunyaCp(classId,subjectId){
  const phase=phaseForClassId(classId);
  if(!phase||!cpBerlaku(subjectId,phase))return false;
  /* Aplikasi tidak boleh menuntut sesuatu yang tidak disediakannya. Seni dan Budaya adalah label
     payung yang naskah CP resminya memang tidak ada, sehingga Butir CP bawaannya sengaja tidak
     disediakan; menuntutnya akan menahan Admin selamanya. Guru tetap dapat membuat Butir CP
     sendiri, dan begitu ia ada, mapel itu ikut terhitung seperti mapel lain. */
  return hasCpButir(subjectId,phase);
}

/* Butir kesiapan ini dulu menuntut TP AKTIF hasil ketikan guru. Sejak penilaian kompetensi
   memakai BUTIR CP, yang dituntut adalah butir CP aktif pada semester berjalan - dan itu sudah
   tersedia sejak mata pelajaran diaktifkan, sehingga Admin tidak lagi tertahan hanya karena guru
   belum sempat mengetik TP.

   Catatan TP lama tetap diterima sebagai bukti kesiapan supaya sekolah yang sudah berjalan
   dengan TP tidak tiba-tiba dinyatakan belum siap. */
function punyaCapaian(konteks,subjectId){
  try{if(listCpButirForSemester(konteks,subjectId).length)return true;}catch{}
  try{return listObjectivesForAssessment(konteks,subjectId,{activeOnly:true}).length>0;}catch{return false;}
}

/* Mapel aktif rombel Guru yang masih wajib tetapi belum punya Butir CP / TP aktif (v1.4.58).
   Dipakai panel Alur Pengerjaan Rapor di Dashboard Guru; aturannya sama dengan kesiapan Admin. */
export function mapelTanpaCapaian(session){
  const mapping=getSubjectMapping(session);
  /* v1.5.52 - laporan pemilik: Dashboard Guru 5B meminta Butir CP "Pendidikan Agama Kristen"
     padahal Admin sudah mengeluarkannya dari mapel yang ditugaskan. Layanan Butir CP menolak
     membaca mapel di luar penugasan, dan penolakan itu dulu terbaca sebagai "belum ada Butir
     CP". Panel ini kini memakai batas yang sama dengan menu Guru lain (listActiveSubjects):
     hanya mapel aktif di Mapping YANG DITUGASKAN. Pandangan Admin (izin null) tetap melihat
     seluruh Mapping. */
  const izin=assignedSubjectIds(session);
  const aktif=(Array.isArray(mapping)?mapping:[]).filter(item=>item.active)
    .filter(item=>izin===null||izin.includes(item.id));
  return aktif.filter(item=>wajibPunyaCp(session?.classId,item.id)&&!punyaCapaian(session,item.id))
    .map(item=>item.name||SUBJECTS_DEFAULT.find(x=>x.id===item.id)?.name||item.id);
}

export function teacherUsageScopeKey(session){
  return `${String(session?.academicYear||'').trim()}|${String(session?.semester||'').trim()}`;
}


/* Koleksi yang isinya hanya lahir dari pemakaian nyata oleh Guru. Daftar siswa sengaja TIDAK
   masuk: mengisi Data Siswa adalah langkah persiapan Admin, bukan tanda sekolah sudah menilai. */
const JEJAK_PEMAKAIAN=Object.freeze([
  'assessmentScores','reportScores','reportDescriptions','attendance',
  'extracurricularScores','cocurricularScores','intracurricularScores','attitudeProfiles',
  'homeroomNotes','transcriptScores',
]);

/* Perangkat yang sudah dipakai menilai pada periode ini berarti sekolahnya memang sudah
   memakai e-Rapor sebelum kendali Admin ada. Pembaruan aplikasi tidak boleh mengunci mereka,
   jadi penggunaan Guru dianggap sudah terbuka sampai Admin memutuskan sebaliknya. Begitu Admin
   menekan Aktifkan atau Nonaktifkan, keputusannya yang berlaku. */
function adaJejakPemakaian(session){
  const db=loadDb();
  const prefix=`${String(session?.academicYear||'').trim()}|${String(session?.semester||'').trim()}|`;
  return JEJAK_PEMAKAIAN.some(collection=>
    Object.keys(db[collection]||{}).some(key=>key.startsWith(prefix)));
}

function assertAdmin(session){
  if(session?.role!=='admin')throw new Error('Hanya Admin yang dapat mengatur kesiapan penggunaan e-Rapor.');
}
function isi(value){return Boolean(String(value??'').trim());}

/* Rombel yang benar-benar dipakai: yang wali kelasnya sudah diisi Admin. Sekolah kecil tidak
   dipaksa mengisi seluruh 24 rombel. */
function assignedClasses(){
  return CLASSES.filter(classId=>{
    const profile=getTeacherProfile(classId);
    return isi(profile?.name)&&!/^Guru \/ Wali Kelas /.test(String(profile.name).trim());
  });
}

/* Mapel aktif yang diperiksa Kesiapan Guru untuk satu rombel (v1.5.53). Laporan pemilik: Kesiapan
   Guru masih menahan "Butir CP Pendidikan Agama Kristen 5B" padahal Admin sudah mengeluarkan mapel
   itu dari penugasan 5B. Bila rombel punya penugasan aktif berisi mapel, hanya mapel YANG
   DITUGASKAN yang dituntut lengkap - sama dengan Dashboard Guru dan menu Guru lain. Rombel yang
   belum ditugaskan tetap diperiksa seluruh Mapping-nya (dan butir Penugasan Guru sudah menahannya). */
function mapelDiperiksa(scope,classId){
  const mapping=getSubjectMapping({...scope,role:'teacher',classId,adminContext:true});
  const aktif=(Array.isArray(mapping)?mapping:[]).filter(item=>item.active);
  const record=getTeacherAssignment({...scope},classId);
  const ditugaskan=record?.active&&Array.isArray(record.subjectIds)&&record.subjectIds.length?record.subjectIds.map(String):null;
  return ditugaskan?aktif.filter(item=>ditugaskan.includes(String(item.id))):aktif;
}

/* Checklist disusun dari data yang memang sudah ada di aplikasi; tidak ada koleksi baru yang
   perlu diisi Admin dua kali. */
export function getAdminReadiness(session){
  const school=getSchoolMaster();
  /* v1.5.53 - permintaan pemilik: akun Guru yang di-Nonaktifkan berarti rombelnya TIDAK DIPAKAI
     tahun ini (sejalan dengan petunjuk "Tekan Aktifkan pada rombel yang dipakai tahun ini"). Nama
     wali kelas tidak perlu dikosongkan. Rombel bernama tetapi akunnya Nonaktif tidak ikut
     diperiksa Penugasan, Butir CP, siswa, KKTP, maupun bobot. Tidak ada data yang dihapus. */
  const rombelBernama=assignedClasses();
  const akun=loadDb().userAccounts||{};
  const rombel=rombelBernama.filter(classId=>akun[`teacher:${classId}`]?.active);
  const scope={academicYear:session?.academicYear,semester:session?.semester};

  const cekMapping=rombel.filter(classId=>{
    const mapping=getSubjectMapping({...scope,role:'teacher',classId,adminContext:true});
    return Array.isArray(mapping)&&mapping.some(item=>item.active);
  });
  /* Bobot dan KKTP tersimpan per mata pelajaran. Mapel yang belum pernah disimpan guru
     memakai BAWAAN aplikasi (bobot 30/20/20/15/15, KKTP 75) - persis angka yang dipakai
     halaman KKTP dan perhitungan Nilai Akhir - sehingga ia sudah dianggap siap. Admin tidak
     perlu menunggu setiap guru menekan Simpan hanya untuk mengulang angka bawaan. Pengaturan
     yang tersimpan tetap diutamakan, dan yang tersimpan tidak sah (bobot 0 / KKTP 0) tetap
     dinyatakan belum siap. */
  const db=loadDb();
  const bawaan=defaultAssessmentSettings();
  const simpanan=db.assessmentSettings||{};
  const pengaturan=key=>bacaDenganWarisanGenap(simpanan,key)??bawaan;
  const cekPenilaian=rombel.filter(classId=>{
    const prefix=`${scopeKey({...scope,role:'teacher',classId,adminContext:true})}|`;
    /* Rombel tanpa mapel aktif sudah ditahan butir Mapping; jangan menuntut dua kali. */
    if(!cekMapping.includes(classId))return false;
    const aktif=mapelDiperiksa(scope,classId);
    return aktif.every(item=>{
      const setting=pengaturan(`${prefix}${item.id}`);
      const bobot=['formative','daily','practice','scopeSummative','midSummative','semesterSummative']
        .reduce((total,field)=>total+(Number(setting?.[field])||0),0);
      return bobot>0&&Number(setting?.kktp)>0;
    });
  });

  /* Data siswa, TP, akun, dan penugasan diperiksa hanya pada rombel yang benar-benar dipakai,
     supaya sekolah kecil tidak dipaksa melengkapi seluruh 24 rombel. */
  const cekSiswa=rombel.filter(classId=>{
    try{return listStudents({...scope,role:'teacher',classId,adminContext:true},{classId}).length>0;}catch{return false;}
  });
  const cekTP=rombel.filter(classId=>{
    /* Rombel tanpa mapel aktif sudah ditahan butir Mapping; jangan menuntut dua kali. */
    if(!cekMapping.includes(classId))return false;
    const aktif=mapelDiperiksa(scope,classId);
    return aktif.filter(item=>wajibPunyaCp(classId,item.id)).every(item=>
      punyaCapaian({...scope,role:'teacher',classId,adminContext:true},item.id));
  });
  const cekPenugasan=rombel.filter(classId=>{
    const record=getTeacherAssignment({...scope},classId);
    return Boolean(record?.active&&Array.isArray(record.subjectIds)&&record.subjectIds.length);
  });

  /* Penyebab "belum siap" disusun dari keadaan nyata, bukan kalimat tetap: mapel mana pada
     rombel mana yang belum punya TP, KKTP, atau bobot. Guru dan Admin butuh tahu persis apa
     yang harus dilengkapi, bukan sekadar bahwa ada yang kurang. */
  const namaMapel=id=>SUBJECTS_DEFAULT.find(item=>item.id===id)?.name||id;
  const rincianTP=[];const rincianKKTP=[];const rincianBobot=[];const rincianSiswa=[];
  for(const classId of rombel){
    const konteks={...scope,role:'teacher',classId,adminContext:true};
    const aktif=mapelDiperiksa(scope,classId);
    try{if(!listStudents(konteks,{classId}).length)rincianSiswa.push(`Data siswa ${classId}`);}
    catch{rincianSiswa.push(`Data siswa ${classId}`);}
    const prefix=`${scopeKey(konteks)}|`;
    for(const mapel of aktif){
      if(wajibPunyaCp(classId,mapel.id)&&!punyaCapaian(konteks,mapel.id))
        rincianTP.push(`Butir CP ${namaMapel(mapel.id)} ${classId}`);
      const setting=pengaturan(`${prefix}${mapel.id}`);
      const bobot=['formative','daily','practice','scopeSummative','midSummative','semesterSummative']
        .reduce((total,field)=>total+(Number(setting?.[field])||0),0);
      if(!(Number(setting?.kktp)>0))rincianKKTP.push(`KKTP ${namaMapel(mapel.id)} ${classId}`);
      if(!(bobot>0))rincianBobot.push(`Bobot ${namaMapel(mapel.id)} ${classId}`);
    }
  }
  /* Akun dan penugasan juga menyebut rombelnya. Dengan puluhan rombel, "Akun Guru belum
     siap" saja memaksa Admin memeriksa satu per satu. */
  const rincianAkun=rombelBernama.length&&!rombel.length?['Akun Guru (belum ada yang aktif)']:[];
  const rincianPenugasan=rombel.filter(classId=>!cekPenugasan.includes(classId)).map(classId=>`Penugasan ${classId}`);
  const sebab=(daftar,batas=4)=>daftar.length
    ? ` Belum siap: ${daftar.slice(0,batas).join(', ')}${daftar.length>batas?`, dan ${daftar.length-batas} lainnya`:''}.`
    : '';

  const items=[
    {id:'school-identity',label:'Identitas sekolah',done:isi(school.name)&&isi(school.npsn),
      reason:'Nama sekolah dan NPSN diisi melalui menu 2. Data Sekolah → Data Sekolah.'},
    {id:'principal',label:'Kepala sekolah',done:isi(school.principalName)&&isi(school.principalNip),
      reason:'Nama dan NIP Kepala Sekolah dipakai pada seluruh dokumen dan tanda tangan.'},
    {id:'period',label:'Tahun pelajaran dan semester aktif',done:isi(session?.academicYear)&&isi(session?.semester),
      reason:'Tahun pelajaran dan semester ditentukan saat masuk aplikasi.'},
    {id:'class-teachers',label:'Rombel dan wali kelas',done:rombelBernama.length>0,
      reason:'Isi identitas wali kelas pada menu 2. Data Sekolah → Data Guru untuk rombel yang dipakai.'},
    {id:'subject-mapping',label:'Mapping mata pelajaran',done:rombel.length>0&&cekMapping.length===rombel.length,
      reason:'Setiap rombel yang dipakai harus punya mata pelajaran aktif pada Mapping Mata Pelajaran.'},
    {id:'assessment-settings',label:'Bobot penilaian dan KKTP',done:rombel.length>0&&cekPenilaian.length===rombel.length,
      reason:`Setiap mata pelajaran aktif harus punya bobot penilaian dan KKTP.${sebab([...rincianKKTP,...rincianBobot])}`,
      detail:[...rincianKKTP,...rincianBobot]},
    {id:'students',label:'Data siswa',done:rombel.length>0&&cekSiswa.length===rombel.length,
      reason:`Setiap rombel yang dipakai harus sudah berisi siswa.${sebab(rincianSiswa)}`,
      detail:rincianSiswa},
    {id:'learning-objectives',label:'Capaian Pembelajaran',done:rombel.length>0&&cekTP.length===rombel.length,
      reason:`Setiap mata pelajaran aktif harus punya Butir CP aktif; CP-nya mengikuti fase rombel.${sebab(rincianTP)}`,
      detail:rincianTP},
    {id:'teacher-accounts',label:'Akun Guru',done:rombel.length>0,
      reason:`Tekan Aktifkan pada Akun Guru & Penugasan untuk rombel yang dipakai tahun ini. Rombel yang akunnya Nonaktif dianggap tidak dipakai dan tidak ikut diperiksa.${sebab(rincianAkun)}`,
      detail:rincianAkun},
    {id:'teacher-assignments',label:'Penugasan Guru',done:rombel.length>0&&cekPenugasan.length===rombel.length,
      reason:`Tentukan mata pelajaran yang ditugaskan untuk setiap rombel pada Akun Guru & Penugasan.${sebab(rincianPenugasan)}`,
      detail:rincianPenugasan},
  ];

  const missing=items.filter(item=>!item.done).map(item=>item.label);
  /* Daftar penyebab konkret, dipakai layar Kesiapan Guru untuk menyebut apa yang kurang. */
  const blockers=items.filter(item=>!item.done).flatMap(item=>item.detail?.length?item.detail:[item.label]);
  const record=loadDb()[COLLECTION]?.[teacherUsageScopeKey(session)]||null;
  const grandfathered=!record&&adaJejakPemakaian(session);
  return {
    items,missing,blockers,ready:missing.length===0,
    active:record?Boolean(record.active):grandfathered,
    grandfathered,
    activatedAt:record?.activatedAt||null,
    scope:teacherUsageScopeKey(session),
    classes:rombel,
    lockMessage:'Menu penilaian belum dibuka. Admin sekolah perlu melengkapi konfigurasi lalu menekan Aktifkan e-Rapor untuk Guru pada halaman Status Penilaian. Seluruh data yang sudah ada tetap tersimpan.',
  };
}

function tulisStatus(session,active,{reason=''}={}){
  assertAdmin(session);
  const key=teacherUsageScopeKey(session);
  let saved;
  updateDb(db=>{
    if(!db[COLLECTION])db[COLLECTION]={};
    const sebelum=db[COLLECTION][key]||{history:[]};
    const now=new Date().toISOString();
    saved={
      scope:key,
      academicYear:session.academicYear,
      semester:session.semester,
      active,
      activatedAt:active?now:(sebelum.activatedAt||null),
      updatedAt:now,
      /* Riwayat hanya bertambah; catatan lama tidak pernah dihapus. */
      history:[...(Array.isArray(sebelum.history)?sebelum.history:[]),
        {at:now,actor:session.userName||'Admin',active,reason:String(reason||'').trim().slice(0,300)}],
    };
    db[COLLECTION][key]=saved;
    return db;
  });
  return saved;
}

export function activateTeacherUsage(session,options={}){
  assertAdmin(session);
  const kesiapan=getAdminReadiness(session);
  if(!kesiapan.ready)
    throw new Error(`Konfigurasi belum lengkap: ${kesiapan.missing.join(', ')}.`);
  return tulisStatus(session,true,options);
}

export function deactivateTeacherUsage(session,options={}){
  return tulisStatus(session,false,options);
}

export function isTeacherUsageActive(session){
  const koleksi=loadDb()[COLLECTION]||{};
  const record=koleksi[teacherUsageScopeKey(session)];
  if(record)return Boolean(record.active);
  /* Genap mewarisi keputusan Ganjil tahun pelajaran yang sama selama Admin belum memutuskan
     khusus untuk Genap; Admin tidak perlu menekan "Aktifkan" ulang di awal Genap. */
  const semester=String(session?.semester||'').trim();
  /* Keputusan Ganjil dibaca LENGKAP - baik yang tercatat lewat tombol Aktifkan maupun yang
     tersirat dari jejak pemakaian (sekolah yang sudah menilai sebelum tombol itu ada). */
  if(/^Genap\b/.test(semester)&&isTeacherUsageActive({...session,semester:semester.replace(/^Genap/,'Ganjil')}))
    return true;
  return adaJejakPemakaian(session);
}
