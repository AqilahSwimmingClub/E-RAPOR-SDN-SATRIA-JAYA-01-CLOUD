import { generateAllReportDescriptions, generateReportDescription, getReportDescription,
  kategoriNilaiRapor, saveReportDescription } from './descriptions.js';
import { clearManualReportOverrides, saveAutomaticReportScores, saveManualReportScoresBulk } from './report.js';
import { commitReportImport } from './report-import.js';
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
export function cancelManualReportOverrides(session,target={}){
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

export function saveAllAutomaticReports(session,{onProgress,overwriteEdited=false}={}){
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
export function selaraskanDeskripsiSetelahSimpan(session,subjectIds,simpan){
  const mapel=[...new Set(subjectIds)];
  const siswa=listStudents(session,{classId:session.classId});
  const sebelum=new Map();
  for(const subjectId of mapel)for(const murid of siswa)
    sebelum.set(`${subjectId}|${murid.id}`,kategoriNilaiRapor(session,subjectId,murid.id));
  const hasilSimpan=simpan();
  const deskripsi={diperbarui:0,perluDiperiksa:[],gagal:[]};
  for(const subjectId of mapel)for(const murid of siswa){
    const lama=sebelum.get(`${subjectId}|${murid.id}`);
    const baru=kategoriNilaiRapor(session,subjectId,murid.id);
    if(baru.finalScore===null)continue;
    let catatan=null;
    try{catatan=getReportDescription(session,subjectId,murid.id);}catch{catatan=null;}
    const nilaiBerubah=lama.finalScore!==baru.finalScore;
    if(!nilaiBerubah&&catatan?.text)continue;
    if(catatan?.locked||catatan?.status==='EDITED'){
      if(lama.kategori!==baru.kategori)deskripsi.perluDiperiksa.push({subjectId,studentId:murid.id,
        name:murid.name,alasan:catatan.locked?'deskripsi terkunci':'deskripsi diedit guru',
        kategoriLama:lama.kategori,kategoriBaru:baru.kategori});
      continue;
    }
    try{
      const dibuat=generateReportDescription(session,subjectId,murid.id);
      if(!catatan?.text||catatan.text!==dibuat.text){
        saveReportDescription(session,subjectId,murid.id,{text:dibuat.text});
        deskripsi.diperbarui+=1;
      }
    }catch(error){deskripsi.gagal.push({subjectId,studentId:murid.id,name:murid.name,alasan:error.message});}
  }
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

/* Kalimat ringkas untuk pesan setelah menyimpan. */
export function ringkasanDeskripsi(deskripsi){
  const bagian=[];
  if(deskripsi.diperbarui)bagian.push(`${deskripsi.diperbarui} deskripsi otomatis menyesuaikan nilai`);
  if(deskripsi.perluDiperiksa.length){
    const nama=deskripsi.perluDiperiksa.slice(0,5).map(item=>item.name).join(', ');
    const lebih=deskripsi.perluDiperiksa.length>5?` dan ${deskripsi.perluDiperiksa.length-5} lainnya`:'';
    bagian.push(`Periksa deskripsi ${nama}${lebih}: kategori nilainya berubah, tetapi deskripsinya diedit/dikunci guru sehingga tidak diubah`);
  }
  if(deskripsi.gagal.length){
    const alasan=[...new Set(deskripsi.gagal.map(item=>item.alasan))][0];
    bagian.push(`${deskripsi.gagal.length} deskripsi belum dapat dibuat: ${alasan}`);
  }
  return bagian;
}
