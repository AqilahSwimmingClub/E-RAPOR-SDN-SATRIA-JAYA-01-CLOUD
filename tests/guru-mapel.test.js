import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { ACADEMIC_YEAR, SUBJECTS_DEFAULT } from '../src/data/constants.js';
import { authenticate, changeOwnPassword, createPasswordHash, ensureSecurityBootstrap, getSession, saveSession,
  switchTeacherClass } from '../src/services/auth.js';
import { invalidateDbCache, loadDb, saveSubjectMapping, updateDb } from '../src/services/storage.js';
import { assignedSubjectIds, getTeacherAssignment, setTeacherAssignment } from '../src/services/teacher-assignments.js';
import { listActiveSubjects } from '../src/services/subjects.js';
import { listGuruMapel, resetPasswordGuruMapel, setGuruMapelAktif, setTugasGuruMapel, tambahGuruMapel,
  terapkanUsulanGuruMapel, usulanGuruMapelDapodik } from '../src/services/guru-mapel.js';
import { flattenNavigation, menuRoleOf } from '../src/data/navigation.js';
import { applyDapodikPreview, buildDapodikPreview } from '../src/services/dapodik-sync.js';
import { aktifkanLisensiLokal } from './helpers/license-local.js';

/* AKUN GURU MAPEL (v1.5.9): permintaan pemilik "buatkan akun guru mapel agar sama seperti
   rapor kemendikbud". Satu guru bidang (contoh PJOK) masuk sekali dan mengisi mapelnya di
   beberapa rombel lewat Pilih Kelas - sama di Windows, Android, dan mode LAN. */

const require=createRequire(import.meta.url);
const {proyeksikan,periksaPerubahan}=require('../electron/lan-scope.cjs');
const {createLanSessions}=require('../electron/lan-session.cjs');

const GANJIL=`Ganjil ${ACADEMIC_YEAR}`,GENAP=`Genap ${ACADEMIC_YEAR}`;
const admin=(semester=GANJIL)=>({role:'admin',academicYear:ACADEMIC_YEAR,semester,userName:'Admin'});

function siapkan(){
  const nilai=new Map();
  const simpan=()=>({getItem:k=>nilai.has(k)?nilai.get(k):null,setItem:(k,v)=>nilai.set(k,String(v)),
    removeItem:k=>nilai.delete(k),clear:()=>nilai.clear()});
  globalThis.localStorage=simpan();globalThis.sessionStorage=simpan();
  invalidateDbCache();
  aktifkanLisensiLokal();
}
function aktifkanMapel(classId,ids){
  saveSubjectMapping({role:'teacher',classId,academicYear:ACADEMIC_YEAR,semester:GANJIL},
    SUBJECTS_DEFAULT.map((item,index)=>({...item,active:ids.includes(item.id),order:index+1})));
}
async function buatPjok(){
  for(const kelas of ['2A','4C','5B'])aktifkanMapel(kelas,['agama','pjok','mtk']);
  const dibuat=await tambahGuruMapel(admin(),{name:'Pak Olahraga',username:'PJOK',
    tugas:[{classId:'2A',subjectIds:['pjok']},{classId:'4C',subjectIds:['pjok','seni_rupa']}]});
  return dibuat;
}
async function masukPjok(password,semester=GANJIL){
  return authenticate({role:'teacher',username:'pjok',password,semester});
}

test('1. Admin membuat akun Guru Mapel; password sementara sekali tampil, tugas hanya mapel aktif',async()=>{
  siapkan();await ensureSecurityBootstrap();
  const dibuat=await buatPjok();
  assert.equal(dibuat.username,'pjok','username disimpan huruf kecil');
  assert.match(dibuat.temporaryPassword,/^[A-Z]{4}[a-z]{4}[2-9]{4}$/);
  const akun=loadDb().userAccounts[dibuat.id];
  assert.equal(akun.kind,'mapel');
  assert.equal(akun.mustChangePassword,true);
  assert.equal(Object.hasOwn(akun,'password'),false,'tidak ada password teks biasa');
  const [baris]=listGuruMapel(admin());
  assert.deepEqual(baris.tugas.map(item=>[item.classId,item.subjectIds]),[['2A',['pjok']],['4C',['pjok']]],
    'Seni Rupa tidak aktif di 4C sehingga tidak ikut');
  await assert.rejects(()=>tambahGuruMapel(admin(),{name:'Lain',username:'pjok'}),/sudah dipakai/);
  await assert.rejects(()=>tambahGuruMapel(admin(),{name:'Lain',username:'guru5b'}),/dipakai akun lain/);
  await assert.rejects(()=>tambahGuruMapel(admin(),{name:'Lain',username:'admin'}),/dipakai akun lain/);
  await assert.rejects(()=>tambahGuruMapel({role:'teacher',classId:'5B'},{name:'x',username:'xyz'}),/Hanya Admin/);
});

