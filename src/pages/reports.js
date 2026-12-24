import { religionMatches, religionOfSubject } from '../data/constants.js';
import { getAssessmentSettings } from '../services/assessment.js';
import { deskripsiCpBerubah, generateAllReportDescriptions, generateReportDescription, getReportDescription, lockReportDescription, saveReportDescription } from '../services/descriptions.js';
import { listCpButirForSemester } from '../services/cp-butir.js';
import { mapelBerkasImport, previewReportImport, reportImportText, reportTemplateFileName, reportTemplateXlsx } from '../services/report-import.js';
import { calculateReportSheet, getCompletionSummary, getReportScore, getStoredReportRows, saveManualReportScore, visibleStoredReportRows } from '../services/report.js';
import { cancelManualReportOverrides, ringkasanDeskripsi, saveAllAutomaticReports, selaraskanRaporTersimpan, simpanImportNilaiDenganDeskripsi, simpanNilaiManualDenganDeskripsi, simpanOtomatisMapelDenganDeskripsi } from '../services/report-bulk.js';
import { getReportStatistics } from '../services/analytics.js';
import { hapusDeskripsiTersimpanMapel, hapusNilaiTersimpanMapel, lembarKetercapaianTp, MAKS_DESKRIPSI_CAPAIAN, simpanDeskripsiCapaian, simpanKetercapaianTp } from '../services/ketercapaian-tp.js';
import { getFormatDeskripsiRapor, PILIHAN_FORMAT_DESKRIPSI, setFormatDeskripsiRapor } from '../services/format-deskripsi.js';
import { pickFile, saveFile } from '../services/file-io.js';
import { adaBerkasMasuk, ambilBerkasMasuk, sidikBerkas } from '../services/berkas-masuk.js';
import { listStudents } from '../services/students.js';
import { listActiveSubjects } from '../services/subjects.js';
import { confirmDialog, el, escapeHtml, toast } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { bacaMapelAktif, simpanMapelAktif } from '../ui/mapel-aktif.js';
import { digitalGauge } from '../ui/digital-gauge.js';
import { statusPenilaianGuruMapel } from '../services/dasbor-guru-mapel.js';

function number(value,digits=2){return value===null||value===undefined?'—':Number(value.toFixed(digits)).toLocaleString('id-ID');}
function subjectOptions(subjects,selected){return subjects.map(subject=>`<option value="${escapeHtml(subject.id)}" ${subject.id===selected?'selected':''}>${escapeHtml(subject.name)}</option>`).join('');}
function statusBadge(status,label){return `<span class="badge ${status?'badge-active':'badge-inactive'}">${escapeHtml(label)}</span>`;}
const REPORT_INPUT_MODES=Object.freeze({
  input:{title:'Input Nilai Rapor',lead:'Isi nilai dan centang ketercapaian TP seperti e-Rapor Kemendikbud, atau hitung otomatis dari penilaian.',tab:'tp'},
  import:{title:'Import Nilai Rapor',lead:'Unggah berkas CSV Nilai Rapor lalu periksa pratinjaunya sebelum disimpan.',tab:'import'}
});

