/* ALUR PENGERJAAN RAPOR (v1.4.58).
   Permintaan pemilik: Admin dan Guru tidak boleh bingung harus mengerjakan apa dulu. Modul ini
   menyusun langkah kerja BERURUTAN - sama dengan urutan grup menu - beserta statusnya yang
   dihitung dari data tersimpan. Hanya membaca; tidak ada data yang diubah.

   Status: 'selesai' | 'proses' (ada persen) | 'belum' | 'opsional' | 'info' | 'siap' | 'tunggu'.
   Langkah wajib pertama yang belum selesai ditandai `berikutnya`; bila semuanya selesai, langkah
   'siap' (cetak) yang menjadi berikutnya. */

function persen(bagian,total){return total?Math.round(bagian/total*100):0;}

function statusDariPersen(nilai,adaData=true){
  if(!adaData)return {status:'belum',persen:0};
  if(nilai>=100)return {status:'selesai',persen:100};
  if(nilai>0)return {status:'proses',persen:nilai};
  return {status:'belum',persen:0};
}

function tandaiBerikutnya(langkah){
  const wajib=langkah.find(item=>item.status==='belum'||item.status==='proses')||langkah.find(item=>item.status==='siap');
  return langkah.map((item,index)=>({...item,nomor:index+1,berikutnya:item===wajib}));
}

/* Guru. `report` = getReportCompleteness(session); `mapelTanpaCp` = mapelTanpaCapaian(session). */
/* LOGO, TANDA TANGAN & TANGGAL (v1.5.56). Permintaan pemilik: bila logo sudah diunggah dan
   tanggal rapor sudah diisi, langkahnya harus hijau, bukan "Periksa" selamanya. Keduanya tetap
   tidak menahan langkah lain: yang belum lengkap berstatus 'info' dengan keterangan apa yang
   kurang. `kurang` = daftar nama isian yang masih kosong. */
function langkahDokumen(kurang,lengkap){
  return kurang.length?{ket:`Belum diisi: ${kurang.join(', ')}.`,status:'info'}:{ket:lengkap,status:'selesai'};
}

/* `cetak` = {kepala,wali,tanggal} dari getPrintSettings(session) (boleh tidak dikirim). */
/* `opsional` = {profil,kegiatan}: jumlah siswa yang sudah punya isian (boleh tidak dikirim).
   Langkah opsional yang sudah dipakai berstatus 'selesai' (hijau) dengan tanda `opsional:true`
   supaya tetap tidak dihitung sebagai pekerjaan wajib. Yang belum dipakai tetap 'opsional'. */
function langkahOpsional(jumlah,n,ketBawaan){
  return jumlah>0?{status:'selesai',opsional:true,ket:`Sudah diisi untuk ${jumlah} dari ${n} siswa.`}:{status:'opsional',ket:ketBawaan};
}
/* Kegiatan: sebutkan jenis yang sudah diisi (Intrakurikuler, Kokurikuler, Ekstrakurikuler) beserta
   jumlah siswanya, dan jenis yang belum, supaya guru tidak ragu. */
