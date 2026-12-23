import { ASSESSMENT_TYPES, FORMATIVE_TYPE, MAKS_PENILAIAN_HARIAN, MID_SUMMATIVE_TYPE, getAssessmentSettings, sumatifTengahDipakai, PESAN_TANPA_BUTIR_AKTIF_NILAI, SCOPE_SUMMATIVE_PARTS, SCOPE_SUMMATIVE_TYPE, getAssessmentSheet, saveAssessmentScores, saveFormativeHarian, scopeSummativeAverage } from '../services/assessment.js';
import { listCpButirForSemester } from '../services/cp-butir.js';
import { fillAllAssessmentScores } from '../services/assessment-bulk.js';
import { assessmentTemplateFilename, assessmentTemplateWorkbook, commitAssessmentImport, previewAssessmentImport } from '../services/assessment-import.js';
import { pickFile, saveFile } from '../services/file-io.js';
import { dailyEffectiveSheet, getDailyAttendanceMode } from '../services/report.js';
import { listActiveSubjects } from '../services/subjects.js';
import { confirmDialog, el, escapeHtml, toast } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { bacaMapelAktif, simpanMapelAktif } from '../ui/mapel-aktif.js';

function formatAverage(value){return value===null?'—':Number(value.toFixed(2)).toLocaleString('id-ID');}

/* window.prompt tidak tersedia pada Electron sehingga tombol Isi Semua Nilai seolah tidak
   dapat diklik. Dialog di dalam aplikasi dipakai agar berfungsi sama pada Web, Android,
   dan Windows. */
function askScore({title,message,defaultValue='80'}){
  return new Promise(resolve=>{
    const modal=el(`<div class="modal-backdrop"><form class="modal-card" role="dialog" aria-modal="true"><h3>${escapeHtml(title)}</h3><p>${escapeHtml(message)}</p><div class="field"><label for="bulkScoreValue">Nilai 0–100</label><input class="input" id="bulkScoreValue" type="number" min="0" max="100" step="0.01" value="${escapeHtml(defaultValue)}" required autofocus/></div><div class="login-error hidden" data-error></div><div class="modal-actions"><button type="button" class="btn btn-light" data-cancel>Batal</button><button type="submit" class="btn btn-primary" data-ok>Terapkan</button></div></form></div>`);
    document.body.append(modal);
    const input=modal.querySelector('input');
    const tutup=value=>{modal.remove();resolve(value);};
    modal.querySelector('[data-cancel]').onclick=()=>tutup(null);
    modal.querySelector('form').onsubmit=event=>{
      event.preventDefault();
      const nilai=Number(input.value);
      if(input.value.trim()===''||!Number.isFinite(nilai)||nilai<0||nilai>100){
        const box=modal.querySelector('[data-error]');box.textContent='Nilai harus berupa angka 0 sampai 100.';box.classList.remove('hidden');return;
      }
      tutup(input.value);
    };
    setTimeout(()=>input.focus(),0);
  });
}

