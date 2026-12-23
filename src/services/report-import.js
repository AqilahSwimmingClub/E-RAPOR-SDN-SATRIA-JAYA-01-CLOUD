import { parseCsv } from './students.js';
import { listStudents } from './students.js';
import { saveManualReportScoresBulk } from './report.js';
import { requireActiveSubject } from './subjects.js';
import { cellText, createTemplateWorkbookBytes, isExcelFileName, readWorkbookRows, SEL_RUMUS_TANPA_NILAI } from './excel.js';
import { daftarTpMapel, simpanKetercapaianTp } from './ketercapaian-tp.js';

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
  'nilai rapor':'score','nama siswa':'name',nama:'name','nama peserta didik':'name',semester:'semester'};
/* Kolom ketercapaian "TP 1", "TP 2", ... (v1.5.10) dipetakan ke field "tp:1", "tp:2", ... */
function fieldOf(value){const h=header(value);const tp=/^tp ?(\d{1,3})$/.exec(h);return tp?`tp:${Number(tp[1])}`:(FIELDS[h]||null);}
function ketercapaianDari(value){
  const t=String(value??'').trim().toLowerCase();
  if(!t||/^-+$/.test(t))return '';
  if(['optimal','o','1','tercapai optimal','tercapai dengan optimal'].includes(t))return 'optimal';
  if(['perlu peningkatan','perlu','p','2','perlu ditingkatkan'].includes(t))return 'perlu';
  return null;
}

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
export const PILIHAN_KETERCAPAIAN=['Optimal','Perlu Peningkatan'];
export function reportTemplateXlsx(session,subjectId){
  const subject=requireActiveSubject(session,subjectId);const namaMapel=subject.name||subjectId;
  /* Seperti format Kemendikbud: setelah NILAI RAPOR ada satu kolom KETERCAPAIAN per TP (Butir CP
     aktif semester ini) dan kolom VALIDASI NILAI. Isi TP: pilih "Optimal" atau "Perlu
     Peningkatan" dari daftar, atau kosongkan bila TP itu tidak diukur. */
  const tp=daftarTpMapel(session,subjectId);
  const kolomTp=tp.map(item=>({judul:item.kode,lebar:12,isian:true,pilihan:PILIHAN_KETERCAPAIAN}));
  const hurufNilai='E';
  const baris=listStudents(session,{classId:session.classId}).map((student,index)=>
    [index+1,student.name,student.nis,student.nisn,'',...tp.map(()=>''),'',namaMapel,subjectId,session.classId,session.semester]);
  return createTemplateWorkbookBytes({
    nama:'Nilai Rapor',
    judul:`FORMAT IMPORT NILAI RAPOR ${String(namaMapel).toUpperCase().replace(/,/g,'')} - KELAS ${session.classId}`,
    keterangan:`${session.semester}. Isi Nilai Rapor (0-100)${tp.length?' dan pilih ketercapaian tiap TP (Optimal / Perlu Peningkatan; kosongkan bila tidak diukur). Isi TP ada di lembar Daftar TP':''}. Isian tidak boleh berupa rumus. Nilai yang dikosongkan tidak mengubah nilai lama.`,
    tinggiKepala:tp.length?34:30,
    kolom:[
      {judul:'No',lebar:5,rata:'tengah'},
      {judul:'Nama Siswa',lebar:34,teks:true},
      {judul:'NIS',lebar:13,teks:true},
      {judul:'NISN',lebar:14,teks:true},
      {judul:'Nilai Rapor',lebar:12,isian:true},
      ...kolomTp,
      {judul:'Validasi Nilai',lebar:14,rumus:r=>`IF(${hurufNilai}${r}="","Belum diisi",IF(AND(ISNUMBER(${hurufNilai}${r}),${hurufNilai}${r}>=0,${hurufNilai}${r}<=100),"Sesuai","Periksa nilai"))`},
      {judul:'Mata Pelajaran',lebar:24,tersembunyi:true},
      {judul:'Mapel ID',lebar:10,tersembunyi:true},
      {judul:'Rombel',lebar:8,tersembunyi:true},
      {judul:'Semester',lebar:18,tersembunyi:true},
    ],
    baris,
    validasiAngka:{kolom:4,min:0,max:100},
    lampiran:tp.length?{nama:'Daftar TP',judul:`DAFTAR TUJUAN PEMBELAJARAN ${String(namaMapel).toUpperCase().replace(/,/g,'')}`,
      keterangan:'Kolom TP pada lembar Nilai Rapor mengikuti nomor di bawah ini.',
      kolom:[{judul:'Kode',lebar:8,rata:'tengah'},{judul:'Tujuan Pembelajaran',lebar:100}],
      baris:tp.map(item=>[item.kode,item.teks])}:null,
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

/* MAPEL MILIK BERKAS (v1.5.19).

   Halaman Import selalu dibuka dengan mapel pertama (biasanya Agama Islam) terpilih. Guru yang
   mengunduh template Agama Kristen, mengisinya di Excel, lalu kembali ke aplikasi dulu
   mengunggahnya saat Agama Islam masih terpilih: seluruh baris ditolak "Mapel ID harus agama."
   padahal isinya benar. Kini kolom Mapel ID di berkas dibaca lebih dahulu. Bila SELURUH baris
   menyebut satu mapel yang sama, mapel itulah milik berkas; halaman memindahkan pilihan ke mapel
   tersebut (bila guru memang memegangnya) sebelum Preview. Pengaman tabrakan nilai tidak berubah:
   Preview tetap memeriksa setiap baris terhadap mapel, rombel, dan semester yang dipakai. */
export function mapelBerkasImport(text){
  const semuaBaris=parseCsv(text);
  const petakan=row=>row.map(fieldOf);
  const awal=semuaBaris.findIndex(row=>{const m=petakan(row);return m.includes('score')&&(m.includes('nisn')||m.includes('nis'));});
  if(awal<0)return null;
  const kolom=petakan(semuaBaris[awal]).indexOf('subjectId');
  if(kolom<0)return null;
  const kolomMapel=semuaBaris[awal].findIndex(value=>header(value)==='mata pelajaran');
  const lebar=semuaBaris[awal].length;
  const nilai=new Set(semuaBaris.slice(awal+1).map(cells=>String(sejajarkan(cells,lebar,kolomMapel)[kolom]??'').trim()).filter(Boolean));
  return nilai.size===1?[...nilai][0]:null;
}

export function previewReportImport(session,subjectId,text){
  requireActiveSubject(session,subjectId);const semuaBaris=parseCsv(text);if(!semuaBaris.length)throw new Error('File CSV kosong.');
  /* Template Excel memuat judul dan petunjuk di atas tabel: baris judul tabel adalah baris
     pertama yang memuat kolom Nilai Manual sekaligus NIS atau NISN. */
  const petakan=row=>row.map(fieldOf);
  const awal=Math.max(0,semuaBaris.findIndex(row=>{const m=petakan(row);return m.includes('score')&&(m.includes('nisn')||m.includes('nis'));}));
  const csvRows=semuaBaris.slice(awal);
  const mapped=petakan(csvRows[0]);
  const kolomMapel=csvRows[0].findIndex(value=>header(value)==='mata pelajaran');
  for(const [required,label] of [['classId','Rombel'],['nis','NIS'],['nisn','NISN'],['subjectId','Mapel ID'],['score','Nilai Manual']])
    if(!mapped.includes(required))throw new Error(`Kolom wajib ${label} tidak ditemukan. Gunakan tombol Download Template.`);
  const semuaKolomTp=mapped.filter(field=>field?.startsWith('tp:')).map(field=>Number(field.slice(3)));
  const bahan=csvRows.slice(1).map((cells,index)=>{
    const raw={};mapped.forEach((field,column)=>{if(field)raw[field]=String(sejajarkan(cells,mapped.length,kolomMapel)[column]??'').trim();});
    return {raw,rowNumber:index+2+awal};
  }).filter(({raw})=>kode(raw.nis)||kode(raw.nisn)||String(raw.name||'').trim()||String(raw.score||'').trim()||semuaKolomTp.some(n=>String(raw[`tp:${n}`]||'').trim()));
  /* v1.5.20: hanya kolom TP yang BENAR-BENAR diisi yang diperiksa terhadap daftar TP saat ini.
     Dulu satu kolom "TP 1" kosong pada templat lama membuat seluruh berkas ditolak ("Daftar TP
     mapel ini sudah berubah") bila TP mapel itu kemudian dihapus, padahal guru hanya mengisi
     nilai. Kolom TP yang terisi tetap wajib cocok dengan daftar TP saat ini. */
  const kolomTp=semuaKolomTp.filter(nomor=>bahan.some(({raw})=>String(raw[`tp:${nomor}`]||'').trim()));
  const tpMapel=kolomTp.length?daftarTpMapel(session,subjectId):[];
  if(kolomTp.some(nomor=>nomor<1||nomor>tpMapel.length))
    throw new Error('Daftar TP mapel ini sudah berubah sejak templat diunduh. Unduh ulang templat lalu isi kembali.');
  /* Identitas berkas: nilai yang benar harus muncul paling sedikit sekali di berkas. */
  const benar={classId:v=>String(v).toUpperCase()===session.classId,subjectId:v=>v===subjectId,semester:v=>samaSemester(v,session.semester)};
  const terbukti=Object.fromEntries(KOLOM_IDENTITAS.map(field=>[field,bahan.some(({raw})=>raw[field]&&benar[field](raw[field]))]));
  const students=listStudents(session,{classId:session.classId});const seen=new Set();
  const rows=bahan.map(({raw,rowNumber})=>{
    const errors=[];
    for(const field of KOLOM_IDENTITAS)if(!raw[field]&&terbukti[field])raw[field]=field==='classId'?session.classId:field==='subjectId'?subjectId:session.semester;
    if(String(raw.classId||'').toUpperCase()!==session.classId)errors.push(`Rombel harus ${session.classId}.`);
    if(raw.subjectId!==subjectId)errors.push(`Mapel ID harus ${subjectId}.${raw.subjectId?` Berkas ini untuk mapel ${raw.subjectId}; pilih mapel itu pada Mata Pelajaran Aktif lalu upload ulang.`:''}`);
    if(raw.semester&&!samaSemester(raw.semester,session.semester))errors.push(`File ini untuk ${raw.semester}, sedangkan yang dibuka ${session.semester}.`);
    const {student,error}=cariSiswa(students,raw);if(error)errors.push(error);
    if(student&&raw.name&&!namaCocok(raw.name,student.name))errors.push(`Nama "${raw.name}" tidak sesuai dengan siswa ber-NIS/NISN ini (${student.name}).`);
    const rumus=raw.score===SEL_RUMUS_TANPA_NILAI;
    const score=rumus?null:angka(raw.score);
    if(rumus)errors.push('Nilai Rapor berupa rumus yang tidak menghasilkan angka (biasanya hasil salin dari berkas lain). Di Excel/WPS pilih kolom nilai, Salin, lalu Tempel Khusus → Nilai saja, simpan, dan upload ulang.');
    else if(score!==null&&(!Number.isFinite(score)||score<0||score>100))errors.push('Nilai Manual harus 0 sampai 100.');
    const optimal=[],perlu=[];
    for(const nomor of kolomTp){
      const isi=raw[`tp:${nomor}`];
      if(isi===SEL_RUMUS_TANPA_NILAI){errors.push(`TP ${nomor} berupa rumus yang tidak menghasilkan isi. Tempel sebagai nilai saja lalu upload ulang.`);continue;}
      const jenis=ketercapaianDari(isi);
      if(jenis===null){errors.push(`TP ${nomor}: isi "${isi}" tidak dikenal. Pilih Optimal atau Perlu Peningkatan.`);continue;}
      if(jenis)(jenis==='optimal'?optimal:perlu).push(tpMapel[nomor-1].id);
    }
    const skipped=score===null&&!optimal.length&&!perlu.length;
    if(student&&seen.has(student.id))errors.push('Siswa muncul lebih dari satu kali.');if(student)seen.add(student.id);
    return {rowNumber,studentId:student?.id||null,studentName:student?.name||raw.name||'—',nis:raw.nis,nisn:raw.nisn,score,optimal,perlu,skipped:skipped&&!errors.length,valid:errors.length===0,errors};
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
    const rows=readWorkbookRows(file.arrayBuffer||file.bytes,{tandaiRumus:true});
    return rows.map(row=>row.map(value=>csvCell(cellText(value))).join(',')).join('\r\n');
  }
  return String(file?.text??'');
}

export function commitReportImport(session,preview){
  if(!preview||typeof preview.sourceText!=='string')throw new Error('Preview import tidak valid.');const checked=previewReportImport(session,preview.subjectId,preview.sourceText);
  if(!checked.canCommit)throw new Error(checked.rows.flatMap(row=>row.errors).join(' ')||'Belum ada nilai yang diisi pada file.');
  const dipakai=checked.rows.filter(row=>row.valid&&!row.skipped);
  const rows=saveManualReportScoresBulk(session,dipakai.filter(row=>row.score!==null)
    .map(row=>({subjectId:checked.subjectId,studentId:row.studentId,value:row.score})),{source:'IMPORT_MANUAL'}).rows;
  /* Ketercapaian TP dari kolom TP (v1.5.10) menjadi Deskripsi Capaian Tertinggi/Terendah. */
  const bertp=dipakai.filter(row=>row.optimal?.length||row.perlu?.length);
  if(bertp.length)simpanKetercapaianTp(session,checked.subjectId,bertp.map(row=>({studentId:row.studentId,nilai:'',optimal:row.optimal,perlu:row.perlu})));
  return rows;
}