test('2. Guru Mapel masuk sekali, berpindah rombel tugasnya, dan hanya membuka mapelnya sendiri',async()=>{
  siapkan();await ensureSecurityBootstrap();
  const dibuat=await buatPjok();
  /* Wali kelas 2A tetap memegang seluruh mapel rombelnya. */
  setTeacherAssignment(admin(),'2A',{subjectIds:['agama','pjok','mtk'],active:true});
  const sesi=await masukPjok(dibuat.temporaryPassword);
  assert.equal(sesi.role,'teacher');
  assert.equal(sesi.guruMapel,true);
  assert.deepEqual(sesi.classIds,['2A','4C']);
  assert.equal(sesi.classId,'2A');
  assert.equal(sesi.profile.name,'Pak Olahraga');
  assert.deepEqual(assignedSubjectIds(sesi),['pjok']);
  assert.deepEqual(listActiveSubjects(sesi).map(item=>item.id),['pjok'],'Matematika dan Agama 2A tertutup');
  const pindah=switchTeacherClass(sesi,'4C');
  assert.equal(pindah.classId,'4C');
  assert.deepEqual(assignedSubjectIds(pindah),['pjok']);
  assert.throws(()=>switchTeacherClass(sesi,'5B'),/tidak termasuk tugas/);
  assert.deepEqual(getTeacherAssignment(admin(),'2A').subjectIds,['agama','pjok','mtk'],'penugasan wali kelas tidak berubah');
  /* Ganti password sendiri tetap berjalan. */
  await changeOwnPassword(sesi,dibuat.temporaryPassword,'OlahRaga2026');
  assert.equal(loadDb().userAccounts[dibuat.id].mustChangePassword,false);
  await assert.rejects(()=>masukPjok(dibuat.temporaryPassword),/tidak sesuai/);
  const lagi=await masukPjok('OlahRaga2026');
  saveSession(lagi);
  assert.equal(getSession()?.guruMapel,true,'sesi tersimpan tetap sah');
});

test('3. Menu Guru Mapel hanya pekerjaan mapel; Genap memakai tugas Ganjil; nonaktif dan tanpa tugas ditolak',async()=>{
  siapkan();await ensureSecurityBootstrap();
  const dibuat=await buatPjok();
  const rute=new Set(flattenNavigation('guruMapel').map(item=>item.route));
  for(const ada of ['dashboard','objectives','weights','assessment','report-input','report-import','account-settings'])assert.ok(rute.has(ada),ada);
  for(const tidak of ['student-update','attendance','print-report','homeroom-note','promotion-input','backup'])assert.ok(!rute.has(tidak),tidak);
  assert.equal(menuRoleOf({role:'teacher',guruMapel:true}),'guruMapel');
  assert.equal(menuRoleOf({role:'teacher'}),'teacher');

  const genap=await masukPjok(dibuat.temporaryPassword,GENAP);
  assert.deepEqual(genap.classIds,['2A','4C'],'Genap mewarisi tugas Ganjil');

  setTugasGuruMapel(admin(GENAP),dibuat.id,[]);
  await assert.rejects(()=>masukPjok(dibuat.temporaryPassword,GENAP),/belum mendapat tugas/);
  setGuruMapelAktif(admin(),dibuat.id,false);
  await assert.rejects(()=>masukPjok(dibuat.temporaryPassword),/belum diaktifkan|nonaktif/i);
  setGuruMapelAktif(admin(),dibuat.id,true);
  const {temporaryPassword}=await resetPasswordGuruMapel(admin(),dibuat.id);
  assert.equal((await masukPjok(temporaryPassword)).guruMapel,true);
});

