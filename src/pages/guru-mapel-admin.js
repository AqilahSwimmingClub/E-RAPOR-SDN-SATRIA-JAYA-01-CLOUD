import { CLASSES } from '../data/constants.js';
import { assignableSubjects } from '../services/teacher-assignments.js';
import { listGuruMapel, resetPasswordGuruMapel, setGuruMapelAktif, setTugasGuruMapel, tambahGuruMapel,
  terapkanUsulanGuruMapel, ubahIdentitasGuruMapel, usulanGuruMapelDapodik } from '../services/guru-mapel.js';
import { confirmDialog, el, escapeHtml, toast } from '../ui/dom.js';
import { icon } from '../ui/icons.js';

/* AKUN GURU MAPEL di halaman Akun Guru & Penugasan (v1.5.9).
   Padanan Data Pembelajaran e-Rapor Kemendikbud: satu akun per guru bidang, lalu Admin
   mencentang mapel di setiap rombel yang diajarnya. */

const ringkasTugas=tugas=>tugas.length
  ?tugas.map(item=>`<span class="badge badge-a" title="${escapeHtml(item.subjects.map(m=>m.name).join(', '))}">${escapeHtml(item.classId)}: ${escapeHtml(item.subjects.map(m=>m.name).join(', '))}</span>`).join(' ')
  :'<span class="badge badge-inactive">Belum ada tugas</span>';

function tampilkanPassword(judul,baris){
  const modal=el(`<div class="modal-backdrop"><div class="modal-card"><h3>${escapeHtml(judul)}</h3>
    <p>Sampaikan secara aman kepada guru terkait. Password hanya ditampilkan sekali dan wajib diganti saat pertama masuk.</p>
    <div class="table-scroll"><table class="data-table"><thead><tr><th>Guru</th><th>Username</th><th>Password Sementara</th></tr></thead><tbody>
    ${baris.map(item=>`<tr><td>${escapeHtml(item.name)}</td><td><strong>${escapeHtml(item.username)}</strong></td><td>${item.temporaryPassword?`<span class="recovery-code">${escapeHtml(item.temporaryPassword)}</span>`:'<span class="muted">Akun lama, tugas diperbarui</span>'}</td></tr>`).join('')}
    </tbody></table></div><div class="modal-actions"><button class="btn btn-primary" data-close>Selesai</button></div></div></div>`);
  document.body.append(modal);modal.querySelector('[data-close]').onclick=()=>modal.remove();
}

