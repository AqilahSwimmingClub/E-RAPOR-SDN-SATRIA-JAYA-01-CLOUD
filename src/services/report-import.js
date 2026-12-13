import { parseCsv } from './students.js';
import { listStudents } from './students.js';
import { saveManualReportScoresBulk } from './report.js';
import { requireActiveSubject } from './subjects.js';
import { cellText, createTemplateWorkbookBytes, isExcelFileName, readWorkbookRows } from './excel.js';

/* TEMPLATE NILAI RAPOR MANUAL (diperbaiki v1.4.14).

   KOLOM "Nama Siswa" BERSIFAT TETAP (permintaan pemilik aplikasi): wajib ada di template, tepat
   di kolom B dan bersebelahan dengan kolom Nilai Manual. Dijaga test
   tests/template-nilai-rapor-manual.test.js.

   Template lama hanya berisi Rombel, NIS, NISN, dan kode mapel - guru tidak dapat melihat baris
   mana milik siswa siapa. Kini template memuat nomor urut, nama siswa, nama mapel, dan semester,
   dengan kolom Nilai Manual tepat di samping nama.

   PENGAMAN TABRAKAN NILAI:
   - Rombel, Mapel ID, dan Semester (bila ada di file) harus sama dengan yang sedang dibuka,
     sehingga file Ganjil tidak dapat masuk ke Genap dan file mapel lain tidak dapat masuk.
   - Siswa dikenali lewat NISN dan NIS. Nol di depan yang hilang karena dibuka Excel tetap
     dikenali; tanda "-" berarti kosong. Bila satu baris cocok dengan lebih dari satu siswa,
     atau nama di file sama sekali berbeda dengan siswa yang ditemukan, baris itu ditolak.
   - Siswa yang muncul dua kali ditolak.
   - Nilai yang dikosongkan DILEWATI: nilai lama siswa itu tidak berubah.
   - Seluruh nilai disimpan dalam satu kali penyimpanan; bila gagal, tidak ada yang berubah.
   Template lama (tanpa kolom nama/semester) tetap dapat diimpor. */
export const REPORT_CSV_HEADERS=['No','Nama Siswa','NIS','NISN','Nilai Manual','Mata Pelajaran','Mapel ID','Rombel','Semester'];
function header(value){return String(value||'').replace(/^\uFEFF/,'').trim().toLowerCase().replace(/[_.-]+/g,' ').replace(/\s+/g,' ');}
const FIELDS={rombel:'classId',kelas:'classId',nis:'nis',nisn:'nisn','mapel id':'subjectId',mapel:'subjectId','nilai manual':'score',nilai:'score',
  'nama siswa':'name',nama:'name','nama peserta didik':'name',semester:'semester'};

