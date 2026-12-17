import { deskripsiCpBerubah, generateAllReportDescriptions, generateReportDescription, getReportDescription,
  ringkasanDuaBagianMapel, teksDuaBagianDariRingkasan,
  kategoriNilaiRapor, simpanDeskripsiOtomatisMassal } from './descriptions.js';
import { clearManualReportOverrides, saveAutomaticReportScores, saveManualReportScoresBulk,
  segarkanNilaiRaporTersimpan } from './report.js';
import { getAssessmentSettings } from './assessment.js';
import { FORMAT_DUA_BAGIAN, getFormatDeskripsiRapor } from './format-deskripsi.js';
import { composeReportButirDescription, kategoriRapor } from './cp-descriptions.js';
import { listCpButirForSemester } from './cp-butir.js';
import { loadDb, satuTulis, scopeKey } from './storage.js';
import { generateAttitudeDescription, listStudentAttitudes, saveStudentAttitude } from './attitudes.js';
import { pesanIntraSemesterSekolah, segarkanIntrakurikulerOtomatis } from './intracurricular.js';
import { commitReportImport } from './report-import.js';
import { segarkanDeskripsiKetercapaian, SUMBER_KETERCAPAIAN } from './ketercapaian-tp.js';
import { listStudents } from './students.js';
import { listActiveSubjects } from './subjects.js';

/* BATALKAN OVERRIDE MANUAL, LALU SELARASKAN DESKRIPSINYA.

   Pembatalan angkanya dikerjakan layanan rapor; di sini ditambahkan satu hal yang memang sudah
   menjadi pola aplikasi pada Simpan Otomatis Semua Mapel: begitu Nilai Akhir berubah,
   deskripsi rapornya disusun ulang supaya angka dan kalimat tidak saling bertentangan.

   Penjaganya sama persis dengan jalur otomatis existing - deskripsi yang TERKUNCI dan yang
   SUDAH DISUNTING guru tetap dipertahankan, dan murid yang belum punya nilai dilewati. Tidak
   ada generator deskripsi kedua: yang dipanggil generateAllReportDescriptions yang itu juga.

   Hanya mata pelajaran yang benar-benar berubah yang disusun ulang, sehingga membatalkan satu
   nilai tidak menyentuh kalimat mata pelajaran lain. */
/* Seluruh simpanan di dalamnya ditulis sekali (satuTulis, v1.4.48). */
export function cancelManualReportOverrides(session,target={}){return satuTulis(()=>cancelManualReportOverridesLangsung(session,target));}
function cancelManualReportOverridesLangsung(session,target={}){
  const hasil=clearManualReportOverrides(session,target);
  const descriptionErrors=[];let descriptionCount=0;
  for(const subjectId of hasil.subjectIds){
    try{
      const deskripsi=generateAllReportDescriptions(session,subjectId,{requireScore:true});
      descriptionCount+=deskripsi.terisi;
      for(const gagal of deskripsi.gagal)
        descriptionErrors.push({subjectId,studentId:gagal.studentId,
          studentName:gagal.name,message:gagal.alasan});
    }catch(error){
      descriptionErrors.push({subjectId,studentId:null,studentName:null,message:error.message});
    }
  }
  return {...hasil,descriptionCount,descriptionErrors};
}