const JENIS_KEGIATAN=[['intrakurikuler','Intrakurikuler'],['kokurikuler','Kokurikuler'],['ekstrakurikuler','Ekstrakurikuler']];
function langkahKegiatan(opsional,n){
  const dasar=langkahOpsional(opsional?.kegiatan||0,n,'Isi bila siswa mengikuti kegiatan. Tidak menahan cetak rapor.');
  const rinci=opsional?.rincianKegiatan;
  if(dasar.status!=='selesai'||!rinci)return dasar;
  const terisi=JENIS_KEGIATAN.filter(([k])=>rinci[k]>0).map(([k,label])=>`${label} (${rinci[k]} siswa)`);
  const belum=JENIS_KEGIATAN.filter(([k])=>!(rinci[k]>0)).map(([,label])=>label);
  return {...dasar,ket:`Sudah diisi: ${terisi.join(', ')}.${belum.length?` Belum diisi: ${belum.join(', ')}.`:''}`};
}
export function langkahGuru({report,mapelTanpaCp=[],genap=false,cetak=null,opsional=null}){
  const murid=report?.students||[];const n=murid.length;
  const jumlah=fungsi=>murid.filter(fungsi).length;
  const kategori=kunci=>persen(jumlah(row=>row.categories?.[kunci]!==false),n);
  const identitas=persen(jumlah(row=>row.categories?.identity!==false&&row.categories?.religion!==false),n);
  const nilai=persen(jumlah(row=>row.categories?.scores!==false&&row.categories?.descriptions!==false),n);
  /* KKTP dan Penilaian ikut hijau begitu nilai rapor seluruh siswa lengkap: bobot dan KKTP
     sudah terpakai dan nilainya sudah ada, jadi tidak ada lagi yang perlu diperiksa. */
  const nilaiLengkap=n>0&&nilai>=100;
  const dokumenGuru=cetak
    ?langkahDokumen([!cetak.kepala&&'nama/NIP kepala sekolah',!cetak.wali&&'nama wali kelas',!cetak.tanggal&&'tanggal rapor'].filter(Boolean),
      'Kepala sekolah, wali kelas, dan tanggal rapor sudah terisi.')
    :{ket:'Periksa nama kepala sekolah, wali kelas, kota, dan tanggal rapor.',status:'info'};
  const langkah=[
    {id:'siswa',judul:'Data Siswa',ket:n?'Lengkapi identitas dan agama setiap siswa.':'Belum ada siswa. Tambahkan atau impor data siswa kelas.',route:'student-update',...statusDariPersen(identitas,n>0)},
    {id:'cp',judul:'Capaian Pembelajaran',ket:mapelTanpaCp.length?`Belum ada Butir CP aktif: ${mapelTanpaCp.slice(0,3).join(', ')}${mapelTanpaCp.length>3?`, dan ${mapelTanpaCp.length-3} lainnya`:''}.`:'Butir CP aktif tersedia untuk semua mapel.',route:'objectives',status:mapelTanpaCp.length?'belum':'selesai'},
    {id:'kktp',judul:'KKTP & Bobot Nilai',ket:'Bawaan KKTP 75. Ubah hanya bila sekolah memakai angka lain.',route:'weights',status:nilaiLengkap?'selesai':'info'},
    {id:'penilaian',judul:'Penilaian',ket:'Isi nilai formatif dan sumatif setiap mata pelajaran.',route:'assessment',status:nilaiLengkap?'selesai':'info'},
    {id:'sikap',judul:'Profil Lulusan',route:'attitudes',...langkahOpsional(opsional?.profil||0,n,'Delapan dimensi profil lulusan, bila sekolah memakainya.')},
    {id:'kegiatan',judul:'Kegiatan (Intra, Ko, Ekstrakurikuler)',route:'intracurricular-input',...langkahKegiatan(opsional,n)},
    {id:'absensi',judul:'Absensi Siswa',ket:'Rekap sakit, izin, dan alpa semester ini.',route:'attendance',...statusDariPersen(kategori('attendance'),n>0)},
    {id:'nilai-rapor',judul:'Input Nilai Rapor & Deskripsi',ket:'Hitung nilai rapor dari penilaian, atau impor nilai manual.',route:'report-input',...statusDariPersen(nilai,n>0)},
    {id:'catatan',judul:'Catatan Wali Kelas',ket:'Satu catatan untuk setiap siswa.',route:'homeroom-note',...statusDariPersen(kategori('homeroomNote'),n>0)},
    ...(genap?[{id:'kenaikan',judul:'Kenaikan Kelas',ket:'Tentukan naik kelas / lulus di akhir tahun.',route:'promotion-input',...statusDariPersen(kategori('finalStatus'),n>0)}]:[]),
    {id:'dokumen',judul:'Tanggal Cetak & Penanda Tangan',route:'account-settings',...dokumenGuru},
    /* Cetak bukan pekerjaan isian: 'siap' bila semua siswa lengkap, selain itu 'tunggu'. */
    {id:'cetak',judul:'Cetak Rapor, Pelengkap & Leger',ket:report?.status==='COMPLETE'?'Semua siswa lengkap. Rapor siap dicetak.':'Bisa dicetak setelah langkah di atas lengkap.',route:'print-report',status:report?.status==='COMPLETE'?'siap':'tunggu'},
  ];
  return tandaiBerikutnya(langkah);
}

/* Admin. `kesiapan` = getAdminReadiness(session); `persenRapor` = kelengkapan rapor sekolah;
   `dokumen` = {logo,kepala,tanggal} (boleh tidak dikirim). */
