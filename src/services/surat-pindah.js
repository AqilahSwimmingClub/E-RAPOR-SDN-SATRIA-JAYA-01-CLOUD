import { loadDb, scopeKey, updateDb } from './storage.js';

/* ISIAN SURAT PINDAH (v1.5.31).

   Permintaan pemilik: Surat Pindah terisi sendiri dari Data Siswa serta nama & NIP Kepala
   Sekolah, tetapi setiap isian tetap dapat diedit manual.

   OTOMATIS + TIMPAAN. Yang disimpan hanya isian yang DIUBAH guru (timpaan). Isian lain selalu
   dibaca ulang dari data terbaru, sehingga perubahan Data Siswa atau Kepala Sekolah langsung
   terbawa tanpa membuka surat ini lagi. Isian yang sengaja dikosongkan guru juga timpaan.

   Disimpan di koleksi `printSettings` dengan kunci `<cakupan rombel>|surat-pindah|<idSiswa>`,
   jadi ikut cadangan Guru, sinkron LAN, dan pemulihan tanpa mengubah bentuk database. */

export const ISIAN_SURAT_PINDAH=Object.freeze({
  keluar:Object.freeze([
    ['tanggal','Tanggal keluar','tanggal'],
    ['kelas','Kelas yang ditinggalkan','teks'],
    ['sebab','Sebab-sebab keluar / atas permintaan','teks'],
    ['tempatTanggal','Tempat, tanggal tanda tangan','teks'],
    ['kepalaSekolah','Nama Kepala Sekolah','teks'],
    ['nip','NIP Kepala Sekolah','teks'],
    ['wali','Nama Orang Tua/Wali','teks'],
  ]),
  masuk:Object.freeze([
    ['namaSiswa','Nama Siswa','teks'],
    ['nomorInduk','Nomor Induk','teks'],
    ['namaSekolah','Nama Sekolah','teks'],
    ['tanggal','Masuk tanggal','tanggal'],
    ['diKelas','Masuk di kelas','teks'],
    ['tahunPelajaran','Tahun Pelajaran','teks'],
    ['tempatTanggal','Tempat, tanggal tanda tangan','teks'],
    ['kepalaSekolah','Nama Kepala Sekolah','teks'],
    ['nip','NIP Kepala Sekolah','teks'],
  ]),
});

