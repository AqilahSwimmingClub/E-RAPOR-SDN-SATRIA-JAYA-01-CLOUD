import test from 'node:test';
import assert from 'node:assert/strict';
import { APP_SCHEMA_VERSION, APP_VERSION, BUILD_TAG, PREVIOUS_RELEASE, VERSION_CODE } from '../src/data/version.js';
import { listMigrationSafetySnapshots, runAppMigrations } from '../src/services/migrations.js';
import { loadDb, storageKey } from '../src/services/storage.js';

function useMemoryStorage(){
  const values=new Map();
  globalThis.localStorage={
    getItem:key=>values.has(key)?values.get(key):null,
    setItem:(key,value)=>values.set(key,String(value)),
    removeItem:key=>values.delete(key),
    clear:()=>values.clear(),
  };
}

function legacyFixture(){
  useMemoryStorage();
  const db=loadDb();
  const scope='2025/2026|Ganjil 2025/2026|2A';
  db.appSchemaVersion=1;db.appVersion='0.9.0';delete db.migrationHistory;
  db.students[`${scope}|student-old`]={id:'student-old',nis:'1001',nisn:'001001',name:'Siswa Lama',fatherName:'Ayah Lama',classId:'2A'};
  db.attendance[`${scope}|2025-08-11`]={date:'2025-08-11',statuses:{'student-old':'Hadir'}};
  db.assessmentScores[`${scope}|agama|formative|student-old`]={studentId:'student-old',subjectId:'agama',assessmentType:'formative',score:84};
  db.reportScores[`${scope}|agama|student-old`]={studentId:'student-old',subjectId:'agama',finalScore:82};
  db.learningObjectives[`${scope}|agama|tp-old`]={id:'tp-old',subjectId:'agama',code:'TP-LAMA',description:'Data TP lama.',order:1,active:true};
  db.subjectMappings[scope]=db.masterData.references.subjects.map(item=>({...item}));
  db.userAccounts['teacher-2a']={id:'teacher-2a',username:'guru2a',role:'teacher',classId:'2A',salt:'salt-lama',passwordHash:'hash-lama',active:true};
  db.security.ownerActivation={activated:true,activatedAt:'2025-07-01T00:00:00.000Z'};
  db.masterData.references.academicYears.unshift({id:'2025/2026',label:'2025/2026',active:false});
  localStorage.setItem(storageKey(),JSON.stringify(db));
  return {before:db,scope};
}

function migrateFixture(){const fixture=legacyFixture();const result=runAppMigrations();return {...fixture,result,after:JSON.parse(localStorage.getItem(storageKey()))};}

