import { CLASSES } from '../data/constants.js';
import { createPasswordHash } from './auth.js';
import { loadDb, updateDb } from './storage.js';
import { assignableSubjects } from './teacher-assignments.js';
import { AWALAN_AKUN_MAPEL, akunMapel, kunciPeriode, rapikanTugasGuruMapel, tugasGuruMapel } from './guru-mapel-tugas.js';

/* PENGELOLAAN AKUN GURU MAPEL OLEH ADMIN (v1.5.9).

   Padanan menu Data Pembelajaran e-Rapor Kemendikbud: setiap guru bidang punya satu akun, dan
   Admin menentukan mapel apa di rombel mana yang diisinya. Tugas disimpan per tahun pelajaran
   dan semester, sama seperti Penugasan Guru, sehingga tugas tahun berikutnya tidak menimpa
   arsip. Menonaktifkan akun tidak menghapus nilai apa pun.

   Wali kelas TIDAK kehilangan apa pun: penugasan rombelnya tetap, rapor dan leger tetap
   memuat mapel yang diisi Guru Mapel. Yang berubah hanya siapa yang mengisi nilainya. */

const NAMA_TERLARANG=new Set(['admin','guru','owner','pemilik']);
const POLA_NAMA=/^[a-z][a-z0-9._]{2,29}$/;

function assertAdmin(session){
  if(session?.role!=='admin')throw new Error('Hanya Admin yang dapat mengatur akun Guru Mapel.');
}
function assertPeriode(session){
  if(!String(session?.academicYear||'').trim()||!String(session?.semester||'').trim())
    throw new Error('Tahun pelajaran dan semester belum ditentukan.');
}
const bersih=(nilai,maks)=>String(nilai??'').replace(/\s+/g,' ').trim().slice(0,maks);
const normalNama=nilai=>String(nilai||'').trim().toLowerCase();

function acak(panjang,abjad){
  const bytes=new Uint8Array(panjang);globalThis.crypto.getRandomValues(bytes);
  return [...bytes].map(byte=>abjad[byte%abjad.length]).join('');
}
/* Password sementara selalu memenuhi aturan password aplikasi (huruf besar, kecil, angka). */
function passwordSementara(){
  return `${acak(4,'ABCDEFGHJKLMNPQRSTUVWXYZ')}${acak(4,'abcdefghijkmnopqrstuvwxyz')}${acak(4,'23456789')}`;
}

function semuaAkunMapel(db=loadDb()){
  return Object.values(db.userAccounts||{}).filter(akunMapel);
}

function periksaNamaPengguna(username,db,kecualiId=''){
  const nama=normalNama(username);
  if(!POLA_NAMA.test(nama))throw new Error('Username Guru Mapel 3-30 karakter: huruf kecil, angka, titik, atau garis bawah, diawali huruf. Contoh: pjok atau pai.ahmad');
  if(NAMA_TERLARANG.has(nama)||/^guru[1-6][a-d]$/.test(nama))throw new Error('Username itu dipakai akun lain di aplikasi. Pilih username lain.');
  if(semuaAkunMapel(db).some(akun=>akun.id!==kecualiId&&normalNama(akun.username)===nama))
    throw new Error(`Username "${nama}" sudah dipakai Guru Mapel lain.`);
  return nama;
}

function akunAtauGalat(db,id){
  const akun=db.userAccounts?.[id];
  if(!akunMapel(akun))throw new Error('Akun Guru Mapel tidak ditemukan.');
  return akun;
}

function namaMapelRombel(session,classId){
  return new Map(assignableSubjects(session,classId).map(item=>[item.id,item.name]));
}

export function listGuruMapel(session){
  assertAdmin(session);
  return semuaAkunMapel().map(akun=>{
    const tugas=tugasGuruMapel(akun,session.academicYear,session.semester).map(item=>{
      const nama=namaMapelRombel(session,item.classId);
      return {...item,subjects:item.subjectIds.map(id=>({id,name:nama.get(id)||id}))};
    });
    const kunci=kunciPeriode(session.academicYear,session.semester);
    return {id:akun.id,username:akun.username,name:akun.name||akun.username,nip:akun.nip||'',
      dapodikId:akun.dapodikId||'',active:akun.active!==false,mustChangePassword:Boolean(akun.mustChangePassword),
      tugas,dibawaDariGanjil:tugas.length>0&&!Object.hasOwn(akun.tugas||{},kunci)};
  }).sort((a,b)=>a.name.localeCompare(b.name,'id'));
}

