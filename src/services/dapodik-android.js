/* JEMBATAN DAPODIK UNTUK APLIKASI ANDROID (v1.5.7, disatukan v1.5.8).

   Bentuknya sama dengan jembatan Windows (getConfig, saveConfig, clearConfig, test, pull,
   push, discover), sehingga halaman Dapodik tidak perlu tahu sedang berjalan di mana. Token
   Dapodik hanya diserahkan sekali ke native saat disimpan; native tidak pernah mengembalikannya.

   v1.5.8: aturan Dapodik diambil dari src/services/dapodik-protokol.js, berkas yang SAMA
   dengan yang dipakai aplikasi Windows, sehingga hasil tarik dan kirim keduanya identik. Di
   sini hanya "kabel" Android: DapodikInti.java (lewat NativeDapodik) memeriksa alamat,
   menyisipkan token, dan membuka sambungan. */

import { createDapodikProtocol } from './dapodik-protokol.js';

function bacaJson(teks,cadangan='Jawaban aplikasi Android tidak dapat dibaca.'){
  try{return JSON.parse(String(teks));}
  catch{throw new Error(cadangan);}
}

function hasilAtauGalat(teks){
  const isi=bacaJson(teks);
  if(isi?.error)throw new Error(String(isi.error));
  return isi;
}

export function createAndroidDapodikBridge({native=globalThis.NativeDapodik,jedaMs=250,batasMs=120000,tidur=ms=>new Promise(selesai=>setTimeout(selesai,ms))}={}){
  let nomor=0;

  /* Native mengerjakan permintaan di thread latar; jawabannya diambil berkala lewat ambil(id). */
  async function tunggu(id,ambil,batas){
    for(let lewat=0;lewat<=batas;lewat+=jedaMs){
      let teks='MENUNGGU';
      try{teks=String(ambil(id));}catch{return null;}
      if(teks!=='MENUNGGU')return teks;
      await tidur(jedaMs);
    }
    return undefined;
  }

  async function kirimMentah(method,endpoint,body){
    const id=`d${Date.now()}-${++nomor}`;
    try{native.kirim(id,method,endpoint,body||'');}
    catch{return {error:'Permintaan ke Dapodik gagal. Coba lagi.'};}
    const teks=await tunggu(id,kode=>native.ambil(kode),batasMs);
    if(teks===null)return {error:'Permintaan ke Dapodik gagal. Coba lagi.'};
    if(teks===undefined)return {error:'Dapodik tidak menjawab tepat waktu. Pastikan aplikasi Dapodik sedang berjalan.'};
    return bacaJson(teks,'Jawaban Dapodik tidak dapat dibaca.');
  }

  /* Cari Dapodik di Jaringan: native hanya mencoba membuka port pada alamat privat. */
  async function cobaPort(host,port,ms){
    if(typeof native.cobaPort!=='function')return false;
    const id=`p${Date.now()}-${++nomor}`;
    try{native.cobaPort(id,String(host),Number(port),Number(ms));}catch{return false;}
    return (await tunggu(id,kode=>native.ambilPort(kode),Number(ms)+3000))==='true';
  }
  function alamatLokal(){
    try{const daftar=JSON.parse(String(native.alamatLokal()));return Array.isArray(daftar)?daftar.map(String):[];}
    catch{return [];}
  }

  const protokol=createDapodikProtocol({kirimMentah,alamatLokal,cobaPort});
  const konfigurasi=()=>hasilAtauGalat(native.loadPublic());

  return {
    platform:()=>({available:true,platform:'android',reason:''}),
    getConfig:async()=>konfigurasi(),
    saveConfig:async(input={})=>hasilAtauGalat(native.save(String(input.baseUrl||''),String(input.npsn||''),String(input.semesterId||''),String(input.token||''))),
    clearConfig:async()=>hasilAtauGalat(native.clear()),
    test:async()=>protokol.test(konfigurasi()),
    pull:async(opsi)=>protokol.pull(konfigurasi(),opsi||{}),
    push:async(payload,kemajuan)=>protokol.push(konfigurasi(),payload||{},kemajuan),
    /* Di HP, uji port berjalan lewat native; 32 sekaligus supaya tidak membebani HP. */
    discover:async()=>protokol.discover({concurrency:32})
  };
}
