import { CLASSES } from '../data/constants.js';
import { phaseForClassId } from '../data/learning-objective-defaults.js';
import { assertReportPrintable, getDocumentIdentity, getLeger, getReportCompleteness, getReportDocument, legerSemuaSemesterBytes, legerWorkbookBytes } from '../services/documents.js';
import { tataLetakCetakLeger } from '../services/leger-layout.js';
import { listStudents } from '../services/students.js';
import { reportSubjectName } from '../services/subjects.js';
import { saveFile } from '../services/file-io.js';
import { confirmDialog, el, escapeHtml, toast } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { digitalGauge } from '../ui/digital-gauge.js';
import { bisaBukaPengaturanPrinter, bukaPengaturanPrinter, ID_GAYA_HALAMAN_CETAK, isDesktop, LANGKAH_PRINTER, petunjukPilihPrinter, platformCetak, printCurrentDocument, showDocumentPreview } from '../services/print-service.js';
import { getPrintSettings, hasSavedPrintSettings, printLayoutOptions, savePrintSettings } from '../services/print-settings.js';
import { isReportPublished, publishReport, unpublishReport } from '../services/publications.js';
import { ISIAN_SURAT_PINDAH, isianSuratPindah, kembalikanSuratPindahOtomatis, simpanSuratPindah, tahunPelajaranDari, tanggalPanjang, tempatTanggalDari } from '../services/surat-pindah.js';

