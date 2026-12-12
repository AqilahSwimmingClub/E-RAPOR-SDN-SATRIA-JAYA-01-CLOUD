import { parseBackupText } from './backup.js';

/* CADANGAN TERKUNCI (mengikuti e-Rapor resmi): isi cadangan dipadatkan lalu dikunci, sehingga
   berkasnya tidak dapat dibaca atau diubah di luar aplikasi. Kuncinya bawaan aplikasi, jadi
   pemulihan tidak meminta kata sandi dan berkas dapat dipulihkan di perangkat mana pun yang
   memakai aplikasi ini.

   Susunan berkas .erapor:
     8 bita  penanda "ERAPORX1"
     1 bita  cara padat: 1 = gzip, 0 = tanpa padat
     12 bita nilai acak (IV)
     sisanya isi terkunci AES-GCM. AES-GCM sekaligus menolak berkas yang diubah satu bita pun.

   Berkas cadangan lama (.backup.json, teks biasa) tetap diterima saat Pulihkan. */

export const LOCKED_BACKUP_EXTENSION='.erapor';
const MAGIC=new TextEncoder().encode('ERAPORX1');
const KUNCI_BAWAAN='e-Rapor SDN Satria Jaya 01 | cadangan terkunci | v1';
let kunciCache=null;

function cryptoApi(){
  const api=globalThis.crypto?.subtle;
  if(!api)throw new Error('Perangkat ini tidak mendukung penguncian cadangan.');
  return api;
}
async function kunci(){
  if(!kunciCache){
    const api=cryptoApi();
    const bahan=await api.digest('SHA-256',new TextEncoder().encode(KUNCI_BAWAAN));
    kunciCache=await api.importKey('raw',bahan,{name:'AES-GCM'},false,['encrypt','decrypt']);
  }
  return kunciCache;
}
async function olah(bytes,stream){
  const hasil=new Response(new Blob([bytes]).stream().pipeThrough(stream));
  return new Uint8Array(await hasil.arrayBuffer());
}
const bisaPadat=()=>typeof globalThis.CompressionStream==='function'&&typeof globalThis.DecompressionStream==='function';

function asBytes(data){
  if(data instanceof Uint8Array)return data;
  if(data instanceof ArrayBuffer)return new Uint8Array(data);
  if(ArrayBuffer.isView(data))return new Uint8Array(data.buffer,data.byteOffset,data.byteLength);
  return null;
}

export function isLockedBackup(data){
  const bytes=asBytes(data);
  return Boolean(bytes&&bytes.length>MAGIC.length&&MAGIC.every((value,index)=>bytes[index]===value));
}

/* payload cadangan (hasil buildBackup) -> bita berkas .erapor */
export async function lockBackup(payload){
  const polos=new TextEncoder().encode(JSON.stringify(payload));
  const padat=bisaPadat();
  const isi=padat?await olah(polos,new CompressionStream('gzip')):polos;
  const iv=globalThis.crypto.getRandomValues(new Uint8Array(12));
  const terkunci=new Uint8Array(await cryptoApi().encrypt({name:'AES-GCM',iv},await kunci(),isi));
  const berkas=new Uint8Array(MAGIC.length+1+iv.length+terkunci.length);
  berkas.set(MAGIC,0);berkas[MAGIC.length]=padat?1:0;berkas.set(iv,MAGIC.length+1);berkas.set(terkunci,MAGIC.length+1+iv.length);
  return berkas;
}

/* bita berkas .erapor -> teks cadangan asli */
export async function unlockBackup(data){
  const bytes=asBytes(data);
  if(!isLockedBackup(bytes))throw new Error('Berkas ini bukan cadangan terkunci e-Rapor.');
  const cara=bytes[MAGIC.length];
  const iv=bytes.subarray(MAGIC.length+1,MAGIC.length+13);
  let isi;
  try{isi=new Uint8Array(await cryptoApi().decrypt({name:'AES-GCM',iv},await kunci(),bytes.subarray(MAGIC.length+13)));}
  catch{throw new Error('Berkas cadangan rusak atau sudah diubah di luar aplikasi, sehingga tidak dapat dibuka.');}
  if(cara===1){
    if(!bisaPadat())throw new Error('Perangkat ini tidak dapat membuka cadangan yang dipadatkan.');
    isi=await olah(isi,new DecompressionStream('gzip'));
  }else if(cara!==0)throw new Error('Versi cadangan terkunci tidak dikenal.');
  return new TextDecoder().decode(isi);
}

/* Dipakai saat Pulihkan: menerima berkas terkunci (.erapor) maupun cadangan lama (.backup.json). */
export async function readBackupFile(file){
  const bytes=asBytes(file?.bytes)||asBytes(file?.arrayBuffer);
  if(bytes&&isLockedBackup(bytes))return parseBackupText(await unlockBackup(bytes));
  const teks=typeof file?.text==='string'?file.text:(bytes?new TextDecoder().decode(bytes):'');
  return parseBackupText(teks);
}

export function lockedBackupFilename(plainName){
  return String(plainName||'ERAPOR.backup.json').replace(/\.backup\.json$/i,'')+LOCKED_BACKUP_EXTENSION;
}