test('release v1.5.70 uses versionCode 209 and schema 5',()=>{
  assert.equal(APP_VERSION,'1.5.70');
  assert.equal(VERSION_CODE,209);
  /* SCHEMA TETAP 5.

     Rilis 1.5.70: HP - tempel License Key utuh tidak terpotong, isian ERAPOR- dapat dihapus,
     dan file backup .erapor dapat dipilih di pemilih berkas Android.
     Rilis 1.5.69: Kartu Belah - logo, judul, dan petunjuk di tengah kolom formulir.
     Rilis 1.5.68: Sorot Gambar menampilkan lagi logo Tut Wuri/daerah/sekolah di atas tombol Masuk; tombol jendela Retro _ kotak X digambar rata tengah dan sama besar.
     Rilis 1.5.67: halaman Masuk Kartu Belah & Sorot - logo/nama sekolah dan tulisan pengembang tanpa latar, tetap terbaca (tulisan putih berbayang).
     Rilis 1.5.66: halaman Masuk baru Kartu Belah, Sorot Gambar, Sorot Terang, Sorot Gelap; menu Bentuk Tombol (Timbul Putih, Timbul Ubin) di jendela Tema, tidak berlaku pada Retro; tombol mata password Robot.
     Rilis 1.5.65: Kaca Embun - kartu sejajar dengan bilah atas & kaki, Alur sama tinggi, kaki jadi pil ringkas; jendela Tema dibagi 4 tab (Tema, Halaman Masuk, Dashboard, Gambar Sendiri) dan kartu Gaya Dashboard diringkas (4 per baris).
     Rilis 1.5.64: Kaca Embun dirapikan - satu warna aksen dari tema/foto, kaca putih bersih, latar dilembutkan, tab bersegmen, tanpa serpihan sudut.
     Rilis 1.5.63: gaya dashboard Kaca Embun + Gambar Dalam Aplikasi (gambar kedua Gambar Sendiri untuk dalam aplikasi; halaman Masuk tetap gambar pertama).
     Rilis 1.5.62: latar gaya Retro (aplikasi & halaman Masuk) ikut gambar tema / foto sendiri; tanpa tema tetap warna polos.
     Rilis 1.5.61: logo halaman Masuk retro di tengah (papan nama dan jendela masuk).
     Rilis 1.5.60: halaman Masuk ikut bergaya retro (Pastel/Klasik) bila Gaya Dashboard Retro dipilih; kode login tidak berubah.
     Rilis 1.5.59: gaya dashboard Retro Pastel & Retro Klasik dengan menu Berkas/Edit/Lihat/Rapor/Alat/Bantuan, bilah alat, dan kotak Cari yang berfungsi.
     Rilis 1.5.58: Kenaikan Kelas punya Naik Semua / Lulus Semua lalu Simpan Semua, seperti Hadir Semua di absensi.
     Rilis 1.5.57: Profil Lulusan dan Kegiatan (opsional) hijau bila sudah diisi; Kegiatan menyebut jenis Intra/Ko/Ekstra yang terisi.
     Rilis 1.5.56: langkah Logo/Tanggal Rapor (Admin) dan Tanggal Cetak, KKTP, Penilaian (Guru) hijau bila sudah lengkap.
     Rilis 1.5.55: perapian tampilan Data Guru dan kolom penting di HP/tablet (Absensi, Nilai Rapor, Mapel, Dashboard, Katrol).
     Rilis 1.5.54: akun Guru Nonaktif berarti rombel tidak dipakai; tabel Penugasan Guru berupa kartu di tablet.
     Rilis 1.5.53: Kesiapan Guru (Admin) hanya menuntut Butir CP, KKTP, dan bobot mapel yang ditugaskan.
     Rilis 1.5.52: langkah Capaian Pembelajaran di Dashboard Guru hanya memeriksa mapel yang ditugaskan Admin.
     Rilis 1.5.51: toko hemat memori grafis di tablet/HP (latar diam, kanvas 1x) supaya gambar Beranda tidak terpotong.
     Rilis 1.5.50: Beranda toko tidak lagi terpotong di tablet (gelombang clip-path), Kelas SD 1-6, langkah tutorial sejajar.
     Rilis 1.5.49: toko Djawas Tech: ikon Keunggulan & tombol Kirim Bukti Bayar di tengah, tombol Unduh sejajar, Langkah 13 di bawah 12.
     Rilis 1.5.48: gambar sekolah Beranda toko tampil utuh di tablet Android (tanpa zoom terus-menerus & mask kanvas).
     Rilis 1.5.47: burung gaya anime (siluet ramping, kepak lalu melayang) di atas gambar sekolah Beranda toko.
     Rilis 1.5.46: semua sisa warna krem di toko Djawas Tech diganti mint (gambar, label, logo footer).
     Rilis 1.5.45: tampilan toko Djawas Tech "Alam Digital" (hijau & putih, sekolah di pegunungan, menu kaca 3D).
     Rilis 1.5.44: latar bergerak (cahaya emas, kilau sutra, debu emas) di halaman toko Djawas Tech.
     Rilis 1.5.43: template Data Siswa, Nilai Penilaian, TP Semester, dan TP Bawaan berformat rapi.
     Rilis 1.5.42: notifikasi kaca (Liquid Glass) yang ikut warna tema, ikon hijau/kuning/merah tetap.
     Rilis 1.5.41: menu Transkrip tanpa tombol ganda (template, Preview, Excel Nomor & Status).
     Rilis 1.5.40: template Excel Transkrip-SKL-SKKB dan Nomor & Status Dokumen berformat rapi.
     Rilis 1.5.39: Input Nilai Rapor mapel agama hanya menampilkan siswa yang agamanya sesuai.
     Rilis 1.5.38: nilai yang terkirim ke rombel Dapodik keliru dikirim ulang otomatis sesudah operator membetulkan rombel.
     Rilis 1.5.37: Tarik Data Dapodik tidak lagi memindahkan rombel siswa yang sudah ada di rapor.
     Rilis 1.5.36: Kelompok A/B pada Master Mata Pelajaran dapat diubah Admin tanpa menggeser urutan mapel.
     Rilis 1.5.35: Kirim Nilai Dapodik tahan sambungan tersendat, menampilkan kemajuan, dan tidak dapat berjalan dua kali sekaligus.
     Rilis 1.5.34: tarik data dan Kirim Nilai Dapodik diperbaiki (NIS, semester, nilai kosong, kirim per kelas, nilai agama sesuai agama siswa).
     Rilis 1.5.33: daftar TP di tab Nilai & TP dan template ditampilkan persis tulisan guru.
     Rilis 1.5.32: TP manual hingga 1000 huruf dan masuk deskripsi utuh; deskripsi menyebut tepat TP yang dicentang tercapai/perlu, kalimat Kurikulum Merdeka.
     Rilis 1.5.31: Surat Pindah terisi otomatis dari Data Siswa & Kepala Sekolah/NIP, tetap dapat diedit manual per siswa.
     Rilis 1.5.30: Pelengkap Rapor punya tab Surat Pindah (Keterangan Pindah Sekolah KELUAR & MASUK, per siswa, semua siswa, atau blanko).
     Rilis 1.5.29: Deskripsi dari kolom TP template Input Manual / centang TP mengikuti CP/TP aktif sesudah diganti; kalimat TP lama tidak menempel.
     Rilis 1.5.28: Tombol Simpan KKTP & Rubrik selalu terlihat; mapel aktif diingat di KKTP, Penilaian, CP, dan Input Nilai Rapor.
     Rilis 1.5.27: Halaman KKTP mengingat mapel yang disunting; simpan KKTP/rubrik langsung menyelaraskan deskripsi rapor.
     Rilis 1.5.26: Deskripsi dari centang TP selalu mengikuti nilai dan centang terbaru; nilai Perlu Bimbingan tidak lagi tertulis "baik".
     Rilis 1.5.25: Uji alur Buka dengan e-Rapor untuk semua rombel 1A-6D, kedua semester, setiap mapel.
     Rilis 1.5.24: Berkas Excel/CSV dapat dibuka langsung dengan e-Rapor dari WhatsApp/pengelola berkas; preview menampilkan ukuran dan kode berkas.
     Rilis 1.5.23: Peringatan berkas tanpa nilai menyebut berkas kiriman WhatsApp yang tersimpan di folder WhatsApp Documents.
     Rilis 1.5.22: Preview Import Nilai Rapor memperingatkan berkas tanpa nilai dan menampilkan waktu berkas disimpan.
     Rilis 1.5.21: Kolom TP kosong pada templat lama tidak lagi membuat seluruh berkas Nilai Rapor ditolak.
     Rilis 1.5.20: Nilai berupa rumus tanpa hasil di berkas Excel tidak lagi terbaca kosong; ditolak dengan petunjuk.
     Rilis 1.5.19: Import Nilai Rapor membaca mapel dari berkas; template Agama Kristen tidak lagi ditolak saat Agama Islam terpilih.
     Rilis 1.5.18: Kolom token di Web Service Dapodik punya tombol lihat/sembunyikan saat mengetik.
     Rilis 1.5.17: Halaman Ambil Data/Kirim Nilai Dapodik memperjelas bahwa kolom URL/Token/NPSN
       hanya tampilan, dengan tombol pintas ke Web Service Dapodik untuk mengisinya.
     Rilis 1.5.16: Adapter Dapodik menangkap Kurikulum rombel, Jenis PTK guru, dan Sub Pembelajaran
       (team teaching), menyamakan tarikan dengan e-Rapor resmi.
     Rilis 1.5.15: License Center - pesan lama di atas halaman dihapus setiap tindakan baru;
       versi yang sudah dihapus/diubah dari tab lain dijelaskan lalu daftar dimuat ulang.
       Masih 1.5.15: confirm/prompt/alert bawaan peramban diganti dialog di dalam halaman (Terbitkan/
       Tarik/Hapus tidak lagi diam di peramban yang mematikannya); ringkasan versi yang diterima
       sekolah; Tambah Versi dapat langsung diterbitkan; pesan NOT_FOUND Lisensi dibetulkan.
     Rilis 1.5.14: Unduh Leger Semua Semester (Ganjil dan Genap satu file); menu Guru Mapel
       dikelompokkan seperti akun guru bidang (Input Nilai Rapor, Nilai Tersimpan, Cek Penilaian);
       Status Penilaian Guru Mapel berupa tabel No, Nama Mapel, Rombel, Nilai Rapor, Deskripsi.
     Rilis 1.5.13: Leger Excel berbentuk leger e-Rapor Kemendikbud (kepala biru, singkatan mapel,
       Ketidakhadiran, Keterangan Mapel; rekap di lembar kedua); Web Service / Ambil Data / Kirim Nilai
       Dapodik berbentuk seperti aplikasi resmi (token tetap tersembunyi); dasbor dan menu Cek Penilaian
       akun Guru Mapel seperti guru bidang; npm test menyiapkan rakitan sendiri (pretest).
     Rilis 1.5.12: seluruh test juga lulus di laptop Windows (git dicari otomatis bila tidak ada di PATH,
       jalur folder Windows di test unduhan blob diperbaiki, perintah npm run test:siapkan).
     Rilis 1.5.11: Input Nilai Rapor ala e-Rapor Kemendikbud - nilai + centang ketercapaian TP (Optimal /
       Perlu Peningkatan) atau deskripsi Capaian Tertinggi/Terendah; template impor berkolom TP + Validasi Nilai;
       menu Cek Nilai/Deskripsi Rapor dengan Hapus Semua; dasbor Rincian Kerja Utama.
     Rilis 1.5.10: Template Import Nilai Rapor diunduh sebagai Excel rapi (judul, tabel bergaris,
       kolom nilai berwarna 0-100, NISN tetap teks) seperti format impor Kemendikbud.
     Rilis 1.5.9: Akun Guru Mapel seperti e-Rapor Kemendikbud - satu akun guru bidang mengisi
       mapelnya di beberapa rombel lewat Pilih Kelas; usulan dari pembelajaran Dapodik; berlaku juga di LAN.
     Rilis 1.5.8: Windows dan Android memakai SATU aturan Dapodik (format e-Rapor resmi, Kirim Matev);
       tarik sekolah, siswa lengkap, mapel, ekskul; Pilih Kelas guru dua rombel; Cari Dapodik di
       Jaringan di Windows dan Android; backup terkunci .erapor.
     Rilis 1.5.7: Dapodik juga berjalan di aplikasi Android (IP lokal atau VPN); semester otomatis ikut terkirim.
     Rilis 1.5.6: Dapodik dapat dijangkau lewat Radmin VPN/Tailscale bila komputer ini tersambung VPN yang sama.
     Rilis 1.5.5: e-Rapor Windows memastikan halaman benar-benar terbuka; bila tidak dalam 15 detik, buka Chrome/Edge.
     Rilis 1.5.4: e-Rapor Windows tetap terbuka bila browser default rusak (cadangan Chrome/Edge/pesan alamat).
     Rilis 1.5.3: installer Windows membuka e-Rapor lewat .exe, bukan shortcut .lnk (hanya installer).
     Rilis 1.5.2: alur Admin terpandu - Langkah X dari Y, tombol Lanjut, dan panduan tiap menu Admin.
     Rilis 1.5.1: siswa ditampilkan per rombel di Data Siswa dan pratinjau Ambil Data Dapodik.
     Rilis 1.5.0: Dapodik - token cukup sekali, semester otomatis, dua pilihan data guru (nama saja / ke rombel).
     Rilis 1.4.99: kartu Panel Miring utuh di layar laptop, tidak terpotong di bawah (hanya CSS).
     Rilis 1.4.98: gaya halaman Masuk kelima "Panel Miring" (hanya CSS, preferensi per perangkat).
     Rilis 1.4.97: enam kotak bobot penilaian disusun rapi 3 x 2 (hanya tampilan).
     Rilis 1.4.96: komponen opsional Sumatif Tengah Semester (bobot bawaan 0%, nilai sekolah yang
     tidak memakainya tidak bergeser). Nilainya tersimpan di lembar penilaian yang sudah ada,
     jadi bentuk database tidak berubah.
     Rilis 1.4.95: Penilaian Harian berganti nama menjadi Penilaian Kehadiran, pilihan ketik
     kegiatan kokurikuler sendiri dipindah ke paling atas, papan "Cara pakai menu ini" di setiap
     menu guru, dan tombol judul halaman ditata ulang. Hanya tampilan: database tidak berubah.
     Rilis 1.4.94: Kokurikuler boleh beberapa dimensi (maks 3) dengan deskripsi satu paragraf,
     Formatif menjadi penilaian harian bertanggal per TP (jumlah bebas, rata-rata semua TP), dan
     Katrol Nilai Rapor 4 cara per mapel (bawaan tidak dikatrol, nilai murni tetap tersimpan).
     Bentuk database tidak berubah sehingga skema tetap 5.
     Rilis 1.4.93: Kokurikuler memakai 8 Dimensi Profil Lulusan dan guru dapat mengetik sendiri
     nama kegiatannya; menu Penilaian Sikap menjadi Profil Lulusan dengan 8 dimensi yang sama.
     Database TIDAK berubah: id dimensi lama dipertahankan (hanya labelnya yang berganti), dua
     dimensi baru memakai id baru, dan nama kegiatan ketikan disimpan pada kolom kegiatan yang
     sudah ada. Catatan lama terbaca dan tercetak apa adanya tanpa migrasi.

     Rilis 1.4.92: nama di tab browser toko /beli menjadi "Djawas Tech — Solusi Digital
     Pengelolaan Data Sekolah". Database tidak berubah.

     Rilis 1.4.91: logo resmi Djawas Tech (lambang lingkaran oranye dan tulisan merek) dipakai di ikon tab, navbar,
     dan footer toko /beli (versi cokelat). Database tidak berubah.

     Rilis 1.4.90: ikon tab browser toko /beli memakai lambang Djawas Tech, bukan lambang biru
     e-Rapor. Database tidak berubah.

     Rilis 1.4.89: footer toko /beli selalu terlihat di dasar layar tanpa perlu digulir
     (halaman disusun kolom setinggi layar). Database tidak berubah.

     Rilis 1.4.88: tulisan hak cipta footer toko /beli pindah tepat di bawah slogan, rapat
     dan sejajar di samping lambang. Database tidak berubah.

     Rilis 1.4.87: lambang footer toko /beli diperbesar dan dinaikkan dari tepi bawah layar;
     slogan sejajar di tengah lambang. Database tidak berubah.

     Rilis 1.4.86: footer toko /beli memakai lambang Djawas Tech cokelat dengan slogan
     "Solusi Digital Pengelolaan Data Sekolah"; teks di bawah merek navbar menjadi "Digital
     Solutions". Database tidak berubah.

     Rilis 1.4.85: menu atas toko /beli satu baris sejajar logo di tengah navbar mulai lebar
     tablet; tombol Daftarkan Sekolah di navbar dihapus; Beranda tablet tidak turun ke tengah
     layar lagi. Database tidak berubah.

     Rilis 1.4.84: menu toko /beli tetap tampil di tablet dan laptop kecil (820px ke atas),
     tidak lagi disembunyikan di tombol hamburger. Database tidak berubah.

     Rilis 1.4.83: Beranda toko /beli memakai gambar desain pemilik utuh (papan jenjang
     menjadi SD) dengan tombol & papan timbul yang bisa diklik; menu Pemesanan dan Pembayaran
     disusun sejajar sama tinggi. Database tidak berubah.

     Rilis 1.4.82: halaman toko /beli memakai tampilan Djawas Tech krem-arang sesuai 8 gambar
     pemilik, tiap menu tampil sebagai panel beranimasi, tombol & papan timbul 3D, dan harga
     lisensi Rp 150.000 tampil dari payment-config. Database tidak berubah.

     Rilis 1.4.81: halaman toko /beli menjadi beranda Djawas Tech bergaya pastel rapi dengan foto
     pemilik, kartu produk, layanan, dan alur kerja. Database tidak berubah.

     Rilis 1.4.80: tautan Google Drive diterima sebagai alamat unduhan Versi Aplikasi (server dan
     aplikasi). Database tidak berubah.

     Rilis 1.4.79: halaman toko /beli bergaya ilustrasi senja dengan papan & tombol timbul;
     DjawasTech License Center bergaya soft UI dengan halaman masuk kertas berlapis. Database
     tidak berubah.

     Rilis 1.4.78: website owner berganti nama menjadi DjawasTech License Center dan tampilannya
     diperbarui, begitu juga halaman toko /beli. Aplikasi sekolah & database tidak berubah.

     Rilis 1.4.77: bilah tarik tali + persen di animasi verifikasi masuk, sinkron warna tema;
     layar putih/kedip saat aplikasi dibuka dihilangkan. Database tidak berubah.

     Rilis 1.4.76: tombol lihat password di Buat Password Admin Pertama; slogan & lambang daerah
     bawaan sekolah pertama dihapus dari halaman Masuk. Database tidak berubah.

     Rilis 1.4.75: Download Backup tidak lagi gagal pada rombel yang masih menyimpan mapel
     Seni dan Budaya lama (nonaktif). Database tidak berubah.

     Rilis 1.4.74: backup otomatis Android dimatikan supaya data siswa tidak terbawa ke perangkat
     lain; data dummy dihapus. Database tidak berubah.

     Rilis 1.4.73: animasi verifikasi di kotak masuk (video garis dengan latar gambar tema),
     lengkap dengan hasil berhasil (langsung ke halaman utama) dan gagal. Hanya tampilan.

     Rilis 1.4.72: garis tipis panjang di sudut kiri atas & kiri bawah jendela isi dihilangkan;
     sudut bulat menempel langsung di bilah atas dan kaki halaman. Hanya tampilan.

     Rilis 1.4.71: bingkai menyatu juga pada tampilan bawaan Langit Biru di semua gaya dashboard;
     sudut bingkai tidak dipasang saat papan menu berupa laci. Hanya tampilan.

     Rilis 1.4.70: papan menu, bilah atas, dan kaki halaman menyatu menjadi satu bingkai tanpa
     garis pemisah. Hanya tampilan; database tidak berubah.

     Rilis 1.4.69: tulisan "Dashboard" di kiri atas halaman Dashboard (Pastel Ceria, Lukisan
     Alam) dihilangkan. Hanya tampilan; database tidak berubah.

     Rilis 1.4.68: tata letak teks dashboard Pastel Ceria dirapikan (tanggal, pil info, kartu
     angka berikon besar, ringkasan di samping kartu). Hanya tampilan; database tidak berubah.

     Rilis 1.4.67: papan menu Pastel Ceria & Lukisan Alam setinggi area isi (sejajar atas-bawah).
     Hanya tampilan; database tidak berubah.

     Rilis 1.4.66: semua yang bisa diklik ikut timbul (tombol halaman Masuk, kotak isian,
     sakelar, kotak centang, tombol pilih file). Hanya tampilan; database tidak berubah.

     Rilis 1.4.65: tulisan bilah atas & kaki halaman Lukisan Alam mengikuti terang-gelap tema.
     Hanya tampilan; database tidak berubah.

     Rilis 1.4.64: warna gaya dashboard sinkron tema di semua HP (tanpa color-mix), tanpa plakat
     atas-bawah, tulisan Keluar tidak ganda. Hanya tampilan; database tidak berubah.

     Rilis 1.4.63: gaya dashboard Pastel Ceria. Hanya tampilan; tidak ada bentuk database yang
     berubah.

     Rilis 1.4.62: gaya dashboard Lukisan Alam dengan papan menu melayang; semua tombol menu
     timbul. Hanya tampilan; tidak ada bentuk database yang berubah.

     Rilis 1.4.61: gaya dashboard Panggung Kaca, gaya dashboard untuk Langit Biru, tombol timbul
     dengan kilau saat diklik. Hanya tampilan; tidak ada bentuk database yang berubah.

     Rilis 1.4.60: Gaya Dashboard (folder Klasik/Bergambar/Fokus Kerja) disimpan per perangkat di
     preferensi tema localStorage. Tidak ada bentuk database yang berubah.

     Rilis 1.4.59: menu Hak Akses Guru dihapus (hanya tampilan ulang). Tidak ada bentuk data
     yang berubah.

     Rilis 1.4.58: menu Admin & Guru disusun bernomor sesuai urutan pengerjaan rapor, panel Alur
     Pengerjaan Rapor di Dashboard, menu ganda Mapping Mapel di Transkrip dihapus. Tidak ada
     bentuk data yang berubah.

     Rilis 1.4.57: tema dikelompokkan dalam folder (Pemandangan, Edukasi, Abstrak, Bawaan & Foto
     Sendiri) di jendela Tema. Tidak ada bentuk data yang berubah.

     Rilis 1.4.56: gaya Kartu Sapaan tanpa plakat (pengembang langsung di atas gambar, logo tanpa
     pil putih) dan salam diperbarui tiap menit. Tidak ada bentuk data yang berubah.

     Rilis 1.4.55: gaya halaman Masuk keempat "Kartu Sapaan" (salam sesuai jam + gambar tema,
     formulir di panel gelap). Pilihan disimpan di preferensi tema; tidak ada bentuk data yang berubah.

     Rilis 1.4.54: pilihan Format Deskripsi Rapor (Satu kalimat / Dua bagian). Pilihan disimpan
     di `settings` yang sudah ada; tidak ada bentuk data yang berubah.
     Rilis 1.4.53: garis kaki rapor dicetak sebagai footer halaman (seperti footer Word) di dasar
     setiap halaman. Tidak ada bentuk data yang berubah.
     Rilis 1.4.52: pratinjau printer dan Leger di Android muncul lagi (penyambung dialog cetak
     dicabut) dan garis kaki rapor kembali ke dasar kertas. Tidak ada bentuk data yang berubah.
     Rilis 1.4.51: garis kaki rapor tidak pernah lagi sendirian di halaman baru (judul tabel
     berulang ikut ditiru, garis kaki tetap terikat ke tanda tangan, beforeprint tidak menimpa
     hitungan Android). Tidak ada bentuk data yang berubah.
     Rilis 1.4.50: garis kaki rapor memakai margin printer Android yang sebenarnya supaya tidak
     meloncat ke halaman berikutnya. Tidak ada bentuk data yang berubah.
     Rilis 1.4.49: garis kaki rapor turun ke dasar halaman terakhir tiap siswa, dan dialog
     cetak Android langsung memakai kertas A4. Tidak ada bentuk data yang berubah.
     Rilis 1.4.48: membuka Nilai Rapor setelah CP/TP diganti tidak tersendat lagi (simpanan
     massal ditulis sekali lewat satuTulis) dan perbaikan hasil audit. Database tetap.

     Rilis 1.4.47: TP Bawaan turunan CP 046 per kelas dan semester. Hanya data bawaan dan
     tombol Pakai TP Bawaan; TP yang dipasang memakai bentuk TP sekolah 1.4.46, database tetap.

     Rilis 1.4.46: TP Semester sekolah (Semester 1 dan 2, semua kelas, semua mapel). Butir CP
     buatan guru memperoleh kolom opsional tpSemester; data lama tetap terbaca, database tetap.

     Rilis 1.4.45: halaman Penilaian tidak lagi menampilkan kotak Tujuan Pembelajaran lama.
     Hanya tampilan; database tetap.

     Rilis 1.4.44: CP Manual cukup diisi Nama Butir CP; rumusan dibuat otomatis. Butir CP
     memperoleh kolom opsional rumusanOtomatis; data lama tetap terbaca, database tetap.

     Rilis 1.4.43: tanpa kedip tampilan bawaan saat aplikasi dibuka dengan tema tersimpan.
     Hanya tampilan; database tetap.

     Rilis 1.4.42: nama sekolah & pengembang di gaya Panel/Bingkai tanpa papan (transparan).
     Hanya tampilan; database tetap.

     Rilis 1.4.41: 14 tema ilustrasi baru dan papan nama halaman Masuk yang tipis & senada.
     Tema disimpan per perangkat (localStorage), bukan di database; database tetap.

     Rilis 1.4.40: papan nama sekolah gaya Panel & Bingkai memakai warna tema (bukan hitam)
     dan tulisannya diperkecil. Hanya tampilan; database tetap.

     Rilis 1.4.39: gaya Panel Gambar menampilkan foto/video utuh (tidak terpotong) dan nama
     sekolah di kiri atas. Hanya tampilan; database tetap.

     Rilis 1.4.38: pilihan gaya halaman Masuk ketiga "Panel Gambar" (preferensi tema
     perangkat). Database tetap.

     Rilis 1.4.37: pilihan gaya halaman Masuk "Bingkai Sobek" (preferensi tema perangkat).
     Database tetap.

     Rilis 1.4.36: papan & kotak halaman Masuk menjadi kaca tembus pandang yang tebalnya
     dihitung dari gambar tema. Hanya tampilan; database tetap.

     Rilis 1.4.35: video tema selalu tanpa suara dan pita hitam rekaman layar HP dibuang
     otomatis dari potongan awal. Database tetap.

     Rilis 1.4.34 menambah tema Gambar Sendiri yang bergerak (GIF/animasi/video) khusus di
     halaman Masuk. Berkasnya tersimpan di IndexedDB tema, bukan di database rapor.

     Rilis 1.4.33 (audit) menyamakan mapel Leger dengan mapel rapor untuk siswa yang agamanya
     belum diisi. Hanya cara menghitung; database tetap.

     Rilis 1.4.32 menambah jendela Atur Potongan Gambar untuk tema gambar sendiri. Gambar dan
     potongannya tersimpan di IndexedDB/localStorage tema, bukan di database rapor.

     Rilis 1.4.31 membuat halaman Masuk ikut tema (gambar, foto sendiri, warna tombol & kolom).
     Hanya CSS dan penanda di <html>; database tetap.

     Rilis 1.4.30 membatasi tema tampilan hanya pada halaman aplikasi; halaman Login tetap
     asli. Hanya CSS dan penanda di <html>; database tetap.

     Rilis 1.4.29 merapikan Leger: kolom NO/NAMA yang menempel, mapel agama lain tidak ikut
     dihitung, dan cetak selalu satu lembar. Hanya cara menampilkan/menghitung; database tetap.

     Rilis 1.4.28 membuat Leger tercetak A4 landscape juga di Android (orientasi diteruskan
     ke dialog cetak). Bentuk database tidak berubah.

     Rilis 1.4.27 menambah geser posisi & pita foto untuk Gambar Sendiri, dan menghapus mapel
     Seni dan Budaya. Penghapusannya hanya mengubah isi daftar Mapping (yang sudah berisi nilai
     cukup dinonaktifkan), jadi bentuk database tidak berubah.

     Rilis 1.4.26 menambah Tema Tampilan per perangkat (7 tema bergambar + Gambar Sendiri).
     Pilihan tema disimpan di luar database rapor, jadi bentuk database tidak berubah.

     Rilis 1.4.25 berisi audit seluruh rombel 1A-6D sebelum dijual ke sekolah lain.
     Bentuk database tidak berubah.

     Rilis 1.4.24 memandu cetak langsung ke printer (tombol Printer tidak muncul?, pengaturan
     Pencetakan Android). Bentuk database tidak berubah.

     Rilis 1.4.23 menampilkan Nilai Rapor dari Import/Input Manual pada tab Nilai Otomatis.
     Bentuk database tidak berubah.

     Rilis 1.4.22: deskripsi mencatat Butir CP dasarnya; penggantian Butir CP aktif menyusun ulang
     deskripsi otomatis dan menandai deskripsi yang diedit/dikunci. Bentuk database tidak berubah
     (hanya kolom tambahan opsional butirRapor pada catatan deskripsi).

     Rilis 1.4.21 membetulkan judul CP Bahasa Inggris Fase C menjadi "Kelas V dan VI" (salah
     ketik pada dokumen resmi). Bentuk database tidak berubah.

     Rilis 1.4.20 mendahulukan Butir CP manual buatan guru pada deskripsi rapor (dulu tidak
     pernah tersebut selama dua butir bawaan aktif). Bentuk database tidak berubah.

     Rilis 1.4.19 memperbaiki import Nilai Rapor Manual yang menolak baris terakhir (kolom
     Rombel/Mapel ID hilang karena nama mapel berkoma dipotong aplikasi lembar kerja).
     Bentuk database tidak berubah.

     Rilis 1.4.18 berisi audit menyeluruh: penyelarasan rapor dipastikan tidak menulis ulang data
     saat dibuka berulang kali. Bentuk database tidak berubah.

     Rilis 1.4.17 mematenkan kolom Nama Siswa pada template dan membuat nama berkasnya unik.
     Bentuk database tidak berubah.

     Rilis 1.4.16 menerima template Nilai Rapor yang disimpan sebagai Excel. Bentuk database
     tidak berubah.

     Rilis 1.4.15 menyelaraskan nilai dan deskripsi rapor tersimpan dengan penilaian terbaru.
     Bentuk database tidak berubah.

     Rilis 1.4.14 memperbaiki template Nilai Rapor Manual (nama siswa, semester) dan pengaman
     import. Bentuk database tidak berubah.

     Rilis 1.4.13 memindahkan database Android ke berkas milik aplikasi dan merapikan ruang
     kosong di sekitar logo. Bentuk database tidak berubah.

     Rilis 1.4.12 memperkecil logo dan foto sebelum disimpan dan memperjelas pesan penyimpanan
     penuh. Tidak ada perubahan database.

     Rilis 1.4.11 menghapus latar putih/kotak-kotak logo saat diunggah. Tidak ada perubahan
     database.

     Rilis 1.4.10 membuat Mapping Mapel, Bobot/KKTP, dan aktivasi tersirat Ganjil ikut berlaku
     di Genap. Hanya cara membaca yang berubah; tidak ada migrasi.

     Rilis 1.4.9 membawa siswa, penugasan, dan aktivasi Ganjil ke Genap tahun pelajaran yang
     sama. Hanya menambah catatan siswa Genap dan settings.siswaGenapDihapus (opsional); tidak
     ada migrasi.

     Rilis 1.4.8 membuat deskripsi rapor ikut berubah saat nilai rapor disimpan. Deskripsi
     memakai kolom yang sudah ada; tidak ada perubahan database.

     Rilis 1.4.7 memperbaiki Download Template Nilai Rapor di aplikasi Android/Windows. Tidak
     ada perubahan database.

     Rilis 1.4.6 menambah tombol cadangan WhatsApp di halaman pemesanan. Tidak ada perubahan
     database.

     Rilis 1.4.5 menambah Reset Admin dengan kode dari pemilik aplikasi. Satu kolom opsional
     (security.adminResetNonces) hanya ditulis saat kode dipakai; tidak ada migrasi.

     Rilis 1.4.4 memperbaiki tombol halaman kegiatan, memperinci Kesiapan Guru, dan menutup
     celah keamanan Capacitor Android. Tidak ada perubahan database.

     Rilis 1.4.3 hanya menutup jendela (modal) yang tertinggal saat pindah halaman. Tidak ada
     perubahan database.

     Rilis 1.4.2 hanya memperbaiki Kesiapan Guru: menu KKTP terbuka sebelum aktivasi dan
     bobot/KKTP bawaan dianggap siap. Tidak ada koleksi atau kolom database yang berubah.

     Rilis 1.4.1 memperbaiki SIAPA yang dianggap sebuah instalasi berlisensi, bukan bentuk
     data. Tiga perubahannya semuanya di luar database akademik:

       - Klien LAN melewati gerbang lisensi, Installation ID, dan migrasi lokal. Ia tidak
         pernah memiliki database sendiri untuk dimigrasikan.
       - Klien LAN berhenti menambahkan tahun pelajaran bawaan ke Data Referensi yang
         dibacanya. Penambahan itu hanya hidup di memori halaman; tidak satu pun pernah
         tertulis ke berkas server, sehingga tidak ada catatan yang berubah bentuknya.
       - Nama Sekolah dan NPSN menjadi keterangan opsional pada penerbitan lisensi. Itu
         kolom di database Owner Panel, bukan di database sekolah.

     Tidak ada koleksi baru, tidak ada kolom baru, dan tidak ada catatan lama yang ditulis
     ulang. Database sekolah yang berjalan sejak 1.3.16 - dan yang ditulis 1.4.0 - terbaca apa
     adanya, termasuk oleh APK Android yang sengaja tidak diubah pada rilis ini.

     Alasan 1.4.0 masih berlaku seluruhnya: klien LAN menerima PROYEKSI, yaitu dokumen dengan
     koleksi dan bentuk kunci yang sama persis, hanya berisi lebih sedikit catatan; dan yang
     ditulis ke berkas server adalah catatan dengan bentuk yang sama, pada kunci yang sama.
     Perilaku itu dikunci test "L63" pada tests/lan-multi-client.test.js.

     Alasan 1.3.16 juga masih berlaku: perpindahan LETAK database akademik pada Windows - dari
     localStorage browser ke berkas milik aplikasi di %APPDATA% - TIDAK mengubah bentuknya.
     Migrasinya membandingkan karakter per karakter sebelum berani menyebut dirinya berhasil.
     Android sengaja tidak ikut dipindahkan dan tetap memakai localStorage, jadi satu database
     yang sama tetap terbaca kedua platform tanpa konversi apa pun. Perilaku itu dikunci test
     "D5" pada tests/penyimpanan-milik-aplikasi.test.js.

     Menaikkan schema karena itu akan memicu migration yang tidak mengerjakan apa pun - risiko
     tanpa manfaat, persis seperti pada rilis-rilis sebelumnya. */
  assert.equal(APP_SCHEMA_VERSION,5);
  assert.equal(BUILD_TAG,'1.5.70-LISENSI-BACKUP-HP');
  /* Rilis sebelumnya bergeser ke 1.5.6 supaya APK baru tetap dapat dipasang menimpanya
     tanpa uninstall. */
  assert.deepEqual(PREVIOUS_RELEASE,{version:'1.5.69',versionCode:208});
  assert.ok(VERSION_CODE>PREVIOUS_RELEASE.versionCode,'versionCode selalu naik');
});

