/* JEMBATAN DAPODIK UNTUK APLIKASI ANDROID (v1.5.7).

   Bentuknya sama dengan jembatan Windows (getConfig, saveConfig, clearConfig, test, pull,
   push), sehingga halaman Dapodik tidak perlu tahu sedang berjalan di mana. Token Dapodik
   hanya diserahkan sekali ke native saat disimpan; native tidak pernah mengembalikannya. */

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
  async function kirimMentah(method,endpoint,body){
    const id=`d${Date.now()}-${++nomor}`;
    try{native.kirim(id,method,endpoint,body||'');}
    catch{return {error:'Permintaan ke Dapodik gagal. Coba lagi.'};}
    for(let lewat=0;lewat<=batasMs;lewat+=jedaMs){
      let teks='MENUNGGU';
      try{teks=String(native.ambil(id));}catch{return {error:'Permintaan ke Dapodik gagal. Coba lagi.'};}
      if(teks!=='MENUNGGU')return bacaJson(teks,'Jawaban Dapodik tidak dapat dibaca.');
      await tidur(jedaMs);
    }
    return {error:'Dapodik tidak menjawab tepat waktu. Pastikan aplikasi Dapodik sedang berjalan.'};
  }

  const protokol=createDapodikProtocol({kirimMentah});
  const konfigurasi=()=>hasilAtauGalat(native.loadPublic());

  return {
    platform:()=>({available:true,platform:'android',reason:''}),
    getConfig:async()=>konfigurasi(),
    saveConfig:async(input={})=>hasilAtauGalat(native.save(String(input.baseUrl||''),String(input.npsn||''),String(input.semesterId||''),String(input.token||''))),
    clearConfig:async()=>hasilAtauGalat(native.clear()),
    test:async()=>protokol.test(konfigurasi()),
    pull:async()=>protokol.pull(konfigurasi()),
    push:async(payload)=>protokol.push(konfigurasi(),payload||{})
  };
}
