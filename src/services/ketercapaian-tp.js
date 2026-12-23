import { getAssessmentSettings } from './assessment.js';
import { frasaKompetensiTp, kategoriRapor, substansiButir } from './cp-descriptions.js';
import { listCpButir, listCpButirForSemester, rumusanDariNama, semesterNumberOf } from './cp-butir.js';
import { calculateReportScore, getReportScore, saveManualReportScoresBulk } from './report.js';
import { listStudents } from './students.js';
import { loadDb, satuTulis, scopeKey, updateDb } from './storage.js';
import { requireActiveSubject } from './subjects.js';
import { generateReportDescription, simpanDeskripsiOtomatisMassal } from './descriptions.js';

/* INPUT NILAI RAPOR SEPERTI e-RAPOR KEMENDIKBUD (v1.5.10).

   Di e-Rapor Kemendikbud guru mengisi, per siswa dan per mapel:
   - Nilai rapor 0-100;
   - centang TP yang "diukur dan Tercapai dengan Optimal" serta TP yang "diukur dan Perlu
     Peningkatan" (satu TP tidak boleh dicentang di keduanya);
   - atau, lewat "Lihat dan Edit Deskripsi", menulis sendiri Deskripsi Capaian Tertinggi dan
     Deskripsi Capaian Terendah (masing-masing paling banyak MAKS_DESKRIPSI_CAPAIAN huruf).

   Di aplikasi ini TP-nya adalah BUTIR CP AKTIF semester berjalan (menu Capaian Pembelajaran).
   Hasilnya disimpan sebagai Nilai Rapor manual dan Deskripsi Rapor berstatus EDITED, sehingga
   Generate/Simpan Otomatis tidak pernah menimpanya. Centangnya ikut tersimpan di catatan
   deskripsi yang sama (bukan koleksi baru), jadi cadangan, LAN, dan cetak rapor tidak berubah. */

/* v1.5.32: dulu 300 huruf per bagian, sehingga kalimat dengan banyak TP terpotong dan TP ke-3 dst.
   hilang. Kini 700 per bagian (dua bagian + spasi tetap di bawah 1.500 huruf deskripsi rapor). */
export const MAKS_DESKRIPSI_CAPAIAN=700;
export const SUMBER_KETERCAPAIAN='KETERCAPAIAN_TP';
export const SUMBER_DESKRIPSI_MANUAL='DESKRIPSI_MANUAL';

function kunci(session,subjectId,studentId){return `${scopeKey(session)}|${subjectId}|${studentId}`;}
function bersih(teks,maks=MAKS_DESKRIPSI_CAPAIAN){return String(teks??'').replace(/\s+/g,' ').trim().slice(0,maks);}
function nilaiAngka(value){
  const teks=String(value??'').trim().replace(',','.');
  if(teks==='')return null;
  const n=Number(teks);
  if(!Number.isFinite(n)||n<0||n>100)throw new Error('Nilai harus angka 0 sampai 100.');
  return n;
}

/* Daftar TP (Butir CP aktif semester ini) diberi nomor urut TP 1, TP 2, ... */
export function daftarTpMapel(session,subjectId){
  requireActiveSubject(session,subjectId);
  let butir=[];
  try{butir=listCpButirForSemester(session,subjectId);}catch{butir=[];}
  /* teks: rumusan TP yang ditampilkan; frasa: bentuk yang dipakai di dalam kalimat deskripsi. */
  /* v1.5.32: TP yang rumusannya otomatis ditampilkan persis seperti tulisan guru (bukan
     "cara ..." yang terpotong sebelum "melalui"). */
  return butir.map((item,index)=>({id:item.id,nomor:index+1,kode:`TP ${index+1}`,
    teks:(rumusanOtomatisDari(item)?String(item.name||'').trim():'')||substansiButir(item,'teori')||String(item.nama||item.name||'').trim(),
    frasa:frasaTpDeskripsi(item)||substansiButir(item,'teori')||String(item.nama||item.name||'').trim(),butir:item}));
}

/* v1.5.32 - permintaan pemilik: TP tulisan guru masuk deskripsi UTUH. Rumusan otomatis yang
   diturunkan dari nama TP memotong cara belajar ("... melalui pengamatan ..."), jadi untuk TP
   yang rumusannya otomatis kalimat deskripsi memakai nama TP itu sendiri. Rumusan tulisan guru
   sendiri dan butir bawaan (yang rumusannya disusun lengkap) tetap dipakai apa adanya. */
