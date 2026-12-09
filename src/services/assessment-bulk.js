import { satuTulis } from './storage.js';
import { ASSESSMENT_TYPES, MID_SUMMATIVE_TYPE, getAssessmentSettings, getAssessmentSheet, saveAssessmentScores, sumatifTengahDipakai } from './assessment.js';
import { getDailyAttendanceMode } from './report.js';
import { listStudents } from './students.js';
import { requireActiveSubject } from './subjects.js';

/* Bila studentId diisi, seluruh komponen nilai hanya masuk ke siswa tersebut dan nilai
   siswa lain tidak tersentuh. Tanpa studentId, pengisian berlaku untuk satu rombel. */
/* Banyak simpanan, satu kali tulis (satuTulis, v1.4.48). */
export function fillAllAssessmentScores(...args){return satuTulis(()=>fillAllAssessmentScoresLangsung(...args));}
function fillAllAssessmentScoresLangsung(session,subjectId,value=80,{studentId=null,cpButirId=null}={}){
  requireActiveSubject(session,subjectId);
  const score=Number(value);
  if(!Number.isFinite(score)||score<0||score>100)throw new Error('Nilai massal harus berupa angka 0 sampai 100.');
  const classStudents=listStudents(session,{classId:session.classId});
  const students=studentId?classStudents.filter(student=>student.id===studentId):classStudents;
  if(studentId&&!students.length)throw new Error('Siswa tidak ditemukan pada scope rombel aktif.');
  const values=Object.fromEntries(students.map(student=>[student.id,score]));
  /* Isi Semua Nilai SELALU mengisi kelima komponen, termasuk Penilaian Harian - juga ketika
     Nilai Kehadiran sedang ON.

     Sebelumnya komponen Harian dilewati saat toggle ON, dan itu keliru: yang berpindah karena
     toggle bukanlah tempat penyimpanan nilainya, melainkan SUMBER yang dipakai saat menghitung
     Nilai Akhir. Nilai Harian manual tetap data milik guru; ia tetap ditulis, tetap tersimpan,
     dan langsung terpakai kembali begitu toggle dimatikan - tanpa guru diminta mengisinya ulang. */
  const dailyFromAttendance=getDailyAttendanceMode(session,subjectId);
  const savedTypes=[];
  /* Butir CP yang sedang dinilai ikut terbawa ke kelima komponen, sehingga nilai massal pun
     tetap punya keterangan kompetensi - bukan angka tanpa asal.

     Yang ditulis hanyalah bukti BUTIR CP YANG SEDANG DIPILIH. Bukti Butir CP lain pada
     komponen yang sama tidak disentuh sama sekali, karena setiap bukti tinggal pada catatannya
     sendiri: mengisi seluruh kelas untuk satu butir tidak dapat menghapus penilaian butir
     lain yang sudah dilakukan sebelumnya. */
  /* v1.4.95: satu-satunya pengecualian adalah Sumatif Tengah Semester (komponen OPSIONAL).
     Ia hanya ikut diisi bila mapel ini memakainya, supaya Isi Semua Nilai tidak diam-diam
     menyalakan komponen yang tidak diadakan sekolah - pada Bobot OFF hal itu akan mengubah
     pembagi rata-rata. Komponen wajib tetap SELALU diisi seperti dijelaskan di atas. */
  const stsDipakai=sumatifTengahDipakai(getAssessmentSettings(session,subjectId),
    getAssessmentSheet(session,subjectId,MID_SUMMATIVE_TYPE).rows.some(row=>row.score!==null));
  const skippedTypes=stsDipakai?[]:[MID_SUMMATIVE_TYPE];
  ASSESSMENT_TYPES.filter(type=>!skippedTypes.includes(type.id)).forEach(type=>{
    saveAssessmentScores(session,subjectId,type.id,values,{cpButirId});savedTypes.push(type.id);
  });
  return {subjectId,value:score,studentId,studentCount:students.length,dailyFromAttendance,savedTypes,skippedTypes};
}
