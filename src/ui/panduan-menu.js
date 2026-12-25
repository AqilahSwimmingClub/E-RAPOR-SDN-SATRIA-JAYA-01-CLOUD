/* PANDUAN SINGKAT SETIAP MENU GURU (v1.4.95) - permintaan pemilik.

   Banyak guru masih bingung memakai fitur di setiap menu. Di bawah judul halaman kini ada papan
   "Cara pakai menu ini" berisi langkah singkat berurutan. Papan dapat ditutup; pilihan buka/tutup
   diingat per menu di perangkat ini, jadi guru yang sudah paham tidak terganggu.

   Panduan HANYA teks: tidak membaca maupun mengubah data apa pun, sehingga tidak dapat
   memengaruhi nilai atau rapor. */
import { escapeHtml } from './dom.js';

export const PANDUAN_MENU=Object.freeze({
  'student-update':['Periksa data siswa kelas Anda di tabel.','Tekan Edit pada siswa yang datanya perlu diperbaiki, atau Tambah Siswa / Import Excel bila ada siswa baru.','Data siswa ini dipakai di identitas rapor.'],
  objectives:['Pilih Mata Pelajaran Aktif.','Tekan Pakai TP Bawaan, atau Tambah CP / Import TP untuk menyusun CP/TP sendiri.','Butir CP yang aktif inilah yang muncul di menu Penilaian dan deskripsi rapor.'],
  weights:['Pilih Mata Pelajaran Aktif (atau Semua Mapel Sekaligus).','Atur bobot setiap komponen sampai totalnya 100%, lalu tekan Simpan Bobot.','Bila perlu, pilih cara Katrol Nilai di bagian bawah, lihat pratinjaunya, lalu tekan Simpan Katrol.'],
  assessment:['Pilih Mata Pelajaran Aktif, Jenis Penilaian, dan Butir CP yang Dinilai.','Formatif: tekan Tambah Penilaian setiap kali menilai lagi (jumlahnya bebas).','Ketik nilai 0-100. Kotak kosong tidak dihitung.','Tekan Simpan Nilai.'],
  attitudes:['Pilih Siswa.','Untuk setiap dimensi Profil Lulusan, pilih Tingkat Perkembangan dan Bukti Perilaku, atau tekan Isi Semua Siswa.','Tekan Simpan Profil Lulusan.'],
  'intracurricular-input':['Pilih Mata Pelajaran, Jenis Penilaian, Predikat, dan Butir CP.','Tekan Isi Otomatis Semua Siswa untuk menyusun deskripsi.','Periksa hasilnya, lalu tekan Simpan Semua.'],
  'cocurricular-input':['Pilih Kegiatan Kokurikuler, atau pilih "Ketik kegiatan sendiri" (paling atas) untuk mengetik nama kegiatan.','Pilih Predikat dan centang Dimensi Profil Lulusan (maks. 3).','Tekan Isi Otomatis Semua Siswa, periksa deskripsinya.','Tekan Simpan Semua.'],
  'extra-input':['Pilih Ekstrakurikuler dan Predikat.','Tekan Isi Otomatis Semua Siswa, periksa deskripsinya.','Tekan Simpan Semua.'],
  attendance:['Pilih Tanggal.','Pilih status setiap siswa (Hadir, Sakit, Izin, Alpa), atau tekan Tandai Semua Hadir.','Tekan Simpan Absensi. Rekap semester otomatis masuk ke rapor.'],
  'report-input':['Pilih Mata Pelajaran Aktif.','Periksa Nilai Otomatis setiap siswa (hasil Penilaian + Bobot + Katrol).','Tekan Simpan Hasil Otomatis, atau buka tab Input Manual bila ingin mengetik nilai sendiri.','Ubah deskripsi lewat tombol Edit Deskripsi bila perlu.'],
  'report-import':['Pilih Mata Pelajaran Aktif, lalu tekan Download Template.','Isi kolom Nilai Manual di Excel (kolom Nama Siswa jangan dihapus).','Tekan Upload File (CSV/Excel), periksa preview, lalu tekan Simpan.'],
  'homeroom-note':['Pilih Siswa.','Tulis catatan wali kelas (atau tekan Terapkan ke Semua Siswa).','Tekan Simpan Catatan.'],
  'promotion-input':['Menu ini hanya diisi pada semester Genap (kelas 6: status kelulusan).','Tekan Naik Semua (kelas 6: Lulus Semua) untuk mengisi siswa yang statusnya masih kosong. Belum tersimpan.','Ubah siswa yang berbeda (mis. Tinggal di kelas), lalu tekan Simpan Semua. Simpan di satu baris tetap bisa dipakai.'],
  'print-report':['Periksa Pengaturan Cetak (kertas, margin, tanggal rapor), lalu Simpan Pengaturan Cetak.','Pilih Siswa, atau tekan Semua Siswa.','Tekan Preview, lalu Cetak atau Simpan PDF.'],
  'print-supplement':['Pilih tab Cover, Perlengkapan, Surat Pindah, atau Kelengkapan Rapor.','Pilih Siswa atau Semua Siswa.','Tekan Preview, lalu Cetak atau Simpan PDF.'],
  'print-ledger':['Periksa Pengaturan Cetak.','Tekan Preview untuk melihat Leger seluruh siswa dan mapel.','Tekan Cetak, Simpan PDF, atau Unduh Excel.'],
});