export function renderGuruMapelAdmin(session){
  const host=el('<div class="guru-mapel-admin" data-guru-mapel></div>');

  function formIdentitas(guru,done){
    const baru=!guru;
    const modal=el(`<div class="modal-backdrop"><form class="modal-card"><div class="modal-head"><div><h3>${baru?'Tambah Guru Mapel':'Edit Guru Mapel'}</h3><p>Contoh: guru PJOK, guru Pendidikan Agama, guru Bahasa Inggris.</p></div><button class="btn btn-light btn-icon" type="button" data-close>${icon('x',17)}</button></div>
      <div class="form-grid"><div class="field form-span-2"><label>Nama Guru</label><input class="input" name="name" value="${escapeHtml(guru?.name||'')}" required/></div>
      <div class="field"><label>Username untuk masuk</label><input class="input" name="username" value="${escapeHtml(guru?.username||'')}" placeholder="contoh: pjok" required autocapitalize="off"/></div>
      <div class="field"><label>NIP</label><input class="input" name="nip" value="${escapeHtml(guru?.nip||'')}"/></div></div>
      <div class="login-error hidden" data-error></div>
      <div class="modal-actions"><button class="btn btn-light" type="button" data-cancel>Batal</button><button class="btn btn-primary" type="submit">${baru?'Buat Akun':'Simpan'}</button></div></form></div>`);
    document.body.append(modal);const tutup=()=>modal.remove();
    modal.querySelector('[data-close]').onclick=tutup;modal.querySelector('[data-cancel]').onclick=tutup;
    modal.querySelector('form').onsubmit=async event=>{
      event.preventDefault();const f=event.currentTarget.elements;
      try{
        if(baru){
          const hasil=await tambahGuruMapel(session,{name:f.name.value,username:f.username.value,nip:f.nip.value});
          tutup();done();tampilkanPassword('Akun Guru Mapel Dibuat',[hasil]);
        }else{
          ubahIdentitasGuruMapel(session,guru.id,{name:f.name.value,username:f.username.value,nip:f.nip.value});
          tutup();done();toast('Identitas Guru Mapel tersimpan.');
        }
      }catch(error){const box=modal.querySelector('[data-error]');box.textContent=error.message;box.classList.remove('hidden');}
    };
  }

  function formTugas(guru,done){
    const dipilih=new Map(guru.tugas.map(item=>[item.classId,new Set(item.subjectIds)]));
    const baris=CLASSES.map(classId=>({classId,mapel:assignableSubjects(session,classId)})).filter(item=>item.mapel.length);
    const modal=el(`<div class="modal-backdrop"><div class="modal-card modal-wide" role="dialog" aria-modal="true">
      <div class="modal-head"><div><h3>Tugas Mengajar ${escapeHtml(guru.name)}</h3><p>${escapeHtml(session.semester)} · ${escapeHtml(session.academicYear)} · centang mapel di setiap rombel yang diajar guru ini.</p></div>
        <button type="button" class="btn btn-light btn-icon" data-close aria-label="Tutup">${icon('x',17)}</button></div>
      <p class="objective-picker-note">Seperti Data Pembelajaran e-Rapor Kemendikbud. Wali kelas rombel itu tetap melihat mapel ini di rapor dan leger.</p>
      <div class="guru-mapel-tugas">${baris.map(item=>`<fieldset class="guru-mapel-kelas"><legend>Kelas ${escapeHtml(item.classId)}</legend>${item.mapel.map(mapel=>`<label class="objective-reference-item"><input type="checkbox" data-tugas-kelas="${escapeHtml(item.classId)}" value="${escapeHtml(mapel.id)}" ${dipilih.get(item.classId)?.has(mapel.id)?'checked':''}/><span>${escapeHtml(mapel.name)}</span></label>`).join('')}</fieldset>`).join('')||'<p class="cp-empty">Belum ada rombel dengan mapel aktif pada Mapping Mata Pelajaran.</p>'}</div>
      <div class="modal-actions"><span class="objective-picker-count" data-hitung></span><button type="button" class="btn btn-light" data-cancel>Batal</button><button type="button" class="btn btn-primary" data-simpan>Simpan Tugas</button></div></div></div>`);
    document.body.append(modal);const tutup=()=>modal.remove();
    const kotak=()=>[...modal.querySelectorAll('[data-tugas-kelas]')];
    const hitung=()=>{const kelas=new Set(kotak().filter(k=>k.checked).map(k=>k.dataset.tugasKelas));modal.querySelector('[data-hitung]').textContent=`${kelas.size} rombel dipilih`;};
    kotak().forEach(k=>k.onchange=hitung);hitung();
    modal.querySelector('[data-close]').onclick=tutup;modal.querySelector('[data-cancel]').onclick=tutup;
    modal.querySelector('[data-simpan]').onclick=()=>{
      const peta=new Map();
      for(const k of kotak().filter(item=>item.checked))peta.set(k.dataset.tugasKelas,[...(peta.get(k.dataset.tugasKelas)||[]),k.value]);
      try{setTugasGuruMapel(session,guru.id,[...peta].map(([classId,subjectIds])=>({classId,subjectIds})));tutup();done();toast(`Tugas ${guru.name} tersimpan.`);}
      catch(error){toast(error.message,'error');}
    };
  }

  function formDapodik(done){
    const usulan=usulanGuruMapelDapodik(session);
    const modal=el(`<div class="modal-backdrop"><div class="modal-card modal-wide" role="dialog" aria-modal="true">
      <div class="modal-head"><div><h3>Guru Mapel dari Dapodik</h3><p>Diambil dari pembelajaran Dapodik pada Ambil Data terakhir (${escapeHtml(session.semester)}). Pembelajaran Guru Kelas tidak termasuk.</p></div>
        <button type="button" class="btn btn-light btn-icon" data-close aria-label="Tutup">${icon('x',17)}</button></div>
      ${usulan.length?`<div class="objective-reference-list">${usulan.map(guru=>`<label class="objective-reference-item"><input type="checkbox" data-usulan value="${escapeHtml(guru.dapodikId)}" ${guru.akunId?'':'checked'}/><span><strong>${escapeHtml(guru.name)}</strong>${guru.akunId?` <span class="badge badge-info">Akun ada: ${escapeHtml(guru.username)}</span>`:' <span class="badge badge-active">Akun baru</span>'}<br/><small>${guru.tugas.map(item=>`${escapeHtml(item.classId)}: ${escapeHtml(item.subjects.map(m=>m.name).join(', '))}`).join(' · ')}</small></span></label>`).join('')}</div>`
        :'<p class="cp-empty">Belum ada data. Jalankan Ambil Data Dapodik pada semester ini lebih dulu, lalu buka lagi tombol ini.</p>'}
      <div class="modal-actions"><button type="button" class="btn btn-light" data-cancel>Batal</button><button type="button" class="btn btn-primary" data-terapkan${usulan.length?'':' disabled'}>Buat / Perbarui Akun</button></div></div></div>`);
    document.body.append(modal);const tutup=()=>modal.remove();
    modal.querySelector('[data-close]').onclick=tutup;modal.querySelector('[data-cancel]').onclick=tutup;
    modal.querySelector('[data-terapkan]').onclick=async()=>{
      const pilih=[...modal.querySelectorAll('[data-usulan]')].filter(k=>k.checked).map(k=>k.value);
      try{const hasil=await terapkanUsulanGuruMapel(session,pilih);tutup();done();tampilkanPassword('Akun Guru Mapel dari Dapodik',hasil);}
      catch(error){toast(error.message,'error');}
    };
  }

  function gambar(){
    let daftar;
    try{daftar=listGuruMapel(session);}
    catch(error){host.innerHTML=`<p class="cp-empty">${escapeHtml(error.message)}</p>`;return;}
    const tombol=guru=>`<div class="row-actions"><button class="btn btn-primary btn-small" data-tugas="${escapeHtml(guru.id)}">Atur Tugas</button><button class="btn btn-light btn-small" data-ubah="${escapeHtml(guru.id)}">Edit</button><button class="btn btn-light btn-small" data-reset-mapel="${escapeHtml(guru.id)}">Reset Password</button><button class="btn btn-light btn-small" data-aktif="${escapeHtml(guru.id)}" data-next="${guru.active?'false':'true'}">${guru.active?'Nonaktifkan':'Aktifkan'}</button></div>`;
    const status=guru=>guru.active?'<span class="badge badge-active">Aktif</span>':'<span class="badge badge-inactive">Nonaktif</span>';
    host.innerHTML=`<section class="card"><div class="section-head"><div><h3>Akun Guru Mapel</h3>
      <p>Untuk guru bidang (PJOK, Pendidikan Agama, Bahasa Inggris, dll.) seperti di e-Rapor Kemendikbud: satu akun, masuk sekali, lalu mengisi mapelnya di setiap rombel yang diajar lewat <strong>Pilih Kelas</strong>. Guru Mapel hanya membuka Capaian Pembelajaran, KKTP, Penilaian, dan Nilai Rapor untuk mapelnya sendiri.</p></div>
      <div class="row-actions"><button class="btn btn-light btn-small" data-dari-dapodik>${icon('download',15)} Ambil dari Dapodik</button><button class="btn btn-primary btn-small" data-tambah>${icon('user',15)} Tambah Guru Mapel</button></div></div>
      ${daftar.length?'':'<p class="cp-empty">Belum ada akun Guru Mapel. Tekan <strong>Ambil dari Dapodik</strong> (setelah Ambil Data Dapodik) atau <strong>Tambah Guru Mapel</strong>.</p>'}</section>
      ${daftar.length?`<section class="card users-table-card"><div class="table-scroll"><table class="data-table users-table"><thead><tr><th>Guru Mapel</th><th>Username</th><th>Status</th><th>Tugas ${escapeHtml(session.semester)}</th><th class="cell-actions">Aksi</th></tr></thead><tbody>${daftar.map(guru=>`<tr>
        <td><strong>${escapeHtml(guru.name)}</strong><small>${escapeHtml(guru.nip||'NIP belum diisi')}</small></td>
        <td><strong>${escapeHtml(guru.username)}</strong>${guru.mustChangePassword?'<span>Password sementara</span>':''}</td>
        <td>${guru.active?'<span class="badge badge-active">Aktif</span>':'<span class="badge badge-inactive">Nonaktif</span>'}</td>
        <td>${ringkasTugas(guru.tugas)}${guru.dibawaDariGanjil?' <span class="badge badge-info">Dibawa dari Ganjil</span>':''}</td>
        <td class="cell-actions">${tombol(guru)}</td></tr>`).join('')}</tbody></table></div></section>
        <div class="teacher-account-cards">${daftar.map(guru=>`<article class="card teacher-account-card"><div class="user-profile-cell"><span><strong>${escapeHtml(guru.name)}</strong><small>${escapeHtml(guru.nip||'NIP belum diisi')}</small></span>${status(guru)}</div><dl class="teacher-account-facts"><div><dt>Username</dt><dd><strong>${escapeHtml(guru.username)}</strong>${guru.mustChangePassword?'<small>Password sementara</small>':''}</dd></div><div class="teacher-account-subjects"><dt>Tugas ${escapeHtml(session.semester)}</dt><dd>${ringkasTugas(guru.tugas)}</dd></div></dl>${tombol(guru)}</article>`).join('')}</div>`:''}`;
    const cari=id=>daftar.find(guru=>guru.id===id);
    host.querySelector('[data-tambah]').onclick=()=>formIdentitas(null,gambar);
    host.querySelector('[data-dari-dapodik]').onclick=()=>formDapodik(gambar);
    host.querySelectorAll('[data-tugas]').forEach(b=>b.onclick=()=>formTugas(cari(b.dataset.tugas),gambar));
    host.querySelectorAll('[data-ubah]').forEach(b=>b.onclick=()=>formIdentitas(cari(b.dataset.ubah),gambar));
    host.querySelectorAll('[data-reset-mapel]').forEach(b=>b.onclick=async()=>{
      const guru=cari(b.dataset.resetMapel);
      if(!await confirmDialog({title:'Reset Password Guru Mapel',message:`Buat password sementara baru untuk ${guru.name}?`,confirmText:'Reset Password'}))return;
      try{const hasil=await resetPasswordGuruMapel(session,guru.id);gambar();tampilkanPassword('Password Sementara Guru Mapel',[{name:guru.name,username:guru.username,temporaryPassword:hasil.temporaryPassword}]);}
      catch(error){toast(error.message,'error');}
    });
    host.querySelectorAll('[data-aktif]').forEach(b=>b.onclick=()=>{
      try{setGuruMapelAktif(session,b.dataset.aktif,b.dataset.next==='true');gambar();toast('Status akun Guru Mapel diperbarui. Nilai yang sudah diisi tidak berubah.');}
      catch(error){toast(error.message,'error');}
    });
  }
  gambar();
  return host;
}
