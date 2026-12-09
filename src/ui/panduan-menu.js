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
  'promotion-input':['Menu ini hanya diisi pada semester Genap (kelas 6: status kelulusan).','Pilih status setiap siswa, lalu tekan Simpan di barisnya.'],
  'print-report':['Periksa Pengaturan Cetak (kertas, margin, tanggal rapor), lalu Simpan Pengaturan Cetak.','Pilih Siswa, atau tekan Semua Siswa.','Tekan Preview, lalu Cetak atau Simpan PDF.'],
  'print-supplement':['Pilih tab Cover, Perlengkapan, atau Kelengkapan Rapor.','Pilih Siswa atau Semua Siswa.','Tekan Preview, lalu Cetak atau Simpan PDF.'],
  'print-ledger':['Periksa Pengaturan Cetak.','Tekan Preview untuk melihat Leger seluruh siswa dan mapel.','Tekan Cetak, Simpan PDF, atau Unduh Excel.'],
});

const KUNCI='erapor-panduan-tutup';
function bacaTertutup(){try{return new Set(JSON.parse(localStorage.getItem(KUNCI)||'[]'));}catch{return new Set();}}
function simpanTertutup(set){try{localStorage.setItem(KUNCI,JSON.stringify([...set]));}catch{/* penyimpanan penuh: abaikan */}}

/* Memasang papan panduan tepat di bawah judul halaman (.page-head) bila menu ini punya panduan.
   Aman dipanggil pada halaman apa pun: halaman tanpa panduan atau tanpa judul tidak diubah. */
export function pasangPanduanMenu(content,route,session){
  if(session?.role!=='teacher'||!content)return;
  const langkah=PANDUAN_MENU[route];
  const kepala=content.querySelector?.('.page-head');
  if(!langkah||!kepala||content.querySelector('[data-panduan-menu]'))return;
  const tertutup=bacaTertutup();
  const papan=document.createElement('details');
  papan.className='panduan-menu';papan.dataset.panduanMenu=route;
  papan.open=!tertutup.has(route);
  papan.innerHTML=`<summary><span class="panduan-ikon" aria-hidden="true">?</span> Cara pakai menu ini</summary><ol>${langkah.map(teks=>`<li>${escapeHtml(teks)}</li>`).join('')}</ol>`;
  papan.addEventListener('toggle',()=>{const set=bacaTertutup();if(papan.open)set.delete(route);else set.add(route);simpanTertutup(set);});
  kepala.after(papan);
}