test('4. Usulan dari pembelajaran Dapodik membuat akun dan tugasnya sekaligus',async()=>{
  siapkan();await ensureSecurityBootstrap();
  for(const kelas of ['2A','2B','4C'])aktifkanMapel(kelas,['agama','pjok','mtk']);
  updateDb(db=>{
    db.dapodikSyncState={...(db.dapodikSyncState||{}),pembelajaranMapel:{[`${ACADEMIC_YEAR}|${GANJIL}`]:{items:[
      {classId:'2A',subjectId:'pjok',teacherDapodikId:'ptk-1',name:'Budi Santoso, S.Pd',nip:'1987'},
      {classId:'2B',subjectId:'pjok',teacherDapodikId:'ptk-1',name:'Budi Santoso, S.Pd',nip:'1987'},
      {classId:'4C',subjectId:'agama',teacherDapodikId:'ptk-2',name:'Siti Aminah',nip:''}]}}};
    return db;
  });
  const usulan=usulanGuruMapelDapodik(admin());
  assert.deepEqual(usulan.map(item=>[item.name,item.tugas.map(t=>t.classId)]),[['Budi Santoso, S.Pd',['2A','2B']],['Siti Aminah',['4C']]]);
  const hasil=await terapkanUsulanGuruMapel(admin(),['ptk-1']);
  assert.equal(hasil.length,1);
  assert.equal(hasil[0].username,'budi');
  assert.ok(hasil[0].temporaryPassword);
  const ulang=await terapkanUsulanGuruMapel(admin(),['ptk-1']);
  assert.equal(ulang[0].baru,false,'guru yang sudah punya akun hanya diperbarui tugasnya');
  assert.equal(listGuruMapel(admin()).length,1);
});

test('5. Mode LAN: login, data yang diterima, dan simpanan Guru Mapel dibatasi server',async()=>{
  const passwordHash=await createPasswordHash('OlahRaga2026');
  const akun={id:'mapel:x1',kind:'mapel',role:'subjectTeacher',username:'pjok',name:'Pak Olahraga',active:true,passwordHash,
    tugas:{[`${ACADEMIC_YEAR}|${GANJIL}`]:[{classId:'2A',subjectIds:['pjok']},{classId:'4C',subjectIds:['pjok']}]}};
  const p=`${ACADEMIC_YEAR}|${GANJIL}`;
  const doc={
    userAccounts:{'mapel:x1':akun,'teacher:2A':{id:'teacher:2A',role:'teacher',classId:'2A'}},
    masterData:{references:{subjects:[{id:'pjok'},{id:'mtk'},{id:'agama'}],semesters:[{label:GANJIL,academicYear:ACADEMIC_YEAR}]}},
    students:{[`${p}|2A|s1`]:{name:'Ani'},[`${p}|5B|s2`]:{name:'Budi'}},
    reportScores:{[`${p}|2A|pjok|s1`]:{finalScore:88},[`${p}|2A|mtk|s1`]:{finalScore:70},[`${p}|4C|pjok|s3`]:{finalScore:90}},
  };
  const sessions=createLanSessions({bacaDokumen:()=>doc,bacaLisensi:()=>({canUseApp:true})});
  const sesi=sessions.login({role:'teacher',username:'PJOK',password:'OlahRaga2026',semester:GANJIL});
  assert.equal(sesi.guruMapel,true);
  assert.deepEqual(sesi.classIds,['2A','4C']);

  const lihat=proyeksikan(doc,sesi);
  assert.deepEqual(Object.keys(lihat.students),[`${p}|2A|s1`],'siswa rombel tugas saja');
  assert.deepEqual(Object.keys(lihat.reportScores).sort(),[`${p}|2A|pjok|s1`,`${p}|4C|pjok|s3`],'nilai mapel lain tidak terkirim');
  assert.deepEqual(Object.keys(lihat.userAccounts),['mapel:x1']);

  const boleh=item=>periksaPerubahan([item],sesi,doc).boleh;
  assert.equal(boleh({koleksi:'reportScores',kunci:`${p}|4C|pjok|s3`,nilai:{finalScore:91}}),true);
  assert.equal(boleh({koleksi:'reportScores',kunci:`${p}|2A|mtk|s1`,nilai:{}}),false,'mapel lain ditolak');
  assert.equal(boleh({koleksi:'reportScores',kunci:`${p}|5B|pjok|s2`,nilai:{}}),false,'rombel lain ditolak');
  assert.equal(boleh({koleksi:'students',kunci:`${p}|2A|s1`,nilai:{}}),false,'data siswa milik wali kelas');
  assert.equal(boleh({koleksi:'userAccounts',kunci:'mapel:x1',nilai:{...akun,passwordHash:{baru:1}}}),true,'ganti password sendiri');
  assert.equal(boleh({koleksi:'userAccounts',kunci:'mapel:x1',nilai:{...akun,tugas:{[`${ACADEMIC_YEAR}|${GANJIL}`]:[{classId:'5B',subjectIds:['mtk']}]}}}),false,
    'tidak dapat menambah tugas sendiri');

  akun.tugas={};
  assert.throws(()=>sessions.login({role:'teacher',username:'pjok',password:'OlahRaga2026',semester:GANJIL}),/belum mendapat tugas/);
  assert.equal(Object.keys(proyeksikan(doc,sesi).reportScores).length,0,'tugas dicabut langsung berlaku');
});

