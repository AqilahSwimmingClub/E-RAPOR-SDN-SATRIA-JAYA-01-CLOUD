import test from 'node:test';
import assert from 'node:assert/strict';
import { ACADEMIC_YEAR, SUBJECTS_DEFAULT } from '../src/data/constants.js';
import { invalidateDbCache, saveSubjectMapping } from '../src/services/storage.js';
import { setTeacherAssignment } from '../src/services/teacher-assignments.js';
import { createStudent } from '../src/services/students.js';
import { getAdminReadiness, mapelTanpaCapaian } from '../src/services/admin-readiness.js';
import { saveTeacherProfile } from '../src/services/master.js';
import { deactivateAllCpButir } from '../src/services/cp-butir.js';
import { ensureSecurityBootstrap, setTeacherActive } from '../src/services/auth.js';

/* v1.5.52 - laporan pemilik (Dashboard Guru 5B): langkah "Capaian Pembelajaran" di panel Alur
   Pengerjaan Rapor menulis "Belum ada Butir CP aktif: Pendidikan Agama Kristen dan Budi
   Pekerti", padahal Admin sudah mengeluarkan Agama Kristen dari mapel yang ditugaskan karena
   tidak ada siswa Kristen di kelas itu. Penyebabnya: layanan Butir CP menolak membaca mapel di
   luar penugasan, dan penolakan itu terbaca sebagai "belum ada Butir CP". Panel harus memakai
   batas yang sama dengan menu Guru lain: mapel aktif di Mapping YANG DITUGASKAN. */

function useMemoryStorage(){
  const nilai=new Map();
  globalThis.localStorage={getItem:k=>nilai.has(k)?nilai.get(k):null,
    setItem:(k,v)=>nilai.set(k,String(v)),removeItem:k=>nilai.delete(k),clear:()=>nilai.clear()};
  invalidateDbCache();
}
const semester=`Ganjil ${ACADEMIC_YEAR}`;
const admin={role:'admin',academicYear:ACADEMIC_YEAR,semester,userName:'Admin'};
const guru=(classId)=>({role:'teacher',classId,academicYear:ACADEMIC_YEAR,semester});
let nomorNisn=0;
const NAMA_KRISTEN=SUBJECTS_DEFAULT.find(item=>item.id==='agama_kristen').name;

function siapkanRombel(classId,{agamaSiswa=['Islam','Islam'],tugas}){
  const sesi=guru(classId);
  /* Mapping rombel masih memuat Agama Kristen (aktif), seperti keadaan di sekolah pemilik. */
  saveSubjectMapping(sesi,SUBJECTS_DEFAULT.map((item,index)=>({...item,active:true,order:index+1})));
  setTeacherAssignment(admin,classId,{subjectIds:tugas,active:true});
  agamaSiswa.forEach((agama,i)=>createStudent(sesi,{classId,nis:`${classId}-${i+1}`,nisn:`99${String(++nomorNisn).padStart(8,'0')}`,
    name:`Siswa Contoh ${String(i+1).padStart(2,'0')}`,gender:i%2?'P':'L',religion:agama,photo:''}));
  return sesi;
}

test('1. Agama Kristen yang tidak ditugaskan tidak lagi diminta di Dashboard Guru (kelas mana pun)',()=>{
  useMemoryStorage();
  const tanpaKristen=SUBJECTS_DEFAULT.map(item=>item.id).filter(id=>id!=='agama_kristen');
  for(const classId of ['1A','3C','5B','6D']){
    const sesi=siapkanRombel(classId,{tugas:tanpaKristen});
    assert.equal(mapelTanpaCapaian(sesi).includes(NAMA_KRISTEN),false,`${classId}: Agama Kristen tidak diminta`);
  }
});

test('2. Mapel yang tetap ditugaskan diperiksa seperti biasa (perilaku lama tidak berubah)',()=>{
  useMemoryStorage();
  const semua=SUBJECTS_DEFAULT.map(item=>item.id);
  const sesi=siapkanRombel('5B',{tugas:semua,agamaSiswa:['Islam','Kristen']});
  /* Semua mapel ditugaskan: hasilnya harus sama persis dengan pandangan tanpa penugasan. */
  assert.deepEqual(mapelTanpaCapaian(sesi),mapelTanpaCapaian({...sesi,adminContext:true}));
});