test('migration 4 to 5 adds new collections without changing old records',()=>{
  useMemoryStorage();
  const before=loadDb();
  before.appSchemaVersion=4;
  before.students['2026/2027|Ganjil 2026/2027|5B|student-old']={id:'student-old',classId:'5B',nis:'5001',nisn:'0012345678',name:'Siswa Lama'};
  before.reportScores['old-score']={studentId:'student-old',finalScore:88};
  for(const key of ['intracurricularActivities','intracurricularScores','dapodikSyncState','dapodikSyncLogs','dapodikMappings','publishedReports'])delete before[key];
  localStorage.setItem(storageKey(),JSON.stringify(before));

  runAppMigrations();
  const after=JSON.parse(localStorage.getItem(storageKey()));
  assert.equal(after.appSchemaVersion,5);
  assert.equal(after.students['2026/2027|Ganjil 2026/2027|5B|student-old'].name,'Siswa Lama');
  assert.deepEqual(after.reportScores,before.reportScores);
  for(const key of ['intracurricularActivities','intracurricularScores','dapodikSyncState','dapodikSyncLogs','dapodikMappings','publishedReports'])assert.deepEqual(after[key],{});
});

test('data siswa bertahan setelah migration tanpa mengganti field lama',()=>{
  const {before,after,scope}=migrateFixture();assert.equal(after.students[`${scope}|student-old`].name,before.students[`${scope}|student-old`].name);assert.equal(after.students[`${scope}|student-old`].fatherName,'Ayah Lama');assert.equal(after.students[`${scope}|student-old`].parentName,'Ayah Lama');
});

