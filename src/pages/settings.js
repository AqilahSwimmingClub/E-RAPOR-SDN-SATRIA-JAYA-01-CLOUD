import { getSubjectMapping, saveSubjectMapping, resetSubjectMapping, loadDb } from '../services/storage.js';
import { backupFilename, buildBackup, parseBackupText, summarizeBackup, restoreBackup, validateBackupForSession } from '../services/backup.js';
import { lockBackup, lockedBackupFilename, readBackupFile } from '../services/backup-lock.js';
import { changeOwnPassword, regenerateAdminRecoveryCode } from '../services/auth.js';
import { getPrintSettings, savePrintSettings } from '../services/print-settings.js';
import { createRecoverySnapshot, listRecoverySnapshots, previewRecoverySnapshot, restoreRecoverySnapshot } from '../services/snapshots.js';
import { getApplicationInfo } from '../services/migrations.js';
import { BUILD_TAG } from '../data/version.js';
import { canReorderSubject, normalizeMappingOrder, reorderSubject } from '../services/mapping.js';
import { icon } from '../ui/icons.js';
import { el, toast, confirmDialog, escapeHtml } from '../ui/dom.js';
import { pickFile, saveFile } from '../services/file-io.js';

function aboutApplicationCard(){
  const info=getApplicationInfo();
  /* Penanda build sementara ditaruh paling atas pada kartu Tentang Aplikasi. Bila baris ini
     tidak terlihat, aplikasi yang sedang dibuka bukan hasil build terbaru. */
  return el(`<section class="card" style="margin-top:16px"><h3>Tentang Aplikasi</h3><p class="muted" style="font-size:13px">Identitas versi instalasi dan format data lokal.</p><div class="build-verification" data-build-tag>BUILD VERIFIKASI: ${escapeHtml(BUILD_TAG)}</div><div class="preview-grid"><div class="preview-item"><span>Aplikasi</span><strong>${escapeHtml(info.name)}</strong></div><div class="preview-item"><span>Versi</span><strong>${escapeHtml(info.versionName)}</strong></div><div class="preview-item"><span>versionCode</span><strong>${info.versionCode}</strong></div><div class="preview-item"><span>schemaVersion</span><strong>${info.schemaVersion}</strong></div></div></section>`);
}

export function renderSubjectMapping(session){
  let mapping=normalizeMappingOrder(getSubjectMapping(session));
  const root=el(`<div><div class="page-head"><div><h1>Mapping Mata Pelajaran</h1><p>Atur urutan mapel untuk Penilaian, Rapor, Leger, dan Transkrip.</p></div><div class="actions"><button class="btn btn-light" data-reset>${icon('rotate',17)} Reset Default</button><button class="btn btn-primary" data-save>${icon('save',17)} Simpan Mapping</button></div></div><div data-list></div></div>`);
  const listHost=root.querySelector('[data-list]');

  /* SATU DAFTAR MAPEL, tanpa sekat kelompok.

     Sampai 1.3.1 halaman ini dibagi menjadi dua kartu - Kelompok A dan Kelompok B - dan tiap
     kartu menomori mapelnya sendiri mulai dari 1. Admin karena itu tidak pernah melihat urutan
     yang sebenarnya, dan nomor yang tampil di sini tidak sama dengan urutan pada Rapor.

     Sekarang seluruh mapel berdiri dalam satu daftar bernomor 1..N. Admin cukup menentukan
     dua hal: URUTAN dan AKTIF/NONAKTIF. */
  function draw(){
    const aktif=mapping.filter(item=>item.active).length;
    listHost.innerHTML=`<section class="card"><div class="mapping-header"><h3>Daftar Mata Pelajaran</h3><span class="badge badge-active">${aktif} dari ${mapping.length} aktif</span></div><p class="mapping-note">Nomor urut di bawah ini dipakai apa adanya oleh Penilaian, Intrakurikuler, Rapor, Leger, dan Transkrip.</p><div class="mapping-list">${mapping.map(item=>subjectRow(item)).join('')}</div></section>`;
    bindRows();
  }
  function subjectRow(item){
    return `<div class="subject-row" data-id="${item.id}">
      <div class="order-actions"><button class="btn btn-light btn-icon" data-up title="Naik" ${canReorderSubject(mapping,item.id,-1)?'':'disabled'}>${icon('arrowUp',15)}</button><button class="btn btn-light btn-icon" data-down title="Turun" ${canReorderSubject(mapping,item.id,1)?'':'disabled'}>${icon('arrowDown',15)}</button></div>
      <div class="subject-order" aria-hidden="true">${item.order}.</div>
      <div class="subject-text"><div class="subject-name">${escapeHtml(item.name)}</div>${item.parent?`<div class="subject-parent">${escapeHtml(item.parent)}</div>`:''}</div>
      <label class="switch"><input type="checkbox" data-active ${item.active?'checked':''}/> Aktif</label>
    </div>`;
  }
  function bindRows(){
    listHost.querySelectorAll('[data-id]').forEach(row=>{
      const id=row.dataset.id;
      row.querySelector('[data-up]').onclick=()=>move(id,-1);
      row.querySelector('[data-down]').onclick=()=>move(id,1);
      row.querySelector('[data-active]').onchange=e=>{mapping=mapping.map(x=>x.id===id?{...x,active:e.target.checked}:x);draw()};
    });
  }
  function move(id,dir){
    mapping=reorderSubject(mapping,id,dir);draw();
  }
  root.querySelector('[data-save]').onclick=()=>{saveSubjectMapping(session,mapping);toast('Mapping mata pelajaran berhasil disimpan.');};
  root.querySelector('[data-reset]').onclick=async()=>{
    if(await confirmDialog({title:'Reset Mapping',message:'Kembalikan seluruh urutan dan status mata pelajaran ke mapping default?',confirmText:'Reset'})){
      resetSubjectMapping(session);mapping=normalizeMappingOrder(getSubjectMapping(session));draw();toast('Mapping dikembalikan ke master mata pelajaran.','warning');
    }
  };
  draw();return root;
}