function rumusanOtomatisDari(item){
  if(item?.rumusanOtomatis===true)return true;
  if(item?.isDefault===true||!item?.name)return false;
  const auto=rumusanDariNama(item.name);
  return (item.teori??null)===(auto.teori??null)&&(item.praktik??null)===(auto.praktik??null);
}
function frasaTpDeskripsi(item){
  return rumusanOtomatisDari(item)?frasaKompetensiTp({name:item.name}):frasaKompetensiTp(item);
}

function nilaiSiswa(session,subjectId,studentId){
  const tersimpan=getReportScore(session,subjectId,studentId);
  if(tersimpan&&tersimpan.finalScore!==null&&tersimpan.finalScore!==undefined)return tersimpan.finalScore;
  try{return calculateReportScore(session,subjectId,studentId).finalScore??null;}catch{return null;}
}

/* Lembar Input Nilai Rapor satu mapel pada rombel aktif. */
export function lembarKetercapaianTp(session,subjectId){
  const subject=requireActiveSubject(session,subjectId);
  const tp=daftarTpMapel(session,subjectId);
  const idTp=new Set(tp.map(item=>item.id));
  const db=loadDb();
  const baris=listStudents(session,{classId:session.classId}).map(student=>{
    const catatan=db.reportDescriptions?.[kunci(session,subjectId,student.id)]||null;
    const tercapai=catatan?.ketercapaian||{};
    return {
      studentId:student.id,name:student.name,nis:student.nis||'',nisn:student.nisn||'',
      nilai:nilaiSiswa(session,subjectId,student.id),
      optimal:(tercapai.optimal||[]).filter(id=>idTp.has(id)),
      perlu:(tercapai.perlu||[]).filter(id=>idTp.has(id)),
      tertinggi:catatan?.capaianTertinggi??'',
      terendah:catatan?.capaianTerendah??'',
      deskripsi:catatan?.text||'',
      sumber:catatan?.sumber||'',
      terkunci:Boolean(catatan?.locked),
    };
  });
  return {subject:{id:subject.id,name:subject.name},tp,baris};
}

/* v1.5.26: kategori PERLU BIMBINGAN (nilai di bawah rentang Cukup) dulu tidak terdaftar sehingga
   jatuh ke "penguasaan yang baik" - siswa bernilai 60 tertulis menguasai dengan baik. */
const TINGKAT={'SANGAT BAIK':'menunjukkan penguasaan yang sangat baik','BAIK':'menunjukkan penguasaan yang baik','CUKUP':'menunjukkan penguasaan yang cukup','PERLU BIMBINGAN':'mulai menunjukkan penguasaan'};
function rangkai(daftar){
  const isi=daftar.map(teks=>String(teks||'').trim().replace(/[.;]+$/,'')).filter(Boolean)
    .map(teks=>/^[A-Z][a-z]/.test(teks)?teks.charAt(0).toLowerCase()+teks.slice(1):teks);
  const unik=[...new Set(isi)];
  if(unik.length<=1)return unik[0]||'';
  /* EYD: "A dan B"; tiga atau lebih "A, B, dan C". Semua TP yang dicentang disebut. */
  /* TP yang di dalamnya sudah memuat koma dipisah titik koma, supaya batas antar-TP tetap jelas
     ("A, B, dan C; serta D"). */
  if(unik.some(teks=>teks.includes(',')))return `${unik.slice(0,-1).join('; ')}; serta ${unik[unik.length-1]}`;
  if(unik.length===2)return `${unik[0]} dan ${unik[1]}`;
  return `${unik.slice(0,-1).join(', ')}, dan ${unik[unik.length-1]}`;
}
function pangkas(kalimat){
  const teks=bersih(kalimat,10000);
  if(teks.length<=MAKS_DESKRIPSI_CAPAIAN)return teks;
  return `${teks.slice(0,MAKS_DESKRIPSI_CAPAIAN-1).replace(/\s+\S*$/,'')}.`;
}

