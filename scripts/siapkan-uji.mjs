/* PERSIAPAN TEST OTOMATIS (v1.5.13).

   Dijalankan otomatis oleh `npm test` (script "pretest"). Isinya sama dengan langkah yang
   dijalankan GitHub sebelum `npm test` di .github/workflows/rilis.yml:
     1. npm ci          - hanya bila folder node_modules belum ada (butuh internet sekali);
     2. npm run build   - membuat folder dist;
     3. cap sync android + cap copy ios - menyalin dist ke proyek Android dan iOS.
   Dengan begitu test yang memeriksa hasil rakitan (dist, aset Android/iOS) dan paket uji lisensi
   tidak lagi gagal di laptop hanya karena persiapannya belum dijalankan.

   Di GitHub (CI=true) langkah ini dilewati karena alur kerja sudah menjalankannya sendiri.
   Capacitor di Windows menulis ulang dua berkas gradle dengan akhir baris berbeda tanpa mengubah
   isinya; berkas itu dikembalikan supaya folder kerja tetap bersih. */
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { GIT } from './cari-git.mjs';

const akar=fileURLToPath(new URL('../',import.meta.url));
const windows=process.platform==='win32';

function jalankan(judul,perintah,argumen){
  console.log(`\n[siapkan-uji] ${judul}`);
  /* npm dan npx di Windows berupa berkas .cmd sehingga butuh shell; node dijalankan langsung
     karena alamatnya bisa mengandung spasi (C:\Program Files\nodejs). */
  const hasil=spawnSync(perintah,argumen,{cwd:akar,stdio:'inherit',shell:windows&&perintah!==process.execPath});
  if(hasil.status!==0){
    console.error(`[siapkan-uji] Gagal: ${judul}.`);
    process.exit(hasil.status||1);
  }
}

if(process.env.CI==='true'||process.env.SIAPKAN_UJI==='0'){
  console.log('[siapkan-uji] Dilewati (CI atau SIAPKAN_UJI=0).');
  process.exit(0);
}

if(!existsSync(new URL('../node_modules/',import.meta.url)))
  jalankan('Memasang paket npm (npm ci), hanya sekali','npm',['ci','--no-audit','--no-fund']);

jalankan('Merakit aplikasi web (dist)',process.execPath,['scripts/build-web.mjs']);
jalankan('Menyalin hasil rakitan ke Android','npx',['cap','sync','android']);
jalankan('Menyalin hasil rakitan ke iOS','npx',['cap','copy','ios']);

/* Kembalikan berkas gradle yang hanya berubah akhir barisnya. */
for(const berkas of ['android/app/capacitor.build.gradle','android/capacitor.settings.gradle']){
  const beda=spawnSync(GIT,['diff','--ignore-cr-at-eol','--quiet','--',berkas],{cwd:akar});
  if(beda.status===0)spawnSync(GIT,['checkout','--',berkas],{cwd:akar,stdio:'ignore'});
}
console.log('[siapkan-uji] Siap. Menjalankan test...\n');
