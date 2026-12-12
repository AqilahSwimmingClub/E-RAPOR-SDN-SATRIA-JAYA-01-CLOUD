import { CLASSES, SEMESTERS } from '../data/constants.js';
import { getAdminProfile, getSchoolMaster, getTeacherProfile } from './master.js';
import { listLoginSemesters, resolveSemesterAcademicYear } from './references.js';
import { assertLicenseAllowsLogin, verifyActivationToken } from './license.js';
import { getInstallationId } from './installation.js';
import { invalidateDbCache, loadDb, updateDb } from './storage.js';
import { keluarLan, masukLan, modeLanAktif } from './lan-client.js';
import { akunMapel, kelasGuruMapel } from './guru-mapel-tugas.js';

const SESSION_KEY='erapor_satria_session_v2';
const HASH_ITERATIONS=120000;
const SESSION_DURATION_MS=8*60*60*1000;
let bootstrapPromise=null;

function bytesToBase64(bytes){let value='';bytes.forEach(byte=>{value+=String.fromCharCode(byte);});return btoa(value);}
function base64ToBytes(value){return Uint8Array.from(atob(value),character=>character.charCodeAt(0));}
function randomBytes(length=16){const bytes=new Uint8Array(length);globalThis.crypto.getRandomValues(bytes);return bytes;}
function teacherKey(classId){return `teacher:${classId}`;}
function initialTeacherPassword(classId){return `Kelas${classId.toLowerCase()}`;}
function normalizeUsername(value){return String(value||'').trim().toLowerCase();}
function validateSemester(value){if(!listLoginSemesters().includes(value))throw new Error('Semester login tidak valid.');return value;}
function validatePasswordPolicy(value){const password=String(value||'');if(password.length<8||!/[a-z]/.test(password)||!/[A-Z]/.test(password)||!/\d/.test(password))throw new Error('Password minimal 8 karakter dan memuat huruf besar, huruf kecil, serta angka.');return password;}
function safeAccount(account){if(!account)return null;const {passwordHash,recoveryHash,...safe}=account;return {...safe,hasPassword:Boolean(passwordHash),hasRecovery:Boolean(recoveryHash)};}

export async function createPasswordHash(password,saltBytes=randomBytes()){
  const key=await globalThis.crypto.subtle.importKey('raw',new TextEncoder().encode(String(password)),'PBKDF2',false,['deriveBits']);const bits=await globalThis.crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:saltBytes,iterations:HASH_ITERATIONS},key,256);return {algorithm:'PBKDF2-SHA-256',iterations:HASH_ITERATIONS,salt:bytesToBase64(saltBytes),hash:bytesToBase64(new Uint8Array(bits))};
}

export async function verifyPassword(password,record){
  if(!record?.salt||!record?.hash||record.algorithm!=='PBKDF2-SHA-256')return false;const key=await globalThis.crypto.subtle.importKey('raw',new TextEncoder().encode(String(password)),'PBKDF2',false,['deriveBits']);const bits=await globalThis.crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:base64ToBytes(record.salt),iterations:record.iterations},key,256);const actual=new Uint8Array(bits),expected=base64ToBytes(record.hash);if(actual.length!==expected.length)return false;let different=0;for(let index=0;index<actual.length;index+=1)different|=actual[index]^expected[index];return different===0;
}

