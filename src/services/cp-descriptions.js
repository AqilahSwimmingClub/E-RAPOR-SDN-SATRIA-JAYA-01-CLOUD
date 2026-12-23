import { categoryForScore, REPORT_CATEGORIES } from './report-rubric.js';
import { capaianPembelajaranFor } from './learning-objectives.js';

/* SATU CP, DUA KONTEKS DESKRIPSI YANG WAJIB BERBEDA.

   Capaian Pembelajaran adalah acuan kompetensi resmi per mata pelajaran dan fase. Dua fitur
   membacanya, dan keduanya menghasilkan kalimat yang berbeda karena menjawab pertanyaan yang
   berbeda:

     INTRAKURIKULER  "pada kegiatan penilaian ini, kompetensi apa yang ditunjukkan anak, dan
                     seberapa baik?" -> BUTIR CP YANG DIPILIH GURU + jenis TEORI/PRAKTIK +
                     PREDIKAT kegiatan.
     NILAI RAPOR     "sepanjang semester, bagaimana capaian kompetensi anak?" -> kompetensi
                     mata pelajaran + NILAI AKHIR terhadap KKTP.

   Karena itu berkas ini memuat penyusun kalimat yang TERPISAH untuk masing-masing, bukan satu
   yang dipakai bergantian. Menyatukannya akan membuat kolom Intrakurikuler dan kolom Capaian
   Kompetensi di rapor berbunyi sama persis.

   TIGA HAL YANG TIDAK PERNAH MASUK KE KALIMAT:

   - FASE A/B/C. Fase tetap dipakai sebagai metadata pemetaan kelas dan CP, tetapi rapor dibaca
     orang tua: yang dibicarakan kemampuan anaknya, bukan kode administratif kurikulum.
   - KODE CP dan nomor butir. Sama alasannya.
   - NAMA MATA PELAJARAN. Nama mapel sudah tercetak pada kolom rapor dan pada layar aplikasi.
     Mengulangnya di dalam kalimat menghasilkan "menunjukkan kemampuan yang baik dalam mata
     pelajaran IPAS" - kalimat yang tidak menerangkan satu kompetensi pun. Deskripsi langsung
     menyebut KOMPETENSINYA. */

/* Merangkai daftar menjadi frasa Indonesia yang wajar: "A", "A dan B", "A, B, serta C".

   Dua butir dirangkai TANPA koma - "A, dan B" bukan bahasa Indonesia yang benar - dan tiga
   butir atau lebih ditutup dengan "serta" supaya kalimatnya tidak berbunyi seperti daftar. */
function rangkai(daftar){
  const isi=[...new Set(daftar.map(item=>String(item||'').trim()).filter(Boolean))];
  if(!isi.length)return '';
  if(isi.length===1)return isi[0];
  /* Bila salah satu bagian sudah memuat "dan" di dalamnya, penghubungnya memakai "serta"
     supaya kalimatnya tidak berbunyi "... dan ... dan ...". */
  if(isi.length===2)
    return `${isi[0]} ${isi.some(item=>/\sdan\s/i.test(item))?'serta':'dan'} ${isi[1]}`;
  return `${isi.slice(0,-1).join(', ')}, serta ${isi.at(-1)}`;
}

/* Nama elemen ditulis PERSIS seperti pada dokumen resmi, termasuk kapitalisasinya. Menurunkan
   huruf pertamanya agar "mengalir" di tengah kalimat justru merusak nama yang berkapital di
   tengah - "Analisis Data dan Peluang" menjadi "analisis Data dan Peluang". */
function namaElemen(teks){return String(teks||'').trim();}

/* Acuan CP satu mata pelajaran untuk rombel pada sesi berjalan. Mengembalikan null bila mata
   pelajaran itu memang belum berlaku pada fase tersebut, atau elemennya belum diketahui. */
export function cpAcuanFor(session,subjectId){
  const cp=capaianPembelajaranFor(session,subjectId);
  if(!cp||!cp.available)return null;
  const elemen=(cp.elements||[]).map(item=>item.name).filter(Boolean);
  if(!elemen.length)return null;
  return {phase:cp.phase,grade:cp.grade,elements:elemen,regulation:cp.regulation,naskah:cp.naskah};
}

/* Alasan CP tidak dapat dipakai, untuk ditampilkan apa adanya kepada guru. */
export function cpAlasanTidakTersedia(session,subjectId){
  const cp=capaianPembelajaranFor(session,subjectId);
  if(!cp)return 'Fase tidak dapat ditentukan dari rombel aktif.';
  if(!cp.available)return cp.naskahReason||'Mata pelajaran ini belum berlaku pada fase rombel aktif.';
  if(!(cp.elements||[]).length)
    return 'Elemen CP resmi untuk mata pelajaran ini belum tersedia pada dataset aplikasi.';
  return null;
}