const BULAN=['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
function teks(value,maks=160){return String(value??'').replace(/\s+/g,' ').trim().slice(0,maks);}
function kunci(session,studentId){return `${scopeKey(session)}|surat-pindah|${studentId}`;}
function tanggalSah(value){
  const raw=String(value||'').trim();
  if(!/^\d{4}-\d{2}-\d{2}$/.test(raw))return '';
  const [y,m,d]=raw.split('-').map(Number);const t=new Date(Date.UTC(y,m-1,d));
  return t.getUTCFullYear()===y&&t.getUTCMonth()===m-1&&t.getUTCDate()===d?raw:'';
}
/* "2026-07-13" -> "13 Juli 2026"; isian tanggal yang bukan ISO dibiarkan apa adanya. */
export function tanggalPanjang(value){
  const iso=tanggalSah(value);
  if(!iso)return teks(value);
  const [y,m,d]=iso.split('-').map(Number);
  return `${d} ${BULAN[m-1]} ${y}`;
}
/* Tahun pelajaran dari tanggal masuk: Juli-Desember -> Y/Y+1, Januari-Juni -> Y-1/Y. */
export function tahunPelajaranDari(value){
  const iso=tanggalSah(value);if(!iso)return '';
  const [y,m]=iso.split('-').map(Number);
  return m>=7?`${y}/${y+1}`:`${y-1}/${y}`;
}

export function tempatTanggalDari(kota,tanggal){
  const k=teks(kota),t=tanggalPanjang(tanggal);
  if(!k)return t;
  return t?`${k}, ${t}`:`${k},`;
}
/* Tempat/tanggal & tahun pelajaran otomatis yang bergantung pada tanggal yang dipakai (otomatis
   maupun diisi guru). */
function lengkapiTurunan(otomatis,isi,timpaan){
  for(const bagian of ['keluar','masuk']){
    if(!Object.hasOwn(timpaan[bagian],'tempatTanggal'))isi[bagian].tempatTanggal=tempatTanggalDari(otomatis.kota,isi[bagian].tanggal);
  }
  if(!Object.hasOwn(timpaan.masuk,'tahunPelajaran')&&tahunPelajaranDari(isi.masuk.tanggal))isi.masuk.tahunPelajaran=tahunPelajaranDari(isi.masuk.tanggal);
  return isi;
}

/* Isian otomatis dari dokumen rapor siswa (getReportDocument). */
export function isianOtomatisSuratPindah(doc){
  const siswa=doc?.student||{},sekolah=doc?.master?.school||{},cetak=doc?.printSettings||{};
  const kepala=teks(sekolah.principalName),nip=teks(sekolah.principalNip,60);
  /* Tempat & tanggal tanda tangan mengikuti tanggal keluar / tanggal masuk (bukan tanggal rapor);
     selama tanggalnya belum diisi, hanya kotanya yang dicetak. */
  const kota=teks(cetak.city)||teks(sekolah.city);
  const tanggalMasuk=tanggalSah(siswa.admissionDate)||teks(siswa.admissionDate);
  const wali=teks(siswa.guardianName)||teks(siswa.fatherName)||teks(siswa.parentName)||teks(siswa.motherName);
  return {
    kota,
    keluar:{tanggal:'',kelas:teks(doc?.classLabel)||(doc?.classId?`Kelas ${doc.classId}`:''),sebab:'',tempatTanggal:tempatTanggalDari(kota,''),kepalaSekolah:kepala,nip,wali},
    masuk:{namaSiswa:teks(siswa.name),nomorInduk:teks(siswa.nis)||teks(siswa.nisn),namaSekolah:teks(sekolah.name),
      tanggal:tanggalMasuk,diKelas:teks(siswa.admissionClass),
      tahunPelajaran:tahunPelajaranDari(siswa.admissionDate),tempatTanggal:tempatTanggalDari(kota,tanggalMasuk),kepalaSekolah:kepala,nip},
  };
}

export function bacaTimpaanSuratPindah(session,studentId){
  const simpan=loadDb().printSettings?.[kunci(session,studentId)];
  const hasil={keluar:{},masuk:{}};
  for(const bagian of ['keluar','masuk'])for(const [nama] of ISIAN_SURAT_PINDAH[bagian]){
    const nilai=simpan?.[bagian]?.[nama];
    if(typeof nilai==='string')hasil[bagian][nama]=nilai;
  }
  return hasil;
}

/* Isian yang dicetak: timpaan guru bila ada, selain itu data otomatis. */
export function isianSuratPindah(session,doc){
  const otomatis=isianOtomatisSuratPindah(doc);
  const timpaan=bacaTimpaanSuratPindah(session,doc?.student?.id);
  const isi=lengkapiTurunan(otomatis,{keluar:{...otomatis.keluar,...timpaan.keluar},masuk:{...otomatis.masuk,...timpaan.masuk}},timpaan);
  return {otomatis,timpaan,isi};
}

export function simpanSuratPindah(session,doc,input){
  if(session?.role!=='teacher'||!session.classId)throw new Error('Hanya Guru yang dapat menyimpan isian Surat Pindah.');
  const studentId=doc?.student?.id;if(!studentId)throw new Error('Siswa tidak ditemukan.');
  const otomatis=isianOtomatisSuratPindah(doc);
  const lama=bacaTimpaanSuratPindah(session,studentId);
  /* Nilai pembanding = isian otomatis yang berlaku bila tanggal yang dikirim dipakai. */
  const pembanding={keluar:{...otomatis.keluar},masuk:{...otomatis.masuk}};
  for(const bagian of ['keluar','masuk']){
    const t=Object.hasOwn(input?.[bagian]||{},'tanggal')?(tanggalSah(input[bagian].tanggal)||teks(input[bagian].tanggal,40)):(lama[bagian].tanggal??otomatis[bagian].tanggal);
    pembanding[bagian].tempatTanggal=tempatTanggalDari(otomatis.kota,t);
    if(bagian==='masuk'&&tahunPelajaranDari(t))pembanding.masuk.tahunPelajaran=tahunPelajaranDari(t);
  }
  const timpaan={keluar:{},masuk:{}};let jumlah=0;
  for(const bagian of ['keluar','masuk'])for(const [nama,,jenis] of ISIAN_SURAT_PINDAH[bagian]){
    if(!Object.hasOwn(input?.[bagian]||{},nama))continue;
    let nilai=jenis==='tanggal'?(tanggalSah(input[bagian][nama])||teks(input[bagian][nama],40)):teks(input[bagian][nama],nama==='sebab'?300:160);
    /* Dibandingkan sesudah dirapikan dengan cara yang sama: isian yang tidak diubah guru tidak
       boleh tercatat sebagai timpaan hanya karena beda spasi. */
    if(nilai===teks(pembanding[bagian][nama],nama==='sebab'?300:160))continue;
    timpaan[bagian][nama]=nilai;jumlah+=1;
  }
  updateDb(db=>{
    db.printSettings=db.printSettings||{};
    const k=kunci(session,studentId);
    if(jumlah)db.printSettings[k]={studentId,classId:session.classId,semester:session.semester,academicYear:session.academicYear,
      ...timpaan,updatedAt:new Date().toISOString()};
    else delete db.printSettings[k];
    return db;
  });
  return {diubah:jumlah};
}

export function kembalikanSuratPindahOtomatis(session,studentId){
  if(session?.role!=='teacher'||!session.classId)throw new Error('Hanya Guru yang dapat mengubah isian Surat Pindah.');
  updateDb(db=>{if(db.printSettings)delete db.printSettings[kunci(session,studentId)];return db;});
}