export function renderReportInput(session,mode='input'){
  const halaman=REPORT_INPUT_MODES[Object.hasOwn(REPORT_INPUT_MODES,mode)?mode:'input'];
  const subjects=listActiveSubjects(session);let subjectId=bacaMapelAktif(session,subjects);let tab=halaman.tab;
  /* v1.5.39: seperti e-Rapor Kemendikbud, mapel agama hanya menampilkan siswa yang agamanya
     sesuai. Sebelumnya siswa Islam ikut tampil di Agama Kristen (dan sebaliknya) dan nilainya bisa
     diketik, padahal nilai itu tidak pernah tercetak dan ditolak saat Kirim Nilai. Ini hanya
     tampilan: tidak ada nilai yang dihapus. Siswa yang kolom Agamanya masih kosong tetap tampil. */
  const saringAgama=(rows,idOf)=>{
    const mapel=subjects.find(item=>item.id===subjectId);const agamaMapel=mapel?religionOfSubject(mapel):null;
    if(!agamaMapel)return {rows,lain:0};
    const agama=new Map(listStudents(session,{classId:session.classId}).map(student=>[student.id,String(student.religion||'').trim()]));
    const tampil=rows.filter(row=>{const agamaSiswa=agama.get(idOf(row));return !agamaSiswa||religionMatches(agamaMapel,agamaSiswa);});
    return {rows:tampil,lain:rows.length-tampil.length};
  };
  const kosongAgama='<section class="card empty-state" data-agama-kosong><h3>Tidak ada siswa beragama ini di kelas</h3><p>Nilai agama siswa diisi pada mapel agama yang sesuai dengan kolom Agama di Data Siswa.</p></section>';
  const bannerAgama=jumlah=>jumlah?`<div class="source-banner" data-agama-lain>${jumlah} siswa beragama lain tidak ditampilkan pada mapel agama ini. Nilai agama mereka diisi pada mapel agama masing-masing.</div>`:'';
  const root=el(`<div><div class="page-head"><div><h1>${escapeHtml(halaman.title)}</h1><p>${escapeHtml(halaman.lead)}</p></div><div class="actions" data-actions></div></div>${halaman.tab==='import'?'':'<div class="report-tabs"><button class="tab active" data-tab="tp">Nilai &amp; TP</button><button class="tab" data-tab="automatic">Nilai Otomatis</button><button class="tab" data-tab="manual">Input Manual</button></div>'}<section class="card module-filter"><div class="field compact-field"><label for="reportSubject">Mata Pelajaran Aktif</label><select class="input" id="reportSubject" data-subject>${subjectOptions(subjects,subjectId)}</select></div><div class="field compact-field"><label for="reportDescFormat">Format Deskripsi Rapor</label><select class="input" id="reportDescFormat" data-format-deskripsi title="Berlaku untuk semua kelas. Format Dua Bagian memakai nilai per Butir CP; siswa tanpa nilai per butir tetap memakai satu kalimat.">${PILIHAN_FORMAT_DESKRIPSI.map(item=>`<option value="${item.id}" ${item.id===getFormatDeskripsiRapor()?'selected':''}>${escapeHtml(item.label)}</option>`).join('')}</select></div><div class="scope-note">Kelas ${escapeHtml(session.classId)}<span>${escapeHtml(session.semester)} · ${escapeHtml(session.academicYear)}</span></div></section><div data-view></div></div>`);
  const view=root.querySelector('[data-view]');const actions=root.querySelector('[data-actions]');
  /* FORMAT DESKRIPSI (v1.4.54): pilihan disimpan, lalu deskripsi OTOMATIS rombel ini langsung
     disusun ulang dengan format barunya. Deskripsi yang diedit atau dikunci guru tidak diubah.
     Rombel lain menyesuaikan saat halaman rapornya dibuka. */
  const pilihFormat=root.querySelector('[data-format-deskripsi]');
  pilihFormat.onchange=async()=>{
    const baru=pilihFormat.value;const lama=getFormatDeskripsiRapor();if(baru===lama)return;
    const label=PILIHAN_FORMAT_DESKRIPSI.find(item=>item.id===baru)?.label||baru;
    if(!await confirmDialog({title:'Ganti Format Deskripsi Rapor',
      message:`Deskripsi otomatis akan disusun ulang dengan format "${label}" untuk semua kelas. Deskripsi yang Anda edit sendiri atau kunci tidak diubah.`,
      confirmText:'Ganti Format'})){pilihFormat.value=lama;return;}
    try{
      setFormatDeskripsiRapor(baru);
      const hasil=selaraskanRaporTersimpan(session);
      draw();
      toast([`Format deskripsi: ${label}`,`${hasil.deskripsi.diperbarui} deskripsi disusun ulang`].join(' · '));
    }catch(error){toast(error.message,'error');pilihFormat.value=getFormatDeskripsiRapor();}
  };
  if(!subjects.length){root.querySelector('[data-subject]').disabled=true;root.querySelectorAll('[data-tab]').forEach(button=>button.disabled=true);view.innerHTML='<section class="card empty-state"><h3>Tidak ada mata pelajaran aktif</h3><p>Aktifkan mapel melalui Mapping Mata Pelajaran.</p></section>';return root;}

  function draw(){
    root.querySelectorAll('[data-tab]').forEach(button=>button.classList.toggle('active',button.dataset.tab===tab));
    if(tab==='tp')drawTp();if(tab==='automatic')drawAutomatic();if(tab==='manual')drawManual();if(tab==='import')drawImport();
  }
  /* NILAI & TP (v1.5.10) - sama dengan Input Nilai Rapor e-Rapor Kemendikbud: nilai 0-100 dan
     centang TP "Tercapai Optimal" / "Perlu Peningkatan" per siswa; tombol "Lihat dan Edit
     Deskripsi" membuka Deskripsi Capaian Tertinggi dan Terendah (masing-masing <= MAKS_DESKRIPSI_CAPAIAN huruf).
     Bila TP (Butir CP aktif) belum ada, langsung dibuka mode deskripsi manual. */
  let modeTp='centang';
  function drawTp(){
    const lembarAsli=lembarKetercapaianTp(session,subjectId);
    const saringTp=saringAgama(lembarAsli.baris,row=>row.studentId);
    const lembar={...lembarAsli,baris:saringTp.rows};
    const tanpaTp=!lembar.tp.length;
    const mode=tanpaTp?'deskripsi':modeTp;
    actions.innerHTML=`${tanpaTp?'':`<button class="btn btn-light" data-tp-mode>${icon(mode==='centang'?'edit':'check',17)} ${mode==='centang'?'Lihat dan Edit Deskripsi':'Lihat dan Edit Ketercapaian TP'}</button>`}<button class="btn btn-primary" data-tp-save>${icon('save',17)} Simpan Data Nilai</button>`;
    if(!lembar.baris.length){view.innerHTML=saringTp.lain?kosongAgama:'<section class="card empty-state"><h3>Belum ada Data Siswa</h3><p>Tambahkan siswa sebelum mengisi nilai.</p></section>';actions.querySelector('[data-tp-save]').disabled=true;return;}
    const peringatan=tanpaTp?`<div class="source-banner warning-banner" data-tp-kosong>Data Tujuan Pembelajaran (Butir CP aktif) mapel ini masih kosong, jadi deskripsi diisi secara manual. Tambahkan Butir CP di menu Capaian Pembelajaran bila ingin memakai centang TP.</div>`:'';
    const daftarTp=tanpaTp?'':`<section class="card tp-daftar"><h3>Tujuan Pembelajaran yang diukur</h3><ol>${lembar.tp.map(item=>`<li><b>${escapeHtml(item.kode)}</b> ${escapeHtml(item.teks)}</li>`).join('')}</ol></section>`;
    const nilaiInput=row=>`<input class="input score-input" type="text" inputmode="decimal" maxlength="6" data-tp-nilai data-id="${escapeHtml(row.studentId)}" value="${row.nilai===null?'':escapeHtml(String(Math.round(row.nilai*100)/100))}" aria-label="Nilai ${escapeHtml(row.name)}"/>`;
    const centang=(row,jenis)=>`<div class="tp-centang">${lembar.tp.map(item=>{const aktif=(jenis==='optimal'?row.optimal:row.perlu).includes(item.id);const lawan=(jenis==='optimal'?row.perlu:row.optimal).includes(item.id);return `<label title="${escapeHtml(item.teks)}"><input type="checkbox" data-tp-cek="${jenis}" data-id="${escapeHtml(row.studentId)}" data-tp="${escapeHtml(item.id)}" ${aktif?'checked':''} ${lawan?'disabled':''}/> ${escapeHtml(item.kode)}</label>`;}).join('')}</div>`;
    const area=(row,jenis)=>{const isi=jenis==='tertinggi'?row.tertinggi:row.terendah;return `<textarea class="input" rows="3" maxlength="${MAKS_DESKRIPSI_CAPAIAN}" data-tp-desk="${jenis}" data-id="${escapeHtml(row.studentId)}" ${row.terkunci?'disabled':''} aria-label="Deskripsi Capaian ${jenis==='tertinggi'?'Tertinggi':'Terendah'} ${escapeHtml(row.name)}">${escapeHtml(isi)}</textarea><small class="muted" data-hitung>${String(isi).length}/${MAKS_DESKRIPSI_CAPAIAN}</small>`;};
    const kepala=mode==='centang'?'<th>Nilai</th><th>TP yang diukur dan Tercapai dengan Optimal</th><th>TP yang diukur dan Perlu Peningkatan</th>':'<th>Nilai</th><th>Deskripsi Capaian Tertinggi</th><th>Deskripsi Capaian Terendah</th>';
    const isiBaris=row=>mode==='centang'?`<td data-label="Nilai">${nilaiInput(row)}</td><td data-label="Tercapai dengan Optimal">${centang(row,'optimal')}</td><td data-label="Perlu Peningkatan">${centang(row,'perlu')}</td>`:`<td data-label="Nilai">${nilaiInput(row)}</td><td data-label="Capaian Tertinggi">${area(row,'tertinggi')}</td><td data-label="Capaian Terendah">${area(row,'terendah')}</td>`;
    view.innerHTML=`${bannerAgama(saringTp.lain)}${peringatan}${daftarTp}<section class="card tp-kemendikbud-card"><div class="table-scroll"><table class="data-table tp-kemendikbud-table"><thead><tr><th>No</th><th>Nama Siswa</th><th>NISN / NIS</th>${kepala}</tr></thead><tbody>${lembar.baris.map((row,i)=>`<tr data-baris="${escapeHtml(row.studentId)}"><td>${i+1}</td><td data-label="Nama Siswa"><strong>${escapeHtml(row.name)}</strong>${row.terkunci?'<span class="muted">Deskripsi terkunci</span>':''}</td><td data-label="NISN / NIS">${escapeHtml(row.nisn||'-')}<span>${escapeHtml(row.nis||'-')}</span></td>${isiBaris(row)}</tr>`).join('')}</tbody></table></div></section>`;
    /* Hanya angka 0-100 (seperti validAngka Kemendikbud). */
    view.querySelectorAll('[data-tp-nilai]').forEach(input=>input.oninput=()=>{const teks=input.value.replace(',','.');if(teks&&(!/^\d{0,3}(\.\d{0,2})?$/.test(teks)||Number(teks)>100)){toast('Hanya boleh diisi angka dan maksimal 100','warning');input.value=input.value.slice(0,-1);}});
    /* Satu TP tidak boleh dicentang Optimal sekaligus Perlu Peningkatan. */
    view.querySelectorAll('[data-tp-cek]').forEach(cek=>cek.onchange=()=>{const lawan=cek.dataset.tpCek==='optimal'?'perlu':'optimal';const pasangan=view.querySelector(`[data-tp-cek="${lawan}"][data-id="${CSS.escape(cek.dataset.id)}"][data-tp="${CSS.escape(cek.dataset.tp)}"]`);if(pasangan){pasangan.disabled=cek.checked;if(cek.checked)pasangan.checked=false;}});
    view.querySelectorAll('[data-tp-desk]').forEach(area=>area.oninput=()=>{const hitung=area.nextElementSibling;if(hitung)hitung.textContent=`${area.value.length}/${MAKS_DESKRIPSI_CAPAIAN}`;});
    const tombolMode=actions.querySelector('[data-tp-mode]');
    if(tombolMode)tombolMode.onclick=()=>{modeTp=mode==='centang'?'deskripsi':'centang';drawTp();};
    actions.querySelector('[data-tp-save]').onclick=async()=>{
      const tombol=actions.querySelector('[data-tp-save]');const semula=tombol.innerHTML;tombol.disabled=true;tombol.textContent='Menyimpan…';
      await new Promise(resolve=>requestAnimationFrame(()=>setTimeout(resolve,0)));
      try{
        const nilaiAwal=new Map(lembar.baris.map(row=>[row.studentId,row.nilai===null?'':String(Math.round(row.nilai*100)/100)]));
        const entri=lembar.baris.map(row=>{
          const ambil=sel=>view.querySelector(`${sel}[data-id="${CSS.escape(row.studentId)}"]`);
          const nilaiTeks=ambil('[data-tp-nilai]')?.value.trim()??'';
          const nilai=nilaiTeks===nilaiAwal.get(row.studentId)?'':nilaiTeks;
          if(mode==='centang'){
            const cek=jenis=>[...view.querySelectorAll(`[data-tp-cek="${jenis}"][data-id="${CSS.escape(row.studentId)}"]:checked`)].map(input=>input.dataset.tp);
            /* v1.5.26: centang yang tampil selalu dikirim; layanan menyusun ulang kalimat yang
               sudah tidak sesuai nilai/centang terbaru dan menjaga deskripsi tulisan guru. */
            return {studentId:row.studentId,nilai,optimal:cek('optimal'),perlu:cek('perlu')};
          }
          return {studentId:row.studentId,nilai,tertinggi:ambil('[data-tp-desk="tertinggi"]')?.value??row.tertinggi,terendah:ambil('[data-tp-desk="terendah"]')?.value??row.terendah};
        });
        const hasil=mode==='centang'?simpanKetercapaianTp(session,subjectId,entri):simpanDeskripsiCapaian(session,subjectId,entri);
        drawTp();
        if(hasil.sudahSesuai){toast('Tidak ada perubahan: semua deskripsi sudah sesuai nilai dan centang TP terbaru.','success');return;}
        const catatan=[`${hasil.nilai} nilai dan ${hasil.deskripsi} deskripsi tersimpan`];
        if(hasil.terkunci)catatan.push(`${hasil.terkunci} deskripsi terkunci tidak diubah`);
        toast(catatan.join(' · '),hasil.terkunci?'warning':'success');
      }catch(error){toast(error.message,'error');if(tombol.isConnected){tombol.disabled=false;tombol.innerHTML=semula;}}
    };
  }
  function drawAutomatic(){
    const saringOto=saringAgama(calculateReportSheet(session,subjectId),row=>row.studentId);const rows=saringOto.rows;const complete=rows.filter(row=>row.completionStatus==='COMPLETE').length;actions.innerHTML=`<button class="btn btn-light" data-generate-all title="Susun ulang deskripsi mata pelajaran ini untuk seluruh siswa">${icon('activity',17)} Generate Semua Siswa</button><button class="btn btn-light" data-save-all-auto>Simpan Otomatis Semua Mapel</button><button class="btn btn-primary" data-save-auto>${icon('save',17)} Simpan Hasil Otomatis</button>`;
    if(!rows.length){view.innerHTML=saringOto.lain?kosongAgama:'<section class="card empty-state"><h3>Belum ada Data Siswa</h3><p>Tambahkan siswa sebelum menghitung Nilai Rapor.</p></section>';actions.querySelector('[data-save-auto]').disabled=true;actions.querySelector('[data-generate-all]').disabled=true;return;}
    const jumlahManual=rows.filter(row=>getReportScore(session,subjectId,row.studentId)?.isManualOverride).length;
    const catatanManual=jumlahManual?`<div class="source-banner nilai-manual-banner" data-banner-manual><strong>${jumlahManual} dari ${rows.length} siswa memakai Nilai Rapor dari Import/Input Manual.</strong> Nilai itulah yang tercetak di rapor dan menjadi dasar Generate Semua Siswa (deskripsi). Angka ${rows[0]?.componentCount??5} komponen di bawah hanya hitungan otomatis sebagai pembanding. Untuk kembali ke hitungan otomatis, buka tab Input Manual lalu Batalkan Override.</div>`:'';
    view.innerHTML=`${bannerAgama(saringOto.lain)}${catatanManual}<div class="report-summary"><article class="stat-card"><div class="stat-label">Nilai Lengkap</div><div class="stat-value">${complete}</div><div class="stat-foot">dari ${rows.length} siswa</div></article><article class="stat-card"><div class="stat-label">Belum Lengkap</div><div class="stat-value">${rows.length-complete}</div><div class="stat-foot">komponen kosong bukan 0</div></article><article class="stat-card"><div class="stat-label">KKTP Mapel</div><div class="stat-value">${getAssessmentSettings(session,subjectId).kktp}</div><div class="stat-foot">mengikuti Bobot Penilaian</div></article></div><section class="card report-table-card"><div class="table-scroll"><table class="data-table report-table"><thead><tr><th>Siswa</th><th>${rows[0]?.componentCount??5} Komponen</th><th>Mentah</th><th>Nilai Rapor</th><th>KKTP</th><th>Status</th><th class="cell-actions">Deskripsi</th></tr></thead><tbody>${rows.map(row=>automaticRow(row)).join('')}</tbody></table></div></section><div class="report-card-list">${rows.map(row=>automaticCard(row)).join('')}</div>`;
    bindDescriptionButtons();
    /* Kedua tombol diberi status sibuk, penanganan galat, dan umpan balik. Sebelumnya galat
       apa pun membuat tombol seolah tidak bisa diklik karena tidak ada reaksi sama sekali. */
    const jalankan=async(button,label,kerja)=>{
      const semula=button.innerHTML;
      button.disabled=true;button.textContent=label;
      await new Promise(resolve=>requestAnimationFrame(()=>setTimeout(resolve,0)));
      try{await kerja();}
      catch(error){toast(error.message,'error');}
      finally{if(button.isConnected){button.disabled=false;button.innerHTML=semula;}}
    };
    actions.querySelector('[data-save-auto]').onclick=()=>jalankan(actions.querySelector('[data-save-auto]'),'Menyimpan…',()=>{
      const {hasilSimpan:saved,deskripsi}=simpanOtomatisMapelDenganDeskripsi(session,subjectId);
      /* Catatan yang dilewati karena override manual ikut dikembalikan layanan apa adanya.
         Menghitungnya sebagai "memperoleh nilai" membuat pesan ini mengaku berhasil menulis
         sesuatu yang justru sengaja tidak ditulis - persis keadaan yang membuat guru mengira
         nilainya sudah diperbarui padahal rapor masih memakai angka lama. */
      const otomatis=saved.filter(item=>!item.isManualOverride);
      const dipertahankan=saved.length-otomatis.length;
      const bernilai=otomatis.filter(item=>item.finalScore!==null).length;
      drawAutomatic();
      const catatan=[`${bernilai} nilai otomatis diperbarui`];
      if(dipertahankan)catatan.push(`${dipertahankan} nilai manual dipertahankan — batalkan override pada tab Input Manual bila ingin memakai nilai otomatis terbaru`);
      const catatanDeskripsi=ringkasanDeskripsi(deskripsi);catatan.push(...catatanDeskripsi);
      toast(catatan.join('. '),dipertahankan||deskripsi.perluDiperiksa.length||deskripsi.gagal.length?'warning':'success');
    });
    /* GENERATE SEMUA SISWA - satu klik, satu mata pelajaran.

       `subjectId` dibaca dari state halaman saat tombol ditekan dan dikunci ke variabel lokal
       sebelum proses berjalan, lalu dipakai juga untuk menggambar ulang. Halaman TIDAK pernah
       berpindah mapel karenanya: pilihan guru tetap seperti semula, dan hasilnya tersimpan pada
       mata pelajaran itu juga. */
    actions.querySelector('[data-generate-all]').onclick=async()=>{
      const mapelDiproses=subjectId;
      const nama=subjects.find(item=>item.id===mapelDiproses)?.name||'';
      if(!await confirmDialog({title:'Generate Semua Siswa',
        message:`Buat deskripsi rapor untuk seluruh siswa pada mata pelajaran ${nama}? Deskripsi yang terkunci dan yang sudah Anda edit sendiri tetap dipertahankan.`,
        confirmText:'Generate Semua'}))return;
      await jalankan(actions.querySelector('[data-generate-all]'),'Memproses…',()=>{
        const hasil=generateAllReportDescriptions(session,mapelDiproses);
        drawAutomatic();
        const catatan=[`${hasil.terisi} dari ${hasil.total} siswa`];
        if(hasil.dilewati.length)catatan.push(`${hasil.dilewati.length} dipertahankan`);
        if(hasil.gagal.length)catatan.push(`${hasil.gagal.length} gagal`);
        toast(`${nama}: ${catatan.join(' · ')}`,hasil.gagal.length?'warning':'success');
      });
    };
    actions.querySelector('[data-save-all-auto]').onclick=async()=>{
      if(!await confirmDialog({title:'Simpan Otomatis Semua Mapel',message:'Hitung Nilai Akhir seluruh mapel aktif, lalu buat dan simpan Deskripsi Rapor untuk setiap siswa yang sudah punya nilai? Override manual, deskripsi terkunci, dan deskripsi yang Anda tulis sendiri tetap dipertahankan.',confirmText:'Proses Semua'}))return;
      await jalankan(actions.querySelector('[data-save-all-auto]'),'Memproses…',()=>{
        const result=saveAllAutomaticReports(session);
        drawAutomatic();
        const catatan=[`${result.scoreCount} nilai dan ${result.descriptionCount} deskripsi tersimpan otomatis`];
        if(result.manualKeptCount)catatan.push(`${result.manualKeptCount} nilai manual dipertahankan`);
        if(result.skippedCount)catatan.push(`${result.skippedCount} dipertahankan atau belum bernilai`);
        if(result.errors.length)catatan.push(`${result.errors.length} belum dapat dibuat — aktifkan Butir CP mapel tersebut pada menu Capaian Pembelajaran`);
        toast(catatan.join(' · '),result.errors.length?'warning':'success');
      });
    };
  }
  function componentsHtml(row){return `<div class="component-pills">${row.components.map(component=>`<span class="${component.score===null?'component-missing':''}" title="${escapeHtml(component.label)} · Bobot ${component.weight}% · ${component.source==='attendance'?'Absensi':'Manual'}"><b>${component.label.split(' ').map(word=>word[0]).join('')}</b>${number(component.score)}${component.source==='attendance'?'<i>A</i>':''}</span>`).join('')}</div>`;}
  function automaticRow(row){
    const saved=getReportScore(session,subjectId,row.studentId);const description=getReportDescription(session,subjectId,row.studentId);
    return `<tr><td><strong>${escapeHtml(row.studentName)}</strong><span>${escapeHtml(row.nis)} · ${escapeHtml(row.nisn)}</span></td><td>${componentsHtml(row)}</td><td>${number(row.rawScore)}</td><td>${saved?.isManualOverride?`<strong data-nilai-dipakai>${number(saved.finalScore,0)}</strong><span class="status-ok">${escapeHtml(labelOverride(saved))}</span><span class="muted">otomatis ${number(row.roundedScore,0)}</span>`:row.katrolApplied?`<strong>${number(row.finalScore,0)}</strong><span class="status-ok" data-katrol-tanda>dikatrol dari ${number(row.roundedScore,0)}</span>`:`<strong>${number(row.roundedScore,0)}</strong>`}</td><td>${row.kktp}</td><td>${statusBadge(row.completionStatus==='COMPLETE',row.completionLabel)}${saved?.isManualOverride?`<span>${escapeHtml(saved.masteryStatus||'—')}</span>`:row.masteryStatus?`<span>${escapeHtml(row.masteryStatus)}</span>`:''}</td><td class="cell-actions"><button class="btn btn-light btn-small" data-description data-id="${escapeHtml(row.studentId)}">${description?.text?'Edit Deskripsi':'Buat Deskripsi'}</button>${description?`<span>${description.status==='LOCKED'?'Terkunci':description.status==='EDITED'?'Diedit Guru':'Otomatis'}</span>`:''}${description&&deskripsiCpBerubah(session,subjectId,description)?'<span class="status-error" data-cp-diganti>Periksa: CP diganti</span>':''}</td></tr>`;
  }
  /* NILAI YANG BENAR-BENAR DIPAKAI RAPOR (v1.4.23). Tab Nilai Otomatis dulu hanya menampilkan
     hitungan 5 komponen. Nilai dari Import/Input Manual tidak terlihat sama sekali di tampilan
     tablet, sehingga guru mengira hasil import tidak tersinkron - padahal nilai manual itulah yang
     tercetak di rapor dan menjadi dasar Generate deskripsi. Kini keduanya ditampilkan. */
  function nilaiDipakai(row,saved){
    if(saved?.isManualOverride)return {nilai:saved.finalScore,tuntas:saved.masteryStatus||'—',asal:labelOverride(saved),manual:true};
    return {nilai:row.finalScore,tuntas:row.masteryStatus||'—',asal:row.katrolApplied?`Dikatrol dari ${row.roundedScore}`:'Otomatis',manual:false};
  }
  function automaticCard(row){
    const description=getReportDescription(session,subjectId,row.studentId);const saved=getReportScore(session,subjectId,row.studentId);const pakai=nilaiDipakai(row,saved);
    return `<article class="card report-mobile-card"><div class="student-card-head"><div><h3>${escapeHtml(row.studentName)}</h3><p>${escapeHtml(row.nis)} · ${escapeHtml(row.nisn)}</p></div>${statusBadge(row.completionStatus==='COMPLETE',row.completionLabel)}</div>${componentsHtml(row)}${pakai.manual||row.katrolApplied?`<div class="nilai-rapor-dipakai" data-nilai-dipakai><b>Nilai Rapor (${escapeHtml(pakai.asal)})</b><strong>${number(pakai.nilai,0)}</strong><span>${escapeHtml(pakai.tuntas)} · dipakai di rapor dan deskripsi. Hitungan otomatis ${row.componentCount??5} komponen: ${number(row.roundedScore,0)}</span></div>`:''}<div class="report-result-grid"><span><b>Mentah</b>${number(row.rawScore)}</span><span><b>${pakai.manual?'Hitungan Otomatis':'Pembulatan'}</b>${number(row.roundedScore,0)}</span><span><b>KKTP</b>${row.kktp}</span><span><b>Ketuntasan</b>${escapeHtml(pakai.tuntas)}</span></div><button class="btn btn-light btn-small" data-description data-id="${escapeHtml(row.studentId)}">${description?.text?'Edit Deskripsi':'Buat Deskripsi'}</button></article>`;
  }
  function bindDescriptionButtons(){view.querySelectorAll('[data-description]').forEach(button=>button.onclick=()=>openDescription(button.dataset.id));}
  /* Asal override ditampilkan apa adanya supaya guru tahu nilai mana yang sedang mengunci
     rapor dan dari mana ia datang. Catatan otomatis tidak pernah disebut manual. */
  function labelOverride(saved){
    if(!saved?.isManualOverride)return '';
    return saved.calculationMethod==='IMPORT_MANUAL'?'Import Manual':'Manual';
  }
  function drawManual(){
    const saringManual=saringAgama(calculateReportSheet(session,subjectId),row=>row.studentId);const rows=saringManual.rows;
    const overrideAda=rows.some(row=>getReportScore(session,subjectId,row.studentId)?.isManualOverride);
    actions.innerHTML=`<button class="btn btn-light" data-cancel-all ${overrideAda?'':'disabled'} title="Kembalikan seluruh nilai manual dan import pada rombel, semester, dan tahun pelajaran aktif menjadi nilai otomatis terbaru">${icon('rotate',17)} Batalkan Semua Override</button><button class="btn btn-primary" data-save-manual>${icon('save',17)} Simpan Override</button>`;
    if(!rows.length){view.innerHTML=saringManual.lain?kosongAgama:'<section class="card empty-state"><h3>Belum ada Data Siswa</h3><p>Tambahkan siswa sebelum input manual.</p></section>';actions.querySelector('[data-save-manual]').disabled=true;actions.querySelector('[data-cancel-all]').disabled=true;return;}
    const aksiBaris=(row,saved)=>saved?.isManualOverride
      ? `<button class="btn btn-light btn-small" data-cancel-one data-id="${escapeHtml(row.studentId)}">Batalkan Override</button><button class="btn btn-light btn-small" data-cancel-student data-id="${escapeHtml(row.studentId)}" title="Seluruh mata pelajaran siswa ini">Semua Mapel</button>`
      : '<span class="muted">—</span>';
    const tableRows=rows.map(row=>{const saved=getReportScore(session,subjectId,row.studentId);return `<tr><td><strong>${escapeHtml(row.studentName)}</strong><span>${escapeHtml(row.nis)} · ${escapeHtml(row.nisn)}</span></td><td>${number(row.roundedScore,0)}<span>${row.completionLabel}</span></td><td><input class="input score-input" type="number" min="0" max="100" step="0.01" data-manual data-id="${escapeHtml(row.studentId)}" value="${saved?.isManualOverride?saved.finalScore:''}" aria-label="Override ${escapeHtml(row.studentName)}"/></td><td>${saved?.isManualOverride?`${statusBadge(true,`${labelOverride(saved)} ${saved.finalScore}`)}`:'<span class="muted">Belum override</span>'}</td><td class="cell-actions">${aksiBaris(row,saved)}</td></tr>`;}).join('');
    const cards=rows.map(row=>{const saved=getReportScore(session,subjectId,row.studentId);return `<article class="card report-mobile-card"><div class="student-card-head"><div><h3>${escapeHtml(row.studentName)}</h3><p>Referensi otomatis: ${number(row.roundedScore,0)} · ${row.completionLabel}</p></div>${saved?.isManualOverride?statusBadge(true,`${labelOverride(saved)} ${saved.finalScore}`):''}</div><div class="field compact-field"><label>Nilai Override 0–100</label><input class="input" type="number" min="0" max="100" step="0.01" data-manual data-id="${escapeHtml(row.studentId)}" value="${saved?.isManualOverride?saved.finalScore:''}" aria-label="Override ${escapeHtml(row.studentName)}"/></div>${saved?.isManualOverride?`<div class="row-actions"><button class="btn btn-light btn-small" data-cancel-one data-id="${escapeHtml(row.studentId)}">Batalkan Override</button><button class="btn btn-light btn-small" data-cancel-student data-id="${escapeHtml(row.studentId)}">Semua Mapel</button></div>`:''}</article>`;}).join('');
    view.innerHTML=`${bannerAgama(saringManual.lain)}<div class="source-banner warning-banner">Override manual menyimpan nilai otomatis atau nilai tersimpan sebelumnya sebagai referensi. Selama override aktif, Simpan Hasil Otomatis tidak menimpanya — tekan Batalkan Override bila ingin memakai nilai otomatis terbaru.</div><section class="card report-table-card"><div class="table-scroll"><table class="data-table manual-report-table"><thead><tr><th>Siswa</th><th>Referensi Otomatis</th><th>Nilai Override</th><th>Status</th><th class="cell-actions">Aksi</th></tr></thead><tbody>${tableRows}</tbody></table></div></section><div class="report-card-list">${cards}</div>`;bindMirroredInputs('[data-manual]');
    bindCancelButtons();
    /* Seluruh nilai dikumpulkan dulu lalu ditulis dalam satu commit, bukan satu penyimpanan
   per sel, sehingga simpan satu rombel penuh cepat dan UI tidak membeku. */
    actions.querySelector('[data-save-manual]').onclick=async()=>{
      const values=[...view.querySelectorAll('.report-table-card [data-manual]')].filter(input=>input.value.trim()!=='');
      if(!values.length){toast('Isi minimal satu nilai override.','warning');return;}
      const button=actions.querySelector('[data-save-manual]');
      const label=button.innerHTML;
      button.disabled=true;button.textContent='Menyimpan…';
      await new Promise(resolve=>requestAnimationFrame(()=>setTimeout(resolve,0)));
      try{
        const {hasilSimpan:hasil,deskripsi}=simpanNilaiManualDenganDeskripsi(session,values.map(input=>({subjectId,studentId:input.dataset.id,value:input.value})));
        drawManual();toast([`${hasil.saved} nilai berhasil disimpan sekaligus`,...ringkasanDeskripsi(deskripsi)].join(' · '),deskripsi.perluDiperiksa.length||deskripsi.gagal.length?'warning':undefined);
      }catch(error){toast(error.message,'error');button.disabled=false;button.innerHTML=label;}
    };
    actions.querySelector('[data-cancel-all]').onclick=()=>batalkanOverride({},
      {title:'Batalkan Semua Override',
        message:`Semua nilai manual dan hasil Import Nilai Rapor pada Kelas ${session.classId} · ${session.semester} · ${session.academicYear} akan dikembalikan ke hasil perhitungan otomatis terbaru. Nilai penilaian, absensi, bobot, dan KKTP tidak diubah. Rombel, semester, dan tahun pelajaran lain tidak tersentuh.`,
        confirmText:'Batalkan Semua'});
  }
  /* SATU PINTU untuk ketiga tingkat pembatalan: yang membedakan hanya sasarannya. Seluruhnya
     memanggil layanan yang sama, sehingga hasilnya tidak mungkin berbeda antar tingkat. */
  async function batalkanOverride(target,dialog){
    if(!await confirmDialog(dialog))return;
    try{
      const hasil=cancelManualReportOverrides(session,target);
      drawManual();
      if(!hasil.clearedCount){toast('Tidak ada override yang perlu dibatalkan.','warning');return;}
      const catatan=[`${hasil.clearedCount} nilai kembali memakai perhitungan otomatis terbaru`];
      if(hasil.descriptionCount)catatan.push(`${hasil.descriptionCount} deskripsi diselaraskan`);
      toast(catatan.join(' · '));
    }catch(error){toast(error.message,'error');}
  }
  function bindCancelButtons(){
    const nama=id=>calculateReportSheet(session,subjectId).find(row=>row.studentId===id)?.studentName||'siswa ini';
    const mapel=subjects.find(subject=>subject.id===subjectId)?.name||'';
    view.querySelectorAll('[data-cancel-one]').forEach(button=>button.onclick=()=>batalkanOverride(
      {subjectId,studentId:button.dataset.id},
      {title:'Batalkan Override',
        message:`Nilai rapor ${nama(button.dataset.id)} pada mata pelajaran ${mapel} akan dikembalikan ke hasil perhitungan otomatis terbaru. Mata pelajaran lain dan siswa lain tidak berubah.`,
        confirmText:'Batalkan'}));
    view.querySelectorAll('[data-cancel-student]').forEach(button=>button.onclick=()=>batalkanOverride(
      {studentId:button.dataset.id},
      {title:'Batalkan Override Semua Mapel',
        message:`Nilai manual/import untuk seluruh mata pelajaran ${nama(button.dataset.id)} akan dikembalikan ke hasil perhitungan otomatis terbaru, pada Kelas ${session.classId} · ${session.semester} · ${session.academicYear}. Siswa lain tidak berubah.`,
        confirmText:'Batalkan Semua Mapel'}));
  }
  function bindMirroredInputs(selector){view.querySelectorAll(selector).forEach(input=>input.oninput=()=>view.querySelectorAll(`${selector}[data-id="${CSS.escape(input.dataset.id)}"]`).forEach(other=>{if(other!==input)other.value=input.value;}));}
  function drawImport(){
    actions.innerHTML='';const students=listStudents(session,{classId:session.classId});view.innerHTML=`<section class="card import-report-card"><div class="placeholder-icon">${icon('upload',26)}</div><h2>Import Nilai Rapor Manual</h2><p>Unduh template berisi siswa mapel terpilih, isi kolom Nilai Manual 0–100 di samping nama siswa, lalu upload kembali untuk Preview dan Validasi. Template berupa berkas Excel (.xlsx) yang rapi; berkas CSV lama juga tetap dapat diupload. Nilai yang dikosongkan dilewati (nilai lama tetap). Data belum disimpan saat upload.</p><p class="muted" data-template-columns>Kolom template: <strong>No · Nama Siswa · NIS · NISN · Nilai Manual</strong> · Mata Pelajaran · Mapel ID · Rombel · Semester. Bila berkas yang Anda buka tidak memiliki kolom Nama Siswa, itu template lama — unduh ulang.</p><div class="actions"><button class="btn btn-light" data-template>${icon('download',17)} Download Template</button><button class="btn btn-primary" data-upload ${students.length?'':'disabled'}>${icon('upload',17)} Upload File (CSV/Excel)</button></div></section>`;
    view.querySelector('[data-template]').onclick=downloadTemplate;view.querySelector('[data-upload]').onclick=uploadCsv;
    /* v1.5.24: berkas yang dibuka dengan e-Rapor dari WhatsApp/pengelola berkas langsung diperiksa. */
    if(adaBerkasMasuk())prosesBerkas(ambilBerkasMasuk());
  }
  /* UNDUH TEMPLATE LEWAT saveFile. Tautan blob + atribut download tidak berfungsi di WebView
     Android maupun Electron Windows, sehingga tombol ini dulu tidak melakukan apa pun di
     aplikasi terpasang. saveFile memilih jalur bawaan tiap platform. */
  async function downloadTemplate(){
    try{
      const nama=reportTemplateFileName(session,subjectId);
      await saveFile({name:nama,mime:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',data:reportTemplateXlsx(session,subjectId)});
      toast(`Template Nilai Rapor (berisi Nama Siswa) disimpan sebagai ${nama}. Buka berkas dengan nama ini.`);
    }catch(error){toast(error.message,'error');}
  }
  async function uploadCsv(){
    try{
      const file=await pickFile({accept:'.csv,.xlsx,.xls,text/csv,text/comma-separated-values,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});if(!file)return;
      prosesBerkas(file);
    }
    catch(error){toast(error.message,'error');}
  }
  function prosesBerkas(file){
    if(!file)return;
    try{
      const teks=reportImportText(file);
      /* v1.5.19: berkas membawa mapelnya sendiri (kolom Mapel ID). Bila berbeda dengan pilihan
         halaman, pilihan dipindahkan ke mapel berkas - asalkan guru memegang mapel itu. */
      const mapelBerkas=mapelBerkasImport(teks);let catatan='';
      if(mapelBerkas&&mapelBerkas!==subjectId){
        const tujuan=subjects.find(subject=>subject.id===mapelBerkas);
        if(!tujuan)throw new Error(`Berkas ini template mapel "${mapelBerkas}", yang tidak termasuk mata pelajaran Anda di kelas ini. Unduh template dari mapel yang benar.`);
        subjectId=tujuan.id;root.querySelector('[data-subject]').value=subjectId;simpanMapelAktif(session,subjectId);
        catatan=`Berkas ini template ${tujuan.name}; Mata Pelajaran Aktif dipindahkan ke mapel tersebut.`;
      }
      openImportPreview(previewReportImport(session,subjectId,teks),file.name,catatan,file.lastModified,sidikBerkas(file));
    }
    catch(error){toast(error.message,'error');}
  }
  function openImportPreview(preview,fileName,catatan='',diubah=null,sidik=''){
    /* v1.5.22: waktu terakhir berkas disimpan membantu guru melihat apakah yang terpilih
       template kosong hasil unduhan (waktunya sama dengan saat unduh) atau berkas yang sudah diisi. */
    const waktu=Number.isFinite(diubah)&&diubah>0?new Date(diubah).toLocaleString('id-ID',{day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'}):'';
    const modal=el(`<div class="modal-backdrop"><div class="modal-card modal-extra-wide"><div class="modal-head"><div><h3>Preview Import Nilai Rapor</h3><p>${escapeHtml(fileName)}${waktu?` · disimpan ${escapeHtml(waktu)}`:''}${sidik?` · <span data-sidik-berkas>${escapeHtml(sidik)}</span>`:''} · ${preview.validCount} valid · ${preview.skippedCount} dikosongkan (dilewati) · ${preview.invalidCount} bermasalah</p>${catatan?`<p class="status-ok" data-catatan-mapel>${escapeHtml(catatan)}</p>`:''}${preview.rows.length&&preview.skippedCount===preview.rows.length?`<p class="status-error" data-berkas-kosong>Berkas ini belum berisi satu nilai pun — kemungkinan yang terpilih adalah template kosong hasil unduhan, bukan berkas yang sudah Anda isi. Berkas yang dikirim balik lewat WhatsApp tersimpan di folder WhatsApp Documents, bukan Download, dengan nama yang sama seperti template kosong Anda; Excel/WPS di tablet/HP juga sering menyimpan hasil isian di folder lain. Pilih berkas yang sudah terisi (atau simpan dulu dengan nama baru, mis. ditambah -TERISI) lalu upload ulang.</p>`:''}</div><button class="btn btn-light btn-icon" data-close aria-label="Tutup">${icon('x',17)}</button></div><div class="table-scroll import-preview-table"><table class="data-table"><thead><tr><th>Baris</th><th>NIS</th><th>NISN</th><th>Siswa</th><th>Nilai</th><th>Validasi</th></tr></thead><tbody>${preview.rows.map(row=>`<tr><td>${row.rowNumber}</td><td>${escapeHtml(row.nis)}</td><td>${escapeHtml(row.nisn)}</td><td>${escapeHtml(row.studentName)}</td><td>${row.score??'—'}</td><td>${row.skipped?'<span class="muted">Kosong — dilewati</span>':row.valid?'<span class="status-ok">Valid</span>':`<span class="status-error">${escapeHtml(row.errors.join(' '))}</span>`}</td></tr>`).join('')}</tbody></table></div><div class="modal-actions"><button class="btn btn-light" data-cancel>Batal</button><button class="btn btn-primary" data-commit ${preview.canCommit?'':'disabled'}>Simpan ${preview.validCount} Nilai</button></div></div></div>`);
    document.body.append(modal);const close=()=>modal.remove();modal.querySelector('[data-close]').onclick=close;modal.querySelector('[data-cancel]').onclick=close;modal.querySelector('[data-commit]').onclick=async()=>{if(!preview.canCommit||!await confirmDialog({title:'Konfirmasi Import Nilai',message:`Simpan ${preview.validCount} nilai sebagai override manual?`,confirmText:'Simpan Import'}))return;try{const {hasilSimpan:saved,deskripsi}=simpanImportNilaiDenganDeskripsi(session,preview);close();toast([`${saved.length} nilai berhasil diimport`,...ringkasanDeskripsi(deskripsi)].join(' · '),deskripsi.perluDiperiksa.length||deskripsi.gagal.length?'warning':undefined);}catch(error){toast(error.message,'error');}};
  }
  function openDescription(studentId){
    /* DESKRIPSI RAPOR BERSUMBER BUTIR CP.

       Dulu modal ini menolak terbuka selama belum ada TP aktif, lalu memaksa guru memilih dua
       TP - "capaian terbaik" dan "perlu ditingkatkan" - yang kemudian dikirim sebagai
       objectiveIds sehingga penyusun deskripsi selalu mengambil jalur TP. TP sudah TIDAK LAGI
       menjadi basis generator: tidak ada pilihan TP di sini, tidak ada objectiveIds yang
       dikirim, dan tidak ada pesan yang menyuruh guru memeriksa TP.

       Yang ditampilkan sekarang adalah Butir CP aktif mana saja yang menjadi bahan kalimat,
       supaya guru tahu persis dari mana deskripsi itu berasal. Rapor tetap satu Nilai Akhir per
       mata pelajaran; tidak ada kolom maupun pilihan Teori/Praktik di halaman ini. */
    let butir=[];
    try{butir=listCpButirForSemester(session,subjectId);}catch{butir=[];}
    const current=getReportDescription(session,subjectId,studentId);
    const student=listStudents(session,{classId:session.classId}).find(item=>item.id===studentId);
    const locked=Boolean(current?.locked);
    const daftarButir=butir.map(item=>item.name).join(', ');
    const banner=butir.length
      ? `Deskripsi disusun dari ${butir.length} Butir CP aktif: ${escapeHtml(daftarButir)}. Tingkat capaiannya mengikuti Nilai Akhir dari lima jenis penilaian — tidak ada nilai Teori atau Praktik terpisah di rapor.`
      : 'Belum ada Butir CP aktif pada mata pelajaran ini. Deskripsi disusun dari lingkup kompetensi CP mata pelajaran; aktifkan Butir CP pada menu Capaian Pembelajaran agar kalimatnya menyebut kompetensi yang benar-benar diajarkan.';
    const modal=el(`<div class="modal-backdrop"><div class="modal-card modal-wide description-modal"><div class="modal-head"><div><h3>Deskripsi Rapor</h3><p>${escapeHtml(student?.name||'')} · ${escapeHtml(subjects.find(subject=>subject.id===subjectId)?.name||'')}</p></div><button class="btn btn-light btn-icon" data-close aria-label="Tutup">${icon('x',17)}</button></div><div class="description-status">${statusBadge(Boolean(current?.text),current?.status==='LOCKED'?'Terkunci':current?.status==='EDITED'?'Diedit Guru':current?.status==='AUTO'?'Otomatis':'Belum Disimpan')}</div><div class="source-banner" data-sumber-cp>${banner}</div><div class="form-grid"><div class="field form-span-2"><label>Deskripsi</label><textarea class="input" rows="6" maxlength="1500" data-text ${locked?'disabled':''}>${escapeHtml(current?.text||'')}</textarea></div></div><div class="modal-actions"><button class="btn btn-light" data-generate ${locked?'disabled':''}>Generate</button><button class="btn btn-primary" data-save-description ${locked?'disabled':''}>Simpan</button><button class="btn btn-warning" data-lock ${locked?'disabled':''}>Kunci</button></div></div></div>`);
    document.body.append(modal);const close=()=>modal.remove();modal.querySelector('[data-close]').onclick=close;
    /* Tidak ada objectiveIds yang dikirim: penyusun deskripsi memakai jalur CP/Butir CP. */
    const values=()=>({text:modal.querySelector('[data-text]').value});
    modal.querySelector('[data-generate]').onclick=()=>{try{modal.querySelector('[data-text]').value=generateReportDescription(session,subjectId,studentId,{}).text;toast('Deskripsi otomatis berhasil dibuat.');}catch(error){toast(error.message,'error');}};
    modal.querySelector('[data-save-description]').onclick=()=>{try{saveReportDescription(session,subjectId,studentId,values());close();drawAutomatic();toast('Deskripsi rapor berhasil disimpan.');}catch(error){toast(error.message,'error');}};
    modal.querySelector('[data-lock]').onclick=async()=>{if(!await confirmDialog({title:'Kunci Deskripsi',message:'Deskripsi yang terkunci tidak dapat diedit lagi.',confirmText:'Kunci'}))return;try{lockReportDescription(session,subjectId,studentId);close();drawAutomatic();toast('Deskripsi berhasil dikunci.');}catch(error){toast(error.message,'error');}};
  }
  root.querySelectorAll('[data-tab]').forEach(button=>button.onclick=()=>{tab=button.dataset.tab;draw();});root.querySelector('[data-subject]').onchange=event=>{subjectId=event.target.value;simpanMapelAktif(session,subjectId);draw();};draw();return root;
}

const SAVED_MODES=Object.freeze({
  scores:{title:'Cek Nilai Rapor',lead:'Nilai Rapor tersimpan per siswa mengikuti Mapping Mata Pelajaran aktif.'},
  descriptions:{title:'Cek Deskripsi Rapor',lead:'Deskripsi rapor tersimpan per siswa mengikuti Mapping Mata Pelajaran aktif.'}
});

export function renderSavedScores(session,mode='scores'){
  const tampilan=Object.hasOwn(SAVED_MODES,mode)?mode:'scores';const halaman=SAVED_MODES[tampilan];
  const subjects=listActiveSubjects(session);let subjectId='ALL';const root=el(`<div><div class="page-head"><div><h1>${escapeHtml(halaman.title)}</h1><p>${escapeHtml(halaman.lead)}</p></div></div><section class="card module-filter"><div class="field compact-field"><label for="savedSubject">Mata Pelajaran</label><select class="input" id="savedSubject" data-subject><option value="ALL">Semua Mapel Aktif</option>${subjectOptions(subjects,'')}</select></div><div class="scope-note">Kelas ${escapeHtml(session.classId)}<span>${escapeHtml(session.semester)} · ${escapeHtml(session.academicYear)}</span></div></section><div data-list></div></div>`);const host=root.querySelector('[data-list]');
  /* v1.5.34: nilai tersimpan bisa memuat mapel di luar tugas guru atau yang sudah nonaktif. KKTP mapel
     itu tidak boleh diminta (layanan menolaknya dan seluruh halaman gagal terbuka). Guru Mapel hanya
     melihat mapel tugasnya; wali kelas tetap melihat semua nilai yang tersimpan di rombelnya. */
  const mapelTugas=new Set(subjects.map(item=>item.id));
  const kktpBaris=row=>row.score?.kktp??(mapelTugas.has(row.subject.id)?getAssessmentSettings(session,row.subject.id).kktp:'—');
  function draw(){const all=visibleStoredReportRows(getStoredReportRows(session)).filter(row=>session.guruMapel!==true||mapelTugas.has(row.subject.id));const rows=all.filter(row=>subjectId==='ALL'||row.subject.id===subjectId);if(!rows.length){host.innerHTML='<section class="card empty-state"><h3>Belum ada data untuk ditampilkan</h3><p>Pastikan Data Siswa dan Mapping Mata Pelajaran tersedia.</p></section>';return;}host.innerHTML=`<section class="card saved-table-card"><div class="table-scroll"><table class="data-table saved-report-table"><thead><tr><th>Siswa</th><th>Mapel</th>${tampilan==='scores'?'<th>Nilai Akhir</th><th>KKTP</th><th>Ketuntasan</th>':'<th>Deskripsi</th>'}<th>Status</th></tr></thead><tbody>${rows.map(row=>`<tr><td><strong>${escapeHtml(row.student.name)}</strong><span>${escapeHtml(row.student.nis)}</span></td><td>${escapeHtml(row.subject.name)}</td>${tampilan==='scores'?`<td><strong>${row.score?.finalScore??'—'}</strong>${row.score?.isManualOverride?'<span>Override Manual</span>':''}</td><td>${kktpBaris(row)}</td><td>${escapeHtml(row.score?.masteryStatus||'—')}</td>`:`<td><span class="description-cell">${escapeHtml(row.description?.text||'Belum ada deskripsi')}</span></td>`}<td>${statusBadge(row.complete,row.complete?'Lengkap':'Belum Lengkap')}</td></tr>`).join('')}</tbody></table></div></section><div class="saved-card-list">${rows.map(row=>`<article class="card saved-mobile-card"><div class="student-card-head"><div><h3>${escapeHtml(row.student.name)}</h3><p>${escapeHtml(row.subject.name)}</p></div>${statusBadge(row.complete,row.complete?'Lengkap':'Belum Lengkap')}</div><div class="report-result-grid"><span><b>Nilai Akhir</b>${row.score?.finalScore??'—'}</span><span><b>KKTP</b>${kktpBaris(row)}</span><span><b>Ketuntasan</b>${escapeHtml(row.score?.masteryStatus||'—')}</span><span><b>Deskripsi</b>${row.description?.status==='LOCKED'?'Terkunci':row.description?.text?'Tersimpan':'Belum ada'}</span></div><p class="saved-description">${escapeHtml(row.description?.text||'Belum ada deskripsi.')}</p></article>`).join('')}</div>`;}
  /* HAPUS SEMUA (v1.5.11), seperti menu Nilai Tersimpan e-Rapor Kemendikbud: menghapus nilai
     (atau deskripsi) tersimpan SATU mapel pada rombel, semester, dan tahun aktif. Deskripsi yang
     dikunci tidak ikut terhapus. Tombol hanya aktif bila satu mapel dipilih. */
  const head=root.querySelector('.page-head');
  const hapus=el(`<div class="actions"><button class="btn btn-light" data-hapus-semua disabled title="Pilih satu mata pelajaran terlebih dahulu">${icon('trash',17)} Hapus Semua</button></div>`);
  head.append(hapus);
  const tombolHapus=hapus.querySelector('[data-hapus-semua]');
  tombolHapus.onclick=async()=>{
    if(subjectId==='ALL')return;
    const nama=subjects.find(item=>item.id===subjectId)?.name||subjectId;
    const apa=tampilan==='scores'?'nilai rapor':'deskripsi rapor';
    if(!await confirmDialog({title:`Hapus Semua ${tampilan==='scores'?'Nilai':'Deskripsi'}`,
      message:`Seluruh ${apa} tersimpan mapel ${nama} pada Kelas ${session.classId} · ${session.semester} · ${session.academicYear} akan dihapus. ${tampilan==='scores'?'Nilai penilaian harian tidak terhapus; nilai rapor dapat dihitung atau diisi ulang.':'Deskripsi yang dikunci tidak ikut terhapus.'} Tindakan ini tidak dapat dibatalkan.`,
      confirmText:'Hapus Semua'}))return;
    try{
      const hasil=tampilan==='scores'?hapusNilaiTersimpanMapel(session,subjectId):hapusDeskripsiTersimpanMapel(session,subjectId);
      draw();
      toast(`${hasil.dihapus} ${apa} dihapus${hasil.terkunci?` · ${hasil.terkunci} terkunci tidak dihapus`:''}`);
    }catch(error){toast(error.message,'error');}
  };
  const aturTombol=()=>{tombolHapus.disabled=subjectId==='ALL';tombolHapus.title=subjectId==='ALL'?'Pilih satu mata pelajaran terlebih dahulu':'';};
  root.querySelector('[data-subject]').onchange=event=>{subjectId=event.target.value;aturTombol();draw();};draw();return root;
}

const ASSESSMENT_CHECK_MODES=Object.freeze({
  status:{title:'Status Penilaian',lead:'Periksa kelengkapan nilai dan deskripsi per mata pelajaran aktif.'},
  achievement:{title:'Capaian Nilai Rapor',lead:'Rata-rata, nilai tertinggi, dan nilai terendah per mata pelajaran aktif.'},
  graph:{title:'Grafik Nilai Rapor',lead:'Ringkasan digital kelengkapan dan rata-rata Nilai Rapor tersimpan.'}
});

function assessmentOverall(summaries){return summaries.length?Math.round(summaries.reduce((sum,item)=>sum+item.percentage,0)/summaries.length):0;}

export function renderAssessmentCheck(session,mode='status'){
  const tampilan=Object.hasOwn(ASSESSMENT_CHECK_MODES,mode)?mode:'status';const halaman=ASSESSMENT_CHECK_MODES[tampilan];
  /* v1.5.14: guru mapel mengajar banyak rombel, jadi Status Penilaian berupa satu tabel seperti
     akun guru bidang e-Rapor Kemendikbud. */
  if(tampilan==='status'&&session?.guruMapel===true){
    const baris=statusPenilaianGuruMapel(session);const sel=(n,s)=>`<span class="badge ${n>=s&&s?'badge-b':'badge-a'}">${n}/${s}</span>`;
    return el(`<div><div class="page-head"><div><h1>${escapeHtml(halaman.title)}</h1><p>Kelengkapan nilai rapor dan deskripsi setiap mata pelajaran di setiap rombel yang Anda ajar.</p></div></div><section class="card wide-table-card"><div class="table-scroll"><table class="data-table" data-status-guru-mapel><thead><tr><th>No</th><th>Nama Mapel</th><th>Rombel</th><th>Nilai Rapor</th><th>Deskripsi</th></tr></thead><tbody>${baris.length?baris.map(item=>`<tr><td>${item.no}</td><td><strong>${escapeHtml(item.mapel)}</strong></td><td>Kelas ${escapeHtml(item.classId)}</td><td>${sel(item.nilai,item.siswa)}</td><td>${sel(item.deskripsi,item.siswa)}</td></tr>`).join(''):'<tr><td colspan="5">Belum ada mata pelajaran yang ditugaskan.</td></tr>'}</tbody></table></div></section></div>`);
  }
  let selectedId=listActiveSubjects(session)[0]?.id||'';const root=el(`<div><div class="page-head"><div><h1>${escapeHtml(halaman.title)}</h1><p>${escapeHtml(halaman.lead)}</p></div></div><section class="card completion-gauge-row" data-gauge></section><div data-subjects></div><section class="card missing-card" data-missing></section></div>`);const subjectsHost=root.querySelector('[data-subjects]');const missingHost=root.querySelector('[data-missing]');
  if(tampilan!=='status'){
    const summaries=getCompletionSummary(session);
    const statistik=getReportStatistics(session);
    missingHost.classList.add('hidden');
    if(tampilan==='graph'){
      root.querySelector('[data-gauge]').innerHTML=`${digitalGauge(assessmentOverall(summaries),{label:'Kelengkapan',tone:'green',caption:'Nilai dan deskripsi'})}${digitalGauge(statistik.overall.average??0,{label:'Rata-rata',tone:'blue',caption:`${statistik.overall.count} nilai tersimpan`})}`;
      subjectsHost.innerHTML='';
      return root;
    }
    root.querySelector('[data-gauge]').innerHTML=digitalGauge(statistik.overall.average??0,{label:'Rata-rata',tone:'blue',caption:`${statistik.overall.count} nilai tersimpan`});
    subjectsHost.innerHTML=statistik.subjects.length?`<section class="card wide-table-card"><div class="table-scroll"><table class="data-table"><thead><tr><th>Mata Pelajaran</th><th>Nilai Tersimpan</th><th>Rata-rata</th><th>Tertinggi</th><th>Terendah</th></tr></thead><tbody>${statistik.subjects.map(item=>`<tr><td><strong>${escapeHtml(item.subject.name)}</strong></td><td>${item.count}</td><td><strong>${item.count?item.average:'—'}</strong></td><td>${item.count?item.highest:'—'}</td><td>${item.count?item.lowest:'—'}</td></tr>`).join('')}</tbody></table></div></section>`:'<section class="card empty-state"><h3>Tidak ada mata pelajaran aktif</h3></section>';
    return root;
  }
  function draw(){const summaries=getCompletionSummary(session);if(!summaries.length){subjectsHost.innerHTML='<section class="card empty-state"><h3>Tidak ada mata pelajaran aktif</h3></section>';missingHost.classList.add('hidden');return;}if(!summaries.some(item=>item.subject.id===selectedId))selectedId=summaries[0].subject.id;subjectsHost.innerHTML=`<div class="completion-grid">${summaries.map(item=>`<button class="card completion-subject ${item.subject.id===selectedId?'selected':''}" data-id="${escapeHtml(item.subject.id)}"><div class="completion-head"><strong>${escapeHtml(item.subject.name)}</strong>${statusBadge(item.status==='COMPLETE',item.status==='COMPLETE'?'Lengkap':'Belum Lengkap')}</div><div class="completion-numbers"><span><b>${item.scoreComplete}/${item.studentCount}</b>Nilai lengkap</span><span><b>${item.descriptionComplete}/${item.studentCount}</b>Deskripsi lengkap</span><span><b>${item.percentage}%</b>Persentase</span></div><div class="bar"><span style="width:${item.percentage}%"></span></div></button>`).join('')}</div>`;subjectsHost.querySelectorAll('[data-id]').forEach(button=>button.onclick=()=>{selectedId=button.dataset.id;draw();});const selected=summaries.find(item=>item.subject.id===selectedId);missingHost.classList.remove('hidden');missingHost.innerHTML=`<div class="section-head"><div><h3>Siswa Belum Lengkap</h3><p>${escapeHtml(selected.subject.name)}</p></div><span class="badge badge-a">${selected.missing.length} siswa</span></div>${selected.missing.length?`<div class="missing-list">${selected.missing.map(item=>`<div><strong>${escapeHtml(item.student.name)}</strong><span>${[item.missingScore?'Nilai rapor':'',item.missingDescription?'Deskripsi':''].filter(Boolean).join(' & ')}</span></div>`).join('')}</div>`:'<div class="empty-inline">Seluruh siswa sudah memiliki nilai dan deskripsi.</div>'}`;}
  draw();root.querySelector('[data-gauge]').innerHTML=digitalGauge(assessmentOverall(getCompletionSummary(session)),{label:'Kelengkapan',tone:'green',caption:'Nilai dan deskripsi'});return root;
}