/* PANDUAN ADMIN & LANGKAH ALUR (v1.5.2) - permintaan pemilik: sekolah yang membeli aplikasi
   tidak boleh bingung urutan pemakaiannya. Admin kini juga punya papan "Cara pakai menu ini",
   dan setiap halaman yang termasuk alur kerja menampilkan "Langkah X dari Y" beserta tombol
   ke langkah sebelumnya dan berikutnya. Urutannya sama dengan nomor grup menu.
   Tetap HANYA teks dan tautan: tidak membaca maupun mengubah data. */
export const PANDUAN_ADMIN=Object.freeze({
  'dapodik-service':['Khusus aplikasi Windows. Lewati langkah ini bila sekolah tidak memakai Dapodik.','Isi Alamat Web Service Dapodik: http://localhost:5774 bila Dapodik di komputer ini, alamat 192.168.x.x bila di komputer lain pada WiFi sekolah, atau alamat 26.x.x.x bila lewat Radmin VPN. Lalu isi NPSN dan tempel Token dari menu Web Service di aplikasi Dapodik.','Kosongkan Semester supaya otomatis mengikuti Dapodik. Token cukup diisi sekali.','Tekan Simpan Konfigurasi, lalu Tes Koneksi.'],
  'dapodik-pull':['Pilih data guru yang diambil: Nama guru saja, atau Guru langsung ke rombel.','Tekan Ambil Data Dapodik. Hasilnya pratinjau; belum ada data yang berubah.','Pilih rombel satu per satu dan cocokkan siswanya dengan data nyata. Lepas centang bila ada yang tidak sesuai.','Tekan Terapkan Data. Ulangi kapan saja bila ada siswa baru atau pindahan.'],
  'reference-school':['Isi Nama Sekolah, NPSN, alamat, serta Nama dan NIP Kepala Sekolah.','Tekan Simpan Data Sekolah. Data ini tercetak di seluruh rapor.'],
  'reference-classes':['Periksa daftar rombel 1A sampai 6D dan tahun pelajaran yang tersedia.','Di awal tahun pelajaran baru, tambahkan tahun pelajarannya; Salin dari Tahun Sebelumnya bila ingin memakai pengaturan tahun lalu.','Tekan Simpan Referensi.'],
  'reference-teachers':['Isi wali kelas setiap rombel yang dipakai: tekan Edit, lalu ketik nama atau pilih dari daftar guru Dapodik (NIP ikut terisi).','Rombel yang namanya masih "Guru / Wali Kelas ..." dianggap tidak dipakai.','Satu guru yang tercatat di dua rombel ditandai. Tekan Kosongkan, lalu isi rombel itu dengan guru lain bila perlu.'],
  'reference-students':['Pilih rombel (1A sampai 6D) untuk melihat siswanya. Angka di tombol adalah jumlah siswa.','Cocokkan dengan daftar siswa nyata. Tekan Edit untuk memperbaiki data siswa.','Siswa baru: Tambah Siswa, Import Excel, atau Ambil Data Dapodik.'],
  'reference-subjects':['Periksa daftar mata pelajaran sekolah.','Tekan Edit bila nama mata pelajaran perlu disesuaikan.'],
  'reference-mapping':['Nyalakan Aktif untuk mata pelajaran yang dipakai sekolah dan atur urutannya.','Urutan ini dipakai di Penilaian, Rapor, Leger, dan Transkrip.','Tekan Simpan Mapping.'],
  'reference-learning':['Tekan Pakai TP Bawaan untuk memakai CP/TP yang sudah disiapkan aplikasi, atau Import TP untuk TP sekolah sendiri.','Guru juga dapat menyusun CP di akunnya masing-masing.'],
  'teacher-assignments':['Untuk setiap rombel yang dipakai: tekan Tugaskan, centang mata pelajarannya, lalu Simpan Penugasan.','Tekan Aktifkan supaya akun guru dapat dipakai.','Tekan Reset Password untuk membuat password sementara. Catat dan berikan kepada guru; username-nya Guru1A, Guru2A, dan seterusnya.'],
  'teacher-readiness':['Periksa Checklist Kesiapan. Yang belum siap disebutkan beserta rombelnya.','Lengkapi yang kurang lewat menu yang disebutkan.','Bila semua siap, tekan AKTIFKAN e-RAPOR UNTUK GURU. Sejak itu guru dapat masuk ke akunnya dan mengerjakan menu Guru.'],
  'reference-branding':['Pilih logo sekolah dan tanda tangan kepala sekolah.','Tekan Simpan Logo dan Tanda Tangan.'],
  'reference-report-date':['Isi Kota Penandatanganan dan Tanggal Rapor.','Tekan Simpan Tanggal Rapor.'],
  'assessment-status':['Pantau kelengkapan penilaian setiap rombel.','Hubungi guru yang rombelnya belum lengkap.'],
  'dapodik-push':['Opsional, setelah rapor seluruh rombel selesai.','Tekan Kirim Nilai ke Dapodik. Nilai yang sudah terkirim tidak dikirim ulang.'],
  'transcript-settings':['Hanya untuk siswa kelas 6 di akhir tahun pelajaran.','Atur Transkrip, SKL, dan SKKB, lalu lanjutkan ke menu berikutnya di grup 7.'],
});

