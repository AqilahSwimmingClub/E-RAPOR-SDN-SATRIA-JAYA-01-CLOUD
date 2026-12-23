/* v1.5.30: Pelengkap Rapor > tab Surat Pindah. Blanko "Keterangan Pindah Sekolah" KELUAR dan
   MASUK mengikuti lembar rapor cetak sekolah (permintaan pemilik, dengan contoh foto). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { suratPindahKeluarHtml, suratPindahMasukHtml } from '../src/pages/print.js';

const hitung=(teks,pola)=>(teks.match(pola)||[]).length;

test('A: tab Surat Pindah ada di Pelengkap Rapor, di antara Perlengkapan dan Kelengkapan Rapor',()=>{
  const sumber=readFileSync(new URL('../src/pages/print.js',import.meta.url),'utf8');
  assert.match(sumber,/\['equipment','Perlengkapan'\],\['transfer','Surat Pindah'\],\['completeness','Kelengkapan Rapor'\]/);
  assert.match(sumber,/if\(tab==='transfer'\)\{drawTransfer\(\);/);
  assert.match(readFileSync(new URL('../src/ui/panduan-menu.js',import.meta.url),'utf8'),/Surat Pindah/);
});

test('B: lembar KELUAR - judul, nama, 4 kolom sesuai contoh, 3 baris dengan tanda tangan Kepala Sekolah & Orang Tua/Wali',()=>{
  const html=suratPindahKeluarHtml('Andi Saputra');
  assert.match(html,/KETERANGAN PINDAH SEKOLAH/);
  assert.match(html,/Nama Peserta Didik<\/span><span>:<\/span><span class="sp-nama-isi">Andi Saputra</);
  assert.match(html,/<th colspan="4">KELUAR<\/th>/);
  for(const kolom of ['Tanggal','Kelas yang ditinggalkan','Sebab-sebab Keluar atau Atas Permintaan (Tertulis)','Tanda Tangan Kepala Sekolah, Stempel Sekolah, dan Tanda Tangan Orang Tua/Wali'])
    assert.ok(html.includes(`<th>${kolom}</th>`),kolom);
  assert.equal(hitung(html,/<tbody>.*?<\/tbody>/s)&&hitung(html.split('<tbody>')[1],/<tr>/g),3);
  assert.equal(hitung(html,/<span>Kepala Sekolah,<\/span>/g),3);
  assert.equal(hitung(html,/Orang Tua\/Wali,/g),3);
  assert.equal(hitung(html,/NIP\./g),3);
});

test('C: lembar MASUK - kolom NO, 3 blok berisi 5 isian (4a Tanggal, 4b Di Kelas), tanda tangan Kepala Sekolah',()=>{
  const html=suratPindahMasukHtml('Andi Saputra');
  assert.match(html,/<th>NO<\/th><th colspan="3">MASUK<\/th>/);
  for(const label of ['Nama Siswa','Nomor Induk','Nama Sekolah','Masuk di Sekolah ini:','a. Tanggal','b. Di Kelas','Tahun Pelajaran'])
    assert.equal(hitung(html,new RegExp(`<span>${label.replace('.','\\.')}</span>`,'g')),3,label);
  assert.equal(hitung(html,/<span>Kepala Sekolah,<\/span>/g),3);
  assert.equal(hitung(html,/Orang Tua\/Wali/g),0,'lembar MASUK hanya ditandatangani Kepala Sekolah');
  /* 6 garis isian per blok (baris "Masuk di Sekolah ini:" tanpa garis). */
  assert.equal(hitung(html,/class="sp-isi"/g),18);
});

test('D: Blanko - nama kosong berupa titik-titik; nama siswa di-escape',()=>{
  for(const html of [suratPindahKeluarHtml(''),suratPindahMasukHtml('  ')])
    assert.match(html,/<span class="sp-nama-isi">\.{20,}<\/span>/);
  assert.match(suratPindahKeluarHtml('<b>Budi</b>'),/&lt;b&gt;Budi&lt;\/b&gt;/);
});