/* SIMPAN OTOMATIS SELURUH MATA PELAJARAN.

   AKAR MASALAH YANG DIPERBAIKI DI SINI. Versi sebelumnya memaksa jalur TP:

       const objectives=listActiveObjectives(session,subject.id);
       if(!objectives.length)throw new Error('Belum ada TP aktif untuk deskripsi.');
       const sumberDeskripsi={objectiveIds:objectives.map(item=>item.id)};

   Dua akibatnya nyata. Pertama, mata pelajaran yang tidak punya TP - dan sejak penilaian
   beralih ke Butir CP hampir semuanya begitu - GAGAL sebelum satu deskripsi pun tersimpan,
   sehingga guru menekan tombol lalu mendapati tidak ada yang berubah. Kedua, `objectiveIds`
   yang selalu dikirim membuat penyusun deskripsi mengambil jalur TP walaupun CP tersedia.

   Sekarang tidak ada satu pun rujukan TP di berkas ini. Deskripsi disusun dari Butir CP aktif
   mata pelajaran yang bersangkutan, dan setiap mata pelajaran diproses dengan subjectId-nya
   sendiri sehingga hasil satu mapel tidak pernah tertulis ke mapel lain.

   Kegagalan satu mata pelajaran tidak lagi menggagalkan yang lain: nilai tetap tersimpan dan
   kegagalan deskripsinya dilaporkan per siswa.

   DESKRIPSI DIBUAT OTOMATIS DI SINI, bukan menunggu guru membukanya satu per satu. Begitu Nilai
   Akhir sebuah mata pelajaran tersimpan, deskripsinya langsung disusun dan disimpan untuk
   seluruh murid yang memang punya nilai pada mata pelajaran itu.

   DUA PENJAGA YANG DISENGAJA:

   - MURID TANPA NILAI DILEWATI (`requireScore`). Deskripsi rapor menyatakan tingkat capaian,
     dan tingkat itu dibaca dari Nilai Akhir. Membuatkan kalimat untuk murid yang belum dinilai
     akan mengisi kolom rapor dengan sesuatu yang tampak sudah selesai padahal belum.
   - TULISAN GURU TIDAK DITIMPA. Deskripsi yang terkunci maupun yang sudah disunting sendiri
     oleh guru dipertahankan; keduanya dilaporkan sebagai dilewati, bukan sebagai kegagalan.

   Tombol "Generate Semua Siswa" pada halaman Nilai Rapor tetap ada dan tidak digantikan: ia
   adalah REGENERATE manual untuk satu mata pelajaran, dipakai ketika guru mengubah Butir CP
   atau nilai lalu ingin kalimatnya disusun ulang. */

/* Seluruh simpanan di dalamnya ditulis sekali (satuTulis, v1.4.48). */
export function saveAllAutomaticReports(session,pilihan={}){return satuTulis(()=>saveAllAutomaticReportsLangsung(session,pilihan));}
function saveAllAutomaticReportsLangsung(session,{onProgress,overwriteEdited=false}={}){
  const subjects=listActiveSubjects(session);
  const students=listStudents(session,{classId:session.classId});
  const errors=[];
  let scoreCount=0;let descriptionCount=0;let completedSubjects=0;let skippedCount=0;
  let manualKeptCount=0;
  const subjectsWithDescription=[];
  subjects.forEach((subject,index)=>{
    try{
      /* 1. NILAI AKHIR DULU. Deskripsi membaca Nilai Akhir, jadi ia harus sudah tersimpan. */
      /* Catatan yang dilewati karena override manual ikut dikembalikan layanan apa adanya.
         Menghitungnya sebagai "tersimpan" membuat laporan mengaku berhasil menulis sesuatu
         yang justru sengaja tidak ditulis, jadi keduanya dihitung terpisah di sini. */
      const scores=saveAutomaticReportScores(session,subject.id);
      scoreCount+=scores.filter(item=>!item.isManualOverride).length;
      manualKeptCount+=scores.filter(item=>item.isManualOverride).length;
      /* 2. LALU DESKRIPSINYA, otomatis. subject.id dikirim apa adanya - bukan indeks, bukan
         mapel aktif halaman - sehingga hasilnya selalu tersimpan pada mata pelajaran yang
         sedang diproses dan tidak pernah bocor ke mata pelajaran lain. */
      const hasil=generateAllReportDescriptions(session,subject.id,{overwriteEdited,requireScore:true});
      descriptionCount+=hasil.terisi;
      skippedCount+=hasil.dilewati.length;
      if(hasil.terisi)subjectsWithDescription.push(subject.id);
      for(const gagal of hasil.gagal)
        errors.push({subjectId:subject.id,subjectName:subject.name,
          studentId:gagal.studentId,studentName:gagal.name,message:gagal.alasan});
      completedSubjects+=1;
    }catch(error){
      errors.push({subjectId:subject.id,subjectName:subject.name,
        studentId:null,studentName:null,message:error.message});
    }
    onProgress?.({current:index+1,total:subjects.length,subjectId:subject.id,
      subjectName:subject.name,
      percentage:subjects.length?Math.round((index+1)/subjects.length*100):100});
  });
  return {subjectCount:subjects.length,studentCount:students.length,completedSubjects,
    scoreCount,manualKeptCount,descriptionCount,skippedCount,subjectsWithDescription,
    errors,success:errors.length===0};
}