test('3. Butir CP mapel yang ditugaskan tetap dituntut walau mapel lain dikeluarkan',()=>{
  useMemoryStorage();
  const tanpaKristen=SUBJECTS_DEFAULT.map(item=>item.id).filter(id=>id!=='agama_kristen');
  const sesi=siapkanRombel('5B',{tugas:tanpaKristen});
  const pandanganAdmin=mapelTanpaCapaian({...sesi,adminContext:true});
  /* Selain Agama Kristen, daftar Guru tidak boleh kehilangan mapel yang memang belum ber-CP. */
  assert.deepEqual(mapelTanpaCapaian(sesi),pandanganAdmin.filter(nama=>nama!==NAMA_KRISTEN));
});

test('4. Pandangan Admin tetap melihat seluruh Mapping (tidak dipersempit penugasan)',()=>{
  useMemoryStorage();
  const tanpaKristen=SUBJECTS_DEFAULT.map(item=>item.id).filter(id=>id!=='agama_kristen');
  siapkanRombel('5B',{tugas:tanpaKristen,agamaSiswa:['Islam','Kristen']});
  const sesiAdmin={...guru('5B'),adminContext:true};
  const guruSesi=guru('5B');
  assert.ok(mapelTanpaCapaian(sesiAdmin).length>=mapelTanpaCapaian(guruSesi).length);
});

/* v1.5.53 - laporan pemilik (Admin → Kesiapan Guru): butir Capaian Pembelajaran masih menahan
   "Butir CP Pendidikan Agama Kristen dan Budi Pekerti 5B" walau mapel itu tidak ditugaskan. */
async function rombelAdmin(classId,{tugas,kristenTanpaCp=true}){
  const semua=SUBJECTS_DEFAULT.map(item=>item.id);
  saveTeacherProfile(admin,classId,{name:`Wali Kelas ${classId}`,nip:'198502022010012001',phone:'',email:'',photo:''});
  const sesi=siapkanRombel(classId,{tugas:semua});
  /* Butir CP Agama Kristen dinonaktifkan selagi mapel itu masih ditugaskan, lalu Admin
     mengeluarkannya dari penugasan - persis keadaan yang menahan Kesiapan Guru. */
  if(kristenTanpaCp)deactivateAllCpButir(sesi,'agama_kristen');
  setTeacherAssignment(admin,classId,{subjectIds:tugas,active:true});
  await setTeacherActive(admin,classId,true);
  return sesi;
}
const butirCp=()=>getAdminReadiness(admin).items.find(item=>item.id==='learning-objectives');

test('5. Kesiapan Guru (Admin) tidak menuntut Butir CP mapel yang tidak ditugaskan',async()=>{
  useMemoryStorage();
  await ensureSecurityBootstrap();
  const tanpaKristen=SUBJECTS_DEFAULT.map(item=>item.id).filter(id=>id!=='agama_kristen');
  for(const classId of ['1A','5B','6D'])await rombelAdmin(classId,{tugas:tanpaKristen});
  const cp=butirCp();
  assert.equal(cp.detail.some(item=>item.includes(NAMA_KRISTEN)),false,cp.reason);
  assert.equal(cp.done,true);
});

test('6. Kesiapan Guru tetap menuntut Butir CP mapel yang DITUGASKAN',async()=>{
  useMemoryStorage();
  await ensureSecurityBootstrap();
  const semua=SUBJECTS_DEFAULT.map(item=>item.id);
  await rombelAdmin('5B',{tugas:semua});
  const cp=butirCp();
  assert.equal(cp.done,false);
  assert.deepEqual(cp.detail,[`Butir CP ${NAMA_KRISTEN} 5B`]);
});

test('7. Tabel Penugasan Guru memakai versi kartu di tablet landscape (kolom mapel tidak tertutup)',async()=>{
  const {readFileSync}=await import('node:fs');
  const css=readFileSync(new URL('../src/styles/app.css',import.meta.url),'utf8');
  const blok=css.slice(css.indexOf('KOLOM PENUGASAN TERPOTONG DI TABLET LANDSCAPE'));
  assert.match(blok,/@media \(max-width:1440px\)\{\s*\.users-table-card\{display:none\}/);
  assert.match(blok,/\.teacher-account-cards\{display:grid/);
  /* Versi kartu tetap memuat seluruh aksi tabel. */
  const halaman=readFileSync(new URL('../src/pages/users.js',import.meta.url),'utf8');
  const kartu=halaman.slice(halaman.indexOf('teacher-account-cards'));
  for(const aksi of ['data-assign','data-edit','data-reset','data-toggle'])assert.ok(kartu.includes(aksi),aksi);
});