function rapikanTugasUntukPeriode(session,tugas){
  const hasil=[];
  for(const item of rapikanTugasGuruMapel(tugas)){
    const boleh=new Set(assignableSubjects(session,item.classId).map(mapel=>mapel.id));
    const mapel=item.subjectIds.filter(id=>boleh.has(id));
    if(mapel.length)hasil.push({classId:item.classId,subjectIds:mapel});
  }
  return hasil;
}

export async function tambahGuruMapel(session,{name,username,nip='',dapodikId='',tugas=[]}={}){
  assertAdmin(session);
  const nama=bersih(name,150);
  if(!nama)throw new Error('Nama Guru Mapel wajib diisi.');
  const db=loadDb();
  const user=periksaNamaPengguna(username,db);
  const temporaryPassword=passwordSementara();
  const passwordHash=await createPasswordHash(temporaryPassword);
  const id=`${AWALAN_AKUN_MAPEL}${acak(10,'abcdefghijkmnopqrstuvwxyz23456789')}`;
  const now=new Date().toISOString();
  const tugasRapi=tugas.length?(assertPeriode(session),rapikanTugasUntukPeriode(session,tugas)):[];
  updateDb(next=>{
    /* Diperiksa ulang di dalam penyimpanan supaya dua Admin tidak membuat username kembar. */
    periksaNamaPengguna(user,next);
    next.userAccounts[id]={id,kind:'mapel',role:'subjectTeacher',username:user,name:nama,nip:bersih(nip,40),
      dapodikId:bersih(dapodikId,120),active:true,passwordHash,recoveryHash:null,mustChangePassword:true,
      tugas:tugasRapi.length?{[kunciPeriode(session.academicYear,session.semester)]:tugasRapi}:{},
      createdAt:now,updatedAt:now};
    return next;
  });
  return {id,username:user,name:nama,temporaryPassword};
}

export function ubahIdentitasGuruMapel(session,id,{name,username,nip}={}){
  assertAdmin(session);
  const nama=bersih(name,150);
  if(!nama)throw new Error('Nama Guru Mapel wajib diisi.');
  updateDb(db=>{
    const akun=akunAtauGalat(db,id);
    const user=periksaNamaPengguna(username??akun.username,db,id);
    db.userAccounts[id]={...akun,name:nama,username:user,nip:bersih(nip??akun.nip,40),updatedAt:new Date().toISOString()};
    return db;
  });
  return true;
}

/* Tugas satu Guru Mapel pada periode aktif: daftar {classId, subjectIds}. Hanya mapel yang aktif
   pada Mapping rombel itu yang diterima, sama seperti Penugasan Guru. */
export function setTugasGuruMapel(session,id,tugas){
  assertAdmin(session);
  assertPeriode(session);
  const rapi=rapikanTugasUntukPeriode(session,tugas);
  updateDb(db=>{
    const akun=akunAtauGalat(db,id);
    db.userAccounts[id]={...akun,tugas:{...(akun.tugas||{}),[kunciPeriode(session.academicYear,session.semester)]:rapi},
      updatedAt:new Date().toISOString()};
    return db;
  });
  return rapi;
}

export function setGuruMapelAktif(session,id,active){
  assertAdmin(session);
  updateDb(db=>{
    const akun=akunAtauGalat(db,id);
    db.userAccounts[id]={...akun,active:Boolean(active),updatedAt:new Date().toISOString()};
    return db;
  });
  return Boolean(active);
}

export async function resetPasswordGuruMapel(session,id){
  assertAdmin(session);
  akunAtauGalat(loadDb(),id);
  const temporaryPassword=passwordSementara();
  const passwordHash=await createPasswordHash(temporaryPassword);
  updateDb(db=>{
    const akun=akunAtauGalat(db,id);
    db.userAccounts[id]={...akun,passwordHash,mustChangePassword:true,updatedAt:new Date().toISOString()};
    return db;
  });
  return {temporaryPassword};
}