/* Kalimat Capaian Tertinggi dan Terendah dari TP yang dicentang. */
export function kalimatKetercapaian({nama='',kategori=null,optimal=[],perlu=[]}={}){
  const siswa=String(nama||'').trim()||'siswa';
  const tingkat=TINGKAT[kategori]||TINGKAT.BAIK;
  const tinggi=rangkai(optimal);const rendah=rangkai(perlu);
  /* Kurikulum Merdeka: Capaian Tertinggi menyebut SEMUA TP yang tercapai optimal, Capaian Terendah
     menyebut SEMUA TP yang perlu ditingkatkan, dengan kalimat positif. Jumlah di tiap bagian
     mengikuti centang guru apa adanya (2 tercapai -> 2 disebut; 1 tercapai + 2 perlu -> 1 dan 2). */
  return {
    tertinggi:tinggi?pangkas(`Ananda ${siswa} ${tingkat} dalam ${tinggi}.`):'',
    terendah:rendah?pangkas(`Ananda ${siswa} perlu bimbingan dalam ${rendah}.`):'',
  };
}
export function gabungDeskripsi(tertinggi,terendah){return [bersih(tertinggi),bersih(terendah)].filter(Boolean).join(' ');}

function kategoriNilai(session,subjectId,nilai){
  if(nilai===null||nilai===undefined)return null;
  let rubric=null;try{rubric=getAssessmentSettings(session,subjectId)?.rubric??null;}catch{rubric=null;}
  try{return kategoriRapor(nilai,rubric);}catch{return null;}
}

function samaIsi(a,b){return a.length===b.length&&a.every(id=>b.includes(id));}

function tulisDeskripsi(session,subjectId,daftar){
  const hasil={tersimpan:0,terkunci:[]};
  if(!daftar.length)return hasil;
  updateDb(db=>{
    db.reportDescriptions=db.reportDescriptions||{};
    const now=new Date().toISOString();
    for(const item of daftar){
      const k=kunci(session,subjectId,item.studentId);const lama=db.reportDescriptions[k];
      if(lama?.locked){hasil.terkunci.push(item.studentId);continue;}
      db.reportDescriptions[k]={
        ...(lama||{}),
        studentId:item.studentId,classId:session.classId,subjectId,semester:session.semester,academicYear:session.academicYear,
        text:item.text,status:'EDITED',locked:false,sumber:item.sumber,
        ketercapaian:item.ketercapaian,capaianTertinggi:item.tertinggi,capaianTerendah:item.terendah,
        butirRapor:item.butirRapor,createdAt:lama?.createdAt||now,updatedAt:now,
      };
      hasil.tersimpan+=1;
    }
    return db;
  });
  return hasil;
}

/* Menyimpan nilai dan centang TP sekaligus, dalam satu kali tulis.
   entri: [{studentId, nilai, optimal:[idTp], perlu:[idTp]}] berisi centang yang SEKARANG tampil.
   Nilai kosong tidak mengubah nilai lama; siswa tanpa centang tidak mengubah deskripsinya.

   v1.5.26: dulu siswa yang centangnya sama dengan yang tersimpan dilewati, sehingga bila nilainya
   sudah diubah (Input Manual / Import) kalimatnya tetap memakai tingkat penguasaan lama, padahal
   guru sudah mencentang semua TP dan menekan Simpan - sebagian deskripsi "tidak berubah". Kini
   kalimat disusun ulang dari centang dan nilai terbaru, dan ditulis bila memang berbeda.
   Deskripsi yang ditulis sendiri lewat "Lihat dan Edit Deskripsi" tetap dijaga selama centang
   dan nilainya tidak diubah. */
