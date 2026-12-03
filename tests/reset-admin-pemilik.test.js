import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { startTestServer, installBrowserEnv } from './helpers/license-server.js';
import { invalidateDbCache, loadDb, updateDb } from '../src/services/storage.js';
import { createPasswordHash, verifyPassword, ensureSecurityBootstrap, regenerateAdminRecoveryCode,
  recoverAdmin, resetAdminWithOwnerCode, createSessionForTest } from '../src/services/auth.js';
import { getInstallationId } from '../src/services/installation.js';

/* LUPA PASSWORD ADMIN DAN KODE RECOVERY SEKALIGUS.

   Pembeli mengirim Kode Perangkat, Owner membuat Kode Reset Admin di Owner Panel, pembeli
   menempelkannya. Diuji di atas server lisensi sungguhan dan verifikasi tanda tangan
   sungguhan (WebCrypto), tanpa tiruan di jalur keputusan. */

const root=new URL('../',import.meta.url);
const read=path=>readFileSync(new URL(path,root),'utf8');
const JAM=60*60*1000;

async function siapkanPerangkat(s){
  installBrowserEnv();invalidateDbCache();
  globalThis.sessionStorage=globalThis.sessionStorage||{getItem:()=>null,setItem:()=>{},removeItem:()=>{}};
  await ensureSecurityBootstrap();
  const passwordHash=await createPasswordHash('PasswordLama123');
  updateDb(db=>{db.userAccounts.admin={...db.userAccounts.admin,passwordHash,recoveryHash:null,requiresActivation:false};
    db.security={...db.security,ownerActivated:true};return db;});
  const [kunci]=await s.buatLisensi();
  const aktivasi=await s.call('/activate',{method:'POST',body:{license_key:kunci.key,installation_id:getInstallationId(),platform:'android'}});
  assert.equal(aktivasi.status,200,'perangkat uji terikat lisensi');
  return kunci;
}

async function mintaKode(s,installation_id=getInstallationId(),token){
  return s.call('/owner/admin-reset',{method:'POST',token:token??await s.ownerToken(),body:{installation_id,reason:'uji'}});
}

test('R1. Owner membuat kode, Admin mereset password, data sekolah utuh, kode recovery baru terbit',async t=>{
  const s=await startTestServer();t.after(()=>s.close());
  await siapkanPerangkat(s);
  updateDb(db=>{db.students={'penanda':{name:'Siswa Tetap Ada'}};return db;});
  const {status,data}=await mintaKode(s);
  assert.equal(status,200,JSON.stringify(data));
  assert.ok(data.code&&data.expires_at);
  /* Kode dari WhatsApp bisa terpotong baris: spasi dan baris baru dibuang otomatis. */
  const terbungkus=data.code.replace(/(.{40})/g,'$1\n ');
  const hasil=await resetAdminWithOwnerCode(terbungkus,'PasswordBaru123',{publicJwk:s.publicJwk});
  assert.match(hasil.recoveryCode,/^[A-Z0-9]{5}(-[A-Z0-9]{5}){3}$/);
  const hash=loadDb().userAccounts.admin.passwordHash;
  assert.equal(await verifyPassword('PasswordBaru123',hash),true,'password baru berlaku');
  assert.equal(await verifyPassword('PasswordLama123',hash),false,'password lama tidak berlaku');
  await recoverAdmin(hasil.recoveryCode,'PasswordKetiga123');
  assert.deepEqual(loadDb().students,{'penanda':{name:'Siswa Tetap Ada'}},'data sekolah tidak tersentuh');
  const riwayat=s.db.prepare("SELECT type FROM license_events WHERE type='ADMIN_RESET_ISSUED'").all();
  assert.equal(riwayat.length,1,'penerbitan kode tercatat di Riwayat');
});

test('R2. Kode yang sama tidak dapat dipakai dua kali',async t=>{
  const s=await startTestServer();t.after(()=>s.close());
  await siapkanPerangkat(s);
  const {data}=await mintaKode(s);
  await resetAdminWithOwnerCode(data.code,'PasswordBaru123',{publicJwk:s.publicJwk});
  await assert.rejects(resetAdminWithOwnerCode(data.code,'PasswordLain123',{publicJwk:s.publicJwk}),/sudah pernah dipakai/);
});

test('R3. Kode kedaluwarsa setelah 24 jam',async t=>{
  const s=await startTestServer();t.after(()=>s.close());
  await siapkanPerangkat(s);
  const {data}=await mintaKode(s);
  await assert.rejects(resetAdminWithOwnerCode(data.code,'PasswordBaru123',{publicJwk:s.publicJwk,now:Date.now()+25*JAM}),/kedaluwarsa/);
});