/* DESKRIPSI IKUT BERUBAH SAAT NILAI RAPOR BERUBAH.

   Dulu deskripsi hanya disusun ulang bila guru menekan Generate. Akibatnya nilai yang diubah
   lewat Input Manual atau Import Nilai Rapor (misalnya 95 menjadi 60) tetap ditemani kalimat
   lama "sangat baik" - angka dan kalimat rapor saling bertentangan tanpa disadari.

   Pembungkus ini mencatat Nilai Akhir dan kategori setiap murid SEBELUM penyimpanan, menjalankan
   penyimpanannya, lalu untuk setiap murid yang nilainya berubah (atau belum punya deskripsi):

   - deskripsi otomatis / belum ada  -> disusun ulang dari nilai baru;
   - deskripsi DISUNTING atau DIKUNCI guru -> TIDAK disentuh; bila kategorinya berpindah, murid
     itu dilaporkan sebagai perluDiperiksa supaya guru tahu kalimatnya sudah tidak cocok.

   Kegagalan menyusun deskripsi (misalnya belum ada Butir CP aktif) tidak membatalkan nilai yang
   sudah tersimpan; kegagalannya dilaporkan. */
/* Seluruh simpanan di dalamnya ditulis sekali (satuTulis, v1.4.48). */
export function selaraskanDeskripsiSetelahSimpan(session,subjectIds,simpan){return satuTulis(()=>selaraskanDeskripsiSetelahSimpanLangsung(session,subjectIds,simpan));}
function selaraskanDeskripsiSetelahSimpanLangsung(session,subjectIds,simpan){
  const mapel=[...new Set(subjectIds)];
  const siswa=listStudents(session,{classId:session.classId});
  const sebelum=new Map();
  for(const subjectId of mapel)for(const murid of siswa)
    sebelum.set(`${subjectId}|${murid.id}`,kategoriNilaiRapor(session,subjectId,murid.id));
  const hasilSimpan=simpan();
  const deskripsi={diperbarui:0,perluDiperiksa:[],gagal:[]};
  /* v1.5.26: deskripsi dari centang TP ikut menyesuaikan nilai yang baru disimpan. */
  const disegarkan=new Set(segarkanDeskripsiKetercapaian(session,mapel));
  deskripsi.diperbarui+=disegarkan.size;
  const antrean=[];
  for(const subjectId of mapel)for(const murid of siswa){
    const lama=sebelum.get(`${subjectId}|${murid.id}`);
    const baru=kategoriNilaiRapor(session,subjectId,murid.id);
    if(baru.finalScore===null)continue;
    let catatan=null;
    try{catatan=getReportDescription(session,subjectId,murid.id);}catch{catatan=null;}
    const nilaiBerubah=lama.finalScore!==baru.finalScore;
    if(!nilaiBerubah&&catatan?.text)continue;
    if(catatan?.locked||catatan?.status==='EDITED'){
      if(disegarkan.has(`${subjectId}|${murid.id}`))continue;
      /* v1.5.29: deskripsi dari centang TP (tidak terkunci) selalu disusun dari nilai terbaru oleh
         segarkanDeskripsiKetercapaian, jadi tidak perlu diperiksa guru. */
      if(!catatan.locked&&catatan.sumber===SUMBER_KETERCAPAIAN)continue;
      if(lama.kategori!==baru.kategori)deskripsi.perluDiperiksa.push({subjectId,studentId:murid.id,
        name:murid.name,alasan:catatan.locked?'deskripsi terkunci':'deskripsi diedit guru',
        kategoriLama:lama.kategori,kategoriBaru:baru.kategori});
      continue;
    }
    try{
      const dibuat=generateReportDescription(session,subjectId,murid.id);
      if(!catatan?.text||catatan.text!==dibuat.text)antrean.push({subjectId,studentId:murid.id,dibuat});
    }catch(error){deskripsi.gagal.push({subjectId,studentId:murid.id,name:murid.name,alasan:error.message});}
  }
  /* Satu kali tulis untuk seluruh deskripsi yang berubah (v1.4.48). */
  try{deskripsi.diperbarui+=simpanDeskripsiOtomatisMassal(session,antrean);}
  catch(error){for(const item of antrean)deskripsi.gagal.push({subjectId:item.subjectId,studentId:item.studentId,
    name:siswa.find(murid=>murid.id===item.studentId)?.name||'',alasan:error.message});}
  return {hasilSimpan,deskripsi};
}