test('E: gaya cetak tersedia dan Perlengkapan lama tetap utuh',()=>{
  const css=readFileSync(new URL('../src/styles/app.css',import.meta.url),'utf8');
  assert.match(css,/\.sp-keluar tbody td\{height:74mm\}/);
  const sumber=readFileSync(new URL('../src/pages/print.js',import.meta.url),'utf8');
  assert.match(sumber,/\$\{transferOutSheet\(doc\)\}\$\{transferInSheet\(doc\)\}/,'lembar pindah di tab Perlengkapan tidak dihapus');
});

/* ---------------------------------------------------------- v1.5.31: isian otomatis + edit manual */
import { ACADEMIC_YEAR, SUBJECTS_DEFAULT } from '../src/data/constants.js';
import { saveSchoolMaster } from '../src/services/master.js';
import { createStudent, updateStudent } from '../src/services/students.js';
import { invalidateDbCache, loadDb, scopeKey } from '../src/services/storage.js';
import { getReportDocument } from '../src/services/documents.js';
import { savePrintSettings, getPrintSettings } from '../src/services/print-settings.js';
import { isianSuratPindah, kembalikanSuratPindahOtomatis, simpanSuratPindah, tahunPelajaranDari, tanggalPanjang } from '../src/services/surat-pindah.js';
import { saveSubjectMapping } from './helpers/penugasan.js';

const ADMIN={role:'admin',classId:null,academicYear:ACADEMIC_YEAR,semester:`Ganjil ${ACADEMIC_YEAR}`};
const GURU={role:'teacher',classId:'5B',academicYear:ACADEMIC_YEAR,semester:`Ganjil ${ACADEMIC_YEAR}`};
const SEKOLAH={name:'SD Negeri Satria Jaya 01',npsn:'20200001',status:'Negeri',registrationNumber:'101010',phone:'021000',address:'Jalan Satria 1',
  village:'Satriajaya',district:'Tambun Utara',city:'Bekasi',province:'Jawa Barat',postalCode:'17510',website:'',email:'sd@contoh.sch.id',
  principalName:'Siti Aminah, S.Pd.',principalNip:'197001011995032001'};
function siapkanSekolah(){
  const nilai=new Map();
  globalThis.localStorage={getItem:k=>nilai.has(k)?nilai.get(k):null,setItem:(k,v)=>nilai.set(k,String(v)),removeItem:k=>nilai.delete(k),clear:()=>nilai.clear()};
  invalidateDbCache();
  saveSchoolMaster(ADMIN,SEKOLAH);
  saveSubjectMapping(GURU,SUBJECTS_DEFAULT.map((item,index)=>({...item,active:true,order:index+1})));
  const siswa=createStudent(GURU,{classId:'5B',nis:'1201',nisn:'0123456789',name:'Rina Kartika',gender:'P',religion:'Islam',parentName:'Budi Santoso',photo:''});
  return siswa;
}
const dok=id=>getReportDocument(GURU,id);

test('F: isian otomatis dari Data Siswa dan Kepala Sekolah/NIP',()=>{
  const siswa=siapkanSekolah();
  const {isi}=isianSuratPindah(GURU,dok(siswa.id));
  assert.equal(isi.keluar.kelas,'Kelas 5B');
  assert.equal(isi.keluar.kepalaSekolah,'Siti Aminah, S.Pd.');
  assert.equal(isi.keluar.nip,'197001011995032001');
  assert.equal(isi.keluar.wali,'Budi Santoso');
  assert.equal(isi.keluar.tanggal,'');assert.equal(isi.keluar.sebab,'');
  assert.equal(isi.masuk.namaSiswa,'Rina Kartika');
  assert.equal(isi.masuk.nomorInduk,'1201');
  assert.equal(isi.masuk.namaSekolah,'SD Negeri Satria Jaya 01');
  assert.equal(isi.masuk.kepalaSekolah,'Siti Aminah, S.Pd.');
  const html=suratPindahKeluarHtml('Rina Kartika',isi.keluar)+suratPindahMasukHtml('Rina Kartika',isi.masuk);
  assert.match(html,/<b>Siti Aminah, S\.Pd\.<\/b>/);
  assert.match(html,/NIP\. 197001011995032001/);
  assert.match(html,/<b>Budi Santoso<\/b>/);
  assert.match(html,/<span class="sp-isi">SD Negeri Satria Jaya 01<\/span>/);
  /* Baris 2-3 tetap kosong untuk kepindahan berikutnya. */
  assert.equal(hitung(html,/Siti Aminah/g),2);
});