export function langkahAdmin({kesiapan,persenRapor=0,dokumen=null}){
  const butir=Object.fromEntries((kesiapan?.items||[]).map(item=>[item.id,item]));
  const siap=(...ids)=>ids.every(id=>butir[id]?.done);
  const alasan=id=>butir[id]&&!butir[id].done?butir[id].reason:'';
  const langkah=[
    {id:'dapodik',judul:'Ambil Data Dapodik',ket:'Opsional (aplikasi Windows): isi Web Service Dapodik sekali, lalu ambil data siswa dan guru per rombel.',route:'dapodik-service',status:'opsional'},
    {id:'sekolah',judul:'Data Sekolah & Kepala Sekolah',ket:alasan('school-identity')||alasan('principal')||'Identitas sekolah dan kepala sekolah lengkap.',route:'reference-school',status:siap('school-identity','principal')?'selesai':'belum'},
    {id:'rombel',judul:'Data Guru (Wali Kelas)',ket:alasan('class-teachers')||'Rombel yang dipakai sudah punya wali kelas.',route:'reference-teachers',status:siap('class-teachers')?'selesai':'belum'},
    {id:'siswa',judul:'Data Siswa',ket:alasan('students')||'Setiap rombel yang dipakai sudah berisi siswa.',route:'reference-students',status:siap('students')?'selesai':'belum'},
    {id:'mapping',judul:'Mapping Mata Pelajaran',ket:alasan('subject-mapping')||'Setiap rombel punya mata pelajaran aktif.',route:'reference-mapping',status:siap('subject-mapping')?'selesai':'belum'},
    {id:'cp',judul:'Pembelajaran / CP & KKTP',ket:alasan('learning-objectives')||alasan('assessment-settings')||'Butir CP dan KKTP tersedia untuk semua mapel aktif.',route:'reference-learning',status:siap('learning-objectives','assessment-settings')?'selesai':'belum'},
    {id:'akun',judul:'Akun Guru & Penugasan',ket:alasan('teacher-accounts')||alasan('teacher-assignments')||'Akun dan mapel tugas setiap guru sudah aktif.',route:'teacher-assignments',status:siap('teacher-accounts','teacher-assignments')?'selesai':'belum'},
    {id:'buka',judul:'Kesiapan Guru: Buka e-Rapor untuk Guru',ket:kesiapan?.active?'Guru sudah dapat masuk ke akunnya dan mengerjakan menu Guru.':'Tekan AKTIFKAN e-RAPOR UNTUK GURU setelah langkah di atas lengkap. Setelah itu guru masuk dengan username Guru1A, Guru2A, dst.',route:'teacher-readiness',status:kesiapan?.active?'selesai':'belum'},
    {id:'dokumen',judul:'Logo, Tanda Tangan & Tanggal Rapor',route:dokumen&&dokumen.logo&&dokumen.kepala&&!dokumen.tanggal?'reference-report-date':'reference-branding',
      ...(dokumen
        ?langkahDokumen([!dokumen.logo&&'logo',!dokumen.kepala&&'nama/NIP kepala sekolah',!dokumen.tanggal&&'tanggal rapor semester ini'].filter(Boolean),
          'Logo, penanda tangan, dan tanggal rapor semester ini sudah terisi.')
        :{ket:'Periksa logo, tanda tangan kepala sekolah, dan tanggal rapor sebelum guru mencetak.',status:'info'})},
    {id:'pantau',judul:'Pantau Penilaian Guru',ket:`Kelengkapan rapor seluruh rombel: ${persenRapor}%.`,route:'assessment-status',...statusDariPersen(persenRapor)},
    {id:'kirim',judul:'Kirim Nilai ke Dapodik',ket:'Opsional, setelah rapor seluruh rombel selesai.',route:'dapodik-push',status:'opsional'},
    {id:'transkrip',judul:'Transkrip, SKL & SKKB Kelas 6',ket:'Hanya di akhir tahun untuk siswa kelas 6.',route:'transcript-settings',status:'opsional'},
  ];
  return tandaiBerikutnya(langkah);
}

export const LABEL_STATUS_ALUR=Object.freeze({selesai:'Selesai',proses:'Sedang dikerjakan',belum:'Belum',opsional:'Opsional',info:'Periksa',siap:'Siap dicetak',tunggu:'Menunggu'});