export function simpanNilaiManualDenganDeskripsi(session,entries){
  const daftar=(Array.isArray(entries)?entries:[]).filter(item=>item&&item.subjectId&&item.studentId);
  return selaraskanDeskripsiSetelahSimpan(session,daftar.map(item=>item.subjectId),
    ()=>saveManualReportScoresBulk(session,daftar));
}

export function simpanImportNilaiDenganDeskripsi(session,preview){
  return selaraskanDeskripsiSetelahSimpan(session,[preview?.subjectId].filter(Boolean),
    ()=>commitReportImport(session,preview));
}

export function simpanOtomatisMapelDenganDeskripsi(session,subjectId){
  return selaraskanDeskripsiSetelahSimpan(session,[subjectId],()=>saveAutomaticReportScores(session,subjectId));
}

/* RAPOR SELALU SINKRON SAAT DIBUKA (v1.4.15).

   Dipanggil setiap kali guru membuka halaman rapor (input, import, cetak, leger, pelengkap,
   catatan wali kelas, kenaikan kelas). Dua hal disamakan dengan keadaan penilaian terbaru:
   1. Nilai rapor otomatis yang sudah tersimpan (segarkanNilaiRaporTersimpan).
   2. Deskripsi OTOMATIS yang sudah tersimpan: disusun ulang dan diganti bila kalimatnya kini
      berbeda (nilai, rubrik, atau Butir CP aktif berubah).
   Deskripsi yang disunting atau dikunci guru tidak pernah diubah; bila kategori nilainya
   berpindah, siswanya dilaporkan agar guru memeriksa. */