/* ------------------------------------------------------------------- JENIS PENILAIAN

   HANYA ADA DUA, dan keduanya milik INTRAKURIKULER - bukan milik Butir CP dan bukan milik
   Rapor. "Teori + Praktik" dihapus: satu kegiatan penilaian menilai satu sisi, dan guru yang
   ingin menilai keduanya cukup mencatat dua penilaian. */
export const JENIS_INTRAKURIKULER=Object.freeze([
  Object.freeze({id:'teori',label:'Teori',singkat:'Teori'}),
  Object.freeze({id:'praktik',label:'Praktik',singkat:'Praktik'}),
]);
export const JENIS_INTRAKURIKULER_IDS=Object.freeze(JENIS_INTRAKURIKULER.map(item=>item.id));
export function jenisIntrakurikuler(id){
  return JENIS_INTRAKURIKULER.find(item=>item.id===String(id||''))||null;
}
export function jenisIntrakurikulerValid(id){return JENIS_INTRAKURIKULER_IDS.includes(String(id||''));}

/* ------------------------------------------------ SUBSTANSI SATU BUTIR MENURUT JENISNYA

   Setiap butir membawa DUA rumusan substansi yang ditulis terpisah sejak awal: satu wajar
   dibaca setelah kata kerja pengetahuan, satu setelah kata kerja keterampilan. Itulah yang
   membuat kalimat Teori dan Praktik tidak lahir dari pertukaran kata secara buta.

   BILA RUMUSAN YANG DIMINTA TIDAK ADA, rumusan yang tersedia dipakai apa adanya. Generator
   TIDAK PERNAH mengarang kompetensi praktik untuk butir yang substansinya memang hanya
   pengetahuan - ia hanya menyusun ulang substansi yang sudah tertulis pada butir itu. */
export function substansiButir(butir,jenis='teori'){
  const teori=String(butir?.teoriTeks??butir?.teori??'').trim();
  const praktik=String(butir?.praktikTeks??butir?.praktik??'').trim();
  if(jenis==='praktik')return praktik||teori||'';
  return teori||praktik||'';
}

/* ------------------------------------------------ BENTUK FRASA KOMPETENSI YANG NATURAL

   Butir CP menuliskan substansinya dalam dua bentuk yang berbeda, dan bedanya penting:

     teori    FRASA BENDA      "bilangan cacah sampai 1.000.000 beserta nilai tempatnya"
     praktik  FRASA KERJA      "melafalkan Surah al-Fatihah dan beberapa surah pendek"

   Kalimat yang kita susun kadang menuntut frasa kerja ("... yang baik dalam MEMAHAMI x") dan
   kadang menuntut frasa benda ("... pemahaman mengenai X"). Dua fungsi di bawah mengubah
   bentuknya seperlunya - dan hanya seperlunya.

   YANG DIJAGA: tidak pernah menempelkan kata kerja di depan frasa yang SUDAH dibuka kata kerja.
   Tanpa penjagaan itu lahir "dalam memahami memahami ..." dan "mengenai memahami ..." - kalimat
   rusak yang justru paling mudah lolos karena datanya tetap terlihat benar. */

/* Kata yang berawalan me- tetapi bukan kata kerja. Tanpa daftar ini "melalui" dan "mengenai"
   akan disangka kata kerja dan frasanya dibiarkan tanpa kata kerja pembuka. */
const BUKAN_KERJA=new Set(['melalui','mengenai','menurut','memang','meski','meskipun','melainkan','menuju']);
function berawalanKerja(teks){
  const kata=String(teks||'').trim().split(/\s+/)[0]?.toLowerCase().replace(/[^a-z]/g,'')||'';
  if(!kata||BUKAN_KERJA.has(kata))return false;
  return /^me[a-z]{4,}$/.test(kata);
}
/* Bentuk yang wajar dibaca SESUDAH kata depan "dalam": frasa kerja. */
function frasaKerja(teks,kerja='memahami'){
  const isi=String(teks||'').trim();
  if(!isi)return '';
  return berawalanKerja(isi)?isi:`${kerja} ${isi}`;
}
/* Bentuk yang wajar dibaca SESUDAH kata depan "mengenai" atau "terhadap": frasa benda.
   Frasa yang sudah dibuka kata kerja dibiarkan apa adanya - membuang kata kerjanya berarti
   mengubah substansi Butir CP, dan itu tidak boleh. */
function frasaBenda(teks){return String(teks||'').trim();}

/* FRASA TP UNTUK DESKRIPSI DARI CENTANG TP (v1.5.32, audit Kurikulum Merdeka).

   Kalimat capaian dibaca "menunjukkan penguasaan yang baik dalam <frasa>" dan "perlu bimbingan
   dalam <frasa>", jadi <frasa> harus frasa kerja:
   - TP yang ditulis dengan kata kerja ("Membaca jam") dipakai apa adanya: "dalam membaca jam".
     Dulu rumusan pengetahuannya ("cara membaca jam") yang dipakai sehingga lahir "dalam cara
     membaca jam".
   - TP berupa frasa benda ("Bilangan cacah sampai 10.000") diberi kata kerja pengetahuan:
     "dalam memahami bilangan cacah sampai 10.000".
   - Subjek yang terbawa dari rumusan TP ("Peserta didik mampu ...") dibuang; nama siswa sudah
     menjadi subjek kalimat.
   Substansi TP tidak pernah diubah atau dipotong. */