export async function ensureSecurityBootstrap(){
  const current=loadDb();
  if(current.userAccounts.admin&&CLASSES.every(classId=>current.userAccounts[teacherKey(classId)]))return true;
  if(bootstrapPromise)return bootstrapPromise;
  /* KLIEN LAN TIDAK PERNAH MEM-BOOTSTRAP AKUN.

     Bootstrap menulis akun Admin dan 24 akun Guru sekaligus. Di komputer server itu memang
     tugasnya; dari laptop guru ia akan menulis akun rekan-rekannya - tepat yang dilarang
     otorisasi server - sehingga permintaannya ditolak dan login gagal tanpa sebab yang jelas.
     Komputer server sudah menjalankannya, jadi di sini tidak ada yang perlu dikerjakan. */
  if(modeLanAktif()){bootstrapPromise=Promise.resolve(true);return bootstrapPromise;}
  bootstrapPromise=(async()=>{const db=loadDb();const missing=CLASSES.filter(classId=>!db.userAccounts[teacherKey(classId)]);const hashed=await Promise.all(missing.map(async classId=>[classId,await createPasswordHash(initialTeacherPassword(classId))]));updateDb(next=>{if(!next.userAccounts.admin)next.userAccounts.admin={id:'admin',role:'admin',username:'Admin',active:true,passwordHash:null,recoveryHash:null,requiresActivation:true,mustChangePassword:false,createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()};/* Akun Guru dibuat NONAKTIF. Lisensi yang sah membuka aplikasi untuk Admin, bukan untuk
       seluruh wali kelas sekaligus; Admin yang menentukan rombel mana yang benar-benar dipakai
       tahun ini lewat Akun Guru & Penugasan.

       Kompatibilitas instalasi lama aman dengan sendirinya: blok ini HANYA membuat akun yang
       belum ada. Akun Guru yang sudah tersimpan - beserta status aktifnya - tidak pernah
       disentuh, sehingga sekolah yang sudah berjalan tidak tiba-tiba terkunci. */
      hashed.forEach(([classId,passwordHash])=>{const key=teacherKey(classId);if(!next.userAccounts[key])next.userAccounts[key]={id:key,role:'teacher',classId,username:`Guru${classId}`,active:false,passwordHash,recoveryHash:null,requiresActivation:false,mustChangePassword:false,bootstrapCredential:true,createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()};});next.security={...next.security,version:1,hashAlgorithm:'PBKDF2-SHA-256',hashIterations:HASH_ITERATIONS,sessionDurationMs:next.security.sessionDurationMs||SESSION_DURATION_MS,initializedAt:next.security.initializedAt||new Date().toISOString()};return next;});return true;})();
  try{return await bootstrapPromise;}finally{bootstrapPromise=null;}
}

