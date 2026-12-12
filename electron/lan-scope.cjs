'use strict';

/* PROYEKSI DAN OTORISASI PER CAKUPAN.

   MASALAH YANG DISELESAIKAN DI SINI. Seluruh aplikasi e-Rapor membaca database sebagai satu
   dokumen utuh secara synchronous di 178 tempat. Kalau dokumen itu dikirim apa adanya ke
   laptop setiap guru, maka guru kelas 5B memegang salinan lengkap nilai seluruh sekolah -
   termasuk kelas yang bukan urusannya dan hash kata sandi rekan-rekannya - dan menyembunyikan
   kelas lain lewat tampilan tidak mengubah kenyataan itu sedikit pun.

   Jalan keluarnya BUKAN menulis ulang 178 tempat itu, melainkan mengubah apa yang disebut
   "seluruh dokumen" bagi setiap pengguna. Server menyusun PROYEKSI: dokumen dengan bentuk yang
   sama persis - koleksi yang sama, bentuk kunci yang sama - tetapi hanya berisi catatan yang
   memang menjadi hak pengguna itu. Kode akademik berjalan tanpa perubahan karena ia memang
   tidak pernah membaca kunci di luar cakupannya sendiri.

   DASAR PENYARINGANNYA ADALAH BENTUK KUNCI, BUKAN DAFTAR KOLEKSI YANG DITULIS TANGAN. Seluruh
   catatan bercakupan pada aplikasi ini berkunci `${tahun}|${semester}|${kelas}|...`, sehingga
   satu aturan yang sama berlaku untuk students, assessmentScores, attendance, reportScores,
   dan seterusnya - termasuk koleksi yang ditambahkan di kemudian hari. Daftar yang ditulis
   tangan akan lupa diperbarui; bentuk kunci tidak.

   DUA ATURAN YANG SENGAJA BERBEDA KETATNYA:

   - MEMBACA. Guru menerima catatan kelasnya sendiri DITAMBAH catatan bersama yang memang
     dibutuhkan untuk bekerja: identitas sekolah, daftar mapel, tahun pelajaran, tanggal rapor.
     Catatan milik kelas LAIN tidak pernah ikut.
   - MENULIS. Guru hanya boleh menulis catatan yang berada di dalam cakupannya sendiri. Bahkan
     catatan bersama yang boleh ia BACA tidak boleh ia UBAH; itu wewenang Admin.

   ADMIN tetap seperti sebelumnya. Menu Admin - Leger, Status Rombel, Transkrip, Cetak - memang
   bekerja lintas kelas, jadi membatasinya akan merusak fungsi yang sudah dipakai sekolah.
   Yang tetap tertutup bagi siapa pun, termasuk Admin, adalah berkas mentah database: endpoint
   berkas mentah hanya melayani komputer server itu sendiri. */

const KELAS_SAH=[];
for(const tingkat of [1,2,3,4,5,6])for(const huruf of ['A','B','C','D'])KELAS_SAH.push(`${tingkat}${huruf}`);
const SET_KELAS=new Set(KELAS_SAH);

/* Koleksi yang memuat rahasia akun. Keduanya tidak pernah dikirim utuh kepada Guru. */
const KOLEKSI_AKUN='userAccounts';

function cakupanDariKunci(kunci){
  /* Kunci bercakupan selalu `tahun|semester|kelas|sisa`. Kunci yang dua bagian pertamanya ada
     tetapi bagian ketiganya bukan nama kelas - misalnya `2025/2026|Ganjil 2025/2026` milik
     tanggal rapor - BUKAN milik kelas mana pun, jadi ia catatan bersama. */
  const bagian=String(kunci).split('|');
  if(bagian.length<3)return null;
  return SET_KELAS.has(bagian[2])?`${bagian[0]}|${bagian[1]}|${bagian[2]}`:null;
}

function awalanCakupan(session){
  return `${session.academicYear}|${session.semester}|${session.classId}`;
}

/* Satu-satunya tempat yang memutuskan "kunci ini milik cakupan itu". */
function kunciDalamCakupan(kunci,awalan){
  const teks=String(kunci);
  return teks===awalan||teks.startsWith(`${awalan}|`);
}