export function renderBackupRestore(session){
  let parsedPayload=null;
  const db=loadDb();
  const root=el(`<div><div class="page-head"><div><h1>Backup & Restore</h1><p>Cadangkan seluruh data lokal dan pulihkan dengan validasi sebelum menimpa data.</p></div></div>
    <div class="backup-layout">
      <section class="card"><h3>Download Backup</h3><p class="muted" style="font-size:12.5px;line-height:1.55">Backup mencakup data siswa, absensi, mapping mapel, bobot, KKTP, TP, nilai, deskripsi, ekskul, catatan wali kelas, kenaikan kelas, transkrip, semester, dan pengaturan.</p><div style="background:var(--soft);padding:12px;border-radius:10px;margin:14px 0;font-size:12px"><strong>Data diperbarui:</strong><br>${new Date(db.updatedAt).toLocaleString('id-ID')}</div><button class="btn btn-primary" data-download>${icon('download',17)} Download Backup</button></section>
      <section class="card"><h3>Input Restore</h3><div class="dropzone"><div style="color:var(--maroon);display:flex;justify-content:center;margin-bottom:8px">${icon('upload',28)}</div><strong>Pilih file .erapor</strong><p class="muted" style="font-size:11.5px">File akan divalidasi dan ditampilkan preview sebelum restore. File cadangan lama (.backup.json) tetap bisa dipulihkan.</p><input type="file" accept="application/json,.json" data-file /></div><div data-preview></div></section>
    </div>
    <section class="card recovery-section"><div class="section-head"><div><h3>Snapshot Pemulihan</h3><p>Snapshot lokal tersimpan sebelum restore dan dapat dibuat manual.</p></div><button class="btn btn-light" data-create-snapshot>${icon('save',16)} Buat Snapshot</button></div><div data-snapshots></div></section></div>`);
  /* Cadangan diunduh terkunci dan dipadatkan (.erapor), seperti e-Rapor resmi: tidak dapat
     dibaca atau diubah di luar aplikasi. */
  root.querySelector('[data-download]').onclick=async()=>{try{await saveFile({name:lockedBackupFilename(backupFilename(session)),mime:'application/octet-stream',data:await lockBackup(buildBackup(session))});toast('File backup terkunci berhasil dibuat dan disimpan.');}catch(error){toast(error.message,'error');}};
  const input=root.querySelector('[data-file]'), preview=root.querySelector('[data-preview]');
  const fileButton=el(`<button class="btn btn-light" type="button">${icon('upload',16)} Pilih File Backup</button>`);input.replaceWith(fileButton);
  fileButton.onclick=async()=>{
    const file=await pickFile({accept:'.erapor,.json,.backup.json,application/json'});if(!file)return;parsedPayload=null;preview.innerHTML='';
    try{
      parsedPayload=await readBackupFile(file);validateBackupForSession(parsedPayload,session);const s=summarizeBackup(parsedPayload);
      /* Preview memperlihatkan isi berkas lebih dulu; database baru diubah setelah guru menekan
         Restore dan mengonfirmasi. */
      preview.innerHTML=`<div class="backup-preview"><h3 style="margin-bottom:10px">Preview Backup</h3><div class="preview-grid"><div class="preview-item"><span>Tanggal backup</span><strong>${escapeHtml(new Date(s.exportedAt).toLocaleString('id-ID'))}</strong></div><div class="preview-item"><span>Versi aplikasi</span><strong>${escapeHtml(String(s.appVersion))} · schema ${escapeHtml(String(s.schemaVersion))}</strong></div><div class="preview-item"><span>Kelas</span><strong>${escapeHtml(s.classId)}</strong></div><div class="preview-item"><span>Semester</span><strong>${escapeHtml(s.semester)}</strong></div><div class="preview-item"><span>Tahun Pelajaran</span><strong>${escapeHtml(s.academicYear)}</strong></div><div class="preview-item"><span>Data Siswa</span><strong>${s.students}</strong></div><div class="preview-item"><span>Nilai Penilaian</span><strong>${s.assessmentScores}</strong></div><div class="preview-item"><span>Nilai Rapor</span><strong>${s.reportScores}</strong></div><div class="preview-item"><span>Deskripsi</span><strong>${s.descriptions}</strong></div><div class="preview-item"><span>Absensi</span><strong>${s.attendance}</strong></div><div class="preview-item"><span>Tujuan Pembelajaran</span><strong>${s.objectives}</strong></div><div class="preview-item"><span>Bobot &amp; KKTP</span><strong>${s.weights}</strong></div><div class="preview-item"><span>Mapping</span><strong>${s.mappings}</strong></div><div class="preview-item"><span>Ekstrakurikuler</span><strong>${s.extracurricular}</strong></div><div class="preview-item"><span>Kokurikuler</span><strong>${s.cocurricular}</strong></div><div class="preview-item"><span>Sikap</span><strong>${s.attitudes}</strong></div><div class="preview-item"><span>Catatan Wali Kelas</span><strong>${s.homeroomNotes}</strong></div></div><div class="modal-actions" style="margin-top:12px"><button class="btn btn-light" data-cancel-restore>Batalkan</button><button class="btn btn-danger" data-restore>Restore Data</button></div></div>`;
      preview.querySelector('[data-cancel-restore]').onclick=()=>{parsedPayload=null;preview.innerHTML='';};
      preview.querySelector('[data-restore]').onclick=doRestore;
    }catch(ex){preview.innerHTML=`<div class="login-error" style="margin-top:12px">${escapeHtml(ex.message)}</div>`;toast(ex.message,'error');}
  };
  async function doRestore(){
    if(!parsedPayload)return;
    const ok=await confirmDialog({title:'Konfirmasi Restore',message:'Restore akan mengganti data lokal saat ini. Pastikan Anda sudah mengunduh backup terbaru sebelum melanjutkan.',confirmText:'Restore Sekarang',danger:true});
    if(!ok)return;
    createRecoverySnapshot(session,'Otomatis sebelum restore file');
    restoreBackup(parsedPayload,session);toast('Restore berhasil. Data lokal telah dipulihkan.');setTimeout(()=>location.reload(),800);
  }
  const snapshotsHost=root.querySelector('[data-snapshots]');
  function drawSnapshots(){
    const snapshots=listRecoverySnapshots(session);
    snapshotsHost.innerHTML=snapshots.length?`<div class="snapshot-list">${snapshots.map((item,index)=>`<article class="snapshot-item"><div><strong>${index===0?'Snapshot Terakhir':'Snapshot Pemulihan'}</strong><span>${new Date(item.createdAt).toLocaleString('id-ID')} · ${escapeHtml(item.reason)}</span></div><div class="actions"><button class="btn btn-light" data-snapshot-preview="${item.id}">Preview</button><button class="btn btn-light" data-snapshot-restore="${item.id}">Pulihkan</button></div></article>`).join('')}</div>`:'<div class="empty-inline">Belum ada snapshot pemulihan untuk scope akun ini.</div>';
    snapshotsHost.querySelectorAll('[data-snapshot-preview]').forEach(button=>button.onclick=()=>showSnapshotPreview(button.dataset.snapshotPreview));
    snapshotsHost.querySelectorAll('[data-snapshot-restore]').forEach(button=>button.onclick=()=>restoreSnapshot(button.dataset.snapshotRestore));
  }
  function showSnapshotPreview(snapshotId){
    try{const summary=previewRecoverySnapshot(session,snapshotId);const modal=el(`<div class="modal-backdrop"><div class="modal-card"><div class="modal-head"><div><h3>Preview Snapshot</h3><p>${escapeHtml(summary.reason)}</p></div><button class="btn btn-light btn-icon" data-close>${icon('x',17)}</button></div><div class="preview-grid"><div class="preview-item"><span>Dibuat</span><strong>${new Date(summary.createdAt).toLocaleString('id-ID')}</strong></div><div class="preview-item"><span>Kelas</span><strong>${escapeHtml(summary.classId)}</strong></div><div class="preview-item"><span>Semester</span><strong>${escapeHtml(summary.semester)}</strong></div><div class="preview-item"><span>Siswa</span><strong>${summary.students}</strong></div><div class="preview-item"><span>Nilai</span><strong>${summary.scores}</strong></div><div class="preview-item"><span>Mapping</span><strong>${summary.mappings}</strong></div></div><div class="modal-actions"><button class="btn btn-primary" data-ok>Tutup</button></div></div></div>`);document.body.append(modal);const close=()=>modal.remove();modal.querySelector('[data-close]').onclick=close;modal.querySelector('[data-ok]').onclick=close;}catch(error){toast(error.message,'error');}
  }
  async function restoreSnapshot(snapshotId){
    if(!await confirmDialog({title:'Pulihkan Snapshot',message:'Data saat ini akan diganti oleh snapshot terpilih. Snapshot pengaman baru dibuat lebih dahulu.',confirmText:'Pulihkan',danger:true}))return;
    try{restoreRecoverySnapshot(session,snapshotId);toast('Snapshot berhasil dipulihkan.');setTimeout(()=>location.reload(),800);}catch(error){toast(error.message,'error');}
  }
  root.querySelector('[data-create-snapshot]').onclick=()=>{createRecoverySnapshot(session,'Snapshot manual');drawSnapshots();toast('Snapshot pemulihan berhasil dibuat.');};
  drawSnapshots();
  root.append(aboutApplicationCard());
  return root;
}

