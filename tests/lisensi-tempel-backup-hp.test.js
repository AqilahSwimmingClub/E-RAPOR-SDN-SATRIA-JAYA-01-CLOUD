/* Laporan pemilik dari HP (v1.5.70):
   1. License Key yang disalin lalu ditempel tidak masuk semua: isian sudah berisi "ERAPOR-",
      lalu kunci utuh "ERAPOR-XXXX-XXXX-XXXX" ditempel di belakangnya, sehingga ERAPOR-nya dobel
      dan 6 huruf terakhir kunci terpotong.
   2. Isian bawaan "ERAPOR-" tidak bisa dihapus: setiap kali dihapus langsung muncul lagi (dan
      menghapus satu huruf malah menjadi "ERAPOR-ERAP-O").
   3. File backup .erapor dari tablet tidak bisa dipilih di HP: pemilih berkas Android membuang
      ekstensi .erapor karena tidak ada di daftar MIME-nya. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { formatLicenseKeyInput } from '../src/services/license.js';
import { pickFile } from '../src/services/file-io.js';
import { lockBackup, readBackupFile, unlockBackup } from '../src/services/backup-lock.js';

const KUNCI='ERAPOR-ABCD-EFGH-JKMN';

test('Menempel kunci utuh di belakang awalan bawaan ERAPOR- tidak memotong kunci',()=>{
  assert.equal(formatLicenseKeyInput(`ERAPOR-${KUNCI}`),KUNCI);
  assert.equal(formatLicenseKeyInput(`ERAPOR-${KUNCI} `),KUNCI);
  assert.equal(formatLicenseKeyInput(KUNCI),KUNCI);
  assert.equal(formatLicenseKeyInput(KUNCI.toLowerCase()),KUNCI);
  assert.equal(formatLicenseKeyInput('ABCDEFGHJKMN'),KUNCI);
  assert.equal(formatLicenseKeyInput('ERAPOR-ABCD EFGH JKMN'),KUNCI);
  /* disalin dari pesan WhatsApp yang ikut teks lain */
  assert.equal(formatLicenseKeyInput(`ERAPOR-License Key Anda: ${KUNCI}`),KUNCI);
  /* kunci lama ditimpa kunci baru yang ditempel di belakangnya */
  assert.equal(formatLicenseKeyInput('ERAPOR-2222-3333-4444ERAPOR-ABCD-EFGH-JKMN'),KUNCI);
});

test('Isian License Key dapat dihapus sampai kosong',()=>{
  assert.equal(formatLicenseKeyInput(''),'');
  assert.equal(formatLicenseKeyInput('E'),'E');
  assert.equal(formatLicenseKeyInput('ERAP'),'ERAP');
  assert.equal(formatLicenseKeyInput('ERAPO'),'ERAPO');
  assert.equal(formatLicenseKeyInput('ERAPOR'),'ERAPOR');
  assert.equal(formatLicenseKeyInput('ERAPOR-A'),'ERAPOR-A');
  assert.equal(formatLicenseKeyInput('ERAPOR-ABCD-EFGH-JKMNPQ'),KUNCI,'tetap dibatasi 12 huruf');
});

test('Halaman aktivasi tetap memakai formatter dan menjaga posisi kursor',()=>{
  const halaman=readFileSync(new URL('../src/pages/license-activation.js',import.meta.url),'utf8');
  assert.match(halaman,/input\.value=rapi/);
  assert.match(halaman,/setSelectionRange\(tujuan,tujuan\)/);
});

function pasangDom(userAgent){
  const dibuat=[];
  const lama={document:globalThis.document,navigator:Object.getOwnPropertyDescriptor(globalThis,'navigator')};
  globalThis.document={createElement(){const el={type:'',accept:'',hidden:false,files:null,remove(){},click(){queueMicrotask(()=>el.oncancel?.());}};dibuat.push(el);return el;},body:{append(){}}};
  Object.defineProperty(globalThis,'navigator',{value:{userAgent},configurable:true});
  return {dibuat,pulihkan(){globalThis.document=lama.document;if(lama.navigator)Object.defineProperty(globalThis,'navigator',lama.navigator);else delete globalThis.navigator;}};
}

test('Di Android pemilih berkas backup menampilkan semua berkas agar .erapor bisa dipilih',async()=>{
  const dom=pasangDom('Mozilla/5.0 (Linux; Android 14; HP) AppleWebKit/537.36 Chrome/131 Mobile');
  try{
    assert.equal(await pickFile({accept:'.erapor,.json,.backup.json,application/json'}),null);
    assert.equal(dom.dibuat[0].accept,'*/*');
    /* pilihan berkas lain (Excel) tidak diubah */
    await pickFile({accept:'.xlsx,application/vnd.ms-excel'});
    assert.equal(dom.dibuat[1].accept,'.xlsx,application/vnd.ms-excel');
  }finally{dom.pulihkan();}
});

test('Di komputer/browser biasa filter berkas backup tetap seperti semula',async()=>{
  const dom=pasangDom('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131');
  try{
    await pickFile({accept:'.erapor,.json,.backup.json,application/json'});
    assert.equal(dom.dibuat[0].accept,'.erapor,.json,.backup.json,application/json');
  }finally{dom.pulihkan();}
});

test('Backup .erapor dari perangkat lain terbaca; berkas yang salah ditolak dengan pesan jelas',async()=>{
  const muatan={app:'E-Rapor SD',isi:'contoh'};
  const bita=await lockBackup(muatan);
  /* kuncinya bawaan aplikasi, bukan milik perangkat: cukup dibuka ulang di "perangkat" lain */
  assert.deepEqual(JSON.parse(await unlockBackup(bita)),muatan);
  await assert.rejects(readBackupFile({name:'foto.jpg',bytes:new Uint8Array([0xff,0xd8,0xff,0x00])}),/bukan file backup e-Rapor/);
});

test('Pemulihan Backup memakai pickFile yang menerima .erapor',()=>{
  const halaman=readFileSync(new URL('../src/pages/settings.js',import.meta.url),'utf8');
  assert.match(halaman,/pickFile\(\{accept:'\.erapor,/);
});