/* ------------------------------------------------------------- AKUN GURU MAPEL (v1.5.9)

   Guru Mapel (PJOK, Agama, dst.) bekerja di BEBERAPA rombel, tetapi hanya pada mapel tugasnya.
   Izinnya dihitung ulang dari catatan akunnya di dokumen server pada SETIAP permintaan, bukan
   disimpan di sesi: tugas yang dicabut Admin langsung berlaku tanpa menunggu guru keluar.
   Aturannya sama dengan src/services/guru-mapel-tugas.js (Genap memakai tugas Ganjil selama
   Admin belum menyimpan tugas Genap). */
function tugasGuruMapelDariAkun(akun,academicYear,semester){
  if(!akun||akun.kind!=='mapel'||akun.active===false)return new Map();
  const semua=akun.tugas&&typeof akun.tugas==='object'?akun.tugas:{};
  let daftar=semua[`${academicYear}|${semester}`];
  if(!Object.hasOwn(semua,`${academicYear}|${semester}`)&&/^Genap\b/.test(String(semester||''))){
    daftar=semua[`${academicYear}|${String(semester).replace(/^Genap/,'Ganjil')}`];
  }
  const hasil=new Map();
  for(const item of Array.isArray(daftar)?daftar:[]){
    const kelas=String(item?.classId||'');
    if(!SET_KELAS.has(kelas))continue;
    const mapel=(Array.isArray(item.subjectIds)?item.subjectIds:[]).map(String).filter(Boolean);
    if(mapel.length)hasil.set(kelas,new Set([...(hasil.get(kelas)||[]),...mapel]));
  }
  return hasil;
}
function izinGuruMapel(doc,session){
  return tugasGuruMapelDariAkun(doc?.userAccounts?.[session.accountId],session.academicYear,session.semester);
}
function daftarIdMapel(doc){
  const daftar=doc?.masterData?.references?.subjects;
  return new Set((Array.isArray(daftar)?daftar:[]).map(item=>String(item?.id||'')).filter(Boolean));
}
/* Mapel yang disebut di bagian kunci sesudah `tahun|semester|kelas`. */
function mapelDalamKunci(kunci,semuaMapel){
  return String(kunci).split('|').slice(3).filter(bagian=>semuaMapel.has(bagian));
}
/* Medan akun yang hanya boleh diubah Admin. Guru Mapel boleh menulis catatan akunnya sendiri
   (jalur Ganti Password), tetapi tidak boleh menambah tugas atau rombelnya sendiri. */
const MEDAN_AKUN_TERKUNCI=['id','kind','role','username','name','nip','dapodikId','active','tugas','classId'];

/* ------------------------------------------------------------------ PROYEKSI (MEMBACA) */

function akunUntukGuru(semua,accountId){
  /* Guru menerima catatan akunnya SENDIRI saja. Catatan itu memang masih membawa hash kata
     sandinya sendiri, dan itu disengaja: halaman Ganti Password existing memverifikasi kata
     sandi lama dari catatan ini. Mengetahui hash kata sandi sendiri bukan peningkatan hak -
     yang bersangkutan sudah tahu kata sandinya. Yang tidak pernah ia terima adalah catatan
     akun orang lain. */
  const milik=semua?.[accountId];
  return milik?{[accountId]:milik}:{};
}

function proyeksikan(doc,session){
  if(!doc||typeof doc!=='object')return {};
  if(session.role==='admin')return doc;

  if(session.guruMapel===true)return proyeksiGuruMapel(doc,session);
  const awalan=awalanCakupan(session);
  const hasil={};
  for(const [koleksi,isi] of Object.entries(doc)){
    if(koleksi===KOLEKSI_AKUN){hasil[koleksi]=akunUntukGuru(isi,session.accountId);continue;}
    /* Nilai non-objek (appVersion, appSchemaVersion, createdAt) dan array (backupHistory)
       diteruskan apa adanya: tidak ada kunci bercakupan di dalamnya. */
    if(!isi||typeof isi!=='object'||Array.isArray(isi)){hasil[koleksi]=isi;continue;}
    const saring={};
    for(const [kunci,nilai] of Object.entries(isi)){
      const cakupan=cakupanDariKunci(kunci);
      /* Tidak bercakupan = catatan bersama, boleh dibaca. Bercakupan = hanya miliknya sendiri. */
      if(cakupan===null||cakupan===awalan)saring[kunci]=nilai;
    }
    hasil[koleksi]=saring;
  }
  return hasil;
}