/* Seluruh simpanan di dalamnya ditulis sekali (satuTulis, v1.4.48). */
export function selaraskanRaporTersimpan(session){return satuTulis(()=>selaraskanRaporTersimpanLangsung(session));}
function selaraskanRaporTersimpanLangsung(session){
  const nilai=segarkanNilaiRaporTersimpan(session);
  const berubah=new Map(nilai.map(item=>[`${item.subjectId}|${item.studentId}`,item]));
  const deskripsi={diperbarui:0,perluDiperiksa:[],gagal:[],intraButirNonaktif:[]};
  /* v1.5.26: deskripsi dari centang TP disusun ulang bila nilai/teks TP-nya sudah berubah. */
  const disegarkan=new Set(segarkanDeskripsiKetercapaian(session));
  deskripsi.diperbarui+=disegarkan.size;
  const antrean=[];
  const db=loadDb();const prefix=`${scopeKey(session)}|`;
  const siswa=new Map(listStudents(session,{classId:session.classId}).map(murid=>[murid.id,murid]));
  const aktif=new Set(listActiveSubjects(session).map(subject=>subject.id));
  const bahanMapel=new Map();
  const duaBagian=getFormatDeskripsiRapor(db)===FORMAT_DUA_BAGIAN;
  for(const [kunci,catatan] of Object.entries(db.reportDescriptions||{})){
    if(!kunci.startsWith(prefix)||!catatan?.text)continue;
    const sisa=kunci.slice(prefix.length);const pemisah=sisa.indexOf('|');
    const subjectId=sisa.slice(0,pemisah),studentId=sisa.slice(pemisah+1);
    if(!aktif.has(subjectId)||!siswa.has(studentId))continue;
    const ubah=berubah.get(`${subjectId}|${studentId}`);
    if(catatan.locked||catatan.status==='EDITED'||catatan.status==='LOCKED'){
      if(disegarkan.has(`${subjectId}|${studentId}`))continue;
      if(deskripsiCpBerubah(session,subjectId,catatan)){
        deskripsi.perluDiperiksa.push({subjectId,studentId,name:siswa.get(studentId).name,jenis:'cp',
          alasan:catatan.locked?'deskripsi terkunci':'deskripsi diedit guru'});
        continue;
      }
      if(!catatan.locked&&catatan.sumber===SUMBER_KETERCAPAIAN)continue;
      if(ubah&&ubah.sebelum!==null&&ubah.sesudah!==null){
        const {rubric}=(()=>{try{return {rubric:getAssessmentSettings(session,subjectId).rubric};}catch{return {rubric:null};}})();
        if(kategoriRapor(ubah.sebelum,rubric)!==kategoriRapor(ubah.sesudah,rubric))
          deskripsi.perluDiperiksa.push({subjectId,studentId,name:siswa.get(studentId).name,
            alasan:catatan.locked?'deskripsi terkunci':'deskripsi diedit guru'});
      }
      continue;
    }
    const skor=db.reportScores?.[kunci];
    if(!skor||skor.finalScore===null||skor.finalScore===undefined)continue;
    /* Jalur cepat: rubrik dan Butir CP aktif dibaca sekali per mapel, lalu kalimatnya disusun
       dengan penyusun yang sama persis dengan generateReportDescription. Penyimpanan baru
       dilakukan bila kalimatnya memang berbeda. */
    if(!bahanMapel.has(subjectId)){
      let bahan=null;
      try{bahan={rubric:getAssessmentSettings(session,subjectId).rubric,butir:listCpButirForSemester(session,subjectId)};}catch{bahan=null;}
      /* Format Dua Bagian (v1.4.54): capaian per Butir CP seluruh siswa dibaca SEKALI per mapel. */
      if(bahan&&duaBagian)bahan.ringkasan=ringkasanDuaBagianMapel(session,subjectId,[...siswa.keys()]);
      bahanMapel.set(subjectId,bahan);
    }
    const bahan=bahanMapel.get(subjectId);
    if(!bahan?.butir?.length)continue;
    const nama=siswa.get(studentId).name;
    const teks=(duaBagian&&teksDuaBagianDariRingkasan(bahan.ringkasan?.get(studentId),nama))
      ||composeReportButirDescription({studentName:nama,butir:bahan.butir,finalScore:skor.finalScore,rubric:bahan.rubric});
    if(!teks||teks===catatan.text)continue;
    try{
      const dibuat=generateReportDescription(session,subjectId,studentId,{ringkasanMapel:bahan.ringkasan||null});
      if(dibuat.text!==catatan.text)antrean.push({subjectId,studentId,dibuat});
    }catch(error){deskripsi.gagal.push({subjectId,studentId,name:siswa.get(studentId).name,alasan:error.message});}
  }
  /* Seluruh deskripsi yang berubah ditulis SEKALI (v1.4.48). Dulu satu tulis per deskripsi:
     setelah CP/TP diganti, membuka Nilai Rapor tersendat belasan detik. */
  try{deskripsi.diperbarui+=simpanDeskripsiOtomatisMassal(session,antrean);}
  catch(error){for(const item of antrean)deskripsi.gagal.push({subjectId:item.subjectId,studentId:item.studentId,
    name:siswa.get(item.studentId)?.name||'',alasan:error.message});}
  /* Kalimat otomatis Sikap dan Intrakurikuler menyebut nama murid. Bila nama dibetulkan
     sesudah kalimatnya disimpan, kalimat OTOMATIS disusun ulang; yang disunting guru tidak. */
  for(const murid of siswa.values()){
    try{
      for(const sikap of listStudentAttitudes(session,murid.id)){
        if(sikap.status!=='AUTO'||!sikap.level)continue;
        const baru=generateAttitudeDescription(murid.name,sikap.dimensionId,sikap.level,sikap.behaviorEvidence);
        if(baru!==sikap.description){saveStudentAttitude(session,murid.id,sikap.dimensionId,{level:sikap.level,behaviorEvidence:sikap.behaviorEvidence});deskripsi.diperbarui+=1;}
      }
    }catch{/* catatan sikap yang tidak sah dibiarkan apa adanya */}
    const intra=segarkanIntrakurikulerOtomatis(session,murid,aktif);
    deskripsi.diperbarui+=intra.jumlah;
    for(const item of intra.butirNonaktif)deskripsi.intraButirNonaktif.push({...item,studentId:murid.id,name:murid.name});
  }
  return {nilaiDiperbarui:nilai.length,deskripsi};
}