function randomCredential(length=14){const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';const bytes=randomBytes(length);return [...bytes].map(byte=>alphabet[byte%alphabet.length]).join('');}
function recoveryCode(){const value=randomCredential(20).toUpperCase();return value.match(/.{1,5}/g).join('-');}

async function resolveTeacherAccount(username,password){
  const db=loadDb();
  /* Akun Guru Mapel (v1.5.9) dikenali dari nama penggunanya sendiri, misalnya "pjok". */
  const nama=normalizeUsername(username);
  const mapel=nama?Object.values(db.userAccounts||{}).find(akun=>akunMapel(akun)&&normalizeUsername(akun.username)===nama):null;
  if(mapel)return mapel;const direct=String(username||'').match(/^guru([1-6][a-d])$/i);if(direct)return db.userAccounts[teacherKey(direct[1].toUpperCase())]||null;if(normalizeUsername(username)!=='guru')return null;const initial=String(password||'').match(/^kelas([1-6][a-d])$/i);if(initial)return db.userAccounts[teacherKey(initial[1].toUpperCase())]||null;/* Akun nonaktif TETAP ikut dicocokkan di sini. Menyaringnya lebih awal membuat guru yang
     kata sandinya benar menerima pesan "password tidak sesuai" - keliru dan membingungkan.
     Statusnya diperiksa setelah kata sandinya terbukti benar. */
  const accounts=CLASSES.map(classId=>db.userAccounts[teacherKey(classId)]).filter(Boolean);const matches=await Promise.all(accounts.map(async account=>verifyPassword(password,account.passwordHash)));return accounts[matches.findIndex(Boolean)]||null;
}

/* GURU DENGAN BEBERAPA ROMBEL (mengikuti e-Rapor resmi: satu guru, kotak Pilih Kelas).
   Rombel-rombel dianggap milik guru yang sama bila profil wali kelasnya terhubung ke PTK
   Dapodik yang sama (diterapkan Admin lewat Ambil Data Dapodik) dan akun rombel itu aktif.
   Hak akses tetap per rombel: berpindah kelas memakai akun rombel tujuan beserta penugasannya. */
const ptkOf=(db,classId)=>{const guru=db.masterData?.teachers?.[classId];return String(guru?.dapodikId||guru?.dapodikPtkId||'').trim();};
export function linkedTeacherClassIds(classId,db=loadDb()){
  const ptk=ptkOf(db,classId);
  if(!ptk)return CLASSES.includes(classId)?[classId]:[];
  return CLASSES.filter(item=>item===classId||(ptkOf(db,item)===ptk&&db.userAccounts?.[teacherKey(item)]?.active===true));
}

/* Sesi Guru Mapel: berperan Guru pada satu rombel aktif seperti biasa (seluruh halaman
   penilaian bekerja tanpa perubahan), dibatasi pada mapel tugasnya, dan dapat berpindah ke
   rombel lain yang diajarnya lewat Pilih Kelas. */
function profilGuruMapel(account,classId){return {classId,name:String(account.name||account.username||'Guru Mapel'),nip:String(account.nip||''),phone:'',email:'',photo:'',guruMapel:true};}
function sessionGuruMapel(account,semester){
  const validSemester=validateSemester(semester);const academicYear=resolveSemesterAcademicYear(validSemester);
  const kelas=kelasGuruMapel(account,academicYear,validSemester);
  if(!kelas.length)throw new Error('Akun Guru Mapel ini belum mendapat tugas mengajar pada semester ini. Hubungi Admin sekolah.');
  const classId=kelas.includes(account.classId)?account.classId:kelas[0];
  const profile=profilGuruMapel(account,classId);const now=Date.now();const duration=loadDb().security.sessionDurationMs||SESSION_DURATION_MS;
  return {role:'teacher',guruMapel:true,classId,classIds:kelas,accountId:account.id,semester:validSemester,academicYear,school:getSchoolMaster().name,userName:account.username,displayName:profile.name,profile,loggedInAt:new Date(now).toISOString(),expiresAt:new Date(now+duration).toISOString(),mustChangePassword:Boolean(account.mustChangePassword)};
}

function sessionFor(account,semester){
  if(akunMapel(account))return sessionGuruMapel(account,semester);
  const validSemester=validateSemester(semester);const school=getSchoolMaster();const profile=account.role==='admin'?getAdminProfile():getTeacherProfile(account.classId);const now=Date.now();const duration=loadDb().security.sessionDurationMs||SESSION_DURATION_MS;return {role:account.role,classId:account.classId||null,classIds:account.role==='teacher'?linkedTeacherClassIds(account.classId):[],accountId:account.id,semester:validSemester,academicYear:resolveSemesterAcademicYear(validSemester),school:school.name,userName:account.username,displayName:profile.name,profile,loggedInAt:new Date(now).toISOString(),expiresAt:new Date(now+duration).toISOString(),mustChangePassword:Boolean(account.mustChangePassword)};
}

/* Pindah kelas tanpa login ulang, hanya ke rombel yang terhubung ke guru yang sama. Masa
   berlaku sesi tidak diperpanjang. */
export function switchTeacherClass(session,classId){
  if(session?.role!=='teacher')throw new Error('Pilih Kelas hanya untuk akun Guru.');
  const db=loadDb();
  if(session.guruMapel){
    const akun=db.userAccounts?.[session.accountId];
    const kelas=akunMapel(akun)?kelasGuruMapel(akun,session.academicYear,session.semester):[];
    if(!kelas.includes(classId))throw new Error('Rombel ini tidak termasuk tugas mengajar Anda.');
    return {...session,classId,classIds:kelas,profile:profilGuruMapel(akun,classId)};
  }
  if(!linkedTeacherClassIds(session.classId,db).includes(classId))throw new Error('Rombel ini tidak terhubung dengan guru yang sedang masuk.');
  const account=db.userAccounts[teacherKey(classId)];
  if(!account?.active)throw new Error('Akun rombel tersebut belum diaktifkan Admin.');
  return {...sessionFor(account,session.semester),loggedInAt:session.loggedInAt,expiresAt:session.expiresAt};
}

/* DUA LAPIS VALIDASI LOGIN.

   1. LISENSI SEKOLAH harus sah. Diperiksa lebih dulu dan berlaku untuk Admin maupun Guru:
      lisensi yang dicabut memutus akses semua orang, bukan hanya wali kelas.
   2. AKUN GURU harus aktif. Lisensi yang sah tidak dengan sendirinya mengaktifkan seluruh akun
      Guru - Admin yang menentukannya.

   Gerbang lisensi diletakkan di sini, bukan hanya di halaman Login, supaya tidak ada jalur
   masuk yang dapat melewatinya. Tidak satu pun cabang di bawah menghapus atau mengubah data. */
export async function authenticate({role,username,password,semester}){
  /* DI MODE LAN, KEPUTUSAN LOGIN BUKAN MILIK HALAMAN INI.

     Yang dikerjakan di sini hanya mengantarkan kredensial ke server dan memakai jawabannya.
     Server yang memverifikasi PBKDF2, yang memutuskan peran dan rombel, dan yang menegakkan
     lisensi komputer server. Karena itu `role` dan `classId` pada sesi di bawah datang dari
     JAWABAN SERVER, bukan dari yang dikirim halaman - menyunting sessionStorage tidak
     memindahkan seorang guru ke kelas lain, sebab setiap pembacaan dan penyimpanan berikutnya
     tetap diperiksa ulang server terhadap sesinya sendiri.

     Gerbang lisensi lokal sengaja DILEWATI pada cabang ini: laptop guru memang tidak memegang
     lisensi apa pun, dan lisensilah komputer server yang menentukan - diperiksa di server. */
  if(modeLanAktif()){
    /* SEMESTER TIDAK DIVALIDASI DI SINI, dan itu disengaja. Memvalidasinya lebih dulu berarti
       membaca Data Referensi dari database, padahal database baru boleh dibaca setelah sesi
       ada - lingkaran yang membuat login LAN selalu gagal. Server memeriksanya terhadap Data
       Referensi yang sama dan menolak semester yang tidak tersedia, jadi pemeriksaannya tidak
       hilang, hanya berpindah ke pihak yang memang sudah memegang datanya. */
    const dariServer=masukLan({role,username,password,semester});
    invalidateDbCache();
    try{
      const db=loadDb();
      const akun=db.userAccounts?.[dariServer.accountId]||{};
      return sessionFor({...akun,
        id:dariServer.accountId,role:dariServer.role,
        classId:dariServer.classId,username:dariServer.username,
        mustChangePassword:dariServer.mustChangePassword},dariServer.semester);
    }catch(error){
      /* Sesi di server tidak boleh tertinggal hidup ketika halaman gagal menyiapkan sesinya
         sendiri - kalau dibiarkan, ia tetap sah sampai kedaluwarsa tanpa ada yang memakainya. */
      try{keluarLan();}catch{/* server mungkin memang sudah tidak terjangkau */}
      throw error;
    }
  }
  assertLicenseAllowsLogin();
  await ensureSecurityBootstrap();const db=loadDb();let account=null;let passwordToVerify=String(password||'');if(role==='admin'){if(normalizeUsername(username)!=='admin')throw new Error('Username atau password Admin tidak sesuai.');account=db.userAccounts.admin;if(account?.requiresActivation||!db.security?.ownerActivated)throw new Error('Akun Admin belum diaktivasi oleh pemilik aplikasi.');}else if(role==='teacher'){account=await resolveTeacherAccount(username,passwordToVerify);if(account?.bootstrapCredential&&passwordToVerify.toLowerCase()===initialTeacherPassword(account.classId).toLowerCase())passwordToVerify=initialTeacherPassword(account.classId);}else throw new Error('Pilih peran login terlebih dahulu.');
  const kataSandiBenar=Boolean(account)&&await verifyPassword(passwordToVerify,account.passwordHash);
  if(!kataSandiBenar)throw new Error(role==='teacher'?'Username atau password Guru tidak sesuai.':'Username atau password Admin tidak sesuai.');
  /* Kata sandinya benar, tetapi akunnya belum dibuka Admin. Pesannya menyebutkan itu apa adanya
     supaya guru tahu harus menghubungi siapa, bukan mengira salah mengetik kata sandi. */
  if(!account.active){
    const error=new Error(role==='teacher'
      ? 'Akun Guru ini belum diaktifkan Admin sekolah. Hubungi Admin untuk mengaktifkannya melalui Akun Guru & Penugasan.'
      : 'Akun Admin sedang dinonaktifkan.');
    error.code='ACCOUNT_INACTIVE';
    throw error;
  }
  return sessionFor(account,semester);
}

export async function changeOwnPassword(session,currentPassword,newPassword){
  await ensureSecurityBootstrap();const db=loadDb();const account=db.userAccounts[session?.accountId];if(!account||(akunMapel(account)?!session.guruMapel:account.role!==session.role))throw new Error('Session akun tidak valid.');if(!await verifyPassword(currentPassword,account.passwordHash))throw new Error('Password saat ini tidak sesuai.');const passwordHash=await createPasswordHash(validatePasswordPolicy(newPassword));updateDb(next=>{next.userAccounts[account.id]={...next.userAccounts[account.id],passwordHash,mustChangePassword:false,bootstrapCredential:false,updatedAt:new Date().toISOString()};return next;});return true;
}

export async function resetTeacherPassword(session,classId){
  if(session?.role!=='admin')throw new Error('Hanya Admin yang dapat mereset password Guru.');if(!CLASSES.includes(classId))throw new Error('Rombel Guru tidak valid.');await ensureSecurityBootstrap();const temporaryPassword=randomCredential();const passwordHash=await createPasswordHash(temporaryPassword);updateDb(db=>{const key=teacherKey(classId);if(!db.userAccounts[key])throw new Error('Akun Guru tidak ditemukan.');db.userAccounts[key]={...db.userAccounts[key],passwordHash,mustChangePassword:true,bootstrapCredential:false,updatedAt:new Date().toISOString()};return db;});return {temporaryPassword};
}

export async function setTeacherActive(session,classId,active){
  if(session?.role!=='admin')throw new Error('Hanya Admin yang dapat mengubah status akun Guru.');if(!CLASSES.includes(classId))throw new Error('Rombel Guru tidak valid.');await ensureSecurityBootstrap();updateDb(db=>{const key=teacherKey(classId);db.userAccounts[key]={...db.userAccounts[key],active:Boolean(active),updatedAt:new Date().toISOString()};return db;});return Boolean(active);
}

export async function recoverAdmin(recoveryValue,newPassword){
  await ensureSecurityBootstrap();const account=loadDb().userAccounts.admin;if(account?.requiresActivation||!account?.recoveryHash)throw new Error('Recovery Admin belum tersedia.');if(!await verifyPassword(String(recoveryValue||'').trim().toUpperCase(),account.recoveryHash))throw new Error('Kode recovery Admin tidak sesuai.');const validated=validatePasswordPolicy(newPassword),code=recoveryCode();const [passwordHash,recoveryHash]=await Promise.all([createPasswordHash(validated),createPasswordHash(code)]);updateDb(db=>{db.userAccounts.admin={...db.userAccounts.admin,passwordHash,recoveryHash,updatedAt:new Date().toISOString()};return db;});return {recoveryCode:code};
}

/* RESET ADMIN DENGAN KODE DARI PEMILIK APLIKASI.

   Jalan terakhir bila Admin lupa password DAN kode recovery-nya. Kodenya diterbitkan Owner
   Panel dan ditandatangani kunci privat server lisensi; aplikasi memeriksanya dengan kunci
   PUBLIK yang sudah tertanam, jadi tidak perlu internet. Kode ditolak bila:
     - tanda tangannya tidak sah atau jenisnya bukan kode reset Admin,
     - dibuat untuk perangkat lain (installation_id tidak cocok),
     - sudah kedaluwarsa, atau
     - sudah pernah dipakai di perangkat ini.
   Yang berubah hanya password dan kode recovery Admin. Akun Guru dan seluruh data sekolah
   tidak disentuh sama sekali. */
export const ADMIN_RESET_SCHEMA='erapor-admin-reset-v1';
export function bersihkanKodeReset(value){return String(value||'').replace(/\s+/g,'');}
export async function resetAdminWithOwnerCode(codeValue,newPassword,{now=Date.now(),publicJwk}={}){
  await ensureSecurityBootstrap();
  const account=loadDb().userAccounts.admin;
  if(!account||account.requiresActivation)throw new Error('Admin belum pernah dibuat pada perangkat ini. Lakukan aktivasi Admin seperti biasa.');
  const kode=bersihkanKodeReset(codeValue);
  if(!kode)throw new Error('Tempelkan Kode Reset Admin dari pemilik aplikasi.');
  const klaim=await verifyActivationToken(kode,...(publicJwk?[publicJwk]:[]));
  if(!klaim||klaim.schema!==ADMIN_RESET_SCHEMA)throw new Error('Kode Reset Admin tidak sah. Pastikan kode disalin utuh dari pesan pemilik aplikasi.');
  if(klaim.installation_id!==getInstallationId())throw new Error('Kode Reset Admin ini dibuat untuk perangkat lain. Kirim Kode Perangkat yang tampil di layar ini kepada pemilik aplikasi.');
  const kedaluwarsa=new Date(klaim.expires_at).getTime();
  if(!Number.isFinite(kedaluwarsa)||now>kedaluwarsa)throw new Error('Kode Reset Admin sudah kedaluwarsa. Minta kode baru kepada pemilik aplikasi.');
  const terpakai=loadDb().security?.adminResetNonces||[];
  if(!klaim.nonce||terpakai.some(item=>item.nonce===klaim.nonce))throw new Error('Kode Reset Admin ini sudah pernah dipakai. Minta kode baru kepada pemilik aplikasi.');
  const validated=validatePasswordPolicy(newPassword),code=recoveryCode();
  const [passwordHash,recoveryHash]=await Promise.all([createPasswordHash(validated),createPasswordHash(code)]);
  updateDb(db=>{
    db.userAccounts.admin={...db.userAccounts.admin,passwordHash,recoveryHash,mustChangePassword:false,updatedAt:new Date(now).toISOString()};
    const riwayat=[...(db.security?.adminResetNonces||[]),{nonce:klaim.nonce,at:new Date(now).toISOString(),license_id:klaim.license_id||null}];
    db.security={...db.security,adminResetNonces:riwayat.slice(-50)};
    return db;
  });
  return {recoveryCode:code};
}

/* Admin yang masih dapat masuk boleh membuat kode recovery baru kapan saja - misalnya karena
   kertas catatannya hilang. Password saat ini wajib dimasukkan supaya orang yang kebetulan
   memegang perangkat yang sedang terbuka tidak dapat mengambil alih Admin. */
export async function regenerateAdminRecoveryCode(session,currentPassword){
  if(session?.role!=='admin')throw new Error('Hanya Admin yang dapat membuat kode recovery Admin.');
  await ensureSecurityBootstrap();
  const account=loadDb().userAccounts.admin;
  if(!account?.passwordHash||!await verifyPassword(currentPassword,account.passwordHash))throw new Error('Password saat ini tidak sesuai.');
  const code=recoveryCode();const recoveryHash=await createPasswordHash(code);
  updateDb(db=>{db.userAccounts.admin={...db.userAccounts.admin,recoveryHash,updatedAt:new Date().toISOString()};return db;});
  return {recoveryCode:code};
}

export async function listUserAccounts(session){if(session?.role!=='admin')throw new Error('Hanya Admin yang dapat melihat Data Pengguna.');await ensureSecurityBootstrap();const db=loadDb();return CLASSES.map(classId=>safeAccount(db.userAccounts[teacherKey(classId)]));}
export async function getSecurityStatus(){await ensureSecurityBootstrap();const db=loadDb();return {initialized:Boolean(db.security.initializedAt),adminActivated:Boolean(db.security.ownerActivated&&!db.userAccounts.admin.requiresActivation),teacherCount:CLASSES.filter(classId=>db.userAccounts[teacherKey(classId)]).length,algorithm:db.security.hashAlgorithm};}

export function saveSession(session){sessionStorage.setItem(SESSION_KEY,JSON.stringify(session));}
export function clearSession(){
  /* Sesi di server ikut diputus, bukan hanya jejaknya di browser. Tanpa ini, cookie sesi tetap
     sah sampai kedaluwarsa sendiri sehingga menekan Keluar di laptop bersama tidak benar-benar
     mengeluarkan siapa pun. */
  if(modeLanAktif()){try{keluarLan();}catch{/* server mungkin memang sudah tidak terjangkau */}}
  sessionStorage.removeItem(SESSION_KEY);
}
export function getSession(now=Date.now()){
  try{const session=JSON.parse(sessionStorage.getItem(SESSION_KEY)||'null');if(!session)return null;if(!session.expiresAt||new Date(session.expiresAt).getTime()<=now){clearSession();return null;}const db=loadDb();const account=db.userAccounts[session.accountId];if(!account?.active||(session.role==='admin'&&(!db.security?.ownerActivated||account.requiresActivation))){clearSession();return null;}if(session.guruMapel||akunMapel(account)){if(!session.guruMapel||!akunMapel(account)){clearSession();return null;}const kelas=kelasGuruMapel(account,session.academicYear,session.semester);if(!kelas.length){clearSession();return null;}const classId=kelas.includes(session.classId)?session.classId:kelas[0];const profil=profilGuruMapel(account,classId);return {...session,classId,classIds:kelas,school:getSchoolMaster().name,displayName:profil.name,profile:profil};}const profile=session.role==='admin'?getAdminProfile():getTeacherProfile(session.classId);return {...session,classIds:session.role==='teacher'?linkedTeacherClassIds(session.classId,db):[],school:getSchoolMaster().name,displayName:profile.name,profile};}catch{clearSession();return null;}
}

export function createSessionForTest({role='teacher',classId='1A',semester=SEMESTERS[0],durationMs=SESSION_DURATION_MS}={}){const account={id:role==='admin'?'admin':teacherKey(classId),role,classId:role==='admin'?null:classId,username:role==='admin'?'Admin':`Guru${classId}`,mustChangePassword:false};const session=sessionFor(account,semester);const now=Date.now();return {...session,loggedInAt:new Date(now).toISOString(),expiresAt:new Date(now+durationMs).toISOString()};}
