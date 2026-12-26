/* Nama cache diikat pada versi aplikasi. WAJIB dinaikkan setiap rilis, dan sudah dijaga test
   agar selalu sama dengan APP_VERSION-VERSION_CODE pada src/data/version.js.

   Sebelumnya nama cache tetap dan seluruh aset diambil cache-first, sehingga setelah APK
   diperbarui WebView masih menjalankan JavaScript lama dari cache dan revisi baru tidak
   pernah muncul. Kini kode aplikasi diambil network-first supaya berkas dari APK terbaru
   selalu menang, sedangkan aset berat tetap cache-first agar offline tetap ringan. */
const APP_CACHE_VERSION='1.5.68-207';
const CACHE=`erapor-satria-${APP_CACHE_VERSION}`;
const OFFLINE_SHELL='./index.html';
const APP_SHELL=[
  './','./index.html','./manifest.webmanifest',
  './assets/app-icon-192.png','./assets/app-icon-512.png','./assets/fahmi-djawas.jpg','./assets/vendor/xlsx.mjs',
  './assets/logo-tut-wuri-handayani.png','./assets/logo-kabupaten-bekasi.png',
  './src/styles/app.css','./src/styles/tema.css','./src/styles/retro.css','./src/styles/kaca-embun.css','./src/styles/masuk-belah-sorot.css','./src/styles/bentuk-tombol.css','./src/ui/menu-retro.js','./src/ui/ikon-jendela.js','./assets/fonts/vt323-latin.woff2','./src/data/themes.js','./src/services/theme.js','./src/ui/theme-picker.js','./src/ui/tombol-tek.js','./src/ui/sejajar-menu.js','./src/ui/panduan-menu.js','./src/ui/animasi-verifikasi.js','./src/ui/lihat-sandi.js','./assets/animasi/verifikasi-masuk.mp4','./assets/animasi/karakter-tarik.webp','./src/ui/image-cropper.js',
  './assets/tema/sakura.svg','./assets/tema/malam.svg','./assets/tema/pantai.svg','./assets/tema/sekolah.svg','./assets/tema/angkasa.svg','./assets/tema/hutan.svg','./assets/tema/batik.svg',
  './assets/tema/peta.svg','./assets/tema/kibor.svg','./assets/tema/citacita.svg','./assets/tema/danau.svg','./assets/tema/pondok.svg','./assets/tema/sains.svg','./assets/tema/kimia.svg','./assets/tema/matematika.svg','./assets/tema/papantulis.svg','./assets/tema/coretan.svg','./assets/tema/doodle.svg','./assets/tema/biruilmu.svg','./assets/tema/purnama.svg','./assets/tema/negeri.svg',
  './src/app.js','./src/core/router.js','./src/data/constants.js','./src/data/navigation.js','./src/data/version.js','./src/data/activity-description.js','./src/data/app-identity.js','./src/data/license-config.js','./src/data/payment-config.js','./src/data/cocurricular.js','./src/data/extracurricular-defaults.js','./src/data/intracurricular-defaults.js','./src/data/curriculum-cp.js','./src/data/curriculum-cp-naskah.js','./src/data/cp-naskah-046-agama-pancasila.js','./src/data/cp-naskah-046-bahasa-matematika.js','./src/data/cp-naskah-046-lainnya.js','./src/data/cp-naskah-046-koding.js','./src/data/cp-naskah-sunda.js','./src/data/learning-objective-defaults.js','./src/data/version-compare.js','./src/data/update-config.js',
  './src/ui/dom.js','./src/ui/icons.js','./src/ui/mapel-aktif.js','./src/ui/layout.js','./src/ui/digital-gauge.js',
  './src/pages/assessment.js','./src/pages/attendance.js','./src/pages/class-overview.js','./src/pages/cocurricular-input.js','./src/pages/completeness.js','./src/pages/extracurricular-input.js','./src/pages/intracurricular-input.js',
  './src/pages/activation.js','./src/pages/admin-status.js','./src/pages/attitudes.js','./src/pages/cocurricular.js','./src/pages/intracurricular.js','./src/pages/dapodik.js',
  './src/pages/dashboard.js','./src/pages/login.js','./src/pages/objectives.js','./src/pages/tp-semester-ui.js','./src/pages/placeholder.js','./src/pages/license-activation.js','./src/pages/references.js','./src/pages/school-setup.js','./src/pages/student-handover.js','./src/pages/about-updates.js','./src/pages/lan-server.js',
  './src/pages/print.js','./src/pages/profile.js','./src/pages/progress.js','./src/pages/reports.js',
  './src/pages/settings.js','./src/pages/students.js','./src/pages/transcript.js','./src/pages/transcript-admin.js','./src/pages/graduation-print.js','./src/pages/users.js','./src/pages/guru-mapel-admin.js','./src/pages/weights.js',
  './src/services/admin-status.js','./src/services/analytics.js','./src/services/assessment.js','./src/services/assessment-bulk.js','./src/services/assessment-import.js','./src/services/attendance.js','./src/services/attitudes.js','./src/services/auth.js',
  './src/services/backup.js','./src/services/cocurricular.js','./src/services/completeness.js','./src/services/descriptions.js','./src/services/documents.js','./src/services/dapodik-adapter.js','./src/services/dapodik-sync.js','./src/services/dapodik-bridge.js','./src/services/dapodik-android.js','./src/services/dapodik-protokol.js','./src/services/backup-lock.js','./src/services/intracurricular.js',
  './src/services/mapping.js','./src/services/admin-readiness.js','./src/services/admin-first-setup.js','./src/services/installation.js','./src/services/device-identity.js','./src/services/student-handover.js','./src/services/license.js','./src/services/master.js','./src/services/objectives.js','./src/services/learning-objectives.js','./src/services/updates.js','./src/services/report.js',
  './src/services/owner-activation.js','./src/services/print-settings.js','./src/services/surat-pindah.js','./src/services/publications.js','./src/services/references.js','./src/services/report-bulk.js','./src/services/report-rubric.js',
  './src/services/report-import.js','./src/services/ketercapaian-tp.js','./src/services/dasbor-guru-mapel.js','./src/services/snapshots.js','./src/services/migrations.js','./src/services/seed.js','./src/services/storage.js','./src/services/db-backend.js','./src/services/native-db.js','./src/services/lan-client.js','./src/services/lan-admin.js','./src/services/qr.js','./src/services/students.js',
  './src/services/objective-summary.js','./src/services/cp-descriptions.js','./src/services/cp-butir.js','./src/services/tp-semester.js','./src/services/cp-attainment.js','./src/services/cp-evidence.js','./src/services/guru-mapel-tugas.js','./src/services/guru-mapel.js','./src/services/katrol.js','./src/data/cp-butir-defaults.js','./src/data/tp-bawaan.js','./src/services/subjects.js','./src/services/teacher-assignments.js','./src/services/transcript.js','./src/services/transcript-admin.js','./src/services/graduation-documents.js','./src/services/excel.js','./src/services/file-io.js','./src/services/berkas-masuk.js','./src/services/logo-transparan.js','./src/services/print-service.js','./src/services/kaki-rapor.js','./src/services/format-deskripsi.js','./src/services/alur-rapor.js','./src/services/leger-layout.js','./src/data/owner-verifier.js'
];