/* --------------------------------------------------------- Usulan dari pembelajaran Dapodik

   Ambil Data Dapodik menyimpan pembelajaran mapel yang diampu guru SELAIN wali kelas rombel
   itu (misalnya PJOK kelas 2A oleh guru olahraga), persis yang tampil sebagai Guru Mapel di
   Data Pembelajaran e-Rapor Kemendikbud. Dari situ Admin cukup mencentang guru yang dibuatkan
   akun; tugasnya langsung terisi. */

export function usulanGuruMapelDapodik(session){
  assertAdmin(session);
  const db=loadDb();
  const items=db.dapodikSyncState?.pembelajaranMapel?.[kunciPeriode(session.academicYear,session.semester)]?.items;
  if(!Array.isArray(items))return [];
  const akunPerDapodik=new Map(semuaAkunMapel(db).filter(akun=>akun.dapodikId).map(akun=>[akun.dapodikId,akun]));
  const perGuru=new Map();
  for(const item of items){
    const guruId=bersih(item?.teacherDapodikId,120);
    if(!guruId||!CLASSES.includes(item?.classId)||!item?.subjectId)continue;
    if(!perGuru.has(guruId))perGuru.set(guruId,{dapodikId:guruId,name:bersih(item.name,150),nip:bersih(item.nip,40),tugas:[]});
    perGuru.get(guruId).tugas.push({classId:item.classId,subjectIds:[String(item.subjectId)]});
  }
  return [...perGuru.values()].map(guru=>{
    const tugas=rapikanTugasUntukPeriode(session,guru.tugas).map(item=>{
      const nama=namaMapelRombel(session,item.classId);
      return {...item,subjects:item.subjectIds.map(id=>({id,name:nama.get(id)||id}))};
    });
    const akun=akunPerDapodik.get(guru.dapodikId);
    return {...guru,tugas,akunId:akun?.id||'',username:akun?.username||''};
  }).filter(guru=>guru.tugas.length).sort((a,b)=>a.name.localeCompare(b.name,'id'));
}

function usulkanUsername(nama,dipakai){
  const kata=String(nama||'').toLowerCase().normalize('NFKD').replace(/[^a-z\s]/g,'').split(/\s+/).filter(item=>item.length>=3&&!/^(s|spd|pd|sd|mpd|md|drs|hj|h)$/.test(item));
  let dasar=(kata[0]||'gurumapel').slice(0,20);
  if(dasar.length<3||NAMA_TERLARANG.has(dasar))dasar=`gurumapel`;
  let calon=dasar,nomor=2;
  while(dipakai.has(calon)||/^guru[1-6][a-d]$/.test(calon)){calon=`${dasar}${nomor}`;nomor+=1;}
  dipakai.add(calon);
  return calon;
}

/* Membuat akun untuk guru yang dicentang (atau memperbarui tugas akun yang sudah ada untuk guru
   itu). Password sementara dikembalikan SEKALI untuk diserahkan Admin. */
export async function terapkanUsulanGuruMapel(session,dapodikIds){
  assertAdmin(session);
  assertPeriode(session);
  const pilih=new Set((Array.isArray(dapodikIds)?dapodikIds:[]).map(String));
  const usulan=usulanGuruMapelDapodik(session).filter(item=>pilih.has(item.dapodikId));
  if(!usulan.length)throw new Error('Belum ada guru yang dipilih.');
  const dipakai=new Set(semuaAkunMapel().map(akun=>normalNama(akun.username)));
  const hasil=[];
  for(const guru of usulan){
    const tugas=guru.tugas.map(item=>({classId:item.classId,subjectIds:item.subjectIds}));
    if(guru.akunId){
      setTugasGuruMapel(session,guru.akunId,tugas);
      hasil.push({name:guru.name,username:guru.username,temporaryPassword:null,baru:false});
      continue;
    }
    const dibuat=await tambahGuruMapel(session,{name:guru.name,nip:guru.nip,dapodikId:guru.dapodikId,
      username:usulkanUsername(guru.name,dipakai),tugas});
    hasil.push({name:dibuat.name,username:dibuat.username,temporaryPassword:dibuat.temporaryPassword,baru:true});
  }
  return hasil;
}