function csvCell(value){const text=String(value??'');return /[",;\r\n]/.test(text)?`"${text.replace(/"/g,'""')}"`:text;}
export function reportTemplateCsv(session,subjectId){
  const subject=requireActiveSubject(session,subjectId);
  const rows=listStudents(session,{classId:session.classId}).map((student,index)=>
    [index+1,student.name,student.nis,student.nisn,'',subject.name||subjectId,subjectId,session.classId,session.semester].map(csvCell).join(','));
  return `\uFEFF${REPORT_CSV_HEADERS.join(',')}\r\n${rows.length?`${rows.join('\r\n')}\r\n`:''}`;
}

/* TEMPLATE EXCEL BERFORMAT (v1.5.10), menggantikan unduhan CSV.

   CSV tidak membawa lebar kolom, garis, maupun warna: di Excel Windows yang memakai titik koma
   seluruh isi menumpuk di kolom A. Kini yang diunduh berkas .xlsx rapi seperti format impor
   e-Rapor Kemendikbud: judul (mapel, kelas, semester), petunjuk singkat, judul tabel biru,
   garis tiap sel, kolom Nilai Manual berwarna untuk diisi (hanya menerima 0-100), dan NIS/NISN
   bertipe teks supaya nol di depan tidak hilang.

   Urutan kolom tetap REPORT_CSV_HEADERS (Nama Siswa di kolom B). Mata Pelajaran, Mapel ID,
   Rombel, dan Semester disembunyikan - isinya sudah tertulis di judul - tetapi tetap dibaca saat
   impor sebagai pengaman tabrakan nilai. Baris judul di atas tabel dilewati oleh importer. */
export function reportTemplateXlsx(session,subjectId){
  const subject=requireActiveSubject(session,subjectId);const namaMapel=subject.name||subjectId;
  const baris=listStudents(session,{classId:session.classId}).map((student,index)=>
    [index+1,student.name,student.nis,student.nisn,'',namaMapel,subjectId,session.classId,session.semester]);
  return createTemplateWorkbookBytes({
    nama:'Nilai Rapor',
    judul:`FORMAT IMPORT NILAI RAPOR ${String(namaMapel).toUpperCase().replace(/,/g,'')} - KELAS ${session.classId}`,
    keterangan:`${session.semester}. Isi kolom Nilai Manual (0-100) yang berwarna. Nilai yang dikosongkan tidak mengubah nilai lama. Jangan mengubah kolom lain.`,
    kolom:[
      {judul:'No',lebar:5,rata:'tengah'},
      {judul:'Nama Siswa',lebar:36,teks:true},
      {judul:'NIS',lebar:13,teks:true},
      {judul:'NISN',lebar:14,teks:true},
      {judul:'Nilai Manual',lebar:14,isian:true},
      {judul:'Mata Pelajaran',lebar:24,tersembunyi:true},
      {judul:'Mapel ID',lebar:10,tersembunyi:true},
      {judul:'Rombel',lebar:8,tersembunyi:true},
      {judul:'Semester',lebar:18,tersembunyi:true},
    ],
    baris,
    validasiAngka:{kolom:4,min:0,max:100},
  });
}

/* NAMA BERKAS TEMPLATE (v1.4.17). Memuat "NAMA-SISWA" dan waktu unduh, sehingga tidak pernah
   sama dengan berkas template lama (yang belum berisi nama siswa). Dulu namanya selalu sama;
   Android menyimpan unduhan baru sebagai "...(1).csv" dan guru tanpa sadar membuka berkas
   lama dari daftar terakhir dibuka di WPS. */
export function reportTemplateFileName(session,subjectId,waktu=new Date(),ekstensi='xlsx'){
  const dua=n=>String(n).padStart(2,'0');
  const cap=`${waktu.getFullYear()}${dua(waktu.getMonth()+1)}${dua(waktu.getDate())}-${dua(waktu.getHours())}${dua(waktu.getMinutes())}`;
  return `TEMPLATE-NILAI-RAPOR-NAMA-SISWA-${session.classId}-${subjectId}-${String(session.semester).split(' ')[0].toUpperCase()}-${String(session.academicYear).replace('/','-')}-${cap}.${ekstensi}`;
}

/* "-" dan sel kosong berarti tidak diisi; Excel sering membuang nol di depan NISN. */
function kode(value){const text=String(value??'').trim();if(!text||/^-+$/.test(text))return '';return /^\d+$/.test(text)?text.replace(/^0+(?=\d)/,''):text.toUpperCase();}
function kataNama(value){return String(value||'').toLowerCase().normalize('NFKD').replace(/[^a-z\s]/g,' ').split(/\s+/).filter(word=>word.length>1);}
function namaCocok(diFile,siswa){const a=kataNama(diFile);if(!a.length)return true;const b=new Set(kataNama(siswa));return a.some(word=>b.has(word));}
function samaSemester(a,b){return String(a||'').trim().replace(/\s+/g,' ').toLowerCase()===String(b||'').trim().replace(/\s+/g,' ').toLowerCase();}
function angka(value){const text=String(value??'').trim();if(text==='')return null;return Number(/^\d+,\d+$/.test(text)?text.replace(',','.'):text);}

function cariSiswa(students,raw){
  const nisn=kode(raw.nisn),nis=kode(raw.nis);
  if(!nisn&&!nis)return {error:'NIS dan NISN kosong.'};
  const cocok=students.filter(item=>(!nisn||kode(item.nisn)===nisn)&&(!nis||kode(item.nis)===nis)&&(nisn||nis));
  if(!cocok.length)return {error:'Pasangan NIS dan NISN tidak ditemukan pada rombel aktif.'};
  if(cocok.length>1)return {error:'NIS/NISN cocok dengan lebih dari satu siswa. Lengkapi NIS dan NISN.'};
  return {student:cocok[0]};
}

/* BARIS YANG RUSAK SAAT DISIMPAN APLIKASI LAIN (v1.4.19).

   Nama mapel seperti "Pendidikan Jasmani, Olahraga, dan Kesehatan" mengandung koma sehingga
   ditulis bertanda kutip. Sebagian aplikasi lembar kerja di tablet memotong ujung berkas atau
   membuang tanda kutip itu saat menyimpan. Akibatnya - terutama pada baris terakhir - kolom
   Mata Pelajaran, Mapel ID, Rombel, dan Semester hilang atau bergeser, padahal nama, NIS, NISN,
   dan nilainya utuh. Dulu baris seperti itu ditolak ("Rombel harus ..., Mapel ID harus ...").

   Kini:
   1. Baris yang kolomnya bergeser karena koma pada nama mapel disejajarkan kembali dari kanan.
   2. Rombel/Mapel ID/Semester yang KOSONG pada satu baris mengikuti baris lain di berkas yang
      sama - asalkan berkas itu memang memuat nilai yang benar. Nilai yang BERBEDA tetap ditolak,
      sehingga file kelas/mapel/semester lain tetap tidak dapat masuk.
   3. Baris tanpa NIS, NISN, nama, dan nilai (sisa/ekor berkas) diabaikan. */
function sejajarkan(cells,lebar,kolomMapel){
  if(kolomMapel<0||cells.length<=lebar)return cells;
  const kanan=lebar-kolomMapel-1;
  return [...cells.slice(0,kolomMapel),cells.slice(kolomMapel,cells.length-kanan).join(','),...cells.slice(cells.length-kanan)];
}
const KOLOM_IDENTITAS=['classId','subjectId','semester'];

export function previewReportImport(session,subjectId,text){
  requireActiveSubject(session,subjectId);const semuaBaris=parseCsv(text);if(!semuaBaris.length)throw new Error('File CSV kosong.');
  /* Template Excel memuat judul dan petunjuk di atas tabel: baris judul tabel adalah baris
     pertama yang memuat kolom Nilai Manual sekaligus NIS atau NISN. */
  const petakan=row=>row.map(value=>FIELDS[header(value)]||null);
  const awal=Math.max(0,semuaBaris.findIndex(row=>{const m=petakan(row);return m.includes('score')&&(m.includes('nisn')||m.includes('nis'));}));
  const csvRows=semuaBaris.slice(awal);
  const mapped=petakan(csvRows[0]);
  const kolomMapel=csvRows[0].findIndex(value=>header(value)==='mata pelajaran');
  for(const [required,label] of [['classId','Rombel'],['nis','NIS'],['nisn','NISN'],['subjectId','Mapel ID'],['score','Nilai Manual']])
    if(!mapped.includes(required))throw new Error(`Kolom wajib ${label} tidak ditemukan. Gunakan tombol Download Template.`);
  const bahan=csvRows.slice(1).map((cells,index)=>{
    const raw={};mapped.forEach((field,column)=>{if(field)raw[field]=String(sejajarkan(cells,mapped.length,kolomMapel)[column]??'').trim();});
    return {raw,rowNumber:index+2+awal};
  }).filter(({raw})=>kode(raw.nis)||kode(raw.nisn)||String(raw.name||'').trim()||String(raw.score||'').trim());
  /* Identitas berkas: nilai yang benar harus muncul paling sedikit sekali di berkas. */
  const benar={classId:v=>String(v).toUpperCase()===session.classId,subjectId:v=>v===subjectId,semester:v=>samaSemester(v,session.semester)};
  const terbukti=Object.fromEntries(KOLOM_IDENTITAS.map(field=>[field,bahan.some(({raw})=>raw[field]&&benar[field](raw[field]))]));
  const students=listStudents(session,{classId:session.classId});const seen=new Set();
  const rows=bahan.map(({raw,rowNumber})=>{
    const errors=[];
    for(const field of KOLOM_IDENTITAS)if(!raw[field]&&terbukti[field])raw[field]=field==='classId'?session.classId:field==='subjectId'?subjectId:session.semester;
    if(String(raw.classId||'').toUpperCase()!==session.classId)errors.push(`Rombel harus ${session.classId}.`);
    if(raw.subjectId!==subjectId)errors.push(`Mapel ID harus ${subjectId}.`);
    if(raw.semester&&!samaSemester(raw.semester,session.semester))errors.push(`File ini untuk ${raw.semester}, sedangkan yang dibuka ${session.semester}.`);
    const {student,error}=cariSiswa(students,raw);if(error)errors.push(error);
    if(student&&raw.name&&!namaCocok(raw.name,student.name))errors.push(`Nama "${raw.name}" tidak sesuai dengan siswa ber-NIS/NISN ini (${student.name}).`);
    const score=angka(raw.score);const skipped=score===null;
    if(!skipped&&(!Number.isFinite(score)||score<0||score>100))errors.push('Nilai Manual harus 0 sampai 100.');
    if(student&&seen.has(student.id))errors.push('Siswa muncul lebih dari satu kali.');if(student)seen.add(student.id);
    return {rowNumber,studentId:student?.id||null,studentName:student?.name||raw.name||'—',nis:raw.nis,nisn:raw.nisn,score,skipped:skipped&&!errors.length,valid:errors.length===0,errors};
  });
  const invalidCount=rows.filter(row=>!row.valid).length;const skippedCount=rows.filter(row=>row.skipped).length;
  const validCount=rows.length-invalidCount-skippedCount;
  return {sourceText:String(text),subjectId,rows,validCount,skippedCount,invalidCount,canCommit:validCount>0&&invalidCount===0};
}

/* File yang dipilih guru dapat berupa CSV atau Excel (v1.4.16). Di tablet, WPS/Excel sering
   menyimpan template sebagai .xlsx; isinya diubah ke teks CSV yang sama sehingga seluruh
   pemeriksaan di atas berlaku persis sama, dan Preview dapat dibaca ulang saat Simpan. */
export function reportImportText(file){
  if(isExcelFileName(file?.name)){
    const rows=readWorkbookRows(file.arrayBuffer||file.bytes);
    return rows.map(row=>row.map(value=>csvCell(cellText(value))).join(',')).join('\r\n');
  }
  return String(file?.text??'');
}

export function commitReportImport(session,preview){
  if(!preview||typeof preview.sourceText!=='string')throw new Error('Preview import tidak valid.');const checked=previewReportImport(session,preview.subjectId,preview.sourceText);
  if(!checked.canCommit)throw new Error(checked.rows.flatMap(row=>row.errors).join(' ')||'Belum ada nilai yang diisi pada file.');
  return saveManualReportScoresBulk(session,checked.rows.filter(row=>row.valid&&!row.skipped)
    .map(row=>({subjectId:checked.subjectId,studentId:row.studentId,value:row.score})),{source:'IMPORT_MANUAL'}).rows;
}
