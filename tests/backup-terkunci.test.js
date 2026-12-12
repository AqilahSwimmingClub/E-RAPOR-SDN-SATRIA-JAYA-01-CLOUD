import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ACADEMIC_YEAR } from '../src/data/constants.js';
import { buildBackup, restoreBackup } from '../src/services/backup.js';
import { isLockedBackup, lockBackup, lockedBackupFilename, readBackupFile, unlockBackup } from '../src/services/backup-lock.js';
import { createStudent } from '../src/services/students.js';
import { loadDb } from '../src/services/storage.js';

/* Cadangan terkunci seperti e-Rapor resmi: isinya tidak terbaca di luar aplikasi, tetapi
   dapat dipulihkan tanpa kata sandi. Cadangan lama (.backup.json) tetap dapat dipulihkan. */

function useMemoryStorage(){const values=new Map();globalThis.localStorage={getItem:key=>values.has(key)?values.get(key):null,setItem:(key,value)=>values.set(key,String(value)),removeItem:key=>values.delete(key),clear:()=>values.clear()};globalThis.sessionStorage=globalThis.localStorage;}
const admin={role:'admin',classId:null,academicYear:ACADEMIC_YEAR,semester:`Ganjil ${ACADEMIC_YEAR}`};
const guru={role:'teacher',classId:'5B',academicYear:ACADEMIC_YEAR,semester:`Ganjil ${ACADEMIC_YEAR}`};
function siapkan(){
  useMemoryStorage();
  createStudent(guru,{nisn:'0012345678',nis:'1001',name:'Siswa Rahasia Alya',gender:'P'});
  return buildBackup(admin);
}

test('Berkas terkunci tidak memuat teks yang dapat dibaca, dan lebih kecil dari teks biasa',async()=>{
  const payload=siapkan();
  const berkas=await lockBackup(payload);
  assert.equal(isLockedBackup(berkas),true);
  const sebagaiTeks=new TextDecoder('latin1').decode(berkas);
  assert.doesNotMatch(sebagaiTeks,/Siswa Rahasia Alya|0012345678|"students"/);
  assert.ok(berkas.length<JSON.stringify(payload,null,2).length/2,'isi dipadatkan');
  assert.equal(lockedBackupFilename('ERAPOR-ADMIN-GANJIL-2026-2027.backup.json'),'ERAPOR-ADMIN-GANJIL-2026-2027.erapor');
});

test('Berkas terkunci dibuka kembali tanpa kata sandi lalu dipulihkan utuh',async()=>{
  const payload=siapkan();
  const berkas=await lockBackup(payload);
  assert.deepEqual(JSON.parse(await unlockBackup(berkas)),payload);
  const dibaca=await readBackupFile({name:'x.erapor',bytes:berkas,text:new TextDecoder().decode(berkas)});
  useMemoryStorage();
  restoreBackup(dibaca,admin);
  assert.ok(Object.values(loadDb().students).some(item=>item.name==='Siswa Rahasia Alya'));
});

test('Dua kali mengunci menghasilkan berkas berbeda (nilai acak), keduanya tetap terbuka',async()=>{
  const payload=siapkan();
  const a=await lockBackup(payload),b=await lockBackup(payload);
  assert.notDeepEqual(a,b);
  assert.equal(await unlockBackup(a),await unlockBackup(b));
});

test('Berkas yang diubah satu bita atau terpotong ditolak dengan pesan jelas',async()=>{
  const berkas=await lockBackup(siapkan());
  const ubah=berkas.slice();ubah[ubah.length-5]^=1;
  await assert.rejects(()=>unlockBackup(ubah),/rusak atau sudah diubah/);
  await assert.rejects(()=>unlockBackup(berkas.slice(0,40)),/rusak atau sudah diubah/);
  await assert.rejects(()=>readBackupFile({bytes:new TextEncoder().encode('bukan apa-apa'),text:'bukan apa-apa'}),/JSON yang valid/);
});

test('Cadangan lama .backup.json tetap dapat dipulihkan',async()=>{
  const payload=siapkan();
  const teks=JSON.stringify(payload,null,2);
  const dibaca=await readBackupFile({name:'lama.backup.json',bytes:new TextEncoder().encode(teks),text:teks});
  assert.deepEqual(dibaca,payload);
});

test('Halaman Backup mengunduh berkas terkunci dan menerima .erapor maupun .json',()=>{
  const source=readFileSync(new URL('../src/pages/settings.js',import.meta.url),'utf8');
  assert.match(source,/lockBackup\(buildBackup\(session\)\)/);
  assert.match(source,/readBackupFile\(file\)/);
  assert.match(source,/accept:'\.erapor,\.json/);
});