/* Kalimat ringkas untuk pesan setelah menyimpan. */
export function ringkasanDeskripsi(deskripsi){
  const bagian=[];
  if(deskripsi.diperbarui)bagian.push(`${deskripsi.diperbarui} deskripsi otomatis menyesuaikan nilai`);
  const daftarNama=list=>{const unik=[...new Set(list.map(item=>item.name))];
    return `${unik.slice(0,5).join(', ')}${unik.length>5?` dan ${unik.length-5} lainnya`:''}`;};
  const cp=deskripsi.perluDiperiksa.filter(item=>item.jenis==='cp');
  const kategori=deskripsi.perluDiperiksa.filter(item=>item.jenis!=='cp');
  if(kategori.length)
    bagian.push(`Periksa deskripsi ${daftarNama(kategori)}: kategori nilainya berubah, tetapi deskripsinya diedit/dikunci guru sehingga tidak diubah`);
  if(cp.length)
    bagian.push(`Periksa deskripsi ${daftarNama(cp)}: Butir CP aktif sudah diganti, tetapi deskripsinya diedit/dikunci guru sehingga masih memakai CP lama — sunting atau tekan Generate`);
  const intraNonaktif=(deskripsi.intraButirNonaktif||[]).filter(item=>item.alasan!=='sekolah');
  const intraSekolah=(deskripsi.intraButirNonaktif||[]).filter(item=>item.alasan==='sekolah');
  if(intraNonaktif.length)
    bagian.push(`Intrakurikuler ${daftarNama(intraNonaktif)} masih memakai Butir CP yang sudah dinonaktifkan — pilih ulang Butir CP-nya di menu Intrakurikuler`);
  if(intraSekolah.length)
    bagian.push(pesanIntraSemesterSekolah(daftarNama(intraSekolah)));
  if(deskripsi.gagal.length){
    const alasan=[...new Set(deskripsi.gagal.map(item=>item.alasan))][0];
    bagian.push(`${deskripsi.gagal.length} deskripsi belum dapat dibuat: ${alasan}`);
  }
  return bagian;
}
