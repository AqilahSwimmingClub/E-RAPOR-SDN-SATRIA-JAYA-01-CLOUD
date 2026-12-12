'use strict';

/* MEMBUKA e-RAPOR DI BROWSER.

   e-Rapor Windows tidak punya jendela sendiri: antarmukanya dibuka di browser bawaan Windows
   lewat shell.openExternal. Itu tetap jalan PERTAMA dan utama - browser pilihan pengguna
   yang dipakai, tidak ada browser yang dipaksakan.

   Laporan pemilik v1.5.4: pada laptop yang pengaturan "Default apps"-nya rusak (tidak ada
   aplikasi untuk alamat http), shell.openExternal GAGAL. Dulu kegagalan itu ikut menggagalkan
   peluncuran sehingga aplikasi menutup diri diam-diam - setelah dipasang tidak ada apa pun
   yang terbuka. Sekarang, HANYA BILA browser bawaan gagal dibuka:
     1. dicoba browser yang memang terpasang (Chrome, Edge, lalu Firefox) dengan alamat lokal
        e-Rapor sebagai satu-satunya argumen;
     2. bila tidak ada satu pun, ditampilkan pesan berisi alamat beserta tombol Salin Alamat.
   Fungsi ini tidak pernah melempar, sehingga aplikasi dan server lokal tetap berjalan. */

const path=require('node:path');

const BROWSER=[
  ['Google','Chrome','Application','chrome.exe'],
  ['Microsoft','Edge','Application','msedge.exe'],
  ['Mozilla Firefox','firefox.exe'],
];

function kandidatBrowser(env={}){
  const akar=[env.ProgramFiles,env['ProgramFiles(x86)'],env.LOCALAPPDATA].filter(Boolean);
  const daftar=[];
  for(const bagian of BROWSER)for(const dasar of akar)daftar.push(path.win32.join(dasar,...bagian));
  return [...new Set(daftar)];
}

/* Laporan pemilik v1.5.5: pada laptop yang sama, Windows MELAPORKAN berhasil membuka alamat
   padahal tidak ada browser yang terbuka. Karena itu keberhasilan tidak lagi dipercaya dari
   jawaban Windows, melainkan dari kenyataan: server lokal mencatat kapan halaman e-Rapor
   benar-benar diminta browser. Bila dalam batas waktu tidak ada browser yang membukanya,
   cadangan dijalankan. Batasnya longgar (15 detik) karena browser di laptop lama bisa lambat
   terbuka pertama kali; paling buruk muncul satu tab tambahan, tidak pernah nol. */
async function tungguHalaman(sudahDibuka,batasMs,jedaMs,tidur){
  for(let lewat=0;lewat<batasMs;lewat+=jedaMs){
    if(sudahDibuka())return true;
    await tidur(jedaMs);
  }
  return sudahDibuka();
}

const tidurBawaan=ms=>new Promise(selesai=>setTimeout(selesai,ms));

async function bukaAlamat(url,{bukaDefault,ada,jalankan,env,tampilkanPesan,sudahDibuka=null,batasMs=15000,jedaMs=500,tidur=tidurBawaan}){
  let defaultBerhasil=false;
  try{await bukaDefault();defaultBerhasil=true;}catch{/* lanjut ke cadangan */}
  if(defaultBerhasil){
    if(!sudahDibuka)return {cara:'default'};
    try{if(await tungguHalaman(sudahDibuka,batasMs,jedaMs,tidur))return {cara:'default'};}
    catch{return {cara:'default'};}
  }
  for(const exe of kandidatBrowser(env)){
    try{
      if(!ada(exe))continue;
      const anak=jalankan(exe,[url],{detached:true,stdio:'ignore',windowsHide:false});
      anak?.on?.('error',()=>{});
      anak?.unref?.();
      return {cara:'browser',exe};
    }catch{/* coba browser berikutnya */}
  }
  try{await tampilkanPesan(url);}catch{/* pesan pun gagal: aplikasi tetap berjalan di tray */}
  return {cara:'pesan'};
}

module.exports={bukaAlamat,kandidatBrowser,tungguHalaman};