export function renderAccountSettings(session){
  const root=el(`<div><div class="page-head"><div><h1>Pengaturan Akun</h1><p>Pengaturan keamanan akun ${session.role==='admin'?'Admin':session.guruMapel?`Guru Mapel ${session.userName||''}`:`Guru Kelas ${session.classId}`}.</p></div></div><section class="card" style="max-width:720px"><h3>Ubah Password</h3><p class="muted" style="font-size:13px;line-height:1.6">Password disimpan sebagai salted hash PBKDF2. Setelah diubah, gunakan password baru pada login berikutnya.</p>${session.mustChangePassword?'<div class="source-banner warning-banner">Password sementara masih aktif. Segera ubah password Anda.</div>':''}<form class="account-password-form"><div class="field"><label>Password Saat Ini</label><input class="input" type="password" autocomplete="current-password" required data-current /></div><div class="field"><label>Password Baru</label><input class="input" type="password" autocomplete="new-password" required minlength="8" data-new /></div><div class="field"><label>Konfirmasi Password Baru</label><input class="input" type="password" autocomplete="new-password" required minlength="8" data-confirm /></div><button class="btn btn-primary" type="submit">${icon('save',16)} Simpan Password</button></form></section></div>`);
  /* Identitas dokumen milik wali kelas; akun Guru Mapel hanya mengubah password-nya sendiri. */
  if(session.role==='teacher'&&!session.guruMapel){const settings=getPrintSettings(session);const section=el(`<section class="card" style="max-width:720px;margin-bottom:16px"><h3>Identitas & Tanggal Dokumen</h3><p class="muted">Dipakai otomatis pada area tanda tangan rapor, leger, dan transkrip.</p><form data-print-settings><div class="form-grid"><div class="field"><label>Nama Kepala Sekolah</label><input class="input" name="principalName" value="${escapeHtml(settings.principalName)}" required/></div><div class="field"><label>NIP Kepala Sekolah</label><input class="input" name="principalNip" value="${escapeHtml(settings.principalNip)}" required/></div><div class="field"><label>Nama Guru/Wali Kelas</label><input class="input" name="teacherName" value="${escapeHtml(settings.teacherName)}" required/></div><div class="field"><label>NIP Guru</label><input class="input" name="teacherNip" value="${escapeHtml(settings.teacherNip)}"/></div><div class="field"><label>Kota</label><input class="input" name="city" value="${escapeHtml(settings.city||'')}" placeholder="Nama kota/kabupaten"/></div><div class="field"><label>Tanggal Cetak</label><input class="input" type="date" name="printDate" value="${escapeHtml(settings.printDate||'')}"/></div></div><button class="btn btn-primary" type="submit">${icon('save',16)} Simpan Identitas Dokumen</button></form></section>`);root.querySelector('.card').before(section);section.querySelector('form').onsubmit=event=>{event.preventDefault();try{const form=event.currentTarget;const saved=savePrintSettings(session,Object.fromEntries(new FormData(form)));toast(saved.printDateLabel?`Pengaturan tersimpan: ${saved.printDateLabel}`:'Pengaturan dokumen berhasil disimpan.');}catch(error){toast(error.message,'error');}};}
  root.querySelector('.account-password-form').onsubmit=async event=>{event.preventDefault();const current=root.querySelector('[data-current]').value,next=root.querySelector('[data-new]').value,confirmation=root.querySelector('[data-confirm]').value;if(next!==confirmation){toast('Konfirmasi password baru tidak sama.','error');return;}const button=event.currentTarget.querySelector('[type="submit"]');button.disabled=true;try{await changeOwnPassword(session,current,next);event.target.reset();toast('Password berhasil diubah.');}catch(error){toast(error.message,'error');}finally{button.disabled=false;}};
  /* Kode recovery Admin dapat dibuat ulang kapan saja selama Admin masih ingat password-nya,
     sehingga kertas catatan yang hilang tidak berakhir dengan Admin terkunci setahun kemudian. */
  if(session.role==='admin'){
    const kartu=el(`<section class="card" style="max-width:720px;margin-top:16px"><h3>Kode Recovery Admin</h3><p class="muted" style="font-size:13px;line-height:1.6">Kode recovery dipakai bila Anda lupa password Admin. Bila catatan kode lama hilang, buat kode baru di sini lalu simpan di tempat aman (tulis di buku, foto, atau simpan di WhatsApp pribadi). Kode lama otomatis tidak berlaku.</p><form class="account-recovery-form"><div class="field"><label>Password Saat Ini</label><input class="input" type="password" autocomplete="current-password" required data-recovery-current /></div><button class="btn btn-light" type="submit">${icon('rotate',16)} Buat Kode Recovery Baru</button></form></section>`);
    kartu.querySelector('form').onsubmit=async event=>{
      event.preventDefault();
      const input=kartu.querySelector('[data-recovery-current]');
      try{
        const {recoveryCode}=await regenerateAdminRecoveryCode(session,input.value);
        input.value='';
        const modal=el(`<div class="modal-backdrop"><div class="modal-card"><h3>Kode Recovery Admin Baru</h3><p>Simpan kode ini sekarang di tempat aman. Kode hanya ditampilkan sekali dan kode lama sudah tidak berlaku.</p><div class="recovery-code" style="user-select:all">${escapeHtml(recoveryCode)}</div><div class="modal-actions"><button class="btn btn-primary" data-close>Saya Sudah Menyimpan</button></div></div></div>`);
        document.body.append(modal);modal.querySelector('[data-close]').onclick=()=>modal.remove();
        toast('Kode recovery Admin baru berhasil dibuat.');
      }catch(error){toast(error.message,'error');}
    };
    root.append(kartu);
  }
  root.append(aboutApplicationCard());
  return root;
}