test('G: Kepala Sekolah/NIP di Pengaturan Cetak rombel ikut dipakai',()=>{
  const siswa=siapkanSekolah();
  savePrintSettings(GURU,{...getPrintSettings(GURU),principalName:'Drs. Hendra Wijaya',principalNip:'196805051990031002',teacherName:'Wali 5B',city:'Bekasi'});
  const {isi}=isianSuratPindah(GURU,dok(siswa.id));
  assert.equal(isi.masuk.kepalaSekolah,'Drs. Hendra Wijaya');
  assert.equal(isi.keluar.nip,'196805051990031002');
  assert.match(isi.keluar.tempatTanggal,/^Bekasi,/);
});

test('H: edit manual tersimpan; isian lain tetap mengikuti data terbaru; Kembalikan menghapus timpaan',()=>{
  const siswa=siapkanSekolah();
  const input={keluar:{tanggal:'2027-01-15',kelas:'Kelas 5B',sebab:'Ikut orang tua pindah ke Bandung',wali:'Ibu Sari'},masuk:{tanggal:'2024-07-15',diKelas:'Kelas 3'}};
  assert.equal(simpanSuratPindah(GURU,dok(siswa.id),input).diubah,5,'kelas sama dengan otomatis tidak disimpan sebagai timpaan');
  /* Data sekolah dan siswa berubah sesudah surat diedit. */
  saveSchoolMaster(ADMIN,{...SEKOLAH,principalName:'Kepala Baru, M.Pd.',principalNip:'198001012005011001'});
  updateStudent(GURU,siswa.id,{...siswa,name:'Rina Kartika Dewi',parentName:'Budi Santoso'});
  const {isi,timpaan}=isianSuratPindah(GURU,dok(siswa.id));
  assert.equal(isi.keluar.sebab,'Ikut orang tua pindah ke Bandung');
  assert.equal(isi.keluar.wali,'Ibu Sari','wali diedit manual tetap');
  assert.equal(isi.keluar.kepalaSekolah,'Kepala Baru, M.Pd.','yang tidak diedit ikut data baru');
  assert.equal(isi.masuk.namaSiswa,'Rina Kartika Dewi');
  assert.equal(Object.keys(timpaan.keluar).sort().join(','),'sebab,tanggal,wali');
  const html=suratPindahKeluarHtml('x',isi.keluar)+suratPindahMasukHtml('x',isi.masuk);
  assert.match(html,/15 Januari 2027/);assert.match(html,/15 Juli 2024/);
  /* Isian yang sengaja dikosongkan guru tetap kosong. */
  simpanSuratPindah(GURU,dok(siswa.id),{keluar:{kelas:''}});
  assert.equal(isianSuratPindah(GURU,dok(siswa.id)).isi.keluar.kelas,'');
  kembalikanSuratPindahOtomatis(GURU,siswa.id);
  const ulang=isianSuratPindah(GURU,dok(siswa.id));
  assert.equal(ulang.isi.keluar.kelas,'Kelas 5B');assert.equal(ulang.isi.keluar.wali,'Budi Santoso');
  assert.equal(Object.keys(ulang.timpaan.keluar).length+Object.keys(ulang.timpaan.masuk).length,0);
});