const SWAPPABLE_ASSETS=['/assets/login-background.webp','/assets/app-background.webp','/assets/logo-tut-wuri-handayani.png','/assets/logo-kabupaten-bekasi.png'];
function isSwappableAsset(url){const path=new URL(url).pathname;return SWAPPABLE_ASSETS.some(name=>path.endsWith(name));}

function isAppCode(url){return /\.(?:js|mjs|css|html|webmanifest)$/i.test(new URL(url).pathname);}
async function cacheFirst(request){const cached=await caches.match(request);if(cached)return cached;try{const response=await fetch(request);if(response.ok)(await caches.open(CACHE)).put(request,response.clone());return response;}catch{return new Response('Aset tidak tersedia saat offline.',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}});}}
async function networkFirst(request){try{const response=await fetch(request);if(response.ok)(await caches.open(CACHE)).put(request,response.clone());return response;}catch{const cached=await caches.match(request);return cached||new Response('Aset tidak tersedia saat offline.',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}});}}
self.addEventListener('install',event=>{event.waitUntil((async()=>{const cache=await caches.open(CACHE);try{await cache.addAll(APP_SHELL);}catch{await Promise.allSettled(APP_SHELL.map(url=>cache.add(url)));}await self.skipWaiting();})());});
self.addEventListener('activate',event=>{event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim()));});
/* Halaman publik /beli dan Owner Panel /owner berdiri sendiri di origin yang sama, tetapi
   BUKAN kerangka aplikasi sekolah. Keduanya dibiarkan lewat apa adanya: bila ikut disimpan
   sebagai OFFLINE_SHELL, sekolah yang sedang offline akan membuka halaman promosi alih-alih
   e-Rapor. */
/* ENDPOINT PENYIMPANAN MILIK APLIKASI TIDAK PERNAH LEWAT SERVICE WORKER.

   Di bawah /__erapor/ ada database sekolah, cadangannya, dan status migrasinya. Menyimpannya
   ke cache berarti dua hal yang sama-sama berbahaya: isinya ikut tertinggal di penyimpanan
   browser - tempat yang justru sedang ditinggalkan rilis ini - dan pembacaan berikutnya bisa
   dijawab dari salinan basi sehingga guru melihat nilai lama dan menyimpan di atasnya.

   Permintaan ke sana karena itu dilepas apa adanya ke server lokal, tanpa cache dan tanpa
   fallback offline: penyimpanan aplikasi memang hanya ada selama launcher berjalan, dan
   kegagalannya HARUS terlihat sebagai kegagalan, bukan disamarkan oleh jawaban lama. */
function isStorageEndpoint(url){return new URL(url).pathname.startsWith('/__erapor/');}

function isAppNavigation(url){const path=new URL(url).pathname;return !/^\/(?:beli|owner)(?:\/|$)/.test(path);}
self.addEventListener('fetch',event=>{if(isStorageEndpoint(event.request.url))return;if(event.request.method!=='GET')return;if(event.request.mode==='navigate'){if(!isAppNavigation(event.request.url))return;event.respondWith(fetch(event.request).then(response=>{const copy=response.clone();caches.open(CACHE).then(cache=>cache.put(OFFLINE_SHELL,copy));return response;}).catch(()=>caches.match(OFFLINE_SHELL)));return;}event.respondWith(isAppCode(event.request.url)||isSwappableAsset(event.request.url)?networkFirst(event.request):cacheFirst(event.request));});
self.addEventListener('message',event=>{if(event.data?.type==='SKIP_WAITING')self.skipWaiting();});
