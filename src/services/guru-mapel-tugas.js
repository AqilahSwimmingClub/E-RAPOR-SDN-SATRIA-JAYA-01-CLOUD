/* AKUN GURU MAPEL (v1.5.9) - bagian murni tanpa ketergantungan.

   Permintaan pemilik: "buatkan akun guru mapel agar sama seperti rapor kemendikbud". Di
   e-Rapor resmi, guru bidang (PJOK, PAI, dst.) masuk sekali lalu mengisi mapelnya sendiri di
   setiap rombel yang diajarnya (menu Data Pembelajaran: Guru Mapel + Sub Pembelajaran).

   Akun Guru Mapel disimpan di userAccounts dengan kunci "mapel:<id>":
     {id,kind:'mapel',role:'subjectTeacher',username,name,nip,dapodikId,active,passwordHash,
      mustChangePassword,tugas:{"<tahun>|<semester>":[{classId,subjectIds:[...]}]}}
   Tugas disimpan di dalam akunnya sendiri, sehingga ikut backup, ikut migrasi, dan di mode LAN
   guru menerima tugasnya bersama catatan akunnya sendiri tanpa koleksi baru.

   Berkas ini dipakai auth.js dan teacher-assignments.js; padanannya di server LAN ada di
   electron/lan-session.cjs (tugasGuruMapelServer). */

export const AWALAN_AKUN_MAPEL='mapel:';
const KELAS=[];
for(const tingkat of [1,2,3,4,5,6])for(const huruf of ['A','B','C','D'])KELAS.push(`${tingkat}${huruf}`);

export function akunMapel(akun){return Boolean(akun&&typeof akun==='object'&&akun.kind==='mapel');}
export function kunciPeriode(academicYear,semester){return `${String(academicYear||'').trim()}|${String(semester||'').trim()}`;}

function bersihkanTugas(daftar){
  const hasil=new Map();
  for(const item of Array.isArray(daftar)?daftar:[]){
    const classId=String(item?.classId||'').trim();
    if(!KELAS.includes(classId))continue;
    const mapel=[...new Set((Array.isArray(item?.subjectIds)?item.subjectIds:[]).map(id=>String(id).trim()).filter(Boolean))];
    if(mapel.length)hasil.set(classId,[...new Set([...(hasil.get(classId)||[]),...mapel])]);
  }
  return KELAS.filter(classId=>hasil.has(classId)).map(classId=>({classId,subjectIds:hasil.get(classId)}));
}

/* Tugas pada satu periode. Seperti Penugasan Guru: semester Genap memakai tugas Ganjil tahun
   pelajaran yang sama selama Admin belum menyimpan tugas khusus Genap. */
export function tugasGuruMapel(akun,academicYear,semester){
  if(!akunMapel(akun))return [];
  const semua=akun.tugas&&typeof akun.tugas==='object'?akun.tugas:{};
  const kunci=kunciPeriode(academicYear,semester);
  if(Object.hasOwn(semua,kunci))return bersihkanTugas(semua[kunci]);
  const sem=String(semester||'').trim();
  if(/^Genap\b/.test(sem)){
    const ganjil=kunciPeriode(academicYear,sem.replace(/^Genap/,'Ganjil'));
    if(Object.hasOwn(semua,ganjil))return bersihkanTugas(semua[ganjil]);
  }
  return [];
}

export function kelasGuruMapel(akun,academicYear,semester){
  return tugasGuruMapel(akun,academicYear,semester).map(item=>item.classId);
}

export function mapelGuruMapelDiKelas(akun,academicYear,semester,classId){
  return tugasGuruMapel(akun,academicYear,semester).find(item=>item.classId===classId)?.subjectIds||[];
}

export { bersihkanTugas as rapikanTugasGuruMapel };
