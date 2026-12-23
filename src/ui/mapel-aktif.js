/* MAPEL AKTIF DIINGAT (v1.5.28).

   Halaman KKTP, Penilaian, Capaian Pembelajaran, dan Input Nilai Rapor dulu selalu terbuka
   dengan mata pelajaran PERTAMA. Setelah guru menyimpan, misalnya, rubrik Matematika lalu
   kembali (atau membuka ulang aplikasi), yang tampil Agama dengan angka bawaannya - tampak
   seperti simpanannya hilang. Kini mapel yang terakhir dipilih diingat di perangkat ini, per
   rombel, semester, dan tahun pelajaran, dan dipakai bersama oleh halaman-halaman tersebut. */
const KUNCI='erapor_mapel_aktif';

function kunci(session){return `${session?.classId||''}|${session?.semester||''}|${session?.academicYear||''}`;}
function baca(){try{const data=JSON.parse(localStorage.getItem(KUNCI)||'{}');return data&&typeof data==='object'?data:{};}catch{return {};}}

/* Mapel yang diingat bila masih termasuk daftar mapel aktif; selain itu mapel pertama. */
export function bacaMapelAktif(session,subjects){
  const daftar=Array.isArray(subjects)?subjects:[];
  const ingat=baca()[kunci(session)];
  return daftar.some(subject=>subject.id===ingat)?ingat:(daftar[0]?.id||'');
}

export function simpanMapelAktif(session,subjectId){
  if(!subjectId)return;
  try{const data=baca();data[kunci(session)]=subjectId;localStorage.setItem(KUNCI,JSON.stringify(data));}
  catch{/* penyimpanan penuh atau tidak tersedia: abaikan, hanya kenyamanan tampilan */}
}
