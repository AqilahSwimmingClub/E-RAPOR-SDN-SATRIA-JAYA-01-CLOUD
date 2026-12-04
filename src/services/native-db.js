/* DATABASE ANDROID DI BERKAS MILIK APLIKASI (v1.4.13).

   Sebelumnya seluruh database e-Rapor di tablet tinggal di localStorage WebView, yang batasnya
   hanya sekitar 5 MB - berapa pun kapasitas tablet. Logo, foto siswa, dan nilai satu tahun
   pelajaran dapat melampauinya, lalu penyimpanan ditolak ("exceeded the quota").

   Sejak rilis ini APK menyediakan jembatan `NativeDb` yang menyimpan database ke berkas di
   folder data aplikasi (bukan galeri/Unduhan, tidak terlihat aplikasi lain). Batasnya kini
   ruang kosong tablet itu sendiri.

   PROTOKOL JEMBATAN (dibuat sederhana dan tidak pernah melempar dari Java):
     NativeDb.read()      -> "ADA:<isi>" | "KOSONG" | "GAGAL:<pesan>"
     NativeDb.write(raw)  -> "OK" | "PENUH:<pesan>" | "GAGAL:<pesan>"
     NativeDb.discard()   -> "OK" | "GAGAL:<pesan>"   (hanya dipakai bila pemindahan gagal)
   Penulisan di Java bersifat atomik: berkas sementara -> fsync -> versi lama disimpan sebagai
   .bak -> berkas sementara menggantikan berkas utama.

   PEMINDAHAN DATA LAMA, SEKALI SAJA:
     1. Bila berkas aplikasi sudah berisi, itulah sumber kebenaran.
     2. Bila masih kosong dan localStorage berisi database lama, isinya ditulis ke berkas,
        lalu DIBACA ULANG dan dibandingkan karakter per karakter.
     3. Hanya bila sama persis, berkas aplikasi dipakai. Bila tidak, berkas dibuang dan aplikasi
        tetap memakai localStorage seperti versi sebelumnya - tidak ada data yang hilang dan
        guru tetap dapat bekerja; pemindahan dicoba lagi saat aplikasi dibuka berikutnya.
   Data lama di localStorage TIDAK dihapus dan TIDAK ditulisi lagi: ia tetap ada sebagai
   cadangan terakhir.

   Lisensi, Installation ID, dan pengaturan kecil lain tetap di localStorage seperti biasa. */

export const KUNCI_STATUS_PEMINDAHAN='erapor_android_file_db_v1';

let memori={siap:false,raw:null,gagal:null};
export function lupakanNativeDb(){memori={siap:false,raw:null,gagal:null};}

function jembatan(){
  const n=globalThis.NativeDb;
  return n&&typeof n.read==='function'&&typeof n.write==='function'?n:null;
}

function galat(pesan){
  const error=new Error(pesan);
  error.penyimpananAplikasi=true;
  return error;
}

function bacaBerkas(n){
  const hasil=String(n.read()??'KOSONG');
  if(hasil.startsWith('ADA:'))return {ada:true,raw:hasil.slice(4)};
  if(hasil==='KOSONG')return {ada:false,raw:null};
  throw galat(`Database di berkas aplikasi tidak dapat dibaca: ${hasil.replace(/^GAGAL:/,'')}`);
}

function catatStatus(status){
  try{globalThis.localStorage?.setItem(KUNCI_STATUS_PEMINDAHAN,JSON.stringify({...status,at:new Date().toISOString()}));}catch{}
}

export function statusPemindahanAndroid(){
  try{return JSON.parse(globalThis.localStorage?.getItem(KUNCI_STATUS_PEMINDAHAN)||'null');}catch{return null;}
}

function siapkan(kunci){
  if(memori.siap)return;
  const n=jembatan();
  const berkas=bacaBerkas(n);
  if(berkas.ada&&berkas.raw.trim()){memori={siap:true,raw:berkas.raw,gagal:null};return;}
  let lama=null;
  try{lama=globalThis.localStorage?.getItem?.(kunci)??null;}catch{lama=null;}
  if(typeof lama!=='string'||!lama.trim()){
    /* Instalasi baru: belum ada apa pun untuk dipindahkan. */
    memori={siap:true,raw:null,gagal:null};
    catatStatus({status:'BARU'});
    return;
  }
  const tulis=String(n.write(lama));
  let terbaca=null;
  if(tulis==='OK'){try{terbaca=bacaBerkas(n).raw;}catch{terbaca=null;}}
  if(tulis!=='OK'||terbaca!==lama){
    try{n.discard?.();}catch{}
    const alasan=tulis!=='OK'?tulis.replace(/^(GAGAL|PENUH):/,''):'isi berkas tidak sama persis dengan data lama';
    memori={siap:true,raw:null,gagal:alasan};
    catatStatus({status:'GAGAL',alasan,bytes:lama.length});
    return;
  }
  memori={siap:true,raw:lama,gagal:null};
  catatStatus({status:'DIPINDAHKAN',bytes:lama.length});
}

/* Aktif bila APK menyediakan jembatan dan pemindahan (bila diperlukan) berhasil. Bila
   pemindahan gagal, aplikasi tetap memakai localStorage seperti versi sebelumnya. */
export function penyimpananAndroidAktif(kunci){
  if(!jembatan())return false;
  siapkan(kunci);
  return !memori.gagal;
}

/* Hanya aplikasi ini yang menulis berkasnya (satu WebView, satu proses), jadi isi terakhir
   cukup dipegang di memori: berkas tidak perlu dibaca ulang lewat jembatan setiap loadDb. */
export function bacaRawAndroid(){return memori.raw;}

export function tulisRawAndroid(raw){
  const hasil=String(jembatan().write(raw));
  if(hasil==='OK'){memori.raw=raw;return raw;}
  if(hasil.startsWith('PENUH:'))
    throw galat('Memori tablet penuh, perubahan ini BELUM tersimpan (data lama tetap aman). Kosongkan sebagian ruang penyimpanan tablet, lalu coba simpan lagi.');
  throw galat(`Perubahan BELUM tersimpan (data lama tetap aman): ${hasil.replace(/^GAGAL:/,'')}`);
}