test('6. Ambil Data Dapodik menyimpan pembelajaran guru mapel, bukan pembelajaran wali kelas atau Guru Kelas',()=>{
  siapkan();
  const kode=`${ACADEMIC_YEAR.slice(0,4)}1`;
  const dataset={
    school:{npsn:'20218098',name:'SDN CONTOH',semesterId:kode},
    teachers:[{dapodikId:'ptk-sari',name:'Sari',nip:'',isActive:true},{dapodikId:'ptk-budi',name:'Budi Olahraga',nip:'1987',isActive:true}],
    classes:[{dapodikId:'r-2a',name:'2A',grade:2,teacherDapodikId:'ptk-sari',isActive:true},
      {dapodikId:'r-3a',name:'3A',grade:3,teacherDapodikId:'ptk-budi',isActive:true}],
    subjects:[{dapodikId:'m-pjok',name:'Pendidikan Jasmani, Olahraga, dan Kesehatan'},{dapodikId:'m-gk',name:'Guru Kelas'}],
    lessons:[
      {dapodikId:'p1',classDapodikId:'r-2a',subjectDapodikId:'m-pjok',teacherDapodikId:'ptk-budi',isActive:true},
      {dapodikId:'p2',classDapodikId:'r-3a',subjectDapodikId:'m-pjok',teacherDapodikId:'ptk-budi',isActive:true},
      {dapodikId:'p3',classDapodikId:'r-2a',subjectDapodikId:'m-gk',teacherDapodikId:'ptk-sari',isActive:true}],
    students:[]
  };
  const preview=buildDapodikPreview(admin(),dataset,{npsn:'20218098',semesterId:kode,otomatis:true},{modeGuru:'nama'});
  assert.deepEqual(preview.pembelajaranMapel.map(item=>[item.classId,item.subjectId,item.name]),[['2A','pjok','Budi Olahraga']],
    'PJOK 3A diajar wali kelasnya sendiri dan Guru Kelas 2A tidak ikut');
  applyDapodikPreview(admin(),preview,{acceptedActionIds:[]});
  assert.equal(loadDb().dapodikSyncState.pembelajaranMapel[`${ACADEMIC_YEAR}|${GANJIL}`].items.length,1);
});
/* v1.5.13: dasbor dan menu Guru Mapel seperti akun guru bidang e-Rapor Kemendikbud. */
test('12. Dasbor Guru Mapel: Rekap Data dan Status Kerja (Input TP, Input Nilai Mapel); menu Cek Penilaian',async()=>{
  siapkan();await ensureSecurityBootstrap();
  const dibuat=await buatPjok();
  const sesi=await masukPjok(dibuat.temporaryPassword);
  const { rekapGuruMapel } = await import('../src/services/dasbor-guru-mapel.js');
  const rekap=rekapGuruMapel(sesi);
  assert.equal(rekap.rombel,2,'2A dan 4C');
  assert.equal(rekap.mapel,1,'hanya PJOK');
  assert.equal(rekap.pembelajaran,2,'PJOK x 2 rombel');
  assert.deepEqual(rekap.kerja.map(item=>item.judul),['Input Tujuan Pembelajaran','Input Nilai Mata Pelajaran']);
  assert.ok(rekap.kerja.every(item=>item.progres>=0&&item.progres<=100));
  const rute=flattenNavigation('guruMapel').map(item=>item.route);
  for(const ada of ['teacher-status','teacher-achievement','teacher-score-graph','saved-scores','saved-descriptions'])assert.ok(rute.includes(ada),ada);
});