test('R4. Kode untuk perangkat lain ditolak',async t=>{
  const s=await startTestServer();t.after(()=>s.close());
  await siapkanPerangkat(s);
  const [lain]=await s.buatLisensi();
  const idLain=`inst_${'b'.repeat(32)}`;
  await s.call('/activate',{method:'POST',body:{license_key:lain.key,installation_id:idLain,platform:'windows'}});
  const {data}=await mintaKode(s,idLain);
  await assert.rejects(resetAdminWithOwnerCode(data.code,'PasswordBaru123',{publicJwk:s.publicJwk}),/perangkat lain/);
});

test('R5. Activation Token dan kode palsu tidak dapat dipakai sebagai Kode Reset',async t=>{
  const s=await startTestServer();t.after(()=>s.close());
  await siapkanPerangkat(s);
  const [kunci]=await s.buatLisensi();
  const aktivasi=await s.call('/activate',{method:'POST',body:{license_key:kunci.key,installation_id:`inst_${'e'.repeat(32)}`,platform:'android'}});
  assert.ok(aktivasi.data.activation_token,'Activation Token bertanda tangan sah tersedia');
  await assert.rejects(resetAdminWithOwnerCode(aktivasi.data.activation_token,'PasswordBaru123',{publicJwk:s.publicJwk}),/tidak sah/);
  const {data}=await mintaKode(s);
  const [body,sig]=data.code.split('.');
  const klaim=JSON.parse(Buffer.from(body,'base64url').toString());
  const dipalsukan=`${Buffer.from(JSON.stringify({...klaim,expires_at:'2099-01-01T00:00:00.000Z'})).toString('base64url')}.${sig}`;
  await assert.rejects(resetAdminWithOwnerCode(dipalsukan,'PasswordBaru123',{publicJwk:s.publicJwk}),/tidak sah/);
  await assert.rejects(resetAdminWithOwnerCode('','PasswordBaru123',{publicJwk:s.publicJwk}),/Tempelkan/);
});

test('R6. Hanya Owner yang dapat membuat kode; perangkat tak terikat dan lisensi ditangguhkan ditolak',async t=>{
  const s=await startTestServer();t.after(()=>s.close());
  const kunci=await siapkanPerangkat(s);
  const palsu=await mintaKode(s,getInstallationId(),'token-palsu');assert.equal(palsu.status,401,JSON.stringify(palsu.data));
  const takDikenal=await mintaKode(s,`inst_${'c'.repeat(32)}`);assert.equal(takDikenal.status,404,JSON.stringify(takDikenal.data));
  const kosong=await mintaKode(s,'');assert.equal(kosong.status,400,JSON.stringify(kosong.data));
  const token=await s.ownerToken();
  await s.call(`/owner/licenses/${kunci.id}/suspend`,{method:'POST',token,body:{reason:'uji'}});
  const ditangguhkan=await mintaKode(s);
  assert.equal(ditangguhkan.status,409,JSON.stringify(ditangguhkan.data));assert.match(ditangguhkan.data.error.message,/SUSPENDED/);
});

test('R7. Admin yang masih ingat password dapat membuat kode recovery baru; kode lama tidak berlaku',async t=>{
  const s=await startTestServer();t.after(()=>s.close());
  await siapkanPerangkat(s);
  const admin=createSessionForTest({role:'admin'});
  await assert.rejects(regenerateAdminRecoveryCode(admin,'salah-password'),/tidak sesuai/);
  await assert.rejects(regenerateAdminRecoveryCode(createSessionForTest({role:'teacher',classId:'1A'}),'PasswordLama123'),/Hanya Admin/);
  const pertama=await regenerateAdminRecoveryCode(admin,'PasswordLama123');
  const kedua=await regenerateAdminRecoveryCode(admin,'PasswordLama123');
  await assert.rejects(recoverAdmin(pertama.recoveryCode,'PasswordBaru123'),/tidak sesuai/);
  await recoverAdmin(kedua.recoveryCode,'PasswordBaru123');
});

test('R8. Layar login dan Owner Panel menyediakan jalurnya',()=>{
  const login=read('src/pages/login.js');
  assert.match(login,/Lupa kode recovery juga\?/);
  assert.match(login,/resetAdminWithOwnerCode\(/);
  assert.match(login,/Kode Perangkat/);
  const panel=read('server/public/owner/app.js');
  assert.match(panel,/\['admin-reset','Reset Admin Pembeli'\]/);
  assert.match(panel,/api\('\/owner\/admin-reset'/);
  assert.match(read('src/pages/settings.js'),/Buat Kode Recovery Baru/);
});