export function simpanKetercapaianTp(session,subjectId,entri){return satuTulis(()=>simpanKetercapaianTpLangsung(session,subjectId,entri));}
function simpanKetercapaianTpLangsung(session,subjectId,entri){
  const {tp,baris}=lembarKetercapaianTp(session,subjectId);
  const tpById=new Map(tp.map(item=>[item.id,item]));
  const siswa=new Map(baris.map(item=>[item.studentId,item]));
  const nilaiBaru=[];const deskripsi=[];let adaCentang=false;
  for(const item of Array.isArray(entri)?entri:[]){
    const murid=siswa.get(item?.studentId);if(!murid)continue;
    const nilai=nilaiAngka(item.nilai);
    const optimal=[...new Set(item.optimal||[])].filter(id=>tpById.has(id));
    const perlu=[...new Set(item.perlu||[])].filter(id=>tpById.has(id));
    const ganda=optimal.find(id=>perlu.includes(id));
    if(ganda)throw new Error(`${murid.name}: ${tpById.get(ganda).kode} tidak boleh dicentang Optimal sekaligus Perlu Peningkatan.`);
    if(nilai!==null)nilaiBaru.push({subjectId,studentId:murid.studentId,value:nilai});
    if(!optimal.length&&!perlu.length)continue;
    adaCentang=true;
    const dipakai=nilai??murid.nilai;
    const kalimat=kalimatKetercapaian({nama:murid.name,kategori:kategoriNilai(session,subjectId,dipakai),
      optimal:optimal.map(id=>tpById.get(id).frasa),perlu:perlu.map(id=>tpById.get(id).frasa)});
    const centangBerubah=!(samaIsi(optimal,murid.optimal)&&samaIsi(perlu,murid.perlu));
    const nilaiBerubah=nilai!==null&&nilai!==murid.nilai;
    if(!centangBerubah&&!nilaiBerubah){
      if(murid.sumber===SUMBER_DESKRIPSI_MANUAL)continue;
      if(murid.terkunci||gabungDeskripsi(kalimat.tertinggi,kalimat.terendah)===murid.deskripsi)continue;
    }
    deskripsi.push({studentId:murid.studentId,sumber:SUMBER_KETERCAPAIAN,ketercapaian:{optimal,perlu,urutan:tp.map(t=>t.id)},
      tertinggi:kalimat.tertinggi,terendah:kalimat.terendah,text:gabungDeskripsi(kalimat.tertinggi,kalimat.terendah),
      butirRapor:[...optimal,...perlu]});
  }
  if(!nilaiBaru.length&&!deskripsi.length){
    /* Centang ada tetapi semua kalimat sudah sesuai: bukan galat, tidak ada yang perlu ditulis. */
    if(adaCentang)return {nilai:0,deskripsi:0,terkunci:0,sudahSesuai:true};
    throw new Error('Belum ada nilai atau centang TP yang diisi.');
  }
  const simpanNilai=nilaiBaru.length?saveManualReportScoresBulk(session,nilaiBaru):{saved:0};
  const tulis=tulisDeskripsi(session,subjectId,deskripsi);
  return {nilai:simpanNilai.saved||0,deskripsi:tulis.tersimpan,terkunci:tulis.terkunci.length};
}

/* "Lihat dan Edit Deskripsi": guru menulis sendiri kedua kalimat (masing-masing <= MAKS_DESKRIPSI_CAPAIAN huruf).
   entri: [{studentId, nilai, tertinggi, terendah}]. */
export function simpanDeskripsiCapaian(session,subjectId,entri){return satuTulis(()=>simpanDeskripsiCapaianLangsung(session,subjectId,entri));}
function simpanDeskripsiCapaianLangsung(session,subjectId,entri){
  const {baris}=lembarKetercapaianTp(session,subjectId);
  const siswa=new Map(baris.map(item=>[item.studentId,item]));
  const nilaiBaru=[];const deskripsi=[];
  for(const item of Array.isArray(entri)?entri:[]){
    const murid=siswa.get(item?.studentId);if(!murid)continue;
    for(const [label,teks] of [['Capaian Tertinggi',item.tertinggi],['Capaian Terendah',item.terendah]])
      if(String(teks??'').trim().length>MAKS_DESKRIPSI_CAPAIAN)throw new Error(`${murid.name}: Deskripsi ${label} melebihi ${MAKS_DESKRIPSI_CAPAIAN} huruf.`);
    const nilai=nilaiAngka(item.nilai);
    if(nilai!==null)nilaiBaru.push({subjectId,studentId:murid.studentId,value:nilai});
    const tertinggi=bersih(item.tertinggi),terendah=bersih(item.terendah);
    if(!tertinggi&&!terendah)continue;
    if(tertinggi===murid.tertinggi&&terendah===murid.terendah)continue;
    deskripsi.push({studentId:murid.studentId,sumber:SUMBER_DESKRIPSI_MANUAL,ketercapaian:{optimal:murid.optimal,perlu:murid.perlu},
      tertinggi,terendah,text:gabungDeskripsi(tertinggi,terendah),butirRapor:[...murid.optimal,...murid.perlu]});
  }
  if(!nilaiBaru.length&&!deskripsi.length)throw new Error('Belum ada nilai atau deskripsi yang diubah.');
  const simpanNilai=nilaiBaru.length?saveManualReportScoresBulk(session,nilaiBaru):{saved:0};
  const tulis=tulisDeskripsi(session,subjectId,deskripsi);
  return {nilai:simpanNilai.saved||0,deskripsi:tulis.tersimpan,terkunci:tulis.terkunci.length};
}

/* NILAI TERSIMPAN (seperti menu "Nilai Tersimpan" e-Rapor Kemendikbud): Cek Nilai Rapor dan
   Cek Deskripsi Rapor satu mapel, dengan Hapus Semua. Hanya rombel, semester, dan tahun aktif. */