const MONTHS=['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
const DOTS='..................................';
const PAGE_SIZE_STYLE_ID=ID_GAYA_HALAMAN_CETAK;

/* Logo bawaan aplikasi untuk Cover. Logo pada master sekolah selalu diprioritaskan
   agar setiap sekolah dapat memasang lambang daerahnya sendiri. */
export const COVER_LOGO_DEFAULTS=Object.freeze({
  ministry:'./assets/logo-tut-wuri-handayani.png',
  region:'./assets/logo-kabupaten-bekasi.png',
});

/* Leger memakai A4 landscape. Ukuran halaman default harus ditimpa sebelum cetak
   karena lebar layout cetak Chromium mengikuti @page default, bukan named page. */
/* Rapor memakai margin samping 0 pada @page karena lembar rapor sudah membawa margin sendiri;
   dokumen lain tidak menyertakan margin sehingga tetap memakai @page 10mm dari app.css. */
export function setPrintPageSize(orientation,margin='8mm'){
  const host=globalThis.document;if(!host?.head)return null;
  const existing=host.getElementById(PAGE_SIZE_STYLE_ID);
  if(!orientation){existing?.remove();return null;}
  const style=existing||host.createElement('style');
  style.id=PAGE_SIZE_STYLE_ID;
  style.textContent=`@media print{@page{size:A4 ${orientation};margin:${margin}}}`;
  if(!existing)host.head.append(style);
  return style;
}

function number(value){return value===null||value===undefined?'—':Number(value).toLocaleString('id-ID',{maximumFractionDigits:2});}
function classes(selected){return CLASSES.map(item=>`<option value="${item}" ${item===selected?'selected':''}>Kelas ${item}</option>`).join('');}
function badge(complete){return `<span class="badge ${complete?'badge-active':'badge-inactive'}">${complete?'Lengkap':'Belum Lengkap'}</span>`;}
function blank(value){return escapeHtml(String(value??'').trim());}
function longDate(value){const raw=String(value||'').trim();if(!/^\d{4}-\d{2}-\d{2}$/.test(raw))return '';const [year,month,day]=raw.split('-').map(Number);return `${String(day).padStart(2,'0')} ${MONTHS[month-1]} ${year}`;}
function genderLabel(value){return value==='L'?'Laki-Laki':value==='P'?'Perempuan':'';}
function fileNamePart(value){return String(value??'').trim().replace(/[\\/:*?"<>|]+/g,'-');}

function identityRow(index,label,value,{indent=false}={}){
  return `<tr class="${indent?'is-indent':''}"><td class="identity-no">${index?`${index}.`:''}</td><td class="identity-label">${escapeHtml(label)}</td><td class="identity-sep">:</td><td class="identity-value">${blank(value)}</td></tr>`;
}

function signatureBlock(name,nip){
  return `<strong>${name?escapeHtml(name):DOTS}</strong>${nip?`<small>NIP. ${escapeHtml(nip)}</small>`:'<small>NIP.</small>'}`;
}

/* Deskripsi kegiatan ditulis seperti contoh format dari guru: "Ananda <nama> mampu ...".
   Nama panggilan diambil dari kata pertama nama murid dan tidak pernah ditambahkan dua kali
   bila guru memang sudah menuliskannya sendiri. */
export function activityDescription(description,studentName){
  const text=String(description??'').trim();
  const nickname=String(studentName??'').trim().split(/\s+/)[0]||'';
  if(!text||!nickname||/^ananda\b/i.test(text))return text;
  const body=/^[A-Z][a-z]/.test(text)?`${text.charAt(0).toLowerCase()}${text.slice(1)}`:text;
  return `Ananda ${nickname} ${body}`;
}

/* Ekstrakurikuler dan Kokurikuler memakai bentuk yang sama persis: satu baris judul bagian
   selebar tabel, lalu kolom No, nama kegiatan, dan Keterangan dengan garis penuh seperti tabel
   mata pelajaran. Sel kegiatan terbagi dua oleh garis yang menyambung dari tepi kiri sampai tepi
   kanan sel: nama kegiatan di atas dan predikatnya di bawah, keduanya rata tengah. Kolom
   Keterangan hanya memuat deskripsi yang dipilih guru. */
export function activityTable(label,items,{studentName=''}={}){
  const rows=(items||[]).filter(item=>item?.name);
  if(!rows.length)return '';
  return `<table class="document-table activity-table"><thead><tr><th colspan="3" class="activity-title">${escapeHtml(label.toUpperCase())}</th></tr><tr><th>No</th><th>${escapeHtml(label)}</th><th>Keterangan</th></tr></thead><tbody>${rows.map((item,index)=>{
    const kegiatan=`<span class="activity-name">${escapeHtml(item.name)}</span>${item.predicate?`<span class="activity-predicate">${escapeHtml(String(item.predicate).toUpperCase())}</span>`:''}`;
    return `<tr><td class="activity-no">${index+1}</td><td class="activity-name-cell">${kegiatan}</td><td class="activity-note-cell">${escapeHtml(activityDescription(item.description,studentName))}</td></tr>`;
  }).join('')}</tbody></table>`;
}

/* Ketiga bagian ini opsional dan dinilai per siswa yang sedang dicetak. Bagian yang belum
   diisi siswa itu tidak menghasilkan HTML sama sekali: tidak ada judul, tabel, maupun baris
   kosong sebagai placeholder. Data siswa lain di rombel yang sama tidak pernah ikut terbawa
   karena seluruh isinya berasal dari dokumen satu siswa. */
export function extracurricularTable(doc){
  return activityTable('Ekstrakurikuler',doc?.extracurricular,{studentName:doc?.student?.name});
}

function singleActivityRows(item){
  return item?.activity?[{name:item.activity,predicate:item.predicate,description:item.description}]:[];
}

/* Intrakurikuler dinilai PER MATA PELAJARAN, jadi rapor mencetak satu baris per mapel yang
   memang dinilai guru - bukan satu catatan yang dipilih mewakili semuanya. Bentuk lama (satu
   objek) tetap dikenali supaya catatan kegiatan bebas dari versi sebelumnya masih tercetak. */
function activityRowsOf(value){
  if(Array.isArray(value))return value.flatMap(item=>singleActivityRows(item));
  return singleActivityRows(value);
}

export function cocurricularTable(doc){
  return activityTable('Kokurikuler',singleActivityRows(doc?.cocurricular),{studentName:doc?.student?.name});
}

export function intracurricularTable(doc){
  return activityTable('Intrakurikuler',activityRowsOf(doc?.intracurricular),{studentName:doc?.student?.name});
}

const PRINT_MODES=Object.freeze({
  ledger:{title:'Leger Rapor',lead:'Rekap nilai seluruh siswa rombel dalam satu lembar lanskap.'},
  supplement:{title:'Pelengkap Rapor',lead:'Cover, perlengkapan rapor, dan pemeriksaan kelengkapan sebelum cetak final.'},
  report:{title:'Nilai Rapor',lead:'Cetak Rapor A4 per siswa atau satu rombel penuh dari data tersimpan.'}
});
const SUPPLEMENT_VIEWS=[['cover','Cover'],['equipment','Perlengkapan'],['transfer','Surat Pindah'],['completeness','Kelengkapan Rapor']];

/* SURAT PINDAH (v1.5.30) - permintaan pemilik: blanko "Keterangan Pindah Sekolah" KELUAR dan
   MASUK persis seperti lembar rapor cetak sekolah. Nama peserta didik diisi otomatis, atau
   dikosongkan (Blanko) untuk diisi tangan. Isian lain memang ditulis tangan & ditandatangani. */
const TITIK_TTD='..........................................';
function tandaTanganPindah({wali=false,isi=null}={}){
  const tt=String(isi?.tempatTanggal||'').trim();
  const tempat=!tt?'.............................,...........':tt.endsWith(',')?`${escapeHtml(tt)} ..............................`:escapeHtml(tt);
  const nama=value=>value?`<span class="sp-garis sp-bernama"><b>${escapeHtml(value)}</b></span>`:'<span class="sp-garis"></span>';
  return `<div class="sp-ttd"><span class="sp-tempat">${tempat}</span><span>Kepala Sekolah,</span>${nama(isi?.kepalaSekolah)}<span>NIP.${isi?.nip?` ${escapeHtml(isi.nip)}`:''}</span>${wali?`<span class="sp-wali">Orang Tua/Wali,</span>${nama(isi?.wali)}`:''}</div>`;
}
function namaPesertaPindah(nama){
  const isi=String(nama??'').trim();
  return `<p class="sp-nama"><span>Nama Peserta Didik</span><span>:</span><span class="sp-nama-isi">${isi?escapeHtml(isi):TITIK_TTD}</span></p>`;
}
/* isi: isian baris/blok pertama (isianSuratPindah().isi.keluar / .masuk). Baris 2-3 tetap kosong
   untuk kepindahan berikutnya. Tanpa isi (Blanko) seluruh lembar kosong. */
export function suratPindahKeluarHtml(nama='',isi=null){
  const baris=[0,1,2].map(i=>{
    const data=i===0?isi:null;
    return `<tr><td class="sp-sel">${data?.tanggal?escapeHtml(tanggalPanjang(data.tanggal)):''}</td><td class="sp-sel">${data?.kelas?escapeHtml(data.kelas):''}</td><td class="sp-sel">${data?.sebab?escapeHtml(data.sebab):''}</td><td class="sp-kolom-ttd">${tandaTanganPindah({wali:true,isi:data})}</td></tr>`;
  }).join('');
  return `<section class="document-a4 document-sheet surat-pindah" data-surat-pindah="keluar"><h2 class="sp-judul">KETERANGAN PINDAH SEKOLAH</h2>${namaPesertaPindah(nama)}<table class="sp-tabel sp-keluar"><colgroup><col style="width:15%"><col style="width:17%"><col style="width:28%"><col style="width:40%"></colgroup><thead><tr><th colspan="4">KELUAR</th></tr><tr><th>Tanggal</th><th>Kelas yang ditinggalkan</th><th>Sebab-sebab Keluar atau Atas Permintaan (Tertulis)</th><th>Tanda Tangan Kepala Sekolah, Stempel Sekolah, dan Tanda Tangan Orang Tua/Wali</th></tr></thead><tbody>${baris}</tbody></table></section>`;
}
const ISIAN_MASUK=[['1.','Nama Siswa','namaSiswa'],['2.','Nomor Induk','nomorInduk'],['3.','Nama Sekolah','namaSekolah'],['4.','Masuk di Sekolah ini:',null],['','a. Tanggal','tanggal'],['','b. Di Kelas','diKelas'],['5.','Tahun Pelajaran','tahunPelajaran']];
export function suratPindahMasukHtml(nama='',isi=null){
  const blok=[0,1,2].map(i=>{
    const data=i===0?isi:null;
    const nilai=field=>{const v=data?.[field];if(!v)return '';return escapeHtml(field==='tanggal'?tanggalPanjang(v):v);};
    return `<tr><td class="sp-no">${ISIAN_MASUK.map(([no])=>`<span>${no||'&nbsp;'}</span>`).join('')}</td><td class="sp-label">${ISIAN_MASUK.map(([,label])=>`<span>${escapeHtml(label)}</span>`).join('')}</td><td class="sp-isian">${ISIAN_MASUK.map(([,,field])=>field?`<span class="sp-isi">${nilai(field)}</span>`:'<span></span>').join('')}</td><td class="sp-kolom-ttd">${tandaTanganPindah({isi:data})}</td></tr>`;
  }).join('');
  return `<section class="document-a4 document-sheet surat-pindah" data-surat-pindah="masuk"><h2 class="sp-judul">KETERANGAN PINDAH SEKOLAH</h2>${namaPesertaPindah(nama)}<table class="sp-tabel sp-masuk"><colgroup><col style="width:7%"><col style="width:27%"><col style="width:30%"><col style="width:36%"></colgroup><thead><tr><th>NO</th><th colspan="3">MASUK</th></tr></thead><tbody>${blok}</tbody></table></section>`;
}

export function renderPrint(session,initialTab='ledger'){
  const mode=Object.hasOwn(PRINT_MODES,initialTab)?initialTab:'ledger';const halaman=PRINT_MODES[mode];
  let classId=session.role==='teacher'?session.classId:CLASSES[0];
  let scope={...session,role:'teacher',classId};
  let tab=mode==='ledger'?'leger':mode==='report'?'report':'cover';
  let studentId='';let showLandscape=false;let previewed=false;
  const root=el(`<div class="print-workspace"><div class="page-head no-print"><div><h1>${escapeHtml(halaman.title)}</h1><p>${escapeHtml(halaman.lead)}</p></div></div>${mode==='supplement'?`<div class="report-tabs print-tabs no-print">${SUPPLEMENT_VIEWS.map(([id,label])=>`<button class="tab ${id==='cover'?'active':''}" data-supplement="${id}">${label}</button>`).join('')}</div>`:''}<section class="card print-settings-grid no-print" data-print-settings></section>${session.role==='admin'?`<section class="card module-filter no-print"><div class="field compact-field"><label>Rombel</label><select class="input" data-class>${classes(classId)}</select></div><div class="scope-note">Dokumen Kelas<span>${escapeHtml(session.semester)} · ${escapeHtml(session.academicYear)}</span></div></section>`:''}<div data-view></div></div>`);
  const view=root.querySelector('[data-view]');const settingsHost=root.querySelector('[data-print-settings]');
  root.addEventListener('click',event=>{if(event.target.closest?.('[data-printer-help]'))bukaPanduanPrinter();});

  function refresh(){scope={...session,role:'teacher',classId};const students=listStudents(scope,{classId});if(!students.some(student=>student.id===studentId))studentId=students[0]?.id||'';return students;}
  function documentTitle(label,student){return [label,`Kelas ${classId}`,student?.name,session.semester,session.academicYear.replace('/','-')].filter(Boolean).map(fileNamePart).join(' - ');}

  function bindActions(label,{student=null,requireComplete=false,onPreview=null}={}){
    const run=async savePdf=>{
      try{
        if(requireComplete)assertReportPrintable(scope,studentId);
        /* Pada desktop, dialog cetak Windows tidak menyediakan preview. Dokumen ditampilkan
           dan dikonfirmasi lebih dulu di aplikasi agar guru tetap memeriksa sebelum mencetak. */
        if(!savePdf&&isDesktop()){
          showDocumentPreview();
          const lanjut=await confirmDialog({title:`Preview ${label}`,message:'Dokumen sudah tampil di layar. Periksa hasilnya, lalu lanjutkan ke dialog cetak Windows. Dialog Windows memang tidak menampilkan preview, jadi pemeriksaan dilakukan di aplikasi ini.',confirmText:'Lanjut Cetak'});
          if(!lanjut)return;
        }
        if(savePdf&&!globalThis.desktopBridge)toast('Pilih tujuan “Save as PDF” pada dialog cetak perangkat.');
        if(!savePdf&&!isDesktop())toast(petunjukPilihPrinter());
        const hasil=await printCurrentDocument({title:documentTitle(label,student),savePdf});
        if(savePdf&&hasil?.saved)toast(`PDF berhasil disimpan: ${hasil.path}`);
        else if(savePdf&&hasil?.canceled)toast('Penyimpanan PDF dibatalkan.','warning');
      }catch(error){toast(error.message,'error');}
    };
    view.querySelector('[data-print]')?.addEventListener('click',()=>run(false));
    view.querySelector('[data-pdf]')?.addEventListener('click',()=>run(true));
    view.querySelector('[data-preview]')?.addEventListener('click',()=>{
      if(onPreview){onPreview();return;}
      view.querySelector('.document-sheet')?.scrollIntoView({behavior:'smooth',block:'start'});
      toast(`Preview ${label} siap dicetak.`);
    });
  }

  /* Cetak massal: seluruh siswa rombel aktif dirender sekaligus, tiap siswa mulai di halaman
     baru. Pilihan cetak satu siswa tetap tersedia lewat pemilih siswa di atas. */
  let bulkMode=false;let suratBlanko=false;
  function bulkToolbar(label,count){
    return `<section class="card report-print-control bulk-print-control no-print"><span>${escapeHtml(label)} · ${count} siswa</span><button class="btn btn-light" data-bulk-toggle>${bulkMode?'Kembali ke Satu Siswa':'Semua Siswa'}</button><button class="btn btn-light" data-print>${icon('printer',16)} Cetak</button><button class="btn btn-primary" data-pdf>${icon('download',16)} Simpan PDF</button><button class="btn btn-light btn-small" data-printer-help>Printer tidak muncul?</button></section>`;
  }
  function bindBulkToggle(){
    view.querySelector('[data-bulk-toggle]')?.addEventListener('click',()=>{bulkMode=!bulkMode;previewed=bulkMode;draw();});
  }
  function bulkSheets(students,builder){
    return students.map(student=>{
      try{return builder(getReportDocument(scope,student.id));}
      catch{return '';}
    }).join('');
  }

  function studentPicker(students){return `<div class="field compact-field"><label>Pilih Siswa</label><select class="input" data-student>${students.map(item=>`<option value="${escapeHtml(item.id)}" ${item.id===studentId?'selected':''}>${escapeHtml(item.name)} · ${escapeHtml(item.nisn)}</option>`).join('')}</select></div>`;}
  function toolbar(lead,{disabled=false,bulk=false}={}){return `<section class="card report-print-control no-print">${lead}${bulk?`<button class="btn btn-light" data-bulk-toggle>Semua Siswa</button>`:''}<button class="btn btn-light" data-preview>${icon('file',16)} Preview</button><button class="btn btn-light" data-print ${disabled?'disabled':''}>${icon('printer',16)} Cetak</button><button class="btn btn-primary" data-pdf ${disabled?'disabled':''}>${icon('download',16)} Simpan PDF</button><button class="btn btn-light btn-small" data-printer-help>Printer tidak muncul?</button></section>`;}
  function bindStudentPicker(){const picker=view.querySelector('[data-student]');if(picker)picker.onchange=event=>{studentId=event.target.value;previewed=false;draw();};}
  function emptyClass(){view.innerHTML='<section class="card empty-state"><h3>Belum ada Data Siswa</h3><p>Tambahkan Data Siswa pada rombel ini sebelum mencetak dokumen rapor.</p></section>';}

  /* ---------------------------------------------------------------- Leger */

  function legerHeading(data){
    return `<section class="document-print-heading leger-heading"><strong>LEGER NILAI RAPOR SISWA TAHUN PELAJARAN ${escapeHtml(data.academicYear)} ${escapeHtml(String(data.semester).split(' ')[0].toUpperCase())}</strong><span>SEKOLAH : ${escapeHtml(data.school.name)}</span><span>Kelas : ${escapeHtml(data.classLabel||`Kelas ${classId}`)}</span></section>`;
  }

  function legerTable(data){
    const span=data.subjects.length;
    /* Ukuran cetak 1 lembar dihitung dari margin, jumlah siswa, mapel, dan nama terpanjang. */
    const tata=tataLetakCetakLeger({jumlahSiswa:data.students.length,namaMapel:data.subjects.map(subject=>subject.name),
      namaSiswa:data.students.map(row=>row.student.name),nomorInduk:data.students.flatMap(row=>[row.student.nisn,row.student.nis]),margin:marginRule('leger')});
    const k=tata.kolom;
    const kolom=[k.no,k.nama,k.nisn,k.nis,...data.subjects.map(()=>k.mapel),k.total,k.rata,k.rank,k.absen,k.absen,k.absen].map(w=>`<col style="--w:${w}%">`).join('');
    const nilai=item=>item.applicable===false?'<td class="leger-na" title="Tidak dimuat di rapor siswa ini (mapel agama lain atau agama siswa belum diisi)">—</td>':`<td>${number(item.score)}</td>`;
    const footRow=(label,values)=>`<tr><th colspan="4" class="leger-foot-label">${escapeHtml(label)}</th>${values.map(value=>`<th>${number(value)}</th>`).join('')}<th colspan="6"></th></tr>`;
    return `<section class="card leger-table-card ${showLandscape?'show-mobile-table':''}" style="${tata.gaya}"><div class="table-scroll"><table class="data-table leger-table"><colgroup>${kolom}</colgroup><thead><tr><th rowspan="2" class="leger-no">NO</th><th rowspan="2" class="leger-name">NAMA SISWA</th><th rowspan="2">NISN</th><th rowspan="2">NIS</th><th colspan="${span}">MATA PELAJARAN</th><th rowspan="2">TOTAL</th><th rowspan="2">RATA-RATA</th><th rowspan="2">RANK</th><th colspan="3">Ketidakhadiran</th></tr><tr class="leger-mapel">${data.subjects.map(subject=>`<th title="${escapeHtml(subject.name)}">${escapeHtml(subject.name)}</th>`).join('')}<th>Sakit</th><th>Izin</th><th>Alpa</th></tr></thead><tbody>${data.students.map((row,index)=>`<tr><td class="leger-no">${index+1}</td><td class="leger-name">${escapeHtml(row.student.name)}</td><td class="leger-nomor">${escapeHtml(row.student.nisn)}</td><td class="leger-nomor">${escapeHtml(row.student.nis)}</td>${row.scores.map(nilai).join('')}<td>${number(row.total)}</td><td><strong>${number(row.average)}</strong></td><td>${row.rank??'—'}</td><td>${row.attendance.Sakit}</td><td>${row.attendance.Izin}</td><td>${row.attendance.Alpa}</td></tr>`).join('')}</tbody><tfoot>${footRow('NILAI TERTINGGI',data.subjectAverages.map(item=>item.highest))}${footRow('NILAI TERENDAH',data.subjectAverages.map(item=>item.lowest))}${footRow('RATA-RATA MAPEL',data.subjectAverages.map(item=>item.average))}</tfoot></table></div></section>`;
  }

  function drawLeger(){
    refresh();const data=getLeger(scope);
    view.innerHTML=`${toolbar('<span>Leger Kelas · seluruh siswa rombel</span>')}<div class="assessment-summary leger-summary no-print"><article class="stat-card"><div class="stat-label">Jumlah Siswa</div><div class="stat-value">${data.students.length}</div></article><article class="stat-card"><div class="stat-label">Mapel Aktif</div><div class="stat-value">${data.subjects.length}</div></article><article class="stat-card"><div class="stat-label">Rata-rata Kelas</div><div class="stat-value">${number(data.classAverage)}</div></article></div><div class="print-toolbar no-print"><span>Urutan kolom mengikuti Mapping Mata Pelajaran.</span><div class="actions"><button class="btn btn-light" data-excel>${icon('download',16)} Unduh Excel</button><button class="btn btn-light" data-excel-semua>${icon('download',16)} Unduh Leger Semua Semester</button><button class="btn btn-light" data-landscape>${showLandscape?'Sembunyikan Tabel Landscape':'Tampilkan Tabel Landscape'}</button></div></div><div class="document-sheet document-leger">${legerHeading(data)}${legerTable(data)}</div><div class="leger-card-list">${data.students.map(row=>`<article class="card"><div><strong>${escapeHtml(row.student.name)}</strong><span>${escapeHtml(row.student.nisn)}</span></div><b>${number(row.average)}</b><small>${row.completeCount}/${row.applicableCount??data.subjects.length} nilai tersedia · Rank ${row.rank??'—'}</small></article>`).join('')}</div>`;
    view.querySelector('[data-landscape]').onclick=()=>{showLandscape=!showLandscape;draw();};
    /* v1.5.14: Leger Semua Semester seperti e-Rapor Kemendikbud: Ganjil dan Genap dalam satu file. */
    view.querySelector('[data-excel-semua]').onclick=async()=>{
      try{await saveFile({name:`Leger Semua Semester ${scope.academicYear.replace('/','-')} Kelas ${scope.classId}.xlsx`,mime:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',data:legerSemuaSemesterBytes(scope)});toast('Leger Semua Semester berhasil disimpan.');}
      catch(error){toast(error.message,'error');}
    };
    view.querySelector('[data-excel]').onclick=async()=>{
      try{await saveFile({name:`${documentTitle('Leger')}.xlsx`,mime:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',data:legerWorkbookBytes(scope)});toast('Leger Excel berhasil disimpan.');}
      catch(error){toast(error.message,'error');}
    };
  }

  /* ---------------------------------------------------------------- Cover */

  /* Slot memangkas ruang kosong bawaan kanvas file logo agar ukuran yang tampak dan
     jaraknya mengikuti gambar referensi Cover. Logo unggahan Admin tidak diketahui
     ruang kosongnya sehingga ditampilkan utuh. */
  function coverLogo(source,fallback,className,label){
    return `<span class="cover-logo ${className}${source?' cover-logo-custom':''}"><img src="${escapeHtml(source||fallback)}" alt="${escapeHtml(label)}" data-cover-logo="${escapeHtml(label)}"/></span>`;
  }

  /* Slot logo yang filenya belum tersedia diganti penanda layar agar hasil cetak tetap bersih. */
  function bindCoverLogos(){
    view.querySelectorAll('[data-cover-logo]').forEach(image=>image.addEventListener('error',()=>{
      const slot=image.closest('.cover-logo')||image;
      slot.replaceWith(el(`<span class="${slot.className||''} cover-logo-empty no-print">${escapeHtml(image.dataset.coverLogo)}<small>Admin mengunggahnya di menu 5. Dokumen Rapor → Logo dan Tanda Tangan</small></span>`));
    },{once:true}));
  }

  function coverSheet(doc){
    const school=doc.master.school,student=doc.student;
    /* Susunan dan ukuran mengikuti berkas referensi cover.pdf. */
    return `<section class="document-a4 document-sheet report-cover-a4">${coverLogo(school.ministryLogo,COVER_LOGO_DEFAULTS.ministry,'cover-logo-ministry','Logo Tut Wuri Handayani')}<div class="cover-title"><strong>SEKOLAH DASAR</strong><span>( SD )</span></div>${coverLogo(school.regionLogo,COVER_LOGO_DEFAULTS.region,'cover-logo-region','Lambang Daerah')}<div class="cover-fields"><div class="cover-field"><span>Nama Peserta Didik</span><div class="cover-box">${escapeHtml(student.name)}</div></div><div class="cover-field"><span>NISN / NIS</span><div class="cover-box">${escapeHtml(student.nisn)} / ${escapeHtml(student.nis)}</div></div></div><div class="cover-ministry"><strong>KEMENTERIAN PENDIDIKAN DASAR DAN MENENGAH</strong><strong>REPUBLIK INDONESIA</strong></div></section>`;
  }

  function drawCover(){
    const students=refresh();if(!students.length){emptyClass();return;}
    if(bulkMode){
      view.innerHTML=`${bulkToolbar('Cetak Semua Cover',students.length)}${bulkSheets(students,coverSheet)}`;
      bindCoverLogos();bindBulkToggle();return;
    }
    const doc=getReportDocument(scope,studentId);
    view.innerHTML=`${toolbar(studentPicker(students),{bulk:true})}${coverSheet(doc)}`;
    bindCoverLogos();bindStudentPicker();bindBulkToggle();
  }

  /* -------------------------------------------------- Perlengkapan Rapor */

  function schoolSheet(doc){
    const school=doc.master.school;
    const row=(label,value)=>`<tr><td class="identity-label">${escapeHtml(label)}</td><td class="identity-sep">:</td><td class="identity-value">${blank(value)}</td></tr>`;
    return `<section class="document-a4 document-sheet equipment-sheet"><div class="cover-title equipment-title"><strong>SEKOLAH DASAR</strong><span>( SD )</span></div><table class="document-identity equipment-identity"><tbody>${row('Nama Sekolah',school.name)}${row('NPSN',school.npsn)}${row('NIS/NSS/NDS',school.registrationNumber)}${row('Alamat Sekolah',school.address)}${row('Kelurahan / Desa',school.village)}${row('Kecamatan',school.district)}${row('Kota/Kabupaten',school.city)}${row('Provinsi',school.province)}${row('Website',school.website)}${row('E-mail',school.email)}</tbody></table></section>`;
  }

  function studentIdentitySheet(doc){
    const student=doc.student,school=doc.master.school,settings=doc.printSettings;
    const father=student.fatherName||student.parentName||'';
    const rows=[
      identityRow(1,'Nama Lengkap Peserta Didik',student.name),
      identityRow(2,'Nomor Induk/NISN',`${student.nis} / ${student.nisn}`),
      identityRow(3,'Tempat, Tanggal Lahir',[student.birthPlace,longDate(student.birthDate)].filter(Boolean).join(', ')),
      identityRow(4,'Jenis Kelamin',genderLabel(student.gender)),
      identityRow(5,'Agama',student.religion),
      identityRow(6,'Status dalam Keluarga',student.familyStatus),
      identityRow(7,'Anak ke',student.childOrder),
      identityRow(8,'Alamat Peserta Didik',student.address),
      identityRow(9,'Nomor Telepon Rumah',student.phone),
      identityRow(10,'Sekolah Asal',student.previousSchool),
      identityRow(11,'Diterima di sekolah ini',''),
      identityRow(0,'Di kelas',student.admissionClass,{indent:true}),
      identityRow(0,'Pada tanggal',longDate(student.admissionDate),{indent:true}),
      identityRow(12,'Nama Orang Tua',''),
      identityRow(0,'a. Ayah',father,{indent:true}),
      identityRow(0,'b. Ibu',student.motherName,{indent:true}),
      identityRow(13,'Alamat Orang Tua',student.parentAddress),
      identityRow(0,'Nomor Telepon Rumah',student.parentPhone,{indent:true}),
      identityRow(14,'Pekerjaan Orang Tua',''),
      identityRow(0,'a. Ayah',student.fatherJob,{indent:true}),
      identityRow(0,'b. Ibu',student.motherJob,{indent:true}),
      identityRow(15,'Nama Wali Siswa',student.guardianName),
      identityRow(16,'Alamat Wali Peserta Didik',student.guardianAddress),
      identityRow(0,'Nomor Telepon Rumah',student.guardianPhone,{indent:true}),
      identityRow(17,'Pekerjaan Wali Peserta Didik',student.guardianJob),
    ].join('');
    return `<section class="document-a4 document-sheet equipment-sheet"><h2 class="document-heading">IDENTITAS PESERTA DIDIK</h2><table class="document-identity equipment-identity numbered"><tbody>${rows}</tbody></table><div class="equipment-sign"><div class="equipment-photo">${student.photo?`<img src="${escapeHtml(student.photo)}" alt=""/>`:'<span>Foto 3 × 4</span>'}</div><div class="equipment-sign-block"><span>${escapeHtml(settings.printDateLabel||`${settings.city||DOTS.slice(0,12)}, ${DOTS}`)}</span><span>Kepala Sekolah</span>${signatureBlock(school.principalName,school.principalNip)}</div></div></section>`;
  }

  function transferOutSheet(doc){
    const body=[1,2,3].map(()=>`<tr><td></td><td></td><td></td><td class="transfer-sign"><span>${DOTS.slice(0,26)},${DOTS.slice(0,10)}</span><span>Kepala Sekolah,</span><span class="transfer-line">${DOTS}</span><span>NIP.</span><span>Orang Tua/Wali,</span><span class="transfer-line">${DOTS}</span></td></tr>`).join('');
    return `<section class="document-a4 document-sheet equipment-sheet"><h2 class="document-heading">KETERANGAN PINDAH SEKOLAH</h2><p class="equipment-note">Nama Peserta Didik : ${escapeHtml(doc.student.name)}</p><table class="document-table transfer-table"><thead><tr><th colspan="4">KELUAR</th></tr><tr><th>Tanggal</th><th>Kelas yang ditinggalkan</th><th>Sebab-sebab Keluar atau Atas Permintaan (Tertulis)</th><th>Tanda Tangan Kepala Sekolah, Stempel Sekolah, dan Tanda Tangan Orang Tua/Wali</th></tr></thead><tbody>${body}</tbody></table></section>`;
  }

  function transferInSheet(doc){
    const entry=`<td class="transfer-entry"><ol><li>Nama Siswa <i></i></li><li>Nomor Induk <i></i></li><li>Nama Sekolah <i></i></li><li>Masuk di Sekolah ini:<ul><li>a. Tanggal <i></i></li><li>b. Di Kelas <i></i></li></ul></li><li>Tahun Pelajaran <i></i></li></ol></td><td class="transfer-sign"><span>${DOTS.slice(0,26)},${DOTS.slice(0,10)}</span><span>Kepala Sekolah,</span><span class="transfer-line">${DOTS}</span><span>NIP.</span></td>`;
    return `<section class="document-a4 document-sheet equipment-sheet"><h2 class="document-heading">KETERANGAN PINDAH SEKOLAH</h2><p class="equipment-note">Nama Peserta Didik : ${escapeHtml(doc.student.name)}</p><table class="document-table transfer-table"><thead><tr><th colspan="2">MASUK</th></tr></thead><tbody>${[1,2,3].map(()=>`<tr>${entry}</tr>`).join('')}</tbody></table></section>`;
  }

  function drawEquipment(){
    const students=refresh();if(!students.length){emptyClass();return;}
    if(bulkMode){
      view.innerHTML=`${bulkToolbar('Cetak Semua Perlengkapan Rapor',students.length)}${bulkSheets(students,doc=>`${schoolSheet(doc)}${studentIdentitySheet(doc)}${transferOutSheet(doc)}${transferInSheet(doc)}`)}`;
      bindBulkToggle();return;
    }
    const doc=getReportDocument(scope,studentId);
    const student=students.find(item=>item.id===studentId);
    view.innerHTML=`${toolbar(studentPicker(students),{bulk:true})}<section class="card report-print-control no-print"><span>Pelengkap rapor · ${students.length} siswa</span><button class="btn btn-light" data-class-generate>${icon('file',16)} Generate Pelengkap Kelas Ini</button><button class="btn btn-primary" data-class-print>${icon('printer',16)} Cetak Langsung Pelengkap</button>${student?publicationButton(student,'supplement'):''}</section>${schoolSheet(doc)}${studentIdentitySheet(doc)}${transferOutSheet(doc)}${transferInSheet(doc)}`;
    bindStudentPicker();bindBulkToggle();bindPublication();bindClassActions(students,'Pelengkap Rapor');
  }

  function suratPindahLengkap(doc){
    const {isi}=isianSuratPindah(scope,doc);
    return `${suratPindahKeluarHtml(doc.student.name,isi.keluar)}${suratPindahMasukHtml(doc.student.name,isi.masuk)}`;
  }
  function editorSuratPindah(doc){
    const {otomatis,timpaan,isi}=isianSuratPindah(scope,doc);
    const kolom=bagian=>ISIAN_SURAT_PINDAH[bagian].map(([nama,label,jenis])=>{
      const manual=Object.hasOwn(timpaan[bagian],nama);
      const auto=otomatis[bagian][nama];
      const nilai=escapeHtml(isi[bagian][nama]||'');
      const ph=escapeHtml(auto?(jenis==='tanggal'?tanggalPanjang(auto):auto):'Isi manual');
      const tanda=`data-sp="${bagian}.${nama}"${manual?' data-manual="1"':''}`;
      const input=nama==='sebab'?`<textarea class="input" rows="2" maxlength="300" ${tanda} placeholder="${ph}">${nilai}</textarea>`
        :`<input class="input" type="${jenis==='tanggal'?'date':'text'}" ${tanda} value="${nilai}" placeholder="${ph}">`;
      return `<div class="field sp-field"><label>${escapeHtml(label)} ${manual?'<span class="sp-tanda manual">diubah manual</span>':auto?'<span class="sp-tanda">otomatis</span>':''}</label>${input}</div>`;
    }).join('');
    const jumlahManual=Object.keys(timpaan.keluar).length+Object.keys(timpaan.masuk).length;
    return `<details class="card sp-editor no-print" open data-sp-editor data-kota="${escapeHtml(otomatis.kota||'')}"><summary><strong>Isian Surat Pindah · ${escapeHtml(doc.student.name)}</strong><span>Terisi otomatis dari Data Siswa dan Kepala Sekolah/NIP. Ubah bila perlu, lalu Simpan.${jumlahManual?` ${jumlahManual} isian diubah manual.`:''}</span></summary><div class="sp-editor-grid"><fieldset><legend>KELUAR (baris pertama)</legend>${kolom('keluar')}</fieldset><fieldset><legend>MASUK (blok pertama)</legend>${kolom('masuk')}</fieldset></div><div class="actions"><button class="btn btn-primary" data-sp-simpan>${icon('check',16)} Simpan Isian</button><button class="btn btn-light" data-sp-reset ${jumlahManual?'':'disabled'}>Kembalikan ke Data Otomatis</button></div></details>`;
  }
  function bindEditorSuratPindah(doc){
    const editor=view.querySelector('[data-sp-editor]');if(!editor)return;
    /* Isian turunan (tempat/tanggal tanda tangan, tahun pelajaran) ikut tanggal yang diganti selama
       guru tidak menyuntingnya sendiri; isian turunan yang tidak disentuh tidak menjadi timpaan. */
    const TURUNAN=['keluar.tempatTanggal','masuk.tempatTanggal','masuk.tahunPelajaran'];
    const medan=nama=>editor.querySelector(`[data-sp="${nama}"]`);
    TURUNAN.forEach(nama=>{const el=medan(nama);el.dataset.awal=el.value;el.addEventListener('input',()=>{el.dataset.disunting='1';});});
    const ikutTanggal=bagian=>{
      const tanggal=medan(`${bagian}.tanggal`).value;
      const tempat=medan(`${bagian}.tempatTanggal`);
      if(!tempat.dataset.manual&&!tempat.dataset.disunting){tempat.value=tempatTanggalDari(editor.dataset.kota,tanggal);tempat.dataset.awal=tempat.value;}
      const tahun=bagian==='masuk'?medan('masuk.tahunPelajaran'):null;
      if(tahun&&!tahun.dataset.manual&&!tahun.dataset.disunting&&tahunPelajaranDari(tanggal)){tahun.value=tahunPelajaranDari(tanggal);tahun.dataset.awal=tahun.value;}
    };
    ['keluar','masuk'].forEach(bagian=>medan(`${bagian}.tanggal`).addEventListener('change',()=>ikutTanggal(bagian)));
    editor.querySelector('[data-sp-simpan]').onclick=()=>{
      const input={keluar:{},masuk:{}};
      editor.querySelectorAll('[data-sp]').forEach(el=>{
        if(TURUNAN.includes(el.dataset.sp)&&!el.dataset.manual&&!el.dataset.disunting)return;
        const [bagian,nama]=el.dataset.sp.split('.');input[bagian][nama]=el.value;
      });
      try{const {diubah}=simpanSuratPindah(scope,doc,input);previewed=false;draw();toast(diubah?`Isian Surat Pindah tersimpan (${diubah} isian manual).`:'Isian Surat Pindah tersimpan: semua mengikuti data otomatis.');}
      catch(error){toast(error.message,'error');}
    };
    editor.querySelector('[data-sp-reset]').onclick=async()=>{
      if(!await confirmDialog({title:'Kembalikan ke Data Otomatis',message:'Semua isian manual Surat Pindah siswa ini dihapus dan kembali mengikuti Data Siswa serta Kepala Sekolah/NIP. Lanjutkan?',confirmText:'Kembalikan'}))return;
      try{kembalikanSuratPindahOtomatis(scope,doc.student.id);previewed=false;draw();toast('Isian Surat Pindah kembali mengikuti data otomatis.');}
      catch(error){toast(error.message,'error');}
    };
  }
  function drawTransfer(){
    const students=refresh();
    if(!students.length&&!suratBlanko){emptyClass();return;}
    const blanko=`<label class="sp-blanko"><input type="checkbox" data-blanko ${suratBlanko?'checked':''}> Blanko (semua dikosongkan)</label>`;
    if(bulkMode&&!suratBlanko){
      view.innerHTML=`${bulkToolbar('Cetak Semua Surat Pindah',students.length)}${bulkSheets(students,suratPindahLengkap)}`;
      bindBulkToggle();return;
    }
    let lembar,editor='',doc=null;
    if(suratBlanko)lembar=`${suratPindahKeluarHtml('')}${suratPindahMasukHtml('')}`;
    else{
      doc=getReportDocument(scope,studentId);
      lembar=suratPindahLengkap(doc);
      if(session.role==='teacher')editor=editorSuratPindah(doc);
    }
    view.innerHTML=`${toolbar(`${suratBlanko?'<span>Surat Pindah · Blanko</span>':studentPicker(students)}${blanko}`,{bulk:!suratBlanko&&students.length>1})}${editor}${lembar}`;
    bindStudentPicker();bindBulkToggle();
    if(doc&&editor)bindEditorSuratPindah(doc);
    view.querySelector('[data-blanko]').onchange=event=>{suratBlanko=event.target.checked;bulkMode=false;previewed=false;draw();};
  }

  /* ------------------------------------------------------- Kelengkapan */

  function drawCompleteness(){
    refresh();const data=getReportCompleteness(scope);
    view.innerHTML=`<div class="assessment-summary completeness-report-summary"><article class="stat-card"><div class="stat-label">Siswa Lengkap</div><div class="stat-value">${data.completeStudents}</div><div class="stat-foot">dari ${data.studentCount} siswa</div></article><article class="stat-card"><div class="stat-label">Belum Lengkap</div><div class="stat-value">${data.incompleteStudents}</div></article><article class="stat-card"><div class="stat-label">Progress Seluruh Kelas</div><div class="stat-value">${data.overallPercentage}%</div><div class="bar"><span style="width:${data.overallPercentage}%"></span></div></article></div>${data.students.length?`<div class="report-completeness-list">${data.students.map(row=>`<article class="card"><div class="completion-student-head"><div><strong>${escapeHtml(row.student.name)}</strong><span>${escapeHtml(row.student.nis)} · ${escapeHtml(row.student.nisn)}</span></div>${badge(row.status==='COMPLETE')}</div><div class="completion-progress"><div class="bar"><span style="width:${row.percentage}%"></span></div><b>${row.percentage}%</b></div><div class="completion-category-grid">${Object.entries(row.categories).map(([key,complete])=>{const label={identity:'Identitas',religion:'Agama',scores:'Nilai Mapel',descriptions:'Deskripsi',attendance:'Absensi',homeroomNote:'Catatan'}[key]||key;return complete?`<span class="complete">✓ ${escapeHtml(label)}</span>`:`<button type="button" class="missing" data-goto="${escapeHtml(key)}" data-goto-student="${escapeHtml(row.student.id)}" title="Buka halaman ${escapeHtml(label)}">! ${escapeHtml(label)}</button>`;}).join('')}</div>${row.missing.length?`<p>Kurang: ${escapeHtml(row.missing.join(', '))}</p>`:'<p class="complete-text">Semua komponen rapor sudah lengkap.</p>'}</article>`).join('')}</div>`:'<section class="card empty-state"><h3>Belum ada Data Siswa</h3></section>'}`;
  }

  /* Indikator merah menjadi tombol yang langsung membuka halaman sumber ketidaklengkapan,
     lengkap dengan siswa yang bersangkutan, sehingga guru tidak perlu mencari manual. */
  /* "Agama belum diisi" mengarah ke Data Siswa agar guru langsung mengisi agama siswa itu. */
  const COMPLETENESS_ROUTES={identity:'students',religion:'students',scores:'report-input',descriptions:'report-input',attendance:'attendance',homeroomNote:'completeness-input'};
  function bindCompletenessNavigation(){
    view.querySelectorAll('[data-goto]').forEach(button=>button.onclick=()=>{
      const route=COMPLETENESS_ROUTES[button.dataset.goto];
      if(!route){toast('Bagian ini tidak memiliki halaman input khusus.','warning');return;}
      try{sessionStorage.setItem('erapor-focus-student',button.dataset.gotoStudent);}catch{}
      globalThis.location.hash=`#${route}`;
    });
  }

  function completenessHeading(){
    const identity=getDocumentIdentity(scope);const data=getReportCompleteness(scope);
    view.insertAdjacentHTML('afterbegin',`${toolbar('<span>Kelengkapan Rapor</span>')}<section class="document-print-heading"><strong>KELENGKAPAN RAPOR · ${escapeHtml(identity.school.name)}</strong><span>${escapeHtml(identity.classLabel)} · ${escapeHtml(identity.semester)} · ${escapeHtml(identity.academicYear)}</span>${identity.printSettings.printDateLabel?`<small>${escapeHtml(identity.printSettings.printDateLabel)}</small>`:''}<small>Wali Kelas: ${escapeHtml(identity.teacher.name||'—')} · Kepala Sekolah: ${escapeHtml(identity.school.principalName||'—')}</small></section>`);
    view.querySelector('.completeness-report-summary')?.insertAdjacentHTML('afterend',`<section class="card completion-gauge-row no-print">${digitalGauge(data.overallPercentage,{label:'Kelengkapan Rapor',tone:'green',caption:`${data.completeStudents}/${data.studentCount} siswa lengkap`})}</section>`);
  }

  /* ------------------------------------------------------------- Rapor */

  /* SATU DAFTAR MATA PELAJARAN, BERNOMOR TERUS DARI 1.
     Panduan Pembelajaran dan Asesmen tidak mengenal sekat "Kelompok A" / "Kelompok B" pada
     lembar rapor: PJOK, Seni Budaya, dan Muatan Lokal berbaris bersama mapel lain. Baris
     pemisah dan penomoran yang mengulang dari 1 di tiap kelompok karena itu dihapus.

     Metadata group TIDAK dihapus. Urutan tetap dibaca darinya - Kelompok A lebih dulu, lalu B,
     masing-masing menurut order Mapping - sehingga susunan yang sudah diatur Admin tidak
     berubah sama sekali. Yang hilang hanya sekatnya di atas kertas, bukan datanya. */
  function subjectRows(doc){
    /* Baris mapel mengikuti urutan Mapping apa adanya. Pengelompokan A/B dibuang pada 1.3.2:
       nomor urut Mapping sudah tunggal, dan Rapor wajib memakai urutan yang sama persis. */
    const rows=doc.subjects.slice();
    return rows.map((row,index)=>`<tr><td class="subject-no-cell">${index+1}</td><td class="subject-name-cell">${escapeHtml(reportSubjectName(row.subject.name))}</td><td class="subject-score-cell">${row.score??'—'}</td><td class="subject-description-cell">${escapeHtml(row.description||'')}</td></tr>`).join('');
  }

  /* SATU DIMENSI, SATU BARIS.
     Deskripsi sikap dicetak sebagai daftar berbutir, bukan satu paragraf gabungan: orang tua
     bisa menghitung dimensi yang dinilai, dan tanda baca antar kalimat tidak saling menempel.

     Yang tercetak HANYA dimensi yang benar-benar disimpan guru. Tidak ada pengisian cadangan
     ke enam dimensi: dokumen rapor sudah membuang catatan berstatus EMPTY, dan bagian ini
     tidak menambahkan apa pun di luar itu. Dimensi yang belum punya deskripsi - termasuk
     catatan lama tanpa bukti perilaku - tetap terbaca lewat label dan capaiannya. */
  function attitudeBlock(doc){
    const body=doc.attitudes?.length
      ? `<ul class="attitude-points">${doc.attitudes.map(item=>`<li>${escapeHtml(item.description||`${item.dimensionLabel}: ${item.level}`)}</li>`).join('')}</ul>`
      : '<p class="document-empty">Deskripsi capaian profil lulusan belum tersedia.</p>';
    return `<h3 class="document-section">A. Sikap</h3><section class="document-box"><div class="document-box-head">Deskripsi Capaian Profil Lulusan</div><div class="document-box-body attitude-body">${body}</div></section>`;
  }

  function finalStatusBlock(doc){
    if(!doc.finalStatusLabel)return '';
    return `<section class="document-box"><div class="document-box-head">${Number.parseInt(classId,10)===6?'Kelulusan':'Kenaikan Kelas'}</div><div class="document-box-body"><p>${escapeHtml(doc.finalStatusLabel)}</p></div></section>`;
  }

  function reportA4(doc){
    const student=doc.student,school=doc.master.school,teacher=doc.master.teacher,settings=doc.printSettings;
    /* FASE DITURUNKAN DARI TINGKAT KELAS, TIDAK PERNAH DIPILIH GURU. Sumbernya phaseForClassId
       yang sudah dipakai CP dan Butir CP, sehingga Fase pada Rapor tidak mungkin berbeda dari
       fase yang dipakai menilai: kelas 1-2 Fase A, 3-4 Fase B, 5-6 Fase C. Yang dibaca adalah
       ANGKA tingkatnya, bukan nama rombel, jadi 5A sampai 5D sama-sama Fase C. */
    const head=`<table class="report-head-table"><tbody><tr><td>Nama Murid</td><td>:</td><td>${escapeHtml(student.name)}</td><td>Kelas</td><td>:</td><td>${escapeHtml(doc.classLabel)}</td></tr><tr><td>NIS/NISN</td><td>:</td><td>${escapeHtml(student.nis)} / ${escapeHtml(student.nisn)}</td><td>Fase</td><td>:</td><td>${blank(phaseForClassId(doc.classId))}</td></tr><tr><td>Sekolah</td><td>:</td><td>${escapeHtml(school.name)}</td><td>Semester</td><td>:</td><td>${doc.semesterNumber}</td></tr><tr><td>Alamat</td><td>:</td><td>${blank(school.address)}</td><td>Tahun Ajaran</td><td>:</td><td>${escapeHtml(doc.academicYear)}</td></tr></tbody></table>`;
    /* TIGA BLOK TANDA TANGAN YANG SEJAJAR.

       Sebelumnya hanya kolom Wali Kelas yang membawa baris tanggal "Kab. Bekasi, ......",
       sehingga seluruh isinya - peran, area tanda tangan, nama, dan NIP - turun satu baris
       dibanding Kepala Sekolah di sebelahnya. Yang terlihat guru: nama Wali Kelas tidak pernah
       sejajar dengan nama Kepala Sekolah.

       Perbaikannya bukan menghapus baris tanggal - baris itu memang diminta tetap ada -
       melainkan MENYAMAKAN STRUKTUR BARIS ketiga kolom. Setiap kolom kini punya lima baris yang
       sama persis:

           1. tanggal      2. peran      3. area tanda tangan      4. nama      5. NIP

       Kolom yang memang tidak punya isi pada suatu baris tetap menyediakan barisnya sebagai
       ruang kosong yang tingginya sama, sehingga keempat baris lainnya berdiri sejajar. */
    const barisTanggal=teks=>`<span class="signature-date">${teks||'&nbsp;'}</span>`;
    const barisNip=teks=>teks===null?'<small class="signature-nip-empty">&nbsp;</small>':teks;
    const tanggalCetak=escapeHtml(settings.printDateLabel||`${settings.city||DOTS.slice(0,12)}, ${DOTS.slice(0,18)}`);
    const signatures=`<div class="report-signatures">`
      +`<div class="signature-col">${barisTanggal('')}<span class="signature-role">Orang Tua Murid</span>`
        +`<span class="signature-spacer"></span><strong>${DOTS}</strong>${barisNip(null)}</div>`
      +`<div class="signature-col">${barisTanggal('')}<span class="signature-role">Kepala Sekolah</span>`
        +`<span class="signature-spacer"></span>${signatureBlock(school.principalName,school.principalNip)}</div>`
      +`<div class="signature-col">${barisTanggal(tanggalCetak)}<span class="signature-role">Wali Kelas</span>`
        +`<span class="signature-spacer"></span>${signatureBlock(teacher.name,teacher.nip)}</div>`
      +`</div>`;
    return `<section class="document-a4 document-sheet report-a4">${head}<h2 class="document-heading">LAPORAN HASIL BELAJAR</h2>${attitudeBlock(doc)}<h3 class="document-section">B. Pengetahuan dan Keterampilan</h3><table class="document-table report-learning-table"><thead><tr><th>No</th><th>Mata Pelajaran</th><th>Nilai Akhir</th><th>Capaian Kompetensi</th></tr></thead><tbody>${subjectRows(doc)}</tbody></table>${extracurricularTable(doc)}${cocurricularTable(doc)}${intracurricularTable(doc)}<div class="report-lower-grid"><section class="document-box"><div class="document-box-head">Ketidakhadiran</div><div class="document-box-body"><table class="absence-document-table"><tbody><tr><th>Sakit</th><td>: ${doc.attendance.Sakit} hari</td></tr><tr><th>Izin</th><td>: ${doc.attendance.Izin} hari</td></tr><tr><th>Tanpa Keterangan</th><td>: ${doc.attendance.Alpa} hari</td></tr></tbody></table></div></section><section class="document-box"><div class="document-box-head">Catatan Wali Kelas</div><div class="document-box-body"><p>${escapeHtml(doc.homeroomNote||'')}</p></div></section></div>${finalStatusBlock(doc)}<section class="document-box response-box"><div class="document-box-head">Tanggapan Orang Tua/Wali Murid</div><div class="document-box-body"></div></section>${signatures}<div class="document-foot">${escapeHtml(doc.classLabel)} | ${escapeHtml(student.name)} | ${escapeHtml(student.nis)}</div></section>`;
  }

  /* Mapel agama hanya bisa ditentukan dari agama siswa dan tidak pernah ditebak. Ketika kolom
     Agama masih kosong, rapor memang tampil tanpa PAI maupun PAK, sehingga penyebabnya
     disampaikan langsung di atas lembar preview beserta tombol menuju Data Siswa siswa itu. */
  function religionNotice(doc){
    if(doc.categories?.religion!==false)return '';
    return `<div class="source-banner warning-banner no-print religion-banner"><span>Mata pelajaran agama belum tampil karena <strong>Agama ${escapeHtml(doc.student.name)} belum diisi</strong> pada Data Siswa. Isi agamanya, lalu rapor otomatis memakai PAI BP atau PAK BP sesuai agama siswa.</span><button class="btn btn-light btn-small" data-goto="religion" data-goto-student="${escapeHtml(doc.student.id)}">Isi Agama Siswa</button></div>`;
  }

  function drawReport(){
    const students=refresh();if(!students.length){emptyClass();return;}
    const doc=getReportDocument(scope,studentId);
    if(bulkMode){
      view.innerHTML=`${bulkToolbar('Cetak Semua Rapor',students.length)}${bulkSheets(students,reportA4)}`;
      bindBulkToggle();return;
    }
    const student=students.find(item=>item.id===studentId);
    view.innerHTML=`${toolbar(studentPicker(students),{bulk:true})}<section class="card report-print-control no-print"><span>Satu rombel penuh · ${students.length} siswa</span><button class="btn btn-light" data-class-generate>${icon('file',16)} Generate Rapor Kelas Ini</button><button class="btn btn-primary" data-class-print>${icon('printer',16)} Cetak Langsung Rapor</button>${student?publicationButton(student,'report'):''}</section>${religionNotice(doc)}${doc.complete?'<div class="source-banner no-print">Rapor lengkap dan siap dicetak final.</div>':`<div class="source-banner warning-banner no-print">Catatan: masih kurang ${escapeHtml(doc.missing.join(', '))}. Rapor tetap dapat dicetak.</div>`}${previewed?reportA4(doc):'<section class="card empty-state no-print"><h3>Preview belum dibuka</h3><p>Pilih siswa lalu klik Preview untuk menampilkan lembar A4.</p></section>'}`;
    bindStudentPicker();bindBulkToggle();bindCompletenessNavigation();bindPublication();bindClassActions(students,'Rapor');
  }

  function openPreview(){previewed=true;draw();}

  /* -------------------------------------------------------------- Router */

  /* Generate menampilkan seluruh lembar rombel di layar; Cetak Langsung meneruskannya ke
     dialog cetak. Keduanya memakai bulkSheets yang sudah ada dan memeriksa kelengkapan dulu. */
  function bindClassActions(students,label){
    const tampilkanSemua=()=>{bulkMode=true;previewed=true;draw();};
    view.querySelector('[data-class-generate]')?.addEventListener('click',()=>{
      const kurang=students.filter(item=>{try{assertReportPrintable(scope,item.id);return false;}catch{return true;}});
      if(kurang.length)toast(`${kurang.length} dari ${students.length} siswa masih belum lengkap. Lembar tetap dibuat.`,'warning');
      tampilkanSemua();
      toast(`${label} ${students.length} siswa siap diperiksa.`);
    });
    view.querySelector('[data-class-print]')?.addEventListener('click',async()=>{
      tampilkanSemua();
      try{
        if(isDesktop()){
          showDocumentPreview();
          const lanjut=await confirmDialog({title:`Cetak ${label} Satu Rombel`,message:`Seluruh ${students.length} lembar sudah tampil di layar. Periksa hasilnya, lalu lanjutkan ke dialog cetak.`,confirmText:'Lanjut Cetak'});
          if(!lanjut)return;
        }
        if(!isDesktop())toast(petunjukPilihPrinter());
        await printCurrentDocument({title:documentTitle(`${label} Kelas`,null)});
      }catch(error){toast(error.message,'error');}
    });
  }
  function marginRule(mode){
    if(!hasSavedPrintSettings(scope))return mode==='report'?'10mm 0':'8mm';
    const cetak=getPrintSettings(scope);
    return mode==='report'
      ?`${cetak.marginTopMm}mm 0 ${cetak.marginBottomMm}mm 0`
      :`${cetak.marginTopMm}mm ${cetak.marginRightMm}mm ${cetak.marginBottomMm}mm ${cetak.marginLeftMm}mm`;
  }
  function drawPrintSettings(){
    const cetak=getPrintSettings(scope);const pilihan=printLayoutOptions();
    const opsi=(daftar,nilai,label)=>daftar.map(item=>`<option value="${item}" ${item===nilai?'selected':''}>${escapeHtml(label(item))}</option>`).join('');
    settingsHost.innerHTML=`<form class="print-settings-form" data-settings><div class="section-head"><div><h3>Pengaturan Cetak Kelas ${escapeHtml(classId)}</h3><p>Ukuran kertas, margin, penomoran halaman, dan area tanda tangan.</p></div></div><div class="form-grid"><div class="field"><label>Ukuran Kertas</label><select class="input" name="paperSize">${opsi(pilihan.paperSizes,cetak.paperSize,item=>item)}</select></div><div class="field"><label>Halaman Pertama (1–99)</label><input class="input" type="number" name="firstPage" min="1" max="99" value="${cetak.firstPage}"/></div><div class="field"><label>Margin Atas (mm)</label><input class="input" type="number" name="marginTopMm" min="0" max="50" value="${cetak.marginTopMm}"/></div><div class="field"><label>Margin Bawah (mm)</label><input class="input" type="number" name="marginBottomMm" min="0" max="50" value="${cetak.marginBottomMm}"/></div><div class="field"><label>Margin Kiri (mm)</label><input class="input" type="number" name="marginLeftMm" min="0" max="50" value="${cetak.marginLeftMm}"/></div><div class="field"><label>Margin Kanan (mm)</label><input class="input" type="number" name="marginRightMm" min="0" max="50" value="${cetak.marginRightMm}"/></div><div class="field"><label>Area Tanda Tangan</label><select class="input" name="signatureMode">${opsi(pilihan.signatureModes,cetak.signatureMode,item=>item==='with-signature'?'Dengan tanda tangan':'Tanpa tanda tangan')}</select></div><div class="field"><label>Posisi Kepala Sekolah</label><select class="input" name="principalPosition">${opsi(pilihan.principalPositions,cetak.principalPosition,item=>item==='parallel'?'Sejajar wali kelas':'Di atas wali kelas')}</select></div><div class="field"><label>Nama Wali Kelas</label><label class="switch"><input type="checkbox" name="showTeacherName" ${cetak.showTeacherName?'checked':''}/> Tampilkan</label></div><div class="field"><label>Kota</label><input class="input" name="city" value="${escapeHtml(cetak.city||'')}"/></div><div class="field"><label>Tanggal Rapor</label><input class="input" type="date" name="printDate" value="${escapeHtml(cetak.printDate||'')}"/><small class="muted">${cetak.printDateSource==='OVERRIDE'?'Rombel ini memakai tanggal sendiri. Kosongkan untuk kembali mengikuti tanggal sekolah.':'Mengikuti tanggal rapor sekolah dari Admin. Ubah hanya bila rombel ini memang perlu tanggal sendiri.'}</small></div></div><div class="actions"><button class="btn btn-primary" type="submit">${icon('save',16)} Simpan Pengaturan Cetak</button></div></form>`;
    settingsHost.querySelector('[data-settings]').onsubmit=event=>{
      event.preventDefault();const fields=event.currentTarget.elements;
      try{
        savePrintSettings(scope,{...cetak,paperSize:fields.paperSize.value,firstPage:fields.firstPage.value,
          marginTopMm:fields.marginTopMm.value,marginBottomMm:fields.marginBottomMm.value,
          marginLeftMm:fields.marginLeftMm.value,marginRightMm:fields.marginRightMm.value,
          signatureMode:fields.signatureMode.value,principalPosition:fields.principalPosition.value,
          showTeacherName:fields.showTeacherName.checked,city:fields.city.value,printDate:fields.printDate.value});
        draw();toast('Pengaturan cetak berhasil disimpan.');
      }catch(error){toast(error.message,'error');}
    };
  }
  /* Publikasi hanya mencatat dokumen yang sudah ditampilkan kepada siswa; mencetak tetap bebas. */
  function publicationButton(student,documentType){
    const published=isReportPublished(scope,student.id,documentType);
    return `<button class="btn ${published?'btn-success':'btn-light'} btn-small" data-publish="${escapeHtml(student.id)}" data-document-type="${documentType}">${published?'Ditampilkan kepada Siswa':'Tampilkan pada Siswa'}</button>`;
  }
  function bindPublication(){
    view.querySelectorAll('[data-publish]').forEach(button=>button.onclick=()=>{
      const student=button.dataset.publish,jenis=button.dataset.documentType;
      try{
        if(isReportPublished(scope,student,jenis)){unpublishReport(scope,student,jenis);toast('Dokumen tidak lagi ditampilkan kepada siswa.','warning');}
        else{publishReport(scope,student,jenis);toast('Dokumen ditampilkan kepada siswa.');}
        draw();
      }catch(error){toast(error.message,'error');}
    });
  }
  function draw(){
    root.querySelectorAll('[data-supplement]').forEach(button=>button.classList.toggle('active',button.dataset.supplement===tab));
    drawPrintSettings();
    if(tab==='leger')setPrintPageSize('landscape',marginRule('leger'));
    else if(tab==='report')setPrintPageSize('portrait',marginRule('report'));
    else setPrintPageSize(null);
    if(tab==='leger'){drawLeger();bindActions('Leger');return;}
    if(tab==='cover'){drawCover();bindActions('Cover Rapor',{student:listStudents(scope,{classId}).find(item=>item.id===studentId)});return;}
    if(tab==='equipment'){drawEquipment();bindActions('Perlengkapan Rapor',{student:listStudents(scope,{classId}).find(item=>item.id===studentId)});return;}
    if(tab==='transfer'){drawTransfer();bindActions(suratBlanko?'Surat Pindah Blanko':'Surat Pindah',{student:suratBlanko?null:listStudents(scope,{classId}).find(item=>item.id===studentId)});return;}
    if(tab==='completeness'){drawCompleteness();completenessHeading();bindCompletenessNavigation();bindActions('Kelengkapan Rapor');return;}
    drawReport();bindActions('Rapor',{student:listStudents(scope,{classId}).find(item=>item.id===studentId),onPreview:openPreview});
  }

  if(session.role==='admin')root.querySelector('[data-class]').onchange=event=>{classId=event.target.value;studentId='';previewed=false;draw();};
  root.querySelectorAll('[data-supplement]').forEach(button=>button.onclick=()=>{tab=button.dataset.supplement;previewed=false;bulkMode=false;draw();});
  globalThis.addEventListener?.('hashchange',()=>setPrintPageSize(null),{once:true});
  draw();return root;
}

/* PANDUAN PRINTER (v1.4.24): tombol "Printer tidak muncul?" pada halaman cetak. */
function bukaPanduanPrinter(){
  const p=platformCetak();
  const jenis=p==='android'||p==='android-browser'?'android':p==='ios'?'ios':'windows';
  const judul={android:'Tablet / HP Android',windows:'Laptop / PC Windows',ios:'iPhone / iPad'}[jenis];
  const langkah=LANGKAH_PRINTER[jenis].map(teks=>`<li>${escapeHtml(teks)}</li>`).join('');
  const modal=el(`<div class="modal-backdrop"><div class="modal-card"><div class="modal-head"><div><h3>Printer tidak muncul?</h3><p>${escapeHtml(judul)}</p></div><button class="btn btn-light btn-icon" data-close aria-label="Tutup">${icon('x',17)}</button></div><p class="muted">Tombol Cetak tidak mengunduh berkas: ia membuka dialog cetak perangkat. Dialog itu hanya menampilkan printer yang sudah dikenal perangkat - bila yang terlihat hanya "Simpan sebagai PDF", berarti printer belum tersambung ke perangkat ini.</p><ol class="panduan-printer" data-panduan-printer>${langkah}</ol><div class="modal-actions">${bisaBukaPengaturanPrinter()?'<button class="btn btn-primary" data-open-printer-settings>Buka Pengaturan Printer</button>':''}<button class="btn btn-light" data-close-bottom>Tutup</button></div></div></div>`);
  document.body.append(modal);
  const tutup=()=>modal.remove();
  modal.querySelector('[data-close]').onclick=tutup;modal.querySelector('[data-close-bottom]').onclick=tutup;
  modal.querySelector('[data-open-printer-settings]')?.addEventListener('click',()=>{if(!bukaPengaturanPrinter())toast('Pengaturan printer tidak dapat dibuka. Buka Pengaturan Android > Perangkat terhubung > Pencetakan.','warning');});
}
