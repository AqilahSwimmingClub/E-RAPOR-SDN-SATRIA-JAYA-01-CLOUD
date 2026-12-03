import test from 'node:test';
import assert from 'node:assert/strict';
import { ACADEMIC_YEAR } from '../src/data/constants.js';
import { createStudent, deleteStudent, getStudent, listStudents, previewStudentImport,
  studentTemplateCsv, updateStudent } from '../src/services/students.js';
import { invalidateDbCache, loadDb, updateDb } from '../src/services/storage.js';

/* SISWA SEMESTER GENAP DIBAWA DARI GANJIL (v1.4.9).

   Guru tidak perlu mengunggah ulang siswa saat masuk semester Genap. Tahun pelajaran baru
   tetap dimulai kosong, karena anggota rombelnya memang berganti. */

function siapkan(){
  const nilai=new Map();
  globalThis.localStorage={getItem:k=>nilai.has(k)?nilai.get(k):null,setItem:(k,v)=>nilai.set(k,String(v)),
    removeItem:k=>nilai.delete(k),clear:()=>nilai.clear()};
  invalidateDbCache();
}
const ganjil=(classId='4B')=>({role:'teacher',classId,academicYear:ACADEMIC_YEAR,semester:`Ganjil ${ACADEMIC_YEAR}`});
const genap=(classId='4B')=>({role:'teacher',classId,academicYear:ACADEMIC_YEAR,semester:`Genap ${ACADEMIC_YEAR}`});
const admin=semester=>({role:'admin',academicYear:ACADEMIC_YEAR,semester});
const [awal,akhir]=ACADEMIC_YEAR.split('/').map(Number);
const TAHUN_BARU=`${awal+1}/${akhir+1}`;
let urut=0;
function siswa(session,nama,extra={}){
  urut+=1;
  return createStudent(session,{classId:session.classId,nis:`N${urut}`,nisn:`99000${String(urut).padStart(5,'0')}`,
    name:nama,gender:'L',religion:'Islam',birthPlace:'Bekasi',birthDate:'2015-01-02',parentName:'Ortu',
    phone:'',address:'Jl',photo:'',...extra});
}
const nama=session=>listStudents(session,{classId:session.classId}).map(s=>s.name);

test('1. Siswa Ganjil otomatis muncul di Genap dengan ID yang sama; Ganjil tidak berubah',()=>{
  siapkan();
  const andi=siswa(ganjil(),'Andi');siswa(ganjil(),'Bunga');
  assert.deepEqual(nama(genap()),['Andi','Bunga']);
  const salinan=getStudent(genap(),andi.id);
  assert.equal(salinan.id,andi.id);
  assert.equal(salinan.semester,`Genap ${ACADEMIC_YEAR}`);
  assert.equal(getStudent(ganjil(),andi.id).semester,`Ganjil ${ACADEMIC_YEAR}`);
  assert.equal(Object.keys(loadDb().students).length,4,'Ganjil 2 + Genap 2');
});

test('2. Tahun pelajaran baru TIDAK membawa siswa otomatis',()=>{
  siapkan();
  siswa(ganjil(),'Andi');
  const tahunBaru={...ganjil(),academicYear:TAHUN_BARU,semester:`Ganjil ${TAHUN_BARU}`};
  const genapTahunBaru={...genap(),academicYear:TAHUN_BARU,semester:`Genap ${TAHUN_BARU}`};
  assert.deepEqual(nama(tahunBaru),[]);
  assert.deepEqual(nama(genapTahunBaru),[]);
});

test('3. Siswa yang dihapus di Genap tidak muncul kembali',()=>{
  siapkan();
  const andi=siswa(ganjil(),'Andi');siswa(ganjil(),'Bunga');
  assert.equal(nama(genap()).length,2);
  deleteStudent(genap(),andi.id);
  assert.deepEqual(nama(genap()),['Bunga']);
  assert.deepEqual(nama(genap()),['Bunga'],'dibaca ulang tetap tidak kembali');
  assert.deepEqual(nama(ganjil()),['Andi','Bunga'],'Ganjil tetap utuh');
});

test('4. Perubahan di Genap tidak mengubah data Ganjil',()=>{
  siapkan();
  const andi=siswa(ganjil(),'Andi');
  listStudents(genap());
  updateStudent(genap(),andi.id,{name:'Andi Pratama'});
  assert.deepEqual(nama(genap()),['Andi Pratama']);
  assert.deepEqual(nama(ganjil()),['Andi']);
});

test('5. Siswa yang ditambahkan ke Ganjil belakangan ikut terbawa',()=>{
  siapkan();
  siswa(ganjil(),'Andi');
  assert.deepEqual(nama(genap()),['Andi']);
  siswa(ganjil(),'Citra');
  assert.deepEqual(nama(genap()),['Andi','Citra']);
});

test('6. Sekolah yang dulu sudah mengunggah ulang Genap tidak mendapat data ganda',()=>{
  siapkan();
  siswa(ganjil(),'Andi',{nis:'111',nisn:'1111111111'});
  /* Diunggah ulang dulu, sebelum fitur ini: ID berbeda, NIS/NISN sama. */
  createStudent(genap(),{classId:'4B',nis:'111',nisn:'1111111111',name:'Andi',gender:'L',religion:'Islam',
    birthPlace:'Bekasi',birthDate:'2015-01-02',parentName:'Ortu',phone:'',address:'Jl',photo:''});
  assert.deepEqual(nama(genap()),['Andi']);
});

test('7. Siswa Ganjil yang dinonaktifkan tidak dibawa',()=>{
  siapkan();
  const andi=siswa(ganjil(),'Andi');siswa(ganjil(),'Bunga');
  updateDb(db=>{const key=Object.keys(db.students).find(k=>db.students[k].id===andi.id);db.students[key].isActive=false;return db;});
  assert.deepEqual(nama(genap()),['Bunga']);
});

test('8. Guru hanya membawa rombelnya; Admin membawa semua rombel',()=>{
  siapkan();
  siswa(ganjil('4B'),'Andi 4B');siswa(ganjil('5A'),'Dewi 5A');
  assert.deepEqual(nama(genap('4B')),['Andi 4B']);
  assert.equal(Object.values(loadDb().students).filter(s=>s.semester.startsWith('Genap')).length,1,
    'guru 4B tidak menyalin rombel lain');
  assert.deepEqual(listStudents(admin(`Genap ${ACADEMIC_YEAR}`)).map(s=>s.name),['Andi 4B','Dewi 5A']);
});

test('9. Siswa yang dipindah rombel di Genap tidak muncul lagi di rombel asal',()=>{
  siapkan();
  const andi=siswa(ganjil('4B'),'Andi');
  const adminGenap=admin(`Genap ${ACADEMIC_YEAR}`);
  listStudents(adminGenap);
  updateStudent(adminGenap,andi.id,{classId:'4C'});
  assert.deepEqual(listStudents(adminGenap,{classId:'4B'}).map(s=>s.name),[]);
  assert.deepEqual(listStudents(adminGenap,{classId:'4C'}).map(s=>s.name),['Andi']);
});

test('10. Import siswa di Genap mengenali siswa yang sudah terbawa (diperbarui, bukan ganda)',()=>{
  siapkan();
  siswa(ganjil(),'Andi',{nis:'222',nisn:'2222222222'});
  const csv=`${studentTemplateCsv()}222,2222222222,Andi Saputra,L,Islam,"Bekasi, 2 Januari 2015",Ortu,,Jl\r\n`;
  const preview=previewStudentImport(genap(),csv,{classId:'4B'});
  assert.equal(preview.updateCount,1);
  assert.equal(preview.newCount,0);
});