export function nilaiTersimpanMapel(session,subjectId){
  requireActiveSubject(session,subjectId);
  const db=loadDb();
  return listStudents(session,{classId:session.classId}).map(student=>{
    const nilai=db.reportScores?.[kunci(session,subjectId,student.id)]||null;
    const desk=db.reportDescriptions?.[kunci(session,subjectId,student.id)]||null;
    return {studentId:student.id,name:student.name,nis:student.nis||'',nisn:student.nisn||'',
      nilai:nilai?.finalScore??null,sumberNilai:nilai?(nilai.isManualOverride?(nilai.calculationMethod==='IMPORT_MANUAL'?'Import':'Manual'):'Otomatis'):'',
      deskripsi:desk?.text||'',terkunci:Boolean(desk?.locked)};
  });
}
export function hapusNilaiTersimpanMapel(session,subjectId){
  requireActiveSubject(session,subjectId);
  const ids=listStudents(session,{classId:session.classId}).map(student=>student.id);let jumlah=0;
  updateDb(db=>{for(const id of ids){const k=kunci(session,subjectId,id);if(db.reportScores?.[k]){delete db.reportScores[k];jumlah+=1;}}return db;});
  return {dihapus:jumlah};
}
export function hapusDeskripsiTersimpanMapel(session,subjectId){
  requireActiveSubject(session,subjectId);
  const ids=listStudents(session,{classId:session.classId}).map(student=>student.id);let jumlah=0,terkunci=0;
  updateDb(db=>{for(const id of ids){const k=kunci(session,subjectId,id);const c=db.reportDescriptions?.[k];if(!c)continue;if(c.locked){terkunci+=1;continue;}delete db.reportDescriptions[k];jumlah+=1;}return db;});
  return {dihapus:jumlah,terkunci};
}

/* DESKRIPSI KETERCAPAIAN MENGIKUTI NILAI TERBARU (v1.5.26).

   Kalimat dari centang TP memuat tingkat penguasaan ("sangat baik" / "baik" / "cukup") yang
   bergantung pada Nilai Rapor, serta teks TP-nya. Bila nilai diubah lewat Input Manual atau
   Import, atau teks Butir CP dibetulkan, kalimat itu disusun ulang dari centang yang tersimpan.
   Hanya deskripsi bersumber centang TP yang belum dikunci; deskripsi yang ditulis sendiri guru
   tidak disentuh. Seluruh perubahan ditulis sekali. Mengembalikan kunci "mapel|siswa" yang
   diperbarui. */
