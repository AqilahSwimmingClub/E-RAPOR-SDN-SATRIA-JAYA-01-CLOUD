import { getAssessmentSettings } from './assessment.js';
import { kategoriRapor, substansiButir } from './cp-descriptions.js';
import { listCpButirForSemester } from './cp-butir.js';
import { calculateReportScore, getReportScore, saveManualReportScoresBulk } from './report.js';
import { listStudents } from './students.js';
import { loadDb, satuTulis, scopeKey, updateDb } from './storage.js';
import { requireActiveSubject } from './subjects.js';

/* INPUT NILAI RAPOR SEPERTI e-RAPOR KEMENDIKBUD (v1.5.10).

   Di e-Rapor Kemendikbud guru mengisi, per siswa dan per mapel:
   - Nilai rapor 0-100;
   - centang TP yang "diukur dan Tercapai dengan Optimal" serta TP yang "diukur dan Perlu
     Peningkatan" (satu TP tidak boleh dicentang di keduanya);
   - atau, lewat "Lihat dan Edit Deskripsi", menulis sendiri Deskripsi Capaian Tertinggi dan
     Deskripsi Capaian Terendah (masing-masing paling banyak 300 huruf).

   Di aplikasi ini TP-nya adalah BUTIR CP AKTIF semester berjalan (menu Capaian Pembelajaran).
   Hasilnya disimpan sebagai Nilai Rapor manual dan Deskripsi Rapor berstatus EDITED, sehingga
   Generate/Simpan Otomatis tidak pernah menimpanya. Centangnya ikut tersimpan di catatan
   deskripsi yang sama (bukan koleksi baru), jadi cadangan, LAN, dan cetak rapor tidak berubah. */

export const MAKS_DESKRIPSI_CAPAIAN=300;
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
  return butir.map((item,index)=>({id:item.id,nomor:index+1,kode:`TP ${index+1}`,teks:substansiButir(item,'teori')||String(item.nama||item.name||'').trim(),butir:item}));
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
      terkunci:Boolean(catatan?.locked),
    };
  });
  return {subject:{id:subject.id,name:subject.name},tp,baris};
}

const TINGKAT={'SANGAT BAIK':'penguasaan yang sangat baik','BAIK':'penguasaan yang baik','CUKUP':'penguasaan yang cukup'};
function rangkai(daftar){
  const isi=daftar.map(teks=>String(teks||'').trim().replace(/[.;]+$/,'')).filter(Boolean)
    .map(teks=>teks.charAt(0).toLowerCase()+teks.slice(1));
  if(isi.length<=1)return isi[0]||'';
  return `${isi.slice(0,-1).join(', ')} dan ${isi[isi.length-1]}`;
}
function pangkas(kalimat){
  const teks=bersih(kalimat,10000);
  if(teks.length<=MAKS_DESKRIPSI_CAPAIAN)return teks;
  return `${teks.slice(0,MAKS_DESKRIPSI_CAPAIAN-1).replace(/\s+\S*$/,'')}.`;
}

/* Kalimat Capaian Tertinggi dan Terendah dari TP yang dicentang. */
export function kalimatKetercapaian({nama='',kategori=null,optimal=[],perlu=[]}={}){
  const siswa=String(nama||'').trim()||'siswa';
  const tingkat=TINGKAT[kategori]||'penguasaan yang baik';
  const tinggi=rangkai(optimal);const rendah=rangkai(perlu);
  return {
    tertinggi:tinggi?pangkas(`Ananda ${siswa} menunjukkan ${tingkat} dalam ${tinggi}.`):'',
    terendah:rendah?pangkas(`Ananda ${siswa} perlu bimbingan dalam ${rendah}.`):'',
  };
}
export function gabungDeskripsi(tertinggi,terendah){return [bersih(tertinggi),bersih(terendah)].filter(Boolean).join(' ');}

function kategoriNilai(session,subjectId,nilai){
  if(nilai===null||nilai===undefined)return null;
  let rubric=null;try{rubric=getAssessmentSettings(session,subjectId)?.rubric??null;}catch{rubric=null;}
  try{return kategoriRapor(nilai,rubric);}catch{return null;}
}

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
   entri: [{studentId, nilai, optimal:[idTp], perlu:[idTp]}]. Nilai kosong tidak mengubah nilai
   lama; siswa tanpa centang tidak mengubah deskripsinya. */
export function simpanKetercapaianTp(session,subjectId,entri){return satuTulis(()=>simpanKetercapaianTpLangsung(session,subjectId,entri));}
function simpanKetercapaianTpLangsung(session,subjectId,entri){
  const {tp,baris}=lembarKetercapaianTp(session,subjectId);
  const tpById=new Map(tp.map(item=>[item.id,item]));
  const siswa=new Map(baris.map(item=>[item.studentId,item]));
  const nilaiBaru=[];const deskripsi=[];
  for(const item of Array.isArray(entri)?entri:[]){
    const murid=siswa.get(item?.studentId);if(!murid)continue;
    const nilai=nilaiAngka(item.nilai);
    const optimal=[...new Set(item.optimal||[])].filter(id=>tpById.has(id));
    const perlu=[...new Set(item.perlu||[])].filter(id=>tpById.has(id));
    const ganda=optimal.find(id=>perlu.includes(id));
    if(ganda)throw new Error(`${murid.name}: ${tpById.get(ganda).kode} tidak boleh dicentang Optimal sekaligus Perlu Peningkatan.`);
    if(nilai!==null)nilaiBaru.push({subjectId,studentId:murid.studentId,value:nilai});
    if(!optimal.length&&!perlu.length)continue;
    const dipakai=nilai??murid.nilai;
    const kalimat=kalimatKetercapaian({nama:murid.name,kategori:kategoriNilai(session,subjectId,dipakai),
      optimal:optimal.map(id=>tpById.get(id).teks),perlu:perlu.map(id=>tpById.get(id).teks)});
    deskripsi.push({studentId:murid.studentId,sumber:SUMBER_KETERCAPAIAN,ketercapaian:{optimal,perlu},
      tertinggi:kalimat.tertinggi,terendah:kalimat.terendah,text:gabungDeskripsi(kalimat.tertinggi,kalimat.terendah),
      butirRapor:[...optimal,...perlu]});
  }
  if(!nilaiBaru.length&&!deskripsi.length)throw new Error('Belum ada nilai atau centang TP yang diisi.');
  const simpanNilai=nilaiBaru.length?saveManualReportScoresBulk(session,nilaiBaru):{saved:0};
  const tulis=tulisDeskripsi(session,subjectId,deskripsi);
  return {nilai:simpanNilai.saved||0,deskripsi:tulis.tersimpan,terkunci:tulis.terkunci.length};
}

/* "Lihat dan Edit Deskripsi": guru menulis sendiri kedua kalimat (masing-masing <= 300 huruf).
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