test('absensi bertahan setelah migration',()=>{const {before,after}=migrateFixture();assert.deepEqual(after.attendance,before.attendance);});
test('nilai penilaian dan nilai rapor bertahan setelah migration',()=>{const {before,after}=migrateFixture();assert.deepEqual(after.assessmentScores,before.assessmentScores);assert.deepEqual(after.reportScores,before.reportScores);});
test('Tujuan Pembelajaran bertahan setelah migration',()=>{const {before,after}=migrateFixture();assert.deepEqual(after.learningObjectives,before.learningObjectives);});
test('Mapping Mata Pelajaran bertahan setelah migration',()=>{const {before,after}=migrateFixture();assert.deepEqual(after.subjectMappings,before.subjectMappings);});
test('akun dan status aktivasi bertahan setelah migration',()=>{const {before,after}=migrateFixture();assert.deepEqual(after.userAccounts,before.userAccounts);assert.deepEqual(after.security,before.security);});
test('arsip tahun pelajaran lama bertahan setelah migration',()=>{const {after}=migrateFixture();assert.ok(after.masterData.references.academicYears.some(item=>item.id==='2025/2026'&&item.active===false));});

test('migration tidak membuat duplikat siswa, akun, Mapping, atau Data Referensi',()=>{
  const {before,after}=migrateFixture();
  for(const collection of ['students','userAccounts','subjectMappings'])assert.equal(Object.keys(after[collection]).length,Object.keys(before[collection]).length);
  const yearIds=after.masterData.references.academicYears.map(item=>item.id);assert.equal(new Set(yearIds).size,yearIds.length);
});