test('I: disimpan di cakupan rombel (ikut cadangan & LAN); siswa lain dan rombel lain tidak tersentuh; Admin tidak menulis',()=>{
  const siswa=siapkanSekolah();
  const lain=createStudent(GURU,{classId:'5B',nis:'1202',nisn:'0123456780',name:'Dodi',gender:'L',religion:'Islam',parentName:'Pak Dodi',photo:''});
  simpanSuratPindah(GURU,dok(siswa.id),{keluar:{sebab:'Pindah domisili'}});
  const kunci=Object.keys(loadDb().printSettings).filter(k=>k.includes('|surat-pindah|'));
  assert.deepEqual(kunci,[`${scopeKey(GURU)}|surat-pindah|${siswa.id}`]);
  assert.equal(isianSuratPindah(GURU,dok(lain.id)).isi.keluar.sebab,'');
  assert.throws(()=>simpanSuratPindah(ADMIN,dok(siswa.id),{keluar:{sebab:'x'}}),/Hanya Guru/);
  /* Pengaturan cetak rombel tetap terbaca normal. */
  assert.ok(getPrintSettings(GURU).paperSize);
});

test('J: format tanggal dan tahun pelajaran',()=>{
  assert.equal(tanggalPanjang('2027-01-05'),'5 Januari 2027');
  assert.equal(tanggalPanjang('12 Mei 2026'),'12 Mei 2026');
  assert.equal(tahunPelajaranDari('2024-07-15'),'2024/2025');
  assert.equal(tahunPelajaranDari('2025-03-01'),'2024/2025');
  assert.equal(tahunPelajaranDari(''),'');
});

test('K: menyimpan formulir tanpa mengubah apa pun tidak membuat timpaan (termasuk tempat/tanggal tanpa tanggal rapor)',()=>{
  const siswa=siapkanSekolah();
  const {isi}=isianSuratPindah(GURU,dok(siswa.id));
  assert.equal(simpanSuratPindah(GURU,dok(siswa.id),isi).diubah,0);
  assert.equal(Object.keys(loadDb().printSettings).some(k=>k.includes('|surat-pindah|')),false);
});

test('L: tempat/tanggal tanda tangan mengikuti tanggal keluar/masuk, tahun pelajaran mengikuti tanggal masuk',()=>{
  const siswa=siapkanSekolah();
  let {isi}=isianSuratPindah(GURU,dok(siswa.id));
  assert.equal(isi.keluar.tempatTanggal,'Bekasi,','sebelum tanggal diisi hanya kota');
  assert.match(suratPindahKeluarHtml('x',isi.keluar),/Bekasi, \.{10,}/);
  simpanSuratPindah(GURU,dok(siswa.id),{keluar:{tanggal:'2027-01-15'},masuk:{tanggal:'2024-07-15'}});
  ({isi}=isianSuratPindah(GURU,dok(siswa.id)));
  assert.equal(isi.keluar.tempatTanggal,'Bekasi, 15 Januari 2027');
  assert.equal(isi.masuk.tempatTanggal,'Bekasi, 15 Juli 2024');
  assert.equal(isi.masuk.tahunPelajaran,'2024/2025');
  const {timpaan}=isianSuratPindah(GURU,dok(siswa.id));
  assert.equal(Object.hasOwn(timpaan.keluar,'tempatTanggal'),false,'turunan tidak menjadi timpaan');
  /* Formulir yang dikirim ulang apa adanya juga tidak menjadikannya timpaan. */
  simpanSuratPindah(GURU,dok(siswa.id),isi);
  assert.equal(Object.keys(isianSuratPindah(GURU,dok(siswa.id)).timpaan.keluar).join(','),'tanggal');
  /* Tempat/tanggal yang ditulis guru sendiri tetap dipakai. */
  simpanSuratPindah(GURU,dok(siswa.id),{...isi,keluar:{...isi.keluar,tempatTanggal:'Bekasi, 20 Januari 2027'}});
  assert.equal(isianSuratPindah(GURU,dok(siswa.id)).isi.keluar.tempatTanggal,'Bekasi, 20 Januari 2027');
});
