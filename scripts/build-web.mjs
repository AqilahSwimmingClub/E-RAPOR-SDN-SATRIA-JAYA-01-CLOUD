import { access, cp, mkdir, rm } from 'node:fs/promises';
import { basename, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const output=resolve(projectRoot,'dist');
const files=['index.html','manifest.webmanifest','sw.js'];
const directories=['assets','src'];

/* Owner Panel TIDAK ikut ke dalam aplikasi sekolah. Ia tetap tinggal di server/public/owner dan
   hanya disalin apa adanya ke dist/owner supaya Vercel — yang menyajikan Output Directory dist —
   punya berkas nyata untuk rewrite /owner dan /owner/ ke /owner/index.html. Tanpa salinan ini
   rewrite mengarah ke berkas yang tidak ada, dan Vercel menjawab 404 NOT_FOUND. */
/* Halaman publik pemesanan lisensi juga berdiri sendiri: ia bukan bagian dari aplikasi
   sekolah, tidak memerlukan login, dan hanya perlu tersedia sebagai berkas nyata di dist/beli
   supaya rewrite /beli dan /beli/ pada Vercel menemukan halamannya. */
const copiedDirectories=[
  ...directories.map(name=>({from:name,to:name})),
  {from:'server/public/owner',to:'owner'},
  {from:'public/beli',to:'beli'},
];

/* assets/brand berisi berkas master logo beresolusi penuh. Ia hanya bahan baku bagi
   scripts/generate-icons.mjs; seluruh ikon yang dipakai aplikasi sudah dibuat dari sana.
   Menyertakannya hanya menambah beberapa megabyte ke dist dan ke APK tanpa pernah dibuka. */
/* assets/logo-sekolah.png adalah logo sekolah pertama pemakai aplikasi. Aplikasi tidak pernah
   menampilkannya (setiap sekolah mengunggah logonya sendiri), jadi tidak ikut ke APK/EXE agar
   paket untuk sekolah lain tidak membawa identitas sekolah tersebut (v1.4.74). */
const excludedPaths=[resolve(projectRoot,'assets','brand'),resolve(projectRoot,'assets','logo-sekolah.png')];
const isCopied=source=>!excludedPaths.some(path=>source===path||source.startsWith(`${path}/`));

if(dirname(output)!==projectRoot||basename(output)!=='dist')throw new Error('Target build web tidak aman.');
for(const entry of [...files,...copiedDirectories.map(item=>item.from)])await access(resolve(projectRoot,entry));
await access(resolve(projectRoot,'server/public/owner/index.html'));
await access(resolve(projectRoot,'public/beli/index.html'));
await rm(output,{recursive:true,force:true});
await mkdir(output,{recursive:true});
for(const file of files)await cp(resolve(projectRoot,file),resolve(output,file));
for(const {from,to} of copiedDirectories)
  await cp(resolve(projectRoot,from),resolve(output,to),{recursive:true,filter:isCopied});
console.log(`Web build siap: ${output}`);
