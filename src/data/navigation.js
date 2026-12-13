function item(id,label,icon,route){return Object.freeze({id,label,icon,route});}
function group(id,label,icon,children){return Object.freeze({id,label,icon,children:Object.freeze(children)});}

/* Pembagian menu mengikuti satu prinsip: SATU fungsi, SATU pemilik.

   ADMIN memegang konfigurasi sistem, data master, akun dan penugasan Guru, monitoring
   seluruh sekolah, Dapodik, transkrip, serta backup dan pembaruan.
   GURU memegang pekerjaan operasional rombelnya: TP, KKTP, penilaian, absensi, kegiatan,
   dan rapor.

   Karena itu menu input kegiatan dan cetak rapor tidak lagi muncul pada Admin, dan menu
   Dapodik, transkrip, backup, pembaruan, serta monitoring seluruh sekolah tidak muncul pada
   Guru. Yang dihapus hanyalah AKSES yang menduplikasi; layanan dan datanya tetap utuh. */

/* SUSUNAN MENU v1.4.58 - BERURUTAN SESUAI PROSES PENGERJAAN RAPOR.
   Permintaan pemilik: menu diurutkan mengikuti urutan kerja sampai rapor jadi, supaya Admin dan
   Guru tidak bingung harus mulai dari mana. Setiap grup diberi nomor langkah. Dashboard memuat
   panel "Alur Pengerjaan Rapor" dengan urutan yang sama.

   ADMIN: 1 Dapodik (opsional, mengisi data otomatis) -> 2 Data Sekolah -> 3 Mapel & CP ->
          4 Akun Guru (lalu buka e-Rapor untuk Guru) -> 5 Dokumen Rapor (logo, TTD, tanggal) ->
          6 Pantau Penilaian -> 7 Transkrip kelas 6 -> Sistem.
   GURU:  1 Data Kelas -> 2 Pembelajaran (CP, KKTP, nilai, sikap) -> 3 Kegiatan -> 4 Kehadiran ->
          5 Olah Rapor -> 6 Cetak Rapor -> Akun.

   Dihapus: "Mapping Mapel" di grup Transkrip - halamannya SAMA PERSIS dengan Data Referensi ->
   Mapping Mata Pelajaran (renderSubjectMapping yang sama), jadi hanya menggandakan menu. Route
   lamanya dialihkan ke Mapping Mata Pelajaran (router LEGACY_ALIASES). Grup kecil JARINGAN
   SEKOLAH, BACKUP & RESTORE, dan AKUN Admin digabung menjadi satu grup SISTEM.
   v1.4.59: "Hak Akses Guru" dihapus (hanya tampilan ulang; tidak memengaruhi login atau batas
   akses Guru). Route lamanya dialihkan ke Status Penilaian. Tidak ada layanan atau data yang dihapus. */