/* Guru Mapel menerima catatan bersama, ditambah catatan rombel tugasnya. Catatan rombel itu
   yang menyebut mapel LAIN (nilai, KKTP, deskripsi mapel yang bukan tugasnya) tidak ikut;
   catatan rombel tanpa mapel (daftar siswa, mapping) ikut karena dibutuhkan untuk menilai. */
function proyeksiGuruMapel(doc,session){
  const izin=izinGuruMapel(doc,session);
  const semuaMapel=daftarIdMapel(doc);
  const awalanTahun=`${session.academicYear}|${session.semester}|`;
  const hasil={};
  for(const [koleksi,isi] of Object.entries(doc)){
    if(koleksi===KOLEKSI_AKUN){hasil[koleksi]=akunUntukGuru(isi,session.accountId);continue;}
    if(!isi||typeof isi!=='object'||Array.isArray(isi)){hasil[koleksi]=isi;continue;}
    const saring={};
    for(const [kunci,nilai] of Object.entries(isi)){
      const cakupan=cakupanDariKunci(kunci);
      if(cakupan===null){saring[kunci]=nilai;continue;}
      if(!cakupan.startsWith(awalanTahun))continue;
      const boleh=izin.get(cakupan.slice(awalanTahun.length));
      if(!boleh)continue;
      if(mapelDalamKunci(kunci,semuaMapel).every(id=>boleh.has(id)))saring[kunci]=nilai;
    }
    hasil[koleksi]=saring;
  }
  return hasil;
}

function periksaGuruMapel(perubahan,session,doc){
  const izin=izinGuruMapel(doc,session);
  if(!izin.size)return {boleh:false,alasan:'Akun Guru Mapel ini tidak punya tugas mengajar pada semester sesi ini.'};
  const semuaMapel=daftarIdMapel(doc);
  const awalanTahun=`${session.academicYear}|${session.semester}|`;
  for(const item of perubahan){
    if(!item||typeof item.koleksi!=='string'||typeof item.kunci!=='string')
      return {boleh:false,alasan:'Bentuk perubahan tidak dikenali.'};
    if(item.koleksi===KOLEKSI_AKUN){
      if(item.kunci!==session.accountId)
        return {boleh:false,alasan:'Akun pengguna lain tidak dapat diubah dari sesi Guru.'};
      const lama=doc?.userAccounts?.[session.accountId]||{};
      const baru=item.nilai;
      if(!baru||typeof baru!=='object')return {boleh:false,alasan:'Akun Guru Mapel hanya dapat dihapus Admin.'};
      for(const medan of MEDAN_AKUN_TERKUNCI)
        if(JSON.stringify(lama[medan]??null)!==JSON.stringify(baru[medan]??null))
          return {boleh:false,alasan:'Tugas, nama, dan status akun Guru Mapel hanya dapat diubah Admin.'};
      continue;
    }
    const cakupan=cakupanDariKunci(item.kunci);
    if(cakupan===null)
      return {boleh:false,alasan:`Data bersama sekolah hanya dapat diubah Admin: ${item.koleksi}.`};
    if(!cakupan.startsWith(awalanTahun))
      return {boleh:false,alasan:`Sesi ini masuk pada ${session.semester}, sehingga data semester lain tidak dapat diubah.`};
    const kelas=cakupan.slice(awalanTahun.length);
    const boleh=izin.get(kelas);
    if(!boleh)return {boleh:false,alasan:`Rombel ${kelas} tidak termasuk tugas mengajar Anda.`};
    /* Hanya catatan yang menyebut mapel tugasnya. Data rombel tanpa mapel (siswa, absensi,
       catatan wali kelas) tetap milik wali kelas. */
    const mapel=mapelDalamKunci(item.kunci,semuaMapel);
    if(!mapel.length)return {boleh:false,alasan:`Data rombel ${kelas} selain mapel tugas Anda hanya dapat diubah wali kelasnya.`};
    const lain=mapel.find(id=>!boleh.has(id));
    if(lain)return {boleh:false,alasan:`Mapel ${lain} di rombel ${kelas} tidak termasuk tugas Anda.`};
  }
  return {boleh:true};
}