const SUBJEK_TP=/^(peserta didik|siswa|murid|ananda)\s+(dapat|mampu|bisa|telah|sudah|akan)?\s*/i;
const BUKAN_KERJA_BER=new Set(['berbagai','beberapa','bersama','berdasarkan','bermacam','berikut','berupa','beserta','berkaitan','berbeda','bersih']);
function kerjaBer(teks){
  const kata=String(teks||'').trim().split(/[\s,]+/)[0]?.toLowerCase().replace(/[^a-z]/g,'')||'';
  return /^ber[a-z]{3,}$/.test(kata)&&!BUKAN_KERJA_BER.has(kata);
}
const NAMA_DIRI_TP=/^(Pancasila|Indonesia|Nusantara|Bhinneka|Allah|Tuhan|Nabi|Rasul|Rasulullah|Al-Qur'?an|Alquran|Quran|Surah|Surat|Asmaul|Yesus|Kristus|Alkitab|Injil|Buddha|Sang|Weda|Hyang|Jawa|Sunda|Bali|Sumatra|Sumatera|Kalimantan|Sulawesi|Papua|Jakarta|Bandung|Bekasi|Inggris|Arab|Garuda|Proklamasi|Sumpah|Undang-Undang|UUD|NKRI|Bahasa)$/;
export function frasaKompetensiTp(butir){
  const teori=String(butir?.teoriTeks??butir?.teori??'').trim();
  const praktik=String(butir?.praktikTeks??butir?.praktik??'').trim();
  const nama=String(butir?.name||butir?.nama||'').trim();
  let isi=(teori?teori.replace(/^cara\s+/i,''):'')||praktik||nama;
  /* Rumusan pengetahuan dari nama TP membuang kata kerja pemahaman di depannya ("Mengenal
     pecahan" -> teori "pecahan"). Kata kerja pilihan guru itu dikembalikan, supaya rapor
     tidak mengganti "mengenal"/"mengidentifikasi" menjadi "memahami". */
  const [kataNama,...sisaNama]=nama.split(/\s+/);
  if(teori&&isi===teori&&sisaNama.length&&berawalanKerja(kataNama)
    &&sisaNama.join(' ').toLowerCase().startsWith(teori.toLowerCase()))isi=`${kataNama.toLowerCase()} ${teori}`;
  isi=isi.replace(/\s+/g,' ').replace(SUBJEK_TP,'').replace(/[\s.;:,]+$/,'').trim();
  if(!isi)return '';
  /* Huruf besar di awal diturunkan ("Bilangan cacah" -> "memahami bilangan cacah"), kecuali
     singkatan (huruf kedua juga besar) dan nama diri. Daftar nama diri sama dengan NAMA_DIRI di
     cp-butir.js (sengaja disalin agar tidak ada impor melingkar antarlayanan). */
  const kataAwal=isi.split(/[\s,;:]/)[0].replace(/[^A-Za-z'-]/g,'');
  if(/^[A-Z][a-z]/.test(isi)&&!NAMA_DIRI_TP.test(kataAwal))isi=isi[0].toLowerCase()+isi.slice(1);
  /* Kata kerja ber- ("bertanya, menjawab ...") juga sudah frasa kerja: tidak diberi "memahami". */
  return kerjaBer(isi)?isi:frasaKerja(isi);
}

/* Pilihan redaksi yang TETAP untuk masukan yang sama. Variasi ada supaya satu rombel tidak
   berbunyi seragam kata demi kata, tetapi ia tidak boleh acak: kalimat yang sama harus lahir
   lagi ketika guru menekan Generate untuk kedua kalinya. Karena itu indeksnya diturunkan dari
   isi masukannya sendiri, bukan dari Math.random. */
function indeksVariasi(kunci,jumlah){
  if(jumlah<=1)return 0;
  const teks=String(kunci||'');
  let angka=0;
  for(let i=0;i<teks.length;i+=1)angka=(angka*31+teks.charCodeAt(i))>>>0;
  return angka%jumlah;
}

/* ---------------------------------------------------- 1. GENERATOR INTRAKURIKULER

   SUMBERNYA PERSIS EMPAT HAL, dan tidak ada yang kelima:

     1. NAMA MURID. Kalimat Intrakurikuler dibaca orang tua dan dibuka dengan "Ananda ...".
     2. BUTIR CP AKTIF YANG BENAR-BENAR DIPILIH GURU. Butir yang tidak dipilih tidak pernah
        masuk; butir nonaktif tidak pernah sampai ke sini karena tidak pernah ditawarkan.
     3. JENIS penilaian - Teori atau Praktik.
     4. PREDIKAT yang dipilih guru UNTUK MURID ITU. Generator tidak pernah menebaknya dan
        tidak pernah memakai "Baik" sebagai pengganti diam-diam.

   TEORI berbicara tentang PEMAHAMAN. PRAKTIK berbicara tentang KETERAMPILAN - tetapi hanya
   untuk butir yang memang menuliskan rumusan keterampilan. Butir yang substansinya hanya
   pengetahuan tidak diberi kalimat keterampilan yang dikarang; ia tetap dilaporkan sebagai
   pemahaman, di dalam kalimat yang sama.

   BEBERAPA BUTIR DIRINGKAS MENJADI SATU KALIMAT, bukan disalin menjadi tiga paragraf. */

const PREDIKAT_INTRA=Object.freeze(['Sangat Baik','Baik','Cukup','Perlu Bimbingan']);
function predikatBersih(nilai){
  const teks=String(nilai||'').trim();
  return PREDIKAT_INTRA.find(item=>item.toLowerCase()===teks.toLowerCase())||null;
}

/* Redaksi Teori: berorientasi pemahaman dan pengetahuan. */
/* DUA KLAUSA, BUKAN SATU.

   Bentuk final Deskripsi Intrakurikuler adalah kalimat berklausa dua: klausa PEMBUKA yang
   menyebut tingkat penguasaan beserta kompetensinya, lalu klausa PENUTUP yang menegaskan
   tindak lanjutnya. Sebelumnya hanya klausa pembuka yang ada, sehingga kalimatnya berhenti
   tepat setelah menyebut kompetensi dan terbaca seperti catatan setengah jadi.

   VARIASI HANYA PADA PEMBUKA, dan hanya pada susunan katanya. Bentuk yang tertulis paling
   atas pada setiap predikat adalah bentuk baku yang disepakati; sisanya adalah cara lain
   menyampaikan hal yang sama, supaya satu rombel tidak berbunyi seragam kata demi kata.
   Substansi kompetensinya tidak pernah ikut berubah - yang dimasukkan ke dalam kalimat selalu
   rumusan Butir CP itu sendiri.

   Klausa penutup TIDAK bervariasi: ia menyatakan tindak lanjut, dan tindak lanjut untuk satu
   predikat memang hanya satu. */
const REDAKSI_TEORI=Object.freeze({
  'Sangat Baik':[
    f=>`menunjukkan penguasaan yang sangat baik dalam ${frasaKerja(f)}`,
    f=>`menunjukkan pemahaman yang sangat baik mengenai ${frasaBenda(f)}`,
    f=>`menunjukkan penguasaan yang sangat baik terhadap ${frasaBenda(f)}`,
  ],
  'Baik':[
    f=>`menunjukkan penguasaan yang baik dalam ${frasaKerja(f)}`,
    f=>`menunjukkan pemahaman yang baik mengenai ${frasaBenda(f)}`,
    f=>`menunjukkan penguasaan yang baik terhadap ${frasaBenda(f)}`,
  ],
  'Cukup':[
    f=>`menunjukkan pemahaman yang cukup dalam ${frasaKerja(f)}`,
    f=>`menunjukkan pemahaman yang cukup mengenai ${frasaBenda(f)}`,
  ],
  'Perlu Bimbingan':[
    f=>`masih memerlukan bimbingan dalam ${frasaKerja(f)}`,
    f=>`masih memerlukan bimbingan untuk ${frasaKerja(f)}`,
  ],
});

const REDAKSI_PRAKTIK=Object.freeze({
  'Sangat Baik':[
    f=>`menunjukkan keterampilan yang sangat baik dalam ${frasaKerja(f,'melaksanakan')}`,
    f=>`sangat terampil dalam ${frasaKerja(f,'melaksanakan')}`,
  ],
  'Baik':[
    f=>`menunjukkan keterampilan yang baik dalam ${frasaKerja(f,'melaksanakan')}`,
    f=>`terampil dalam ${frasaKerja(f,'melaksanakan')}`,
  ],
  'Cukup':[
    f=>`menunjukkan keterampilan yang cukup dalam ${frasaKerja(f,'melaksanakan')}`,
    f=>`cukup terampil dalam ${frasaKerja(f,'melaksanakan')}`,
  ],
  'Perlu Bimbingan':[
    f=>`masih memerlukan bimbingan dalam ${frasaKerja(f,'melaksanakan')}`,
    f=>`masih memerlukan bimbingan untuk ${frasaKerja(f,'melaksanakan')}`,
  ],
});

/* Klausa penutup. Yang menentukan penutup mana yang dipakai BUKAN jenis yang diminta guru,
   melainkan register yang benar-benar terpakai pada klausa pembukanya. Butir CP yang hanya
   memuat rumusan pengetahuan tetap ditutup dengan bahasa pemahaman meskipun guru memilih
   Praktik - sebab menutupnya dengan "melaksanakan kegiatan" akan mengarang keterampilan yang
   tidak ada di dalam CP-nya.

   SATU PREDIKAT KINI PUNYA BEBERAPA PENUTUP, dan yang dipilih adalah yang TIDAK MENGULANG kata
   yang sudah terpakai di kalimat itu.

   MASALAH YANG DIPERBAIKI. Penutup sebelumnya tunggal dan ditulis tetap, sehingga kalimatnya
   berbunyi seperti ini:

     "... menunjukkan penguasaan yang baik terhadap iman kepada hari akhir serta qada dan qadar
      dan telah memahami kompetensi tersebut dengan baik."

   Kata "baik" muncul dua kali dalam satu napas. Predikat lain lebih parah lagi: pada Perlu
   Bimbingan, klausa lanjutan dan klausa pembuka sama-sama berbunyi "masih memerlukan bimbingan
   dalam ...", kata demi kata.

   Ini BUKAN diselesaikan dengan menukar satu kata secara tetap. Setiap predikat diberi beberapa
   penutup yang semuanya sah untuk tingkat capaian itu, lalu penutup dipilih dengan MEMBACA
   kalimat yang sudah terbentuk: yang tidak berbagi satu pun kata isi dengan kalimat itu yang
   dipakai. Bila semuanya beririsan - dan itu mungkin terjadi karena rumusan Butir CP sendiri
   bisa memuat kata apa saja - yang dipilih adalah yang paling sedikit beririsan, sehingga hasil
   terburuknya tetap tidak lebih buruk daripada sebelumnya.

   Yang TIDAK berubah: makna akademiknya. Tidak ada penutup yang menaikkan atau menurunkan
   tingkat capaian, dan tidak ada capaian yang disebut di luar rumusan Butir CP. */
const PENUTUP_TEORI=Object.freeze({
  'Sangat Baik':Object.freeze([
    'secara tepat dan runtut',
    'dengan pemahaman yang mendalam',
    'serta mampu menjelaskannya kembali secara mandiri',
    'dengan capaian yang menonjol',
  ]),
  'Baik':Object.freeze([
    'secara tepat',
    'dengan pemahaman yang memadai',
    'secara runtut',
    'dengan hasil yang meyakinkan',
  ]),
  'Cukup':Object.freeze([
    'namun masih memerlukan penguatan agar penguasaannya semakin mantap',
    'namun perlu pembiasaan agar pemahamannya lebih menetap',
    'namun masih perlu dikuatkan pada beberapa bagian',
    'namun belum sepenuhnya menetap',
  ]),
  'Perlu Bimbingan':Object.freeze([
    'dan perlu pendampingan bertahap agar pemahamannya berkembang',
    'sehingga masih membutuhkan pendampingan yang berkelanjutan',
    'dan perlu penguatan berulang bersama guru',
    'sehingga pendampingan guru tetap dibutuhkan',
  ]),
});
const PENUTUP_PRAKTIK=Object.freeze({
  'Sangat Baik':Object.freeze([
    'secara tepat dan mandiri',
    'dengan langkah yang runtut',
    'secara konsisten pada setiap tahapannya',
    'dengan hasil yang rapi',
  ]),
  'Baik':Object.freeze([
    'dengan cukup mandiri',
    'secara tertib',
    'dengan lancar',
    'sesuai langkah yang diajarkan',
  ]),
  'Cukup':Object.freeze([
    'namun masih memerlukan arahan pada beberapa tahapan kegiatan',
    'namun perlu didampingi pada bagian yang belum lancar',
    'namun masih perlu dibiasakan agar lebih tertib',
    'namun belum sepenuhnya lancar',
  ]),
  'Perlu Bimbingan':Object.freeze([
    'dan perlu latihan bertahap untuk mengembangkan keterampilannya',
    'sehingga masih membutuhkan pendampingan pada setiap tahapannya',
    'dan perlu pembiasaan berulang bersama guru',
    'sehingga latihan bertahap tetap dibutuhkan',
  ]),
});
/* "namun" memulai pertentangan sehingga didahului koma; penghubung lain tidak. */
const PENUTUP_BERKOMA=new Set(['Cukup']);

/* Bentuk baku setiap predikat tetap ditulis paling atas. Bentuk keduanya memakai susunan kata
   depan yang sama - "mengenai ..." untuk pemahaman, "dalam ..." untuk yang masih dibimbing -
   supaya rumusan Butir CP yang dibuka kata kerja tetap terbaca wajar sesudahnya, persis seperti
   bentuk bakunya. Yang berbeda hanya kata yang menimbulkan pengulangan. */
const LANJUTAN_PEMAHAMAN=Object.freeze({
  'Sangat Baik':Object.freeze([
    f=>`serta menunjukkan pemahaman yang sangat baik mengenai ${frasaBenda(f)}`,
    f=>`sekaligus memiliki pemahaman yang mendalam mengenai ${frasaBenda(f)}`,
  ]),
  'Baik':Object.freeze([
    f=>`serta memahami ${frasaBenda(f)} dengan baik`,
    f=>`sekaligus memiliki pemahaman yang memadai mengenai ${frasaBenda(f)}`,
  ]),
  'Cukup':Object.freeze([
    f=>`serta cukup memahami ${frasaBenda(f)}`,
    f=>`sekaligus mulai memiliki pemahaman mengenai ${frasaBenda(f)}`,
  ]),
  /* Bentuk lama di sini berbunyi persis sama dengan klausa pembukanya - "masih memerlukan
     bimbingan dalam ...", kata demi kata. Bentuk kedua menyebut hal yang sama tanpa mengulangnya. */
  'Perlu Bimbingan':Object.freeze([
    f=>`serta masih memerlukan bimbingan dalam ${frasaKerja(f)}`,
    f=>`sekaligus perlu didampingi dalam ${frasaKerja(f)}`,
  ]),
});

/* Kata yang tidak dihitung sebagai pengulangan: kata tugas dan kata bantu yang memang harus
   muncul berkali-kali dalam bahasa Indonesia yang wajar. Mengharamkan "dan" atau "yang" bukan
   memperbaiki gaya bahasa, melainkan merusaknya. */
const KATA_TUGAS=new Set(['dan','yang','serta','dalam','untuk','pada','dengan','secara','di','ke',
  'dari','atas','terhadap','mengenai','tersebut','namun','sehingga','agar','ia','itu','ini','lebih',
  'sudah','telah','akan','juga','bila','saat','oleh','antara','para','sebagai','maupun','atau','bagi',
  'kembali','beberapa','setiap','belum','tidak']);
function kataIsi(teks){
  return new Set(String(teks||'').toLowerCase().replace(/[^a-z\s-]/g,' ').split(/\s+/)
    .filter(kata=>kata.length>2&&!KATA_TUGAS.has(kata)));
}
/* Memilih satu bentuk dari beberapa pilihan yang semuanya sah: yang paling sedikit mengulang
   kata isi yang sudah ada di dalam kalimat. Seri diputus oleh urutan penulisannya, sehingga
   bentuk baku - yang selalu ditulis paling atas - menang bila tidak ada yang beririsan.
   Hasilnya tetap dapat diulang: masukan yang sama selalu menghasilkan kalimat yang sama. */
function pilihTanpaUlangan(pilihan,sudahAda,susun=item=>item){
  const dipakai=kataIsi(sudahAda);
  let terbaik=null,skorTerbaik=Infinity;
  for(const item of pilihan){
    const teks=susun(item);
    let skor=0;
    for(const kata of kataIsi(teks))if(dipakai.has(kata))skor+=1;
    /* Pengulangan di dalam bentuk itu sendiri ikut dihitung. Rumusan Butir CP bisa saja
       dibuka kata kerja yang sama dengan kata kerja pada redaksinya, dan tanpa perhitungan ini
       bentuk yang berbunyi "memahami memahami ..." tetap dapat terpilih. */
    const urut=String(teks||'').toLowerCase().replace(/[^a-z\s-]/g,' ').split(/\s+/).filter(Boolean);
    for(let i=1;i<urut.length;i+=1)if(urut[i]===urut[i-1])skor+=2;
    const isi=[...kataIsi(teks)];
    skor+=urut.filter(kata=>isi.includes(kata)).length-isi.length;
    if(skor<skorTerbaik){terbaik=teks;skorTerbaik=skor;}
    if(skorTerbaik===0)break;
  }
  return terbaik;
}

export function composeIntracurricularButirDescription({studentName='',butir=[],jenis='teori',
  predicate='Baik'}={}){
  const daftar=(Array.isArray(butir)?butir:[]).filter(Boolean);
  if(!daftar.length)return null;
  const nama=String(studentName||'').trim();
  const predikat=predikatBersih(predicate);
  if(!predikat)return null;
  const praktik=jenis==='praktik';

  /* Butir dipisah menurut apa yang BENAR-BENAR tertulis padanya, bukan menurut jenis yang
     diminta. Inilah yang menahan generator dari mengarang keterampilan. */
  const berketerampilan=[],berpengetahuan=[];
  for(const item of daftar){
    const rumusanPraktik=String(item?.praktikTeks??item?.praktik??'').trim();
    const rumusanTeori=String(item?.teoriTeks??item?.teori??'').trim();
    if(praktik&&rumusanPraktik)berketerampilan.push(rumusanPraktik);
    else if(rumusanTeori)berpengetahuan.push(rumusanTeori);
    else if(rumusanPraktik)berketerampilan.push(rumusanPraktik);
  }
  if(!berketerampilan.length&&!berpengetahuan.length)return null;

  const utama=praktik&&berketerampilan.length?berketerampilan:berpengetahuan.length?berpengetahuan:berketerampilan;
  /* Register yang BENAR-BENAR terpakai. Guru boleh memilih Praktik, tetapi bila butir yang
     dicentangnya hanya memuat rumusan pengetahuan, kalimatnya tetap berbahasa pemahaman -
     baik pembukanya maupun penutupnya. CP tetap sumber kebenaran kompetensi. */
  const registerPraktik=praktik&&utama===berketerampilan;
  const pilihan=(registerPraktik?REDAKSI_PRAKTIK:REDAKSI_TEORI)[predikat];
  const kunci=`${nama}|${jenis}|${predikat}|${utama.join('|')}`;
  const bagian=[pilihan[indeksVariasi(kunci,pilihan.length)](rangkai(utama))];

  /* Sisa butir yang hanya punya rumusan pengetahuan pada penilaian Praktik. */
  const sisa=registerPraktik?berpengetahuan:[];
  if(sisa.length)bagian.push(pilihTanpaUlangan(LANJUTAN_PEMAHAMAN[predikat],bagian.join(' '),
    bentuk=>bentuk(rangkai(sisa))));

  /* Klausa penutup menutup kalimat dengan tindak lanjutnya, dan dipilih agar tidak mengulang
     kata yang sudah terpakai pada klausa-klausa sebelumnya. */
  const penutup=pilihTanpaUlangan((registerPraktik?PENUTUP_PRAKTIK:PENUTUP_TEORI)[predikat],
    bagian.join(' '));
  if(penutup)bagian.push(PENUTUP_BERKOMA.has(predikat)?`, ${penutup}`:penutup);

  /* TANPA NAMA MURID TIDAK ADA KALIMAT. Deskripsi Intrakurikuler dibaca orang tua dan selalu
     dibuka "Ananda ..."; bentuk tanpa nama hanya akan menjadi kalimat setengah jadi yang lolos
     ke rapor. Sama seperti penyusun rapor, lebih baik tidak menghasilkan apa-apa. */
  if(!nama)return null;
  return `Ananda ${nama} ${bagian.join(' ').replace(/\s+,/g,',')}.`;
}

/* ------------------------------------------- 2. GENERATOR CAPAIAN KOMPETENSI RAPOR

   SUMBERNYA BERBEDA DARI INTRAKURIKULER, dan itulah yang membuat kalimatnya berbeda meskipun
   kompetensinya sama:

     - tingkat capaiannya berasal dari NILAI AKHIR mata pelajaran terhadap RUBRIK mata pelajaran
       itu - bukan dari predikat kegiatan yang dipilih guru;
     - bahasanya adalah bahasa LAPORAN HASIL BELAJAR satu semester, bukan bahasa satu kegiatan
       penilaian;
     - redaksinya TIDAK BERVARIASI. Rapor adalah dokumen; empat rujukan di bawah adalah bentuk
       finalnya, dan variasi redaksi justru membuat dokumen resmi tampak tidak konsisten.

   Kompetensi yang disebut adalah BUTIR CP AKTIF mata pelajaran itu, diringkas seperlunya. */

export { REPORT_CATEGORIES as KATEGORI_RAPOR };

export function kategoriRapor(finalScore,rubric){
  return categoryForScore(finalScore,rubric);
}

/* EMPAT RUJUKAN FINAL DESKRIPSI RAPOR. Bentuknya tidak diubah-ubah dan tidak diacak. */
const KALIMAT_RAPOR=Object.freeze({
  'SANGAT BAIK':(nama,f)=>`Ananda ${nama} menunjukkan capaian penguasaan yang sangat baik dalam ${frasaKerja(f)}.`,
  'BAIK':(nama,f)=>`Ananda ${nama} menunjukkan capaian yang baik dalam ${frasaKerja(f)}.`,
  'CUKUP':(nama,f)=>`Ananda ${nama} telah menunjukkan capaian pemahaman yang cukup mengenai ${frasaBenda(f)}.`,
  'PERLU BIMBINGAN':(nama,f)=>`Ananda ${nama} perlu meningkatkan pemahaman mengenai ${frasaBenda(f)} melalui pendampingan dan latihan lebih lanjut.`,
});

export function kalimatRapor(kategori,fokus,studentName=''){
  const isi=String(fokus||'').trim();
  const nama=String(studentName||'').trim();
  if(!isi||!nama)return null;
  const susun=KALIMAT_RAPOR[kategori];
  /* Belum ada Nilai Akhir: kategorinya memang belum ada. Yang dilaporkan adalah kompetensi
     yang ditempuh, bukan tingkat capaian yang dikarang. */
  if(!susun)return `Ananda ${nama} menempuh pembelajaran pada kompetensi ${frasaBenda(isi)}.`;
  return susun(nama,isi);
}

/* Berapa kompetensi yang wajar disebut satu kalimat rapor. Rapor MERANGKUM satu semester,
   jadi batasnya lebih ketat daripada Intrakurikuler yang menceritakan satu kegiatan: lebih dari
   dua kompetensi dalam satu kalimat berhenti dapat dibaca orang tua. */
const MAKS_KOMPETENSI_RAPOR=2;

/* Kompetensi rapor berasal dari BUTIR CP AKTIF MATA PELAJARAN ITU SENDIRI - butir yang dikirim
   pemanggil setelah disaring menurut mapel dan semester berjalan. Yang tidak pernah masuk ke
   dalam kalimat: nama mata pelajaran, fase, kode CP, naskah CP resmi, Tujuan Pembelajaran, dan
   kompetensi mata pelajaran lain. */
/* Butir CP yang BENAR-BENAR disebut kalimat rapor: paling banyak dua butir aktif.
   BUTIR CP MANUAL DIDAHULUKAN (v1.4.20). Butir yang ditulis guru sendiri adalah pilihan sadar
   untuk rombelnya. Dulu butir manual bernomor urut 900+ sehingga selalu berada di belakang
   butir bawaan dan tidak pernah tersebut di rapor selama dua butir bawaan aktif. Urutan di
   dalam masing-masing kelompok tetap. Dipakai juga untuk mencatat dasar deskripsi tersimpan,
   sehingga penggantian Butir CP aktif dapat dikenali (v1.4.22). */
export function butirKalimatRapor(butir){
  const semua=(Array.isArray(butir)?butir:[]).filter(Boolean);
  return [...semua.filter(item=>item.isDefault===false),...semua.filter(item=>item.isDefault!==false)]
    .slice(0,MAKS_KOMPETENSI_RAPOR);
}

export function composeReportButirDescription({studentName='',butir=[],finalScore=null,
  rubric=null}={}){
  const daftar=butirKalimatRapor(butir);
  if(!daftar.length)return null;
  /* Rapor memakai rumusan PENGETAHUAN sebagai bahasa dasarnya - inilah bahasa capaian
     kompetensi satu semester - lalu meringkasnya. */
  const isi=daftar.map(item=>substansiButir(item,'teori')).filter(Boolean);
  if(!isi.length)return null;
  return kalimatRapor(kategoriRapor(finalScore,rubric),rangkai(isi),studentName);
}

// DESKRIPSI DUA BAGIAN (v1.4.54, dipakai bila sekolah memilih format Dua Bagian).
// Bagian pertama menyebut Butir CP yang PALING dikuasai murid, bagian kedua menyebut Butir CP
// yang belum tuntas. Keduanya paling banyak dua butir; pemilihannya dilakukan pemanggil
// (descriptions.js) dari capaian per butir. Bila tidak ada butir yang belum tuntas, bagian kedua
// tidak ditulis - kekurangan tidak pernah dikarang. Tingkat kata bagian pertama dibaca dari
// kategori rubrik butir terkuat.
const TINGKAT_DIKUASAI=Object.freeze({'SANGAT BAIK':'penguasaan yang sangat baik','BAIK':'penguasaan yang baik'});
export function composeReportDuaBagian({studentName='',kuat=[],perlu=[],kategoriKuat=null}={}){
  const nama=String(studentName||'').trim();
  const isiKuat=(Array.isArray(kuat)?kuat:[]).slice(0,MAKS_KOMPETENSI_RAPOR).map(item=>substansiButir(item,'teori')).filter(Boolean);
  if(!nama||!isiKuat.length)return null;
  const isiPerlu=(Array.isArray(perlu)?perlu:[]).slice(0,MAKS_KOMPETENSI_RAPOR).map(item=>substansiButir(item,'teori')).filter(Boolean);
  const tingkat=TINGKAT_DIKUASAI[kategoriKuat]||'penguasaan yang cukup';
  const bagian=[`Ananda ${nama} menunjukkan ${tingkat} dalam ${frasaKerja(rangkai(isiKuat))}.`];
  if(isiPerlu.length)bagian.push(`Ananda perlu bimbingan dalam ${frasaKerja(rangkai(isiPerlu))}.`);
  return bagian.join(' ');
}

/* --------------------------------------------------------------------- PENJAGA KEBOCORAN */

/* Satu tempat untuk memeriksa bahwa kalimat yang keluar tidak memuat bahasa administratif
   kurikulum. Dipakai penyusun deskripsi dan test regresi. */
const POLA_TERLARANG=/\bfase\s*[abc]\b|\bpada akhir fase\b|\bcp\s*fase\b|\belemen cp\b|\btujuan pembelajaran\b/i;
export function deskripsiBocorFase(teks){return POLA_TERLARANG.test(String(teks||''));}

/* Nama mata pelajaran tidak boleh diulang di dalam kalimat deskripsi: ia sudah tercetak pada
   kolom rapor. Dipakai test regresi untuk membuktikannya, bukan sekadar dijanjikan komentar. */
export function deskripsiMengulangMapel(teks,subjectName){
  const nama=String(subjectName||'').trim();
  if(!nama)return false;
  const pola=new RegExp(`\\b(mata pelajaran|mapel|pelajaran)\\s+${nama.replace(/[.*+?^${}()|[\\]\\\\]/g,'\\\\$&')}\\b`,'i');
  return pola.test(String(teks||''));
}