/* Urutan langkah kerja. Langkah opsional tetap ditampilkan supaya Admin tahu boleh dilewati. */
export const ALUR_ADMIN=Object.freeze([
  ['dapodik-service','Web Service Dapodik',true],['dapodik-pull','Ambil Data Dapodik',true],
  ['reference-school','Data Sekolah'],['reference-classes','Data Kelas/Rombel'],['reference-teachers','Data Guru (Wali Kelas)'],['reference-students','Data Siswa'],
  ['reference-subjects','Mata Pelajaran'],['reference-mapping','Mapping Mata Pelajaran'],['reference-learning','Pembelajaran / CP'],
  ['teacher-assignments','Akun Guru & Penugasan'],['teacher-readiness','Kesiapan Guru'],
  ['reference-branding','Logo dan Tanda Tangan'],['reference-report-date','Tanggal Rapor'],
  ['assessment-status','Pantau Penilaian'],['dapodik-push','Kirim Nilai ke Dapodik',true],['transcript-settings','Transkrip-SKL-SKKB Kelas 6',true]
].map(([route,judul,opsional])=>Object.freeze({route,judul,opsional:Boolean(opsional)})));
export const ALUR_GURU=Object.freeze([
  ['student-update','Data Siswa'],['objectives','Capaian Pembelajaran'],['weights','KKTP'],['assessment','Penilaian'],
  ['attitudes','Profil Lulusan',true],['intracurricular-input','Intrakurikuler',true],['cocurricular-input','Kokurikuler',true],['extra-input','Ekstrakurikuler',true],
  ['attendance','Absensi Siswa'],['report-input','Input Nilai Rapor'],['homeroom-note','Catatan Wali Kelas'],['promotion-input','Kenaikan Kelas (Genap)',true],['print-report','Cetak Rapor']
].map(([route,judul,opsional])=>Object.freeze({route,judul,opsional:Boolean(opsional)})));