test('field koleksi baru ditambahkan tanpa mengganti record database lama',()=>{
  const {before}=legacyFixture();delete before.cocurricularScores;delete before.attitudeProfiles;delete before.printSettings;localStorage.setItem(storageKey(),JSON.stringify(before));
  runAppMigrations();const after=JSON.parse(localStorage.getItem(storageKey()));
  assert.deepEqual(after.cocurricularScores,{});assert.deepEqual(after.attitudeProfiles,{});assert.deepEqual(after.printSettings,{});assert.equal(after.students[Object.keys(after.students)[0]].name,'Siswa Lama');
});

test('migration membuat safety snapshot lengkap beserta metadata versi',()=>{
  const {result,after}=migrateFixture();const snapshots=listMigrationSafetySnapshots();
  assert.equal(result.migrated,true);assert.equal(after.appSchemaVersion,APP_SCHEMA_VERSION);assert.equal(after.appVersion,APP_VERSION);
  assert.equal(snapshots[0].fromAppVersion,'0.9.0');assert.equal(snapshots[0].toAppVersion,APP_VERSION);assert.equal(snapshots[0].fromSchemaVersion,1);assert.equal(snapshots[0].toSchemaVersion,APP_SCHEMA_VERSION);assert.equal(snapshots[0].status,'SUCCESS');assert.ok(snapshots[0].migratedAt);
});

test('migration failure mengembalikan snapshot database lama persis tanpa reset data',()=>{
  legacyFixture();const originalRaw=localStorage.getItem(storageKey());
  assert.throws(()=>runAppMigrations({migrations:{1:()=>{throw new Error('simulasi gagal');}}}),/data lama sudah dipulihkan/);
  assert.equal(localStorage.getItem(storageKey()),originalRaw);
  const snapshot=listMigrationSafetySnapshots()[0];assert.equal(snapshot.status,'ROLLED_BACK');assert.match(snapshot.error,/simulasi gagal/);
});