/* ------------------------------------------------------------------ OTORISASI (MENULIS) */

/* Setiap perubahan diperiksa satu per satu. Satu perubahan yang tidak sah membatalkan SELURUH
   permintaan, bukan hanya perubahan itu: menerima sebagian membuat guru menyimpan sesuatu yang
   separuhnya diam-diam tidak tersimpan. */
function periksaPerubahan(perubahan,session,doc=null){
  if(!Array.isArray(perubahan)||!perubahan.length)
    return {boleh:false,alasan:'Tidak ada perubahan yang dikirim.'};

  if(session.role==='admin'){
    for(const item of perubahan){
      if(!item||typeof item.koleksi!=='string'||typeof item.kunci!=='string')
        return {boleh:false,alasan:'Bentuk perubahan tidak dikenali.'};
    }
    return {boleh:true};
  }

  if(session.role==='teacher'&&session.guruMapel===true)return periksaGuruMapel(perubahan,session,doc);

  if(session.role!=='teacher'||!SET_KELAS.has(session.classId))
    return {boleh:false,alasan:'Peran atau rombel pada sesi ini tidak sah.'};

  const awalan=awalanCakupan(session);
  for(const item of perubahan){
    if(!item||typeof item.koleksi!=='string'||typeof item.kunci!=='string')
      return {boleh:false,alasan:'Bentuk perubahan tidak dikenali.'};

    if(item.koleksi===KOLEKSI_AKUN){
      /* Guru hanya boleh mengubah akunnya sendiri - itulah jalur Ganti Password. Menulis akun
         orang lain berarti mengganti kata sandi rekannya. */
      if(item.kunci!==session.accountId)
        return {boleh:false,alasan:'Akun pengguna lain tidak dapat diubah dari sesi Guru.'};
      continue;
    }

    const cakupan=cakupanDariKunci(item.kunci);
    if(cakupan===null)
      return {boleh:false,alasan:`Data bersama sekolah hanya dapat diubah Admin: ${item.koleksi}.`};
    if(cakupan!==awalan){
      /* Cakupan terdiri dari tahun, semester, DAN rombel. Menyebut "rombel" untuk setiap
         penolakan menyesatkan guru yang sebenarnya salah semester: ia melihat namanya sendiri
         pada pesan dan mengira aplikasi rusak. Sebut bagian yang benar-benar berbeda. */
      const milikKunci=cakupan.split('|');
      if(milikKunci[2]!==session.classId)
        return {boleh:false,alasan:`Sesi ini hanya berwenang atas rombel ${session.classId}.`};
      return {boleh:false,alasan:`Sesi ini masuk pada ${session.semester}, sehingga data ${milikKunci[1]} tidak dapat diubah. Keluar lalu masuk kembali pada semester tersebut.`};
    }
  }
  return {boleh:true};
}

/* Catatan akun tidak boleh kehilangan rahasianya hanya karena klien mengirim salinan yang
   sudah disaring. Halaman Admin menulis ulang catatan Guru dengan sebaran objek
   (`{...catatanLama, active:true}`); kalau salinan di klien tidak membawa passwordHash, hasil
   sebarannya akan MENGHAPUS kata sandi guru tersebut. Karena itu nilai lama dipertahankan
   ketika yang masuk tidak menyebutkannya. */
function gabungCatatanAkun(lama,baru){
  if(!baru||typeof baru!=='object')return baru;
  const hasil={...baru};
  for(const medan of ['passwordHash','recoveryHash']){
    const masuk=hasil[medan];
    if((masuk===undefined||masuk===null)&&lama&&lama[medan]!==undefined&&lama[medan]!==null)
      hasil[medan]=lama[medan];
  }
  return hasil;
}

module.exports={proyeksikan,periksaPerubahan,cakupanDariKunci,kunciDalamCakupan,
  awalanCakupan,gabungCatatanAkun,tugasGuruMapelDariAkun,izinGuruMapel,KELAS_SAH,KOLEKSI_AKUN};