export function renderAssessment(session){
  const subjects=listActiveSubjects(session);let subjectId=bacaMapelAktif(session,subjects);let assessmentType=ASSESSMENT_TYPES[0].id;
  const root=el(`<div><div class="page-head"><div><h1>Penilaian</h1><p>Input nilai 0–100 untuk siswa Kelas ${escapeHtml(session.classId)} pada scope aktif.</p></div><div class="actions"><button class="btn btn-primary" data-save>${icon('save',17)} Simpan Nilai</button></div></div><section class="card assessment-filter"><div class="field compact-field"><label for="assessmentSubject">Mata Pelajaran Aktif</label><select class="input" id="assessmentSubject" data-subject>${subjects.map(subject=>`<option value="${escapeHtml(subject.id)}">${escapeHtml(subject.name)}</option>`).join('')}</select></div><div class="field compact-field"><label for="assessmentType">Jenis Penilaian</label><select class="input" id="assessmentType" data-type>${ASSESSMENT_TYPES.map(type=>`<option value="${type.id}">${escapeHtml(type.label)}</option>`).join('')}</select></div><div class="field compact-field form-span-2" data-butir-field><label for="assessmentButir">Butir CP yang Dinilai</label><select class="input" id="assessmentButir" data-butir></select><p class="muted" data-butir-note></p></div><div class="field compact-field"><label for="assessmentFillTarget">Tampilkan Siswa</label><select class="input" id="assessmentFillTarget" data-fill-target><option value="">Semua Siswa</option></select></div><div class="scope-note">Kelas ${escapeHtml(session.classId)}<span>${escapeHtml(session.semester)} · ${escapeHtml(session.academicYear)}</span></div></section><section data-summary></section><div data-list></div></div>`);
  root.querySelector('.page-head .actions').insertAdjacentHTML('afterbegin','<button class="btn btn-light" data-template>Download Template Nilai</button><button class="btn btn-light" data-import>Import Nilai</button><button class="btn btn-light" data-fill-all>Isi Semua Nilai</button>');
  const listHost=root.querySelector('[data-list]');const summaryHost=root.querySelector('[data-summary]');const saveButton=root.querySelector('[data-save]');
  if(!subjects.length){root.querySelector('[data-subject]').disabled=true;root.querySelector('[data-type]').disabled=true;saveButton.disabled=true;root.querySelector('[data-template]').disabled=true;root.querySelector('[data-import]').disabled=true;listHost.innerHTML='<section class="card empty-state"><h3>Tidak ada mata pelajaran aktif</h3><p>Aktifkan mata pelajaran melalui Mapping Mata Pelajaran.</p></section>';return root;}

  /* Template Nilai membawa seluruh siswa rombel aktif beserta nilai yang sudah tersimpan pada
     mapel yang sedang dipilih, lalu hasil editnya diimpor kembali lewat preview. */
  async function unduhTemplate(){
    try{
      const jumlah=getAssessmentSheet(session,subjectId,ASSESSMENT_TYPES[0].id).rows.length;
      await saveFile({name:assessmentTemplateFilename(session,subjectId),mime:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',data:assessmentTemplateWorkbook(session,subjectId)});
      toast(jumlah?`Template nilai berisi ${jumlah} siswa untuk mapel terpilih siap diisi.`:'Template nilai kosong berhasil diunduh.');
    }catch(error){toast(error.message,'error');}
  }
  function bukaPreviewImport(preview,fileName){
    const modal=el(`<div class="modal-backdrop"><div class="modal-card modal-extra-wide"><div class="modal-head"><div><h3>Preview Import Nilai</h3><p>${escapeHtml(fileName)} · ${escapeHtml(preview.subjectName)} · Rombel ${escapeHtml(preview.classId)} · ${preview.rows.length} baris · ${preview.validCount} valid · ${preview.newScoreCount} nilai baru · ${preview.updatedScoreCount} nilai diperbarui · ${preview.invalidCount} bermasalah</p></div><button class="btn btn-light btn-icon" data-close aria-label="Tutup">${icon('x',17)}</button></div><div class="table-scroll import-preview-table"><table class="data-table"><thead><tr><th>Baris</th><th>Siswa</th><th>NIS</th>${ASSESSMENT_TYPES.map(type=>`<th>${escapeHtml(type.label)}</th>`).join('')}<th>Validasi</th></tr></thead><tbody>${preview.rows.map(row=>`<tr><td>${row.rowNumber}</td><td>${escapeHtml(row.studentName)}</td><td>${escapeHtml(row.nis||'—')}</td>${ASSESSMENT_TYPES.map(type=>`<td>${Object.hasOwn(row.scores,type.id)&&row.scores[type.id]!==null?row.scores[type.id]:'—'}</td>`).join('')}<td>${row.valid?'<span class="status-ok">Valid</span>':`<span class="status-error">${escapeHtml(row.errors.join(' '))}</span>`}</td></tr>`).join('')}</tbody></table></div><div class="modal-actions"><button class="btn btn-light" data-cancel>Batal</button><button class="btn btn-primary" data-commit ${preview.canCommit?'':'disabled'}>Simpan ${preview.filledScoreCount} Nilai</button></div></div></div>`);
    document.body.append(modal);
    const tutup=()=>modal.remove();
    modal.querySelector('[data-close]').onclick=tutup;modal.querySelector('[data-cancel]').onclick=tutup;
    modal.querySelector('[data-commit]').onclick=async()=>{
      if(!preview.canCommit)return;
      if(!await confirmDialog({title:'Konfirmasi Import Nilai',message:`Simpan ${preview.filledScoreCount} nilai (${preview.newScoreCount} baru, ${preview.updatedScoreCount} diperbarui) untuk ${preview.subjectName}?`,confirmText:'Simpan Nilai'}))return;
      try{commitAssessmentImport(session,preview);tutup();draw();toast(`Import nilai selesai: ${preview.newScoreCount} nilai baru, ${preview.updatedScoreCount} diperbarui.`);}catch(error){toast(error.message,'error');}
    };
  }
  async function importNilai(){
    try{
      const file=await pickFile({accept:'.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
      if(!file)return;
      bukaPreviewImport(previewAssessmentImport(session,subjectId,file.arrayBuffer),file.name);
    }catch(error){toast(error.message,'error');}
  }
  root.querySelector('[data-template]').onclick=unduhTemplate;
  root.querySelector('[data-import]').onclick=importNilai;

  /* Sumatif Lingkup Materi diisi per bab: satu kolom untuk tiap Lingkup Materi ditambah kolom
     rata-rata yang dihitung otomatis dari lingkup yang terisi. Rata-rata itulah yang dipakai
     Bobot Penilaian bersama empat komponen lain untuk menjadi nilai rapor. */
  const modeLingkup=()=>assessmentType===SCOPE_SUMMATIVE_TYPE;
  const nilaiLingkup=input=>{const teks=String(input.value||'').trim();return teks===''?null:Number(teks);};
  function rataBaris(studentId){
    const parts={};
    listHost.querySelectorAll(`.assessment-table-card [data-part][data-id="${CSS.escape(studentId)}"]`).forEach(input=>{
      const nilai=nilaiLingkup(input);
      if(nilai!==null&&Number.isFinite(nilai))parts[input.dataset.part]=nilai;
    });
    return scopeSummativeAverage(parts);
  }
  function segarkanRata(studentId){
    const rata=rataBaris(studentId);
    listHost.querySelectorAll(`[data-average-cell][data-id="${CSS.escape(studentId)}"]`).forEach(cell=>{cell.textContent=rata===null?'—':rata;});
  }

  /* KOTAK TUJUAN PEMBELAJARAN DIHAPUS (v1.4.45).

     Halaman ini dulu menampilkan kotak "Tujuan Pembelajaran Aktif", atau pesan "Belum ada
     Tujuan Pembelajaran aktif ... Buka menu Tujuan Pembelajaran". Keduanya peninggalan masa TP:
     menu Tujuan Pembelajaran sudah tidak ada, nilai dan deskripsi rapor hanya disusun dari
     Butir CP aktif, dan isi TP lama bukan turunan naskah CP Keputusan Kepala BSKAP Nomor
     046/H/KR/2025. Pemilik melihat TP itu tidak sesuai dengan dokumen CP resmi, jadi kotaknya
     dibuang dari layar. Data TP lama tetap utuh di penyimpanan dan di backup. */

  /* BUTIR CP YANG SEDANG DINILAI.

     Guru memilihnya SEKALI untuk satu kegiatan penilaian - satu mata pelajaran, satu komponen -
     lalu mengisi nilai seluruh kelas. Tidak ada permintaan memilih CP berulang per murid,
     sebab yang sedang diukur memang kompetensi yang sama untuk semuanya.

     Yang muncul di sini hanyalah Butir CP AKTIF milik mata pelajaran itu pada fase rombel yang
     sedang dibuka. Layanan memeriksa ulang hal yang sama saat menyimpan, sehingga daftar ini
     adalah kemudahan bagi guru - bukan satu-satunya penjaga. */
  let cpButirId='';
  /* FORMATIF = PENILAIAN HARIAN DI KELAS (v1.4.94). Satu TP boleh dinilai berkali-kali -
     jumlahnya TIDAK dikunci. Kolom penilaian (tanggal) dan angka yang belum disimpan dipegang
     di sini per mapel|TP, sehingga menambah kolom tidak menghapus angka yang sedang diketik. */
  const modeHarian=()=>assessmentType===FORMATIVE_TYPE&&Boolean(cpButirId);
  let kunciHarian='';let kolomHarian=[];const drafHarian=new Map();
  const hariIni=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;};
  const idKolomBaru=()=>`h${Date.now().toString(36)}${Math.random().toString(36).slice(2,6)}`;
  function siapkanKolomHarian(sheet){
    const kunci=`${subjectId}|${cpButirId}`;
    if(kunci===kunciHarian)return;
    kunciHarian=kunci;drafHarian.clear();
    const kolom=new Map();
    for(const row of sheet.rows)for(const item of row.harian||[])if(!kolom.has(item.id))kolom.set(item.id,{id:item.id,date:item.date||''});
    kolomHarian=[...kolom.values()].sort((a,b)=>(a.id==='awal'?-1:b.id==='awal'?1:0)||String(a.date).localeCompare(String(b.date)));
    if(!kolomHarian.length)kolomHarian=[{id:idKolomBaru(),date:hariIni()}];
  }
  function nilaiHarian(row,kolomId){
    const draf=drafHarian.get(row.studentId);
    if(draf&&Object.hasOwn(draf,kolomId))return draf[kolomId];
    const item=(row.harian||[]).find(entry=>entry.id===kolomId);
    return item?String(item.score):'';
  }
  function rataHarian(nilai){
    const angka=nilai.map(v=>String(v??'').trim()).filter(Boolean).map(Number).filter(v=>Number.isFinite(v));
    return angka.length?Number((angka.reduce((a,b)=>a+b,0)/angka.length).toFixed(2)):null;
  }
  function butirTersedia(){
    if(!subjectId)return [];
    try{return listCpButirForSemester(session,subjectId);}catch{return [];}
  }
  function drawButir(){
    const field=root.querySelector('[data-butir-field]');
    const pilih=root.querySelector('[data-butir]');
    const catatan=root.querySelector('[data-butir-note]');
    const daftar=butirTersedia();
    if(!daftar.some(item=>item.id===cpButirId))cpButirId=daftar[0]?.id||'';
    pilih.innerHTML=daftar.length
      ? daftar.map(item=>`<option value="${escapeHtml(item.id)}" ${item.id===cpButirId?'selected':''}>${escapeHtml(ringkasButir(item))}</option>`).join('')
      : '<option value="">—</option>';
    pilih.disabled=!daftar.length;
    catatan.textContent=daftar.length
      ? 'Tabel di bawah menampilkan nilai Butir CP ini. Satu kegiatan penilaian menilai satu Butir CP; menilai Butir CP lain pada komponen yang sama tidak menghapus nilai yang sudah tersimpan di sini.'
      : PESAN_TANPA_BUTIR_AKTIF_NILAI;
    catatan.classList.toggle('status-error',!daftar.length);
    field.hidden=false;
  }
  /* Kalimat panjang Butir CP dipendekkan untuk dropdown saja; yang tersimpan tetap id-nya. */
  function ringkasButir(item){
    /* TP Semester sekolah tampil dengan kalimat aslinya, persis seperti yang diketik sekolah. */
    const teks=String((item?.tpSemester?item.name:'')||item?.teori||item?.praktik||item?.description||item?.id||'').trim();
    return teks.length>90?`${teks.slice(0,88)}…`:teks;
  }

  function draw(){
    drawButir();
    /* NILAI YANG SEDANG DIPAKAI HARUS MENJADI ANGKA YANG PALING TERLIHAT.

       Ketika Nilai Kehadiran aktif, yang mengisi slot Penilaian Harian pada Nilai Akhir adalah
       nilai kehadiran - bukan angka manual. Sebelumnya angka manual tetap berdiri di kolom
       utama dan nilai kehadiran hanya menumpang di kolom sebelahnya, sehingga guru membaca 90
       padahal aplikasi memakai 78 dan menyimpulkan togglenya tidak bekerja.

       Karena itu urutannya dibalik: kolom pertama adalah NILAI YANG DIPAKAI, dan angka manual
       turun menjadi keterangan sekunder. Angka manual TETAP ditampilkan dan TETAP dapat diisi
       dan tersimpan - ia data milik guru dan langsung terpakai kembali begitu toggle dimatikan
       - hanya saja tidak lagi menyamar sebagai nilai yang sedang berlaku. */
    const attendanceMode=assessmentType==='daily'&&getDailyAttendanceMode(session,subjectId);
    /* Tabel menampilkan BUKTI butir yang sedang dipilih. Tanpa Butir CP aktif - mapel yang
       butirnya belum disiapkan - tampilannya kembali ke nilai komponen seperti semula. */
    const sheet=getAssessmentSheet(session,subjectId,assessmentType,{cpButirId:cpButirId||null});
    /* Angka yang ditonjolkan dibaca dari layanan yang sama dengan yang menentukan sumber slot
       Harian pada Nilai Akhir, sehingga layar dan perhitungan tidak mungkin berbeda pendapat. */
    const berlaku=attendanceMode?dailyEffectiveSheet(session,subjectId):null;
    const kehadiranById=new Map(berlaku?berlaku.rows.map(row=>[row.studentId,row.score]):[]);
    /* Ringkasan kelas ikut membaca sumber yang sedang berlaku. Rata-rata manual di atas tabel
       yang seluruh angkanya berasal dari kehadiran hanya akan mengulang kebingungan yang sama. */
    drawSummary(berlaku?berlaku.average:sheet.average,
      berlaku?berlaku.pendingCount:sheet.pendingCount,
      berlaku?berlaku.filledCount:sheet.filledCount,
      sheet.rows.length,attendanceMode);
    saveButton.disabled=!sheet.rows.length;saveButton.innerHTML=`${icon('save',17)} Simpan Nilai`;
    const target=root.querySelector('[data-fill-target]');const chosen=target.value;
    target.innerHTML=`<option value="">Semua Siswa</option>${sheet.rows.map(row=>`<option value="${escapeHtml(row.studentId)}">${escapeHtml(row.name)}</option>`).join('')}`;
    if(sheet.rows.some(row=>row.studentId===chosen))target.value=chosen;
    /* Memilih satu siswa menampilkan HANYA siswa itu. Nilai tersimpan tidak tersentuh karena
       penyaringan hanya memengaruhi tampilan. */
    const dipilih=target.value;
    const tampil=dipilih?sheet.rows.filter(row=>row.studentId===dipilih):sheet.rows;
    if(!tampil.length&&sheet.rows.length){listHost.innerHTML='<section class="card empty-state"><h3>Siswa tidak ditemukan</h3><p>Pilih siswa lain atau kembali ke Semua Siswa.</p></section>';return;}
    if(!sheet.rows.length){listHost.innerHTML='<section class="card empty-state"><h3>Belum ada Data Siswa</h3><p>Tambahkan Data Siswa sebelum mengisi Penilaian.</p></section>';return;}
    if(modeLingkup()){
      const kolom=SCOPE_SUMMATIVE_PARTS.map(part=>`<th>${escapeHtml(part.label)}</th>`).join('');
      const inputLingkup=(row,part)=>`<input class="input score-input lm-input" type="number" min="0" max="100" step="0.01" data-part="${part.id}" data-id="${escapeHtml(row.studentId)}" value="${row.parts?.[part.id]??''}" aria-label="${escapeHtml(part.label)} ${escapeHtml(row.name)}"/>`;
      const barisLingkup=tampil.map((row,index)=>`<tr><td>${index+1}</td><td><strong>${escapeHtml(row.name)}</strong><span>${escapeHtml(row.nis)} · ${escapeHtml(row.nisn)}</span></td>${SCOPE_SUMMATIVE_PARTS.map(part=>`<td>${inputLingkup(row,part)}</td>`).join('')}<td><strong data-average-cell data-id="${escapeHtml(row.studentId)}">${row.score??'—'}</strong></td><td><span class="score-state ${row.saved?'status-ok':'muted'}" data-state>${row.saved?'Tersimpan':'Belum diisi'}</span></td></tr>`).join('');
      const kartuLingkup=tampil.map((row,index)=>`<article class="card assessment-mobile-card"><div class="assessment-student"><span>${index+1}</span><div><strong>${escapeHtml(row.name)}</strong><small>${escapeHtml(row.nis)} · ${escapeHtml(row.nisn)}</small></div></div><div class="lm-mobile-grid">${SCOPE_SUMMATIVE_PARTS.map(part=>`<label>${escapeHtml(part.label)}${inputLingkup(row,part)}</label>`).join('')}</div><div class="score-mobile-input"><label>Rata-rata Lingkup Materi</label><strong data-average-cell data-id="${escapeHtml(row.studentId)}">${row.score??'—'}</strong><span class="score-state ${row.saved?'status-ok':'muted'}" data-state>${row.saved?'Tersimpan':'Belum diisi'}</span></div></article>`).join('');
      listHost.innerHTML=`<section class="card source-banner">Isi nilai tiap Lingkup Materi (bab). Rata-rata lingkup yang terisi menjadi nilai Sumatif Lingkup Materi, lalu digabung dengan empat komponen lain memakai Bobot Penilaian. Lingkup yang dikosongkan tidak dihitung.</section><section class="card assessment-table-card"><div class="table-scroll"><table class="data-table assessment-table lm-table"><thead><tr><th>No.</th><th>Siswa</th>${kolom}<th>Rata-rata</th><th>Status</th></tr></thead><tbody>${barisLingkup}</tbody></table></div></section><div class="assessment-card-list">${kartuLingkup}</div>`;
      bindInputs();return;
    }
    if(modeHarian()){
      siapkanKolomHarian(sheet);
      const komponen=getAssessmentSheet(session,subjectId,FORMATIVE_TYPE);
      const formatifById=new Map(komponen.rows.map(row=>[row.studentId,row.score]));
      const kepala=kolomHarian.map((kolom,index)=>`<th class="harian-kolom"><div>Penilaian ke-${index+1}</div><input class="input harian-tanggal" type="date" data-kolom-tanggal="${escapeHtml(kolom.id)}" value="${escapeHtml(kolom.date||'')}" aria-label="Tanggal penilaian ke-${index+1}"/><button class="btn btn-light btn-small" type="button" data-hapus-kolom="${escapeHtml(kolom.id)}" title="Hapus penilaian ke-${index+1}">✕</button></th>`).join('');
      const barisHarian=tampil.map((row,index)=>{
        const nilai=kolomHarian.map(kolom=>nilaiHarian(row,kolom.id));
        const rata=rataHarian(nilai);
        const formatif=formatifById.get(row.studentId);
        return `<tr><td>${index+1}</td><td><strong>${escapeHtml(row.name)}</strong><span>${escapeHtml(row.nis)}</span></td>${kolomHarian.map((kolom,k)=>`<td><input class="input score-input harian-input" type="number" min="0" max="100" step="0.01" data-harian data-kolom="${escapeHtml(kolom.id)}" data-id="${escapeHtml(row.studentId)}" value="${escapeHtml(nilai[k])}" aria-label="Penilaian ke-${k+1} ${escapeHtml(row.name)}"/></td>`).join('')}<td><strong data-harian-rata data-id="${escapeHtml(row.studentId)}">${rata===null?'—':rata}</strong></td><td><strong>${formatif===null||formatif===undefined?'—':formatif}</strong></td></tr>`;
      }).join('');
      listHost.innerHTML=`<section class="card source-banner">Penilaian formatif di kelas untuk TP yang dipilih. Jumlah penilaian <strong>bebas</strong> - tekan <em>Tambah Penilaian</em> setiap kali menilai lagi. Rata-rata penilaian menjadi nilai TP ini, lalu <strong>rata-rata semua TP</strong> menjadi nilai Formatif yang dipakai rapor. Kotak kosong tidak dihitung.</section><section class="card formatif-harian-card"><div class="actions" style="padding:12px 12px 0"><button class="btn btn-light" type="button" data-tambah-kolom>${icon('calendar',16)} Tambah Penilaian</button><span class="muted">${kolomHarian.length} kali penilaian pada TP ini</span></div><div class="table-scroll"><table class="data-table assessment-table formatif-harian-table"><thead><tr><th>No.</th><th>Siswa</th>${kepala}<th>Rata-rata TP ini</th><th>Nilai Formatif (rata-rata semua TP)</th></tr></thead><tbody>${barisHarian}</tbody></table></div></section>`;
      bindHarian();return;
    }
    const nilaiKehadiran=row=>{
      const angka=kehadiranById.get(row.studentId);
      return angka===null||angka===undefined?'—':angka;
    };
    const statusSel=row=>row.saved?'Tersimpan':'Belum diisi';
    /* Saat kehadiran aktif, kolom pertama adalah nilai yang benar-benar dipakai Nilai Akhir.

       Judul kolom input mengikuti APA YANG SEBENARNYA ADA DI DALAMNYA. Ketika sebuah Butir CP
       sedang dipilih, kolom itu berisi bukti kompetensi butir tersebut - bukan nilai komponen
       - jadi menyebutnya "nilai manual tersimpan" akan keliru. Nilai komponen yang tersimpan
       tetap diperlihatkan, tetapi di tempat yang benar: sebagai keterangan di bawah angka yang
       sedang dipakai. */
    const kolomButir=Boolean(cpButirId);
    const judulInput=kolomButir
      ? 'Nilai Butir CP (bukan sumber Nilai Akhir)'
      : 'Nilai manual tersimpan (tidak dipakai)';
    const kepalaNilai=attendanceMode
      ? `<th>Nilai Kehadiran Dipakai (dari Absensi)</th><th>${judulInput}</th>`
      : '<th>Nilai 0–100</th>';
    const manualById=new Map(berlaku?berlaku.rows.map(row=>[row.studentId,row.manualScore]):[]);
    const catatanManual=row=>{
      const angka=manualById.get(row.studentId);
      return Number.isFinite(angka)?`<small class="muted">Nilai manual tersimpan: ${escapeHtml(String(angka))}</small>`:'';
    };
    const selEfektif=row=>attendanceMode
      ? `<td><strong class="score-effective" data-attendance-score>${escapeHtml(String(nilaiKehadiran(row)))}</strong>${catatanManual(row)}</td>`
      : '';
    const inputNilai=row=>`<input class="input score-input" type="number" min="0" max="100" step="0.01" data-score data-id="${escapeHtml(row.studentId)}" value="${row.score??''}" aria-label="Nilai ${escapeHtml(row.name)}"/>`;
    const rows=tampil.map((row,index)=>`<tr><td>${index+1}</td><td><strong>${escapeHtml(row.name)}</strong><span>${escapeHtml(row.nis)} · ${escapeHtml(row.nisn)}</span></td>${selEfektif(row)}<td>${inputNilai(row)}</td><td><span class="score-state ${row.saved?'status-ok':'muted'}" data-state>${statusSel(row)}</span></td></tr>`).join('');
    const cards=tampil.map((row,index)=>`<article class="card assessment-mobile-card"><div class="assessment-student"><span>${index+1}</span><div><strong>${escapeHtml(row.name)}</strong><small>${escapeHtml(row.nis)} · ${escapeHtml(row.nisn)}</small></div></div><div class="score-mobile-input">${attendanceMode?`<label>Nilai Kehadiran Dipakai (dari Absensi)</label><strong class="score-effective" data-attendance-score>${escapeHtml(String(nilaiKehadiran(row)))}</strong>${catatanManual(row)}<label class="muted">${escapeHtml(judulInput)}</label>`:'<label>Nilai 0–100</label>'}${inputNilai(row)}<span class="score-state ${row.saved?'status-ok':'muted'}" data-state>${statusSel(row)}</span></div></article>`).join('');
    listHost.innerHTML=`<section class="card assessment-table-card"><div class="table-scroll"><table class="data-table assessment-table"><thead><tr><th>No.</th><th>Siswa</th>${kepalaNilai}<th>Status</th></tr></thead><tbody>${rows}</tbody></table></div></section><div class="assessment-card-list">${cards}</div>`;
    bindInputs();
  }
  function drawSummary(average,pending,filled,total,attendanceMode=false){
    /* Sumatif Tengah Semester bersifat opsional: beri tahu guru bila nilainya belum ikut rapor. */
    let stsBelumDipakai=false;
    if(assessmentType===MID_SUMMATIVE_TYPE){try{stsBelumDipakai=!sumatifTengahDipakai(getAssessmentSettings(session,subjectId),filled>0);}catch{stsBelumDipakai=false;}}
    summaryHost.innerHTML=`${stsBelumDipakai?'<div class="source-banner" data-sts-belum-dipakai><strong>Sumatif Tengah Semester belum ikut nilai rapor mapel ini.</strong> Bobotnya masih 0%. Bila sekolah Anda mengadakan Sumatif Tengah Semester, buka menu KKTP lalu isi bobot Sumatif Tengah Semester lebih dari 0% (total tetap 100%). Nilai yang Anda isi di sini tetap tersimpan.</div>':''}${attendanceMode?'<div class="source-banner"><strong>Penilaian Kehadiran sedang diambil dari Absensi.</strong> Angka pada kolom <em>Nilai Kehadiran Dipakai</em> itulah yang mengisi slot Penilaian Kehadiran pada Nilai Akhir, dan ia mengikuti data Absensi terbaru. Nilai manual di sebelahnya tetap dapat diisi dan tersimpan, tetapi tidak sedang dipakai; ia langsung dipakai kembali begitu Nilai Kehadiran dimatikan.</div>':''}<div class="assessment-summary"><article class="stat-card"><div class="stat-label">Rata-rata Kelas</div><div class="stat-value" data-average>${formatAverage(average)}</div><div class="stat-foot">Nilai kosong tidak dihitung</div></article><article class="stat-card"><div class="stat-label">Sudah Dinilai</div><div class="stat-value" data-filled>${filled}</div><div class="stat-foot">dari ${total} siswa</div></article><article class="stat-card"><div class="stat-label">Belum Dinilai</div><div class="stat-value" data-pending>${pending}</div><div class="stat-foot">nilai masih kosong</div></article></div>`;
  }
  function bindHarian(){
    listHost.querySelectorAll('[data-harian]').forEach(input=>input.oninput=()=>{
      const id=input.dataset.id;
      const draf=drafHarian.get(id)||{};draf[input.dataset.kolom]=input.value;drafHarian.set(id,draf);
      const nilai=[...listHost.querySelectorAll(`[data-harian][data-id="${CSS.escape(id)}"]`)].map(item=>item.value);
      const rata=rataHarian(nilai);
      listHost.querySelectorAll(`[data-harian-rata][data-id="${CSS.escape(id)}"]`).forEach(cell=>{cell.textContent=rata===null?'—':rata;});
    });
    listHost.querySelectorAll('[data-kolom-tanggal]').forEach(input=>input.onchange=()=>{
      const kolom=kolomHarian.find(item=>item.id===input.dataset.kolomTanggal);if(kolom)kolom.date=input.value;
    });
    listHost.querySelector('[data-tambah-kolom]').onclick=()=>{
      if(kolomHarian.length>=MAKS_PENILAIAN_HARIAN){toast(`Paling banyak ${MAKS_PENILAIAN_HARIAN} kali penilaian untuk satu TP.`,'warning');return;}
      kolomHarian.push({id:idKolomBaru(),date:hariIni()});draw();
      toast(`Kolom Penilaian ke-${kolomHarian.length} ditambahkan. Isi nilainya lalu tekan Simpan Nilai.`);
    };
    listHost.querySelectorAll('[data-hapus-kolom]').forEach(button=>button.onclick=async()=>{
      const index=kolomHarian.findIndex(item=>item.id===button.dataset.hapusKolom);
      if(index<0)return;
      if(!await confirmDialog({title:`Hapus Penilaian ke-${index+1}?`,message:'Nilai seluruh siswa pada penilaian ini tidak dihitung lagi setelah Anda menekan Simpan Nilai.',confirmText:'Hapus',danger:true}))return;
      kolomHarian.splice(index,1);
      for(const draf of drafHarian.values())delete draf[button.dataset.hapusKolom];
      if(!kolomHarian.length)kolomHarian.push({id:idKolomBaru(),date:hariIni()});
      draw();toast('Penilaian dihapus dari tabel. Tekan Simpan Nilai untuk menyimpan perubahan.','warning');
    });
  }
  function allInputs(){return [...listHost.querySelectorAll('.assessment-table-card [data-score]')];}
  function idsTampil(){return [...new Set([...listHost.querySelectorAll('.assessment-table-card [data-part]')].map(input=>input.dataset.id))];}
  function updateLiveSummary(){
    if(modeLingkup()){
      const ids=idsTampil();const rata=ids.map(id=>rataBaris(id)).filter(value=>value!==null);
      const nilai=rata.length?rata.reduce((sum,value)=>sum+value,0)/rata.length:null;
      drawSummary(nilai,ids.length-rata.length,rata.length,ids.length);return;
    }
    /* Ketika nilai yang berlaku berasal dari Kehadiran, mengetik di kolom manual tidak boleh
       menggeser ringkasan: angka yang dipakai aplikasi memang tidak berubah karenanya.
       Ringkasannya dibiarkan apa adanya - menggambar ulang di sini justru akan merebut fokus
       dari kolom yang sedang diketik guru. */
    if(assessmentType==='daily'&&getDailyAttendanceMode(session,subjectId))return;
    const inputs=allInputs();const filled=inputs.map(input=>input.value.trim()).filter(Boolean).map(Number).filter(value=>Number.isFinite(value)&&value>=0&&value<=100);
    const average=filled.length?filled.reduce((sum,value)=>sum+value,0)/filled.length:null;drawSummary(average,inputs.length-filled.length,filled.length,inputs.length);
  }
  function bindInputs(){
    listHost.querySelectorAll('[data-part]').forEach(input=>input.oninput=()=>{
      const kembar=[...listHost.querySelectorAll(`[data-part="${input.dataset.part}"][data-id="${CSS.escape(input.dataset.id)}"]`)];
      kembar.forEach(other=>{if(other!==input)other.value=input.value;});
      segarkanRata(input.dataset.id);
      listHost.querySelectorAll(`[data-state]`).forEach(()=>{});
      const status=input.closest('tr')?.querySelector('[data-state]')||input.closest('article')?.querySelector('[data-state]');
      if(status){status.textContent='Belum disimpan';status.className='score-state muted';}
      updateLiveSummary();
    });
    listHost.querySelectorAll('[data-score]').forEach(input=>input.oninput=()=>{
      const matching=[...listHost.querySelectorAll(`[data-score][data-id="${CSS.escape(input.dataset.id)}"]`)];matching.forEach(other=>{if(other!==input)other.value=input.value;const state=other.parentElement.parentElement.querySelector('[data-state]')||other.parentElement.querySelector('[data-state]');if(state){state.textContent=input.value.trim()===''?'Belum diisi':'Belum disimpan';state.className='score-state muted';}});updateLiveSummary();
    });
  }
  root.querySelector('[data-subject]').value=subjectId;root.querySelector('[data-subject]').onchange=event=>{subjectId=event.target.value;simpanMapelAktif(session,subjectId);draw();};root.querySelector('[data-type]').onchange=event=>{assessmentType=event.target.value;draw();};
root.querySelector('[data-fill-target]').onchange=()=>draw();
  /* Mengganti Butir CP menggambar ulang tabel, sebab yang ditampilkan memang berbeda: nilai
     milik butir yang baru dipilih. Berpindah ke butir lain lalu kembali karena itu selalu
     menemukan angka yang sudah tersimpan untuk masing-masing butir. */
  root.querySelector('[data-butir]').onchange=event=>{cpButirId=event.target.value;draw();};
  saveButton.onclick=()=>{
    if(modeHarian()){
      try{
        const sheet=getAssessmentSheet(session,subjectId,FORMATIVE_TYPE,{cpButirId});
        const nilai=Object.fromEntries(sheet.rows.map(row=>[row.studentId,Object.fromEntries(kolomHarian.map(kolom=>[kolom.id,nilaiHarian(row,kolom.id)]))]));
        saveFormativeHarian(session,subjectId,cpButirId,{kolom:kolomHarian,nilai});
        kunciHarian='';draw();
        toast('Penilaian formatif tersimpan. Nilai Formatif = rata-rata semua TP yang sudah dinilai.');
      }catch(error){toast(error.message,'error');}
      return;
    }
    const values=modeLingkup()
      ? Object.fromEntries(idsTampil().map(id=>{
          const parts={};
          listHost.querySelectorAll(`.assessment-table-card [data-part][data-id="${CSS.escape(id)}"]`).forEach(input=>{parts[input.dataset.part]=input.value;});
          return [id,{parts}];
        }))
      : Object.fromEntries(allInputs().map(input=>[input.dataset.id,input.value]));
    try{saveAssessmentScores(session,subjectId,assessmentType,values,{cpButirId:cpButirId||null});draw();toast(modeLingkup()?'Nilai Lingkup Materi tersimpan. Rata-rata lingkup terisi menjadi nilai Sumatif Lingkup Materi.':(cpButirId?'Nilai tersimpan sebagai bukti Butir CP yang dipilih. Nilai Butir CP lain pada komponen ini tetap utuh.':'Nilai berhasil disimpan. Nilai kosong tetap tidak dinilai.'));}catch(error){toast(error.message,'error');}
  };
  /* Sasaran mengikuti siswa yang sedang tampil: satu siswa terpilih hanya mengisi siswa itu,
     pilihan Semua Siswa mengisi seluruh siswa rombel. */
  const fillButton=root.querySelector('[data-fill-all]');
  fillButton.onclick=async()=>{
    const target=root.querySelector('[data-fill-target]');
    const studentId=target.value||null;
    const namaSasaran=studentId?target.options[target.selectedIndex].textContent:'semua siswa';
    const butirTerpilih=butirTersedia().find(item=>item.id===cpButirId);
    const keterangan=butirTerpilih?` Nilai tersimpan sebagai bukti Butir CP yang sedang dipilih; bukti Butir CP lain tidak tersentuh.`:'';
    const value=await askScore({title:'Isi Semua Nilai',message:`Nilai berikut diterapkan ke ${namaSasaran} pada lima jenis penilaian mapel ini.${keterangan}`});
    if(value===null)return;
    const label=fillButton.textContent;
    fillButton.disabled=true;fillButton.textContent='Mengisi…';
    await new Promise(resolve=>requestAnimationFrame(()=>setTimeout(resolve,0)));
    try{
      const result=fillAllAssessmentScores(session,subjectId,value,{studentId,cpButirId:cpButirId||null});
      draw();
      const sasaran=studentId?`${namaSasaran} saja`:`${result.studentCount} siswa`;
      toast(result.dailyFromAttendance?`Nilai massal disimpan ke lima jenis penilaian untuk ${sasaran}. Penilaian Kehadiran ikut tersimpan, tetapi selama Nilai Kehadiran aktif perhitungan memakai nilai kehadiran.`:`Nilai massal berhasil disimpan ke lima jenis penilaian untuk ${sasaran}.`);
    }catch(error){toast(error.message,'error');}
    finally{fillButton.disabled=false;fillButton.textContent=label;}
  };
  draw();return root;
}