/* Penanda "Langkah X dari Y" dengan tautan ke langkah sebelumnya dan berikutnya. */
export function langkahAlur(role,route){
  const alur=role==='admin'?ALUR_ADMIN:role==='teacher'?ALUR_GURU:[];
  const index=alur.findIndex(item=>item.route===route);
  if(index<0)return null;
  return {nomor:index+1,total:alur.length,ini:alur[index],sebelum:alur[index-1]||null,berikut:alur[index+1]||null};
}

const KUNCI='erapor-panduan-tutup';
function bacaTertutup(){try{return new Set(JSON.parse(localStorage.getItem(KUNCI)||'[]'));}catch{return new Set();}}
function simpanTertutup(set){try{localStorage.setItem(KUNCI,JSON.stringify([...set]));}catch{/* penyimpanan penuh: abaikan */}}

/* Memasang papan panduan tepat di bawah judul halaman (.page-head) bila menu ini punya panduan.
   Aman dipanggil pada halaman apa pun: halaman tanpa panduan atau tanpa judul tidak diubah. */
export function pasangPanduanMenu(content,route,session){
  const role=session?.role;
  if((role!=='teacher'&&role!=='admin')||!content)return;
  const kepala=content.querySelector?.('.page-head');
  if(!kepala||content.querySelector('[data-panduan-menu]')||content.querySelector('[data-langkah-alur]'))return;
  const langkah=(role==='admin'?PANDUAN_ADMIN:PANDUAN_MENU)[route];
  const alur=langkahAlur(role,route);
  let sisip=kepala;
  if(alur){
    /* Penanda langkah selalu terlihat walau papan panduan ditutup. */
    const bar=document.createElement('nav');
    bar.className='langkah-alur';bar.dataset.langkahAlur=route;bar.setAttribute('aria-label','Langkah alur kerja');
    bar.innerHTML=`<span class="langkah-alur-posisi">Langkah ${alur.nomor} dari ${alur.total}${alur.ini.opsional?' <em>(opsional)</em>':''}</span>${alur.sebelum?`<a class="btn btn-light btn-small" href="#${escapeHtml(alur.sebelum.route)}" data-langkah-sebelum>← ${escapeHtml(alur.sebelum.judul)}</a>`:''}${alur.berikut?`<a class="btn btn-primary btn-small" href="#${escapeHtml(alur.berikut.route)}" data-langkah-berikut>Lanjut: ${escapeHtml(alur.berikut.judul)} →</a>`:'<span class="langkah-alur-selesai">Langkah terakhir</span>'}`;
    sisip.after(bar);sisip=bar;
  }
  if(!langkah)return;
  const tertutup=bacaTertutup();
  const papan=document.createElement('details');
  papan.className='panduan-menu';papan.dataset.panduanMenu=route;
  papan.open=!tertutup.has(route);
  papan.innerHTML=`<summary><span class="panduan-ikon" aria-hidden="true">?</span> Cara pakai menu ini</summary><ol>${langkah.map(teks=>`<li>${escapeHtml(teks)}</li>`).join('')}</ol>`;
  papan.addEventListener('toggle',()=>{const set=bacaTertutup();if(papan.open)set.delete(route);else set.add(route);simpanTertutup(set);});
  sisip.after(papan);
}