export function segarkanDeskripsiKetercapaian(session,subjectIds=null){
  const db=loadDb();const prefix=`${scopeKey(session)}|`;
  const pilihan=subjectIds?new Set(subjectIds):null;
  const perMapel=new Map();
  for(const [k,catatan] of Object.entries(db.reportDescriptions||{})){
    if(!k.startsWith(prefix)||catatan?.sumber!==SUMBER_KETERCAPAIAN||catatan.locked)continue;
    const sisa=k.slice(prefix.length);const pemisah=sisa.indexOf('|');
    const subjectId=sisa.slice(0,pemisah),studentId=sisa.slice(pemisah+1);
    if(pilihan&&!pilihan.has(subjectId))continue;
    if(!perMapel.has(subjectId))perMapel.set(subjectId,[]);
    perMapel.get(subjectId).push({k,studentId,catatan});
  }
  if(!perMapel.size)return [];
  const siswa=new Map(listStudents(session,{classId:session.classId}).map(murid=>[murid.id,murid]));
  const ganti=[];const otomatis=[];const semesterIni=semesterNumberOf(session);
  for(const [subjectId,daftar] of perMapel){
    let tp=[];try{tp=daftarTpMapel(session,subjectId);}catch{continue;}
    const tpById=new Map(tp.map(item=>[item.id,item]));
    const urutanBaru=tp.map(item=>item.id);
    let peta=null;
    const semuaButir=()=>peta||(peta=(()=>{try{return new Map(listCpButir(session,subjectId).map(item=>[item.id,item]));}catch{return new Map();}})());
    for(const {k,studentId,catatan} of daftar){
      const murid=siswa.get(studentId);if(!murid)continue;
      const lama=catatan.ketercapaian||{};
      const optimalLama=Array.isArray(lama.optimal)?lama.optimal:[];
      const perluLama=Array.isArray(lama.perlu)?lama.perlu:[];
      const urutanLama=Array.isArray(lama.urutan)?lama.urutan:null;
      /* v1.5.29: TP yang sudah tidak aktif. Bila TP pada NOMOR yang sama kini diganti TP baru
         (tidak ada di daftar saat dicentang), centangnya ikut pindah ke TP pengganti itu - guru
         mengisi "TP 1 Optimal" di template, dan TP 1 kini berisi rumusan yang baru. TP yang
         sekadar dinonaktifkan tanpa pengganti dilepas. */
      const petakan=id=>{
        if(tpById.has(id))return id;
        if(urutanLama){
          const nomor=urutanLama.indexOf(id);
          const pengganti=nomor>=0?tp[nomor]:null;
          return pengganti&&!urutanLama.includes(pengganti.id)?pengganti.id:null;
        }
        /* Centang sebelum v1.5.29 belum menyimpan urutan TP. Nomor TP sekolah lama dibaca dari
           urutanTp-nya; penggantinya harus TP yang baru dibuat SESUDAH centang disimpan. */
        const butirLama=semuaButir().get(id);
        if(!butirLama||butirLama.tpSemester!==semesterIni||!Number.isInteger(butirLama.urutanTp))return null;
        const pengganti=tp[butirLama.urutanTp-1];
        const dibuat=Date.parse(pengganti?.butir?.createdAt||'');const dicentang=Date.parse(catatan.updatedAt||'');
        return pengganti&&pengganti.butir?.tpSemester===semesterIni&&dibuat>dicentang?pengganti.id:null;
      };
      const optimal=[...new Set(optimalLama.map(petakan).filter(Boolean))];
      const perlu=[...new Set(perluLama.map(petakan).filter(Boolean))].filter(id=>!optimal.includes(id));
      if(!optimal.length&&!perlu.length){
        /* Semua TP yang dicentang sudah diganti/nonaktif: kalimat lama tidak boleh tertinggal
           di rapor. Deskripsi disusun ulang otomatis dari CP/TP yang aktif sekarang. */
        if(optimalLama.length||perluLama.length)otomatis.push({k,subjectId,studentId});
        continue;
      }
      let skor=db.reportScores?.[k]?.finalScore;
      if(skor===null||skor===undefined)skor=nilaiSiswa(session,subjectId,studentId);
      if(skor===null||skor===undefined)continue;
      const kalimat=kalimatKetercapaian({nama:murid.name,kategori:kategoriNilai(session,subjectId,skor),
        optimal:optimal.map(id=>tpById.get(id).frasa),perlu:perlu.map(id=>tpById.get(id).frasa)});
      const text=gabungDeskripsi(kalimat.tertinggi,kalimat.terendah);
      if(!text)continue;
      const centangBerubah=!(samaIsi(optimal,optimalLama)&&samaIsi(perlu,perluLama));
      const urutanBerubah=!urutanLama||urutanLama.join('|')!==urutanBaru.join('|');
      if(text===catatan.text&&!centangBerubah&&!urutanBerubah)continue;
      ganti.push({k,subjectId,studentId,text,tertinggi:kalimat.tertinggi,terendah:kalimat.terendah,
        ketercapaian:{optimal,perlu,urutan:urutanBaru},teksBerubah:text!==catatan.text});
    }
  }
  const hasil=[];
  if(ganti.length){
    updateDb(data=>{
      const now=new Date().toISOString();
      for(const item of ganti){
        const lama=data.reportDescriptions?.[item.k];
        if(!lama||lama.locked||lama.sumber!==SUMBER_KETERCAPAIAN)continue;
        data.reportDescriptions[item.k]={...lama,text:item.text,capaianTertinggi:item.tertinggi,capaianTerendah:item.terendah,
          ketercapaian:item.ketercapaian,butirRapor:[...item.ketercapaian.optimal,...item.ketercapaian.perlu],
          updatedAt:item.teksBerubah?now:(lama.updatedAt||now)};
      }
      return data;
    });
    for(const item of ganti)if(item.teksBerubah)hasil.push(`${item.subjectId}|${item.studentId}`);
  }
  if(otomatis.length){
    const antrean=[];
    for(const item of otomatis){
      try{antrean.push({subjectId:item.subjectId,studentId:item.studentId,
        dibuat:generateReportDescription(session,item.subjectId,item.studentId)});}
      catch{/* Mapel tanpa CP aktif: dilaporkan perlu diperiksa oleh penyelarasan rapor. */}
    }
    if(antrean.length){
      simpanDeskripsiOtomatisMassal(session,antrean);
      for(const item of antrean)hasil.push(`${item.subjectId}|${item.studentId}`);
    }
  }
  return hasil;
}
