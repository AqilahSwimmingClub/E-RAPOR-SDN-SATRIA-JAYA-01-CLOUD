/* DASBOR GURU MAPEL (v1.5.13), seperti dasbor akun guru bidang e-Rapor Kemendikbud:
   - Rekap Data: Rombel, Siswa, Mapel, Pembelajaran (satu pembelajaran = satu mapel di satu rombel);
   - Status Kerja Guru: 1. Input Tujuan Pembelajaran, 2. Input Nilai Mata Pelajaran, masing-masing
     dengan status Sudah/Belum dikerjakan dan persen progres, lalu Progres Kerja Utama.
   Hanya membaca data; tidak ada yang diubah. */
import { listStudents } from './students.js';
import { listActiveSubjects } from './subjects.js';
import { daftarTpMapel, nilaiTersimpanMapel } from './ketercapaian-tp.js';
import { getCompletionSummary } from './report.js';

function persen(bagian,total){return total?Math.round(bagian/total*1000)/10:0;}

export function rekapGuruMapel(session){
  const kelas=(Array.isArray(session?.classIds)&&session.classIds.length?session.classIds:[session?.classId]).filter(Boolean);
  const pembelajaran=[];const mapel=new Set();let siswa=0;
  for(const classId of kelas){
    const sesi={...session,classId};
    let daftar=[];try{daftar=listActiveSubjects(sesi);}catch{daftar=[];}
    const murid=listStudents(sesi,{classId});
    siswa+=murid.length;
    for(const subject of daftar){
      mapel.add(subject.id);
      let tp=0;try{tp=daftarTpMapel(sesi,subject.id).length;}catch{tp=0;}
      let terisi=0;try{terisi=nilaiTersimpanMapel(sesi,subject.id).filter(row=>Number.isFinite(row.nilai)).length;}catch{terisi=0;}
      pembelajaran.push({classId,subjectId:subject.id,subjectName:subject.name,tp,siswa:murid.length,nilaiTerisi:terisi});
    }
  }
  const adaTp=pembelajaran.filter(item=>item.tp>0).length;
  const totalNilai=pembelajaran.reduce((jumlah,item)=>jumlah+item.siswa,0);
  const nilaiTerisi=pembelajaran.reduce((jumlah,item)=>jumlah+Math.min(item.siswa,item.nilaiTerisi),0);
  const kerja=[
    {no:1,judul:'Input Tujuan Pembelajaran',route:'objectives',progres:persen(adaTp,pembelajaran.length)},
    {no:2,judul:'Input Nilai Mata Pelajaran',route:'report-input',progres:persen(nilaiTerisi,totalNilai)},
  ].map(item=>({...item,sudah:item.progres>0}));
  const total=Math.round(kerja.reduce((jumlah,item)=>jumlah+item.progres,0)/kerja.length*10)/10;
  return {rombel:kelas.length,siswa,mapel:mapel.size,pembelajaran:pembelajaran.length,daftarPembelajaran:pembelajaran,kerja,total};
}

/* STATUS PENILAIAN GURU MAPEL (v1.5.14), seperti menu Cek Penilaian > Status Penilaian akun
   guru bidang: satu baris per mapel per rombel dengan kolom No, Nama Mapel, Rombel, Nilai Rapor,
   Deskripsi. Hanya membaca data. */
export function statusPenilaianGuruMapel(session){
  const kelas=(Array.isArray(session?.classIds)&&session.classIds.length?session.classIds:[session?.classId]).filter(Boolean);
  const baris=[];
  for(const classId of kelas){
    let ringkas=[];try{ringkas=getCompletionSummary({...session,classId});}catch{ringkas=[];}
    for(const item of ringkas)baris.push({classId,mapel:item.subject.name,siswa:item.studentCount,nilai:item.scoreComplete,deskripsi:item.descriptionComplete,lengkap:item.status==='COMPLETE'});
  }
  return baris.map((item,index)=>({no:index+1,...item}));
}