export const NAVIGATION=Object.freeze({
  admin:Object.freeze([
    group('main','UTAMA','grid',[
      item('dashboard','Dashboard','grid','dashboard'),
      item('profile','Profil','user','profile')
    ]),
    group('dapodik','1. DAPODIK (OPSIONAL)','database',[
      item('dapodik-service','Web Service Dapodik','settings','dapodik-service'),
      item('dapodik-pull','Ambil Data Dapodik','download','dapodik-pull'),
      item('dapodik-push','Kirim Nilai ke Dapodik','upload','dapodik-push')
    ]),
    group('reference','2. DATA SEKOLAH','database',[
      item('reference-school','Data Sekolah','school','reference-school'),
      item('reference-classes','Data Kelas/Rombel','grid','reference-classes'),
      item('reference-teachers','Data Guru','users','reference-teachers'),
      item('reference-students','Data Siswa','users','reference-students'),
      item('student-handover','Serah Terima Siswa','shuffle','student-handover')
    ]),
    group('admin-learning','3. MAPEL & PEMBELAJARAN','target',[
      item('reference-subjects','Mata Pelajaran','book','reference-subjects'),
      item('reference-mapping','Mapping Mata Pelajaran','shuffle','reference-mapping'),
      item('reference-learning','Pembelajaran / CP','target','reference-learning')
    ]),
    group('users','4. AKUN GURU','users',[
      item('teacher-assignments','Akun Guru & Penugasan','users','teacher-assignments'),
      item('teacher-readiness','Kesiapan Guru','check','teacher-readiness')
    ]),
    /* Konfigurasi dokumen milik Admin yang tidak punya pemilik lain; tanpa ini logo, tanda
       tangan, dan tanggal rapor tidak dapat diatur. */
    group('admin-document','5. DOKUMEN RAPOR','printer',[
      item('reference-branding','Logo dan Tanda Tangan','image','reference-branding'),
      item('reference-report-date','Tanggal Rapor','calendar','reference-report-date')
    ]),
    group('admin-monitoring','6. PANTAU PENILAIAN','chart',[
      item('assessment-status','Status Penilaian','check','assessment-status'),
      item('assessment-statistics','Statistik Nilai','chart','assessment-statistics'),
      item('admin-progress','Perkembangan Nilai','chart','admin-progress'),
      item('admin-progress-graph','Grafik Nilai','chart','admin-progress-graph')
    ]),
    /* Modul ini menerbitkan TIGA dokumen kelulusan kelas 6 dari satu kumpulan data yang sama.
       Route id lama dipertahankan supaya tautan dan data yang tersimpan tidak putus. */
    group('admin-transcript','7. TRANSKRIP-SKL-SKKB','file',[
      item('transcript-settings','Pengaturan TRANSKRIP-SKL-SKKB','settings','transcript-settings'),
      item('transcript-number-import','Nomor & Status Dokumen','edit','transcript-number-import'),
      item('transcript-input','Input Nilai TRANSKRIP-SKL','edit','transcript-input'),
      item('transcript-import','Import Data & Nilai','upload','transcript-import'),
      item('transcript-print','Cetak TRANSKRIP-SKL-SKKB','printer','transcript-print')
    ]),
    /* Server LAN, backup, dan akun adalah pengaturan sistem, bukan pekerjaan akademik, jadi
       berkumpul di satu grup Admin dan tidak pernah muncul pada menu Guru. */
    group('admin-system','SISTEM','settings',[
      item('lan-server','Server LAN','settings','lan-server'),
      item('backup','Backup & Restore','database','backup'),
      item('account-settings','Pengaturan Akun','settings','account-settings'),
      item('about-updates','Tentang & Pembaruan','bell','about-updates')
    ])
  ]),
  teacher:Object.freeze([
    group('main','UTAMA','grid',[
      item('dashboard','Dashboard','grid','dashboard'),
      item('profile','Profil','user','profile')
    ]),
    group('teacher-class','1. DATA KELAS','users',[
      item('student-update','Data Siswa','users','student-update'),
      item('student-handover','Serah Terima Siswa','shuffle','student-handover')
    ]),
    group('teacher-learning','2. PEMBELAJARAN','target',[
      item('objectives','Capaian Pembelajaran','target','objectives'),
      item('weights','KKTP','sliders','weights'),
      item('assessment','Penilaian','edit','assessment'),
      item('attitudes','Profil Lulusan','activity','attitudes')
    ]),
    group('teacher-activities','3. KEGIATAN','activity',[
      item('intracurricular-input','Intrakurikuler','activity','intracurricular-input'),
      item('cocurricular-input','Kokurikuler','activity','cocurricular-input'),
      item('extra-input','Ekstrakurikuler','activity','extra-input')
    ]),
    group('teacher-attendance','4. KEHADIRAN','calendar',[
      item('attendance','Absensi Siswa','calendar','attendance')
    ]),
    /* Guru adalah pemilik pekerjaan rapor: mengolah isi rapor dulu, baru mencetak. */
    group('teacher-report','5. OLAH RAPOR','edit',[
      item('report-input-form','Input Nilai Rapor','edit','report-input'),
      item('report-import','Import Nilai Rapor','upload','report-import'),
      item('saved-scores','Cek Nilai Rapor','check','saved-scores'),
      item('saved-descriptions','Cek Deskripsi Rapor','file','saved-descriptions'),
      item('homeroom-note','Catatan Wali Kelas','edit','homeroom-note'),
      item('promotion-input','Kenaikan Kelas','check','promotion-input')
    ]),
    group('teacher-print','6. CETAK RAPOR','printer',[
      item('print-report','Nilai Rapor','printer','print-report'),
      item('print-supplement','Pelengkap Rapor','file','print-supplement'),
      item('print-ledger','Leger Rapor','file','print-ledger')
    ]),
    group('teacher-account','AKUN','settings',[
      item('account-settings','Pengaturan Akun','settings','account-settings')
    ])
  ]),
  /* AKUN GURU MAPEL (v1.5.9), seperti Guru Mapel di e-Rapor Kemendikbud: hanya pekerjaan
     mapelnya sendiri di rombel yang dipilih lewat Pilih Kelas. Data siswa, absensi, kegiatan,
     catatan wali kelas, kenaikan kelas, dan cetak rapor tetap milik wali kelas. */
  guruMapel:Object.freeze([
    group('main','UTAMA','grid',[
      item('dashboard','Dashboard','grid','dashboard')
    ]),
    group('teacher-learning','1. PEMBELAJARAN','target',[
      item('objectives','Capaian Pembelajaran','target','objectives'),
      item('weights','KKTP','sliders','weights'),
      item('assessment','Penilaian','edit','assessment')
    ]),
    /* v1.5.14: dikelompokkan persis seperti menu akun guru bidang e-Rapor Kemendikbud:
       Input Nilai Rapor (Input, Import), Nilai Tersimpan (Cek Nilai, Cek Deskripsi), Cek Penilaian. */
    group('teacher-report','2. INPUT NILAI RAPOR','edit',[
      item('report-input-form','Input Nilai Rapor','edit','report-input'),
      item('report-import','Import Nilai Rapor','upload','report-import')
    ]),
    group('teacher-saved','3. NILAI TERSIMPAN','check',[
      item('saved-scores','Cek Nilai Rapor','check','saved-scores'),
      item('saved-descriptions','Cek Deskripsi Rapor','file','saved-descriptions')
    ]),
    /* v1.5.13: Cek Penilaian seperti akun guru bidang e-Rapor Kemendikbud. */
    group('teacher-check','4. CEK PENILAIAN','activity',[
      item('teacher-status','Status Penilaian','check','teacher-status'),
      item('teacher-achievement','Capaian Nilai Rapor','activity','teacher-achievement'),
      item('teacher-score-graph','Grafik Nilai Rapor','activity','teacher-score-graph')
    ]),
    group('teacher-account','AKUN','settings',[
      item('account-settings','Pengaturan Akun','settings','account-settings')
    ])
  ])
});

/* Menu dipilih dari jenis sesi: sesi Guru Mapel berperan Guru tetapi memakai menu sendiri. */
export function menuRoleOf(session){return session?.guruMapel===true?'guruMapel':session?.role;}

export function navigationForRole(role){
  return (NAVIGATION[role]||[]).map(section=>({...section,children:section.children.map(entry=>({...entry}))}));
}

export function flattenNavigation(role){return navigationForRole(role).flatMap(section=>section.children);}
