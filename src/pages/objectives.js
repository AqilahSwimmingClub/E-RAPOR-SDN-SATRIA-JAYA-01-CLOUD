import { capaianPembelajaranFor } from '../services/learning-objectives.js';
import { deactivateAllCpButir } from '../services/cp-butir.js';
import { createCpButir, deleteCpButir, listCpButir, listCpButirForSemester, rumusanDariNama, semesterNumberOf,
  setCpButirActive, updateCpButir } from '../services/cp-butir.js';
import { composeIntracurricularButirDescription, composeReportButirDescription } from '../services/cp-descriptions.js';
import { phaseForClass } from '../services/objectives.js';
import { listActiveSubjects } from '../services/subjects.js';
import { bukaEditorTp, imporTp, kartuTpSemester, pakaiTpBawaanUi, unduhTemplateTp, unduhTpBawaan } from './tp-semester-ui.js';
import { confirmDialog, el, escapeHtml, toast } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { bacaMapelAktif, simpanMapelAktif } from '../ui/mapel-aktif.js';

/* Menu Capaian Pembelajaran — SATU TUGAS SAJA: mengelola Butir CP.

   YANG DILIHAT GURU, dan tidak lebih dari ini:

       Pilih Mata Pelajaran -> Daftar Butir CP -> Aktif/Nonaktif, Edit, Tambah, Nonaktifkan Semua

   STRUKTUR CP INDUK TIDAK DITAMPILKAN. Halaman ini dulu membuka dengan kartu berisi naskah CP
   resmi lengkap - paragraf "Pada akhir Fase C ...", penomoran 3, 3.1, 3.2, deretan chip nama
   elemen, dan satu paragraf rujukan regulasi. Semuanya dibuang dari layar karena tidak satu pun
   dapat ditindaklanjuti guru: ia tidak dapat mengubahnya, tidak perlu memilihnya, dan pada HP
   ia justru mendorong daftar Butir CP - satu-satunya hal yang memang dikerjakan - jauh ke bawah.

   DATANYA SENDIRI TIDAK DIHAPUS. `curriculum-cp.js`, `curriculum-cp-naskah.js`, dan seluruh
   elemen resmi tetap utuh di dalam aplikasi dan tetap dipakai: setiap Butir CP masih menunjuk
   `elementId` induknya, form Tambah/Edit masih memilih Elemen CP resmi dari dataset itu, dan
   penyusun deskripsi masih membacanya. Yang hilang hanyalah tampilannya.

   Tidak ada Semester, Jenis Penilaian, Teori/Praktik, maupun input angka di sini - ketiganya
   milik Intrakurikuler dan Rapor. */

export function renderObjectives(session){
  const subjects=listActiveSubjects(session);
  let subjectId=bacaMapelAktif(session,subjects);
  const fase=(()=>{try{return phaseForClass(session.classId);}catch{return '';}})();
  const tingkat=Number.parseInt(String(session.classId||''),10)||'';
  const namaMapel=()=>subjects.find(item=>item.id===subjectId)?.name||'';

  const root=el(`<div><div class="page-head"><div><h1>Capaian Pembelajaran</h1><p>Kelola Butir CP per mata pelajaran. Fase ditentukan otomatis dari rombel aktif.</p></div></div>
    <section class="card module-filter"><div class="field compact-field"><label for="objectiveSubject">Mata Pelajaran Aktif</label><select class="input" id="objectiveSubject" data-subject>${subjects.map(subject=>`<option value="${escapeHtml(subject.id)}">${escapeHtml(subject.name)}</option>`).join('')}</select></div>
    <div class="scope-note">Kelas ${escapeHtml(session.classId)}<span>${escapeHtml(session.semester)} · ${escapeHtml(session.academicYear)}</span></div></section>
    <div data-tp></div><div data-list></div></div>`);
  const listHost=root.querySelector('[data-list]');const tpHost=root.querySelector('[data-tp]');
  if(!subjects.length){
    root.querySelector('[data-subject]').disabled=true;
    listHost.innerHTML='<section class="card empty-state"><h3>Tidak ada mata pelajaran aktif</h3><p>Aktifkan mata pelajaran melalui Mapping Mata Pelajaran.</p></section>';
    return root;
  }

  /* ------------------------------------------------------- Modal + Tambah CP (aktifkan) */
  function openButirPicker(done){
    const nonaktif=listCpButir(session,subjectId).filter(item=>item.active===false);
    const modal=el(`<div class="modal-backdrop"><div class="modal-card modal-wide objective-picker" role="dialog" aria-modal="true" aria-labelledby="pilihCpJudul">
      <div class="modal-head"><div><h3 id="pilihCpJudul">Tambah Capaian Pembelajaran</h3>
        <p>${escapeHtml(namaMapel())} · Kelas ${escapeHtml(String(tingkat))}</p></div>
        <button type="button" class="btn btn-light btn-icon" data-close aria-label="Tutup">${icon('x',17)}</button></div>
      ${nonaktif.length
        ? `<div class="picker-toolbar"><label class="objective-reference-item picker-all"><input type="checkbox" data-pilih-semua/><span><strong>Pilih Semua</strong></span></label><span class="objective-picker-count" data-pick-count>0 Butir CP dipilih</span></div>
           <div class="objective-reference-list" data-picker-list>${nonaktif.map(item=>`<label class="objective-reference-item"><input type="checkbox" data-ref value="${escapeHtml(item.id)}"/><span>${escapeHtml(item.name)}</span></label>`).join('')}</div>`
        : '<p class="objective-picker-note">Seluruh Butir CP mata pelajaran ini sudah aktif pada daftar. Gunakan <strong>Buat CP Manual</strong> bila ingin menambah butir rumusan sendiri.</p>'}
      <div class="modal-actions"><button type="button" class="btn btn-light" data-cancel>Batal</button>
        <button type="button" class="btn btn-primary" data-simpan${nonaktif.length?'':' disabled'}>Aktifkan Butir CP Terpilih</button></div></div></div>`);
    document.body.append(modal);
    const tutup=()=>modal.remove();
    const kotak=()=>[...modal.querySelectorAll('[data-ref]')];
    const hitung=()=>{
      const n=kotak().filter(item=>item.checked).length;
      modal.querySelector('[data-pick-count]').textContent=`${n} Butir CP dipilih`;
      const semua=modal.querySelector('[data-pilih-semua]');
      if(semua)semua.checked=n>0&&n===kotak().length;
    };
    kotak().forEach(box=>box.onchange=hitung);
    const semua=modal.querySelector('[data-pilih-semua]');
    if(semua)semua.onchange=()=>{kotak().forEach(box=>{box.checked=semua.checked;});hitung();};
    modal.querySelector('[data-close]').onclick=tutup;
    modal.querySelector('[data-cancel]').onclick=tutup;
    modal.querySelector('[data-simpan]').onclick=()=>{
      const ids=kotak().filter(item=>item.checked).map(item=>item.value);
      if(!ids.length){toast('Pilih minimal satu Butir CP.','warning');return;}
      try{
        ids.forEach(id=>setCpButirActive(session,subjectId,id,true));
        tutup();done();
        toast(`${ids.length} Butir CP diaktifkan.`);
      }catch(error){toast(error.message,'error');}
    };
  }

  /* ------------------------------------------------------------- Modal CP manual / edit

     Form ini TIDAK meminta Semester dan TIDAK meminta Jenis Penilaian. Yang diisi guru hanyalah
     elemen induknya, nama butir, dan rumusan substansinya. TP per semester diatur terpisah lewat
     Isi TP Semester / Import TP (v1.4.46); mengedit TP di sini tidak mengubah semesternya. */
  function openManualForm(butir,done){
    const cp=capaianPembelajaranFor(session,subjectId);
    const elemen=cp?.elements||[];
    /* Rumusan tulisan guru sendiri ditampilkan; rumusan otomatis tidak, supaya ikut berubah
       bila nama butirnya diganti (v1.4.44). */
    const rumusanSendiri=Boolean(butir&&butir.rumusanOtomatis!==true&&(butir.teori||butir.praktik));
    const modal=el(`<div class="modal-backdrop"><form class="modal-card modal-wide objective-form" role="dialog" aria-modal="true">
      <div class="modal-head"><div><h3>${butir?'Edit':'Buat'} Capaian Pembelajaran</h3>
        <p>${escapeHtml(namaMapel())} · Kelas ${escapeHtml(String(tingkat))}</p></div>
        <button type="button" class="btn btn-light btn-icon" data-close aria-label="Tutup">${icon('x',17)}</button></div>
      <div class="field"><label for="cpElemen">Elemen CP *</label>
        <select class="input" id="cpElemen" name="elementId" required>${elemen.map(item=>`<option value="${escapeHtml(item.id)}"${butir?.elementId===item.id?' selected':''}>${escapeHtml(item.name)}</option>`).join('')}</select></div>
      <div class="field"><label for="cpNama">Nama Butir CP *</label>
        <textarea class="input" id="cpNama" name="name" maxlength="1000" rows="2" required placeholder="Contoh: Menentukan persamaan kata (sinonim) dan lawan kata (antonim) dari daftar kata sifat melalui latihan.">${escapeHtml(butir?.name||'')}</textarea></div>
      <p class="objective-picker-note">Cukup tulis Nama Butir CP, lalu tekan <strong>${butir?'Simpan Perubahan':'Tambah CP'}</strong>. Deskripsi Intrakurikuler dan rapor dibuat otomatis dari kalimat ini.</p>
      <div class="cp-contoh-deskripsi" data-contoh aria-live="polite"></div>
      <details class="cp-rumusan-sendiri"${rumusanSendiri?' open':''}><summary>Atur rumusan sendiri (opsional)</summary>
        <p class="objective-picker-note">Biarkan kosong agar dibuat otomatis. Isi hanya bila ingin kalimat deskripsi yang berbeda.</p>
        <div class="field"><label for="cpTeori">Rumusan Pengetahuan</label>
          <textarea class="input" id="cpTeori" name="teori" maxlength="1000" rows="2" placeholder="dibaca setelah kata memahami/menguasai">${escapeHtml(rumusanSendiri?butir?.teori||'':'')}</textarea></div>
        <div class="field"><label for="cpPraktik">Rumusan Keterampilan</label>
          <textarea class="input" id="cpPraktik" name="praktik" maxlength="1000" rows="2" placeholder="dibaca setelah kata mampu/terampil">${escapeHtml(rumusanSendiri?butir?.praktik||'':'')}</textarea></div>
      </details>
      <p class="objective-picker-note">Teori atau Praktik dipilih saat penilaian Intrakurikuler, bukan di sini. TP per semester diisi lewat <strong>Isi TP Semester</strong>.</p>
      <label class="objective-reference-item"><input type="checkbox" name="active" ${butir?.active===false?'':'checked'}/><span><strong>Aktif</strong> — dipakai Intrakurikuler dan deskripsi rapor.</span></label>
      <div class="login-error hidden" data-error></div>
      <div class="modal-actions"><button type="button" class="btn btn-light" data-cancel>Batal</button>
        <button type="submit" class="btn btn-primary">${butir?'Simpan Perubahan':'Tambah CP'}</button></div></form></div>`);
    document.body.append(modal);
    const tutup=()=>modal.remove();
    modal.querySelector('[data-close]').onclick=tutup;
    modal.querySelector('[data-cancel]').onclick=tutup;
    /* Contoh deskripsi langsung mengikuti apa yang diketik guru. */
    const isianForm=modal.querySelector('form').elements;
    const contoh=modal.querySelector('[data-contoh]');
    const perbaruiContoh=()=>{
      const nama=isianForm.name.value.trim();
      const teori=isianForm.teori.value.trim(),praktik=isianForm.praktik.value.trim();
      const rumusan=teori||praktik?{teori:teori||null,praktik:praktik||null}:rumusanDariNama(nama);
      if(!nama||(!rumusan.teori&&!rumusan.praktik)){contoh.innerHTML='';return;}
      const b={...rumusan,isDefault:false};
      const rapor=composeReportButirDescription({studentName:'Budi',butir:[b],finalScore:85});
      const intra=composeIntracurricularButirDescription({studentName:'Budi',butir:[b],jenis:'praktik',predicate:'Baik'});
      contoh.innerHTML=`<strong>Contoh deskripsi otomatis</strong>
        <p><span>Rapor:</span> ${escapeHtml(rapor||'-')}</p>
        <p><span>Intrakurikuler:</span> ${escapeHtml(intra||'-')}</p>`;
    };
    ['name','teori','praktik'].forEach(kunci=>isianForm[kunci].addEventListener('input',perbaruiContoh));
    /* Enter pada nama langsung menyimpan, seperti kolom isian satu baris. */
    isianForm.name.addEventListener('keydown',event=>{
      if(event.key==='Enter'&&!event.shiftKey){event.preventDefault();modal.querySelector('form').requestSubmit();}
    });
    perbaruiContoh();
    modal.querySelector('form').onsubmit=event=>{
      event.preventDefault();
      const kotak=modal.querySelector('[data-error]');kotak.classList.add('hidden');
      const form=event.currentTarget.elements;
      const isian={elementId:form.elementId.value,name:form.name.value,teori:form.teori.value,
        praktik:form.praktik.value,active:form.active.checked};
      try{
        if(butir)updateCpButir(session,subjectId,butir.id,isian);
        else createCpButir(session,subjectId,isian);
        tutup();done();toast(butir?'Butir CP berhasil diperbarui.':'Butir CP berhasil ditambahkan.');
      }catch(error){kotak.textContent=error.message;kotak.classList.remove('hidden');}
    };
  }

  /* ARSIP TUJUAN PEMBELAJARAN TIDAK ADA LAGI DI HALAMAN INI.

     Dulu halaman menutup dengan kartu "Arsip Tujuan Pembelajaran" berisi seluruh TP lama
     sekolah. Kartu itu dibuang seluruhnya: judulnya, daftarnya, jumlahnya, dan statusnya.
     Alasannya sama dengan alasan naskah CP resmi dibuang lebih dulu - tidak satu pun dapat
     ditindaklanjuti guru dari sini, dan ia hanya mendorong daftar Butir CP jauh ke bawah pada
     layar HP.

     Yang lebih penting: menampilkannya berdampingan dengan Butir CP membuat TP lama tampak
     masih menjadi dasar penilaian. Ia tidak. Penilaian, Intrakurikuler, dan Deskripsi Rapor
     seluruhnya membaca Butir CP aktif, dan tidak ada satu pun jalur yang jatuh kembali ke TP.

     DATANYA TIDAK DIHAPUS. Koleksi `learningObjectives` di penyimpanan tetap utuh apa adanya;
     yang hilang hanyalah tampilannya di sini. Halaman ini tidak lagi membaca koleksi itu sama
     sekali, sehingga tidak ada jalan bagi TP lama untuk kembali ke layar. */

  /* ------------------------------------------------------------------ Daftar Butir CP

     DUA PENYAJIAN, SATU SUMBER DATA. Tabel dipakai pada layar lebar; kartu dipakai pada HP dan
     tablet portrait. Keduanya ditulis sekaligus dan CSS yang memilih mana yang tampil, sehingga
     aksi Aktif/Nonaktif dan Edit selalu berada di tempat yang dapat disentuh - tidak pernah
     tersembunyi jauh di kanan tabel yang harus digeser dulu. */
  /* TP SEMESTER SEKOLAH (v1.4.46): kartu di atas daftar Butir CP. */
  function drawTp(){
    tpHost.innerHTML=kartuTpSemester(session,subjectId);
    tpHost.querySelector('[data-tp-isi]').onclick=()=>bukaEditorTp(session,draw);
    tpHost.querySelector('[data-tp-template]').onclick=()=>unduhTemplateTp(session);
    tpHost.querySelector('[data-tp-import]').onclick=()=>imporTp(session,draw);
    tpHost.querySelector('[data-tp-bawaan]').onclick=()=>pakaiTpBawaanUi(session,draw);
    tpHost.querySelector('[data-tp-bawaan-unduh]').onclick=()=>unduhTpBawaan(session);
  }
  function draw(){
    drawTp();
    let daftar=[];
    try{daftar=listCpButir(session,subjectId);}
    catch{daftar=[];}
    /* TP Semester sekolah (v1.4.46): TP semester berjalan tampil paling atas. Selama ada, butir
       lain tetap tersimpan dan boleh aktif, tetapi tidak dinilai pada semester ini - dan layar
       mengatakannya, supaya status "Aktif" tidak menyesatkan. */
    let berlaku=new Set();
    try{berlaku=new Set(listCpButirForSemester(session,subjectId).map(item=>item.id));}catch{}
    const semesterIni=semesterNumberOf(session);
    const pakaiTp=daftar.some(item=>item.tpSemester===semesterIni&&item.active!==false);
    const peringkat=item=>item.tpSemester===semesterIni?0:item.tpSemester?1:2;
    daftar=daftar.map((item,index)=>({item,index})).sort((a,b)=>peringkat(a.item)-peringkat(b.item)||a.index-b.index).map(({item})=>item);
    const aktif=daftar.filter(item=>item.active!==false).length;
    const kepala=`<div class="section-head"><div><h3>Butir CP</h3><p>${escapeHtml(namaMapel())} · ${daftar.length?`${aktif} aktif dari ${daftar.length} Butir CP`:'belum ada Butir CP'} · Butir CP aktif menjadi pilihan penilaian Intrakurikuler dan sumber deskripsi rapor.</p></div>
      <div class="row-actions"><button class="btn btn-primary btn-small" data-tambah>${icon('target',15)} Tambah CP</button><button class="btn btn-light btn-small" data-manual>Buat CP Manual</button>${aktif?'<button class="btn btn-danger btn-small" data-nonaktif-semua>Nonaktifkan Semua</button>':''}</div></div>`;
    if(!daftar.length){
      listHost.innerHTML=`<section class="card">${kepala}<div class="empty-state"><h3>Belum ada Butir CP</h3><p>Tekan <strong>Buat CP Manual</strong> untuk merumuskan Butir CP sendiri pada mata pelajaran ini.</p></div></section>`;
    }else{
      const substansi=item=>[
        item.teori?`<small class="cp-tag">Pengetahuan: ${escapeHtml(item.teori)}</small>`:'',
        item.praktik?`<small class="cp-tag">Keterampilan: ${escapeHtml(item.praktik)}</small>`:'',
        item.tpSemester?`<small class="cp-tag cp-tag-tp">TP Semester ${item.tpSemester}</small>`:item.isDefault?'':'<small class="cp-tag">Butir CP buatan guru</small>',
        pakaiTp&&!item.tpSemester&&item.active!==false&&!berlaku.has(item.id)?`<small class="cp-tag cp-tag-libur">Tidak dinilai pada Semester ${semesterIni} karena semester ini memakai TP sekolah</small>`:'',
      ].join('');
      const aksi=item=>`<button class="btn btn-light btn-small" data-toggle>${item.active!==false?'Nonaktifkan':'Aktifkan'}</button><button class="btn btn-light btn-small" data-edit>Edit</button>${item.isDefault?'':'<button class="btn btn-danger btn-small" data-delete>Hapus</button>'}`;
      const lencana=item=>`<span class="badge ${item.active!==false?'badge-active':'badge-inactive'}">${item.active!==false?'Aktif':'Nonaktif'}</span>`;
      listHost.innerHTML=`<section class="card">${kepala}
        <div class="table-scroll cp-table-wrap"><table class="data-table objective-table"><thead><tr><th>No</th><th>Butir CP</th><th>Status</th><th>Aksi</th></tr></thead>
        <tbody>${daftar.map((item,index)=>`<tr data-id="${escapeHtml(item.id)}"><td>${index+1}</td>
          <td class="objective-text"><strong>${escapeHtml(item.name)}</strong>${substansi(item)}</td>
          <td>${lencana(item)}</td>
          <td><div class="row-actions">${aksi(item)}</div></td></tr>`).join('')}</tbody></table></div>
        <div class="cp-card-list">${daftar.map(item=>`<article class="cp-butir-card" data-id="${escapeHtml(item.id)}">
          <div class="cp-butir-head"><h4>${escapeHtml(item.name)}</h4>${lencana(item)}</div>
          ${substansi(item)}
          <div class="row-actions cp-butir-actions">${aksi(item)}</div></article>`).join('')}</div></section>`;
      /* Satu butir muncul dua kali di DOM - sekali sebagai baris tabel, sekali sebagai kartu -
         sehingga penanganannya dipasang ke SELURUH simpul dengan id yang sama. */
      const perButir=new Map();
      listHost.querySelectorAll('[data-id]').forEach(simpul=>{
        const id=simpul.dataset.id;
        if(!perButir.has(id))perButir.set(id,[]);
        perButir.get(id).push(simpul);
      });
      for(const [id,simpulan] of perButir){
        const butir=daftar.find(item=>item.id===id);
        if(!butir)continue;
        for(const simpul of simpulan){
          simpul.querySelector('[data-toggle]').onclick=()=>{
            try{setCpButirActive(session,subjectId,id,butir.active===false);draw();
              toast(`Butir CP ${butir.active===false?'diaktifkan':'dinonaktifkan'}.`);}
            catch(error){toast(error.message,'error');}
          };
          simpul.querySelector('[data-edit]').onclick=()=>openManualForm(butir,draw);
          const hapus=simpul.querySelector('[data-delete]');
          if(hapus)hapus.onclick=async()=>{
            if(!await confirmDialog({title:'Hapus Butir CP',
              message:'Butir CP buatan guru ini dihapus dari daftar. Catatan siswa yang sudah tersimpan tidak ikut terhapus.',
              confirmText:'Hapus Butir CP'}))return;
            try{deleteCpButir(session,subjectId,id);draw();toast('Butir CP dihapus.');}
            catch(error){toast(error.message,'error');}
          };
        }
      }
    }
    listHost.querySelector('[data-tambah]').onclick=()=>openButirPicker(draw);
    listHost.querySelector('[data-manual]').onclick=()=>openManualForm(null,draw);
    /* NONAKTIFKAN SEMUA - hanya mata pelajaran yang SEDANG DIPILIH.

       `subjectId` dikunci ke variabel lokal sebelum dialog konfirmasi dibuka, sehingga
       seandainya guru sempat mengganti mapel sementara dialog terbuka, yang dinonaktifkan tetap
       mapel yang ia maksud saat menekan tombol - bukan mapel yang kebetulan aktif sesudahnya.

       Tidak ada tombol "Aktifkan Semua", dan itu disengaja: menonaktifkan seluruh butir adalah
       titik awal yang wajar - guru menyalakan hanya kompetensi yang benar-benar ia ajarkan -
       sedangkan menyalakan semuanya sekaligus mengembalikan keadaan yang justru ingin dihindari. */
    const tombolNonaktif=listHost.querySelector('[data-nonaktif-semua]');
    if(tombolNonaktif)tombolNonaktif.onclick=async()=>{
      const mapelDiproses=subjectId;
      const nama=subjects.find(item=>item.id===mapelDiproses)?.name||'';
      if(!await confirmDialog({title:'Nonaktifkan Semua Butir CP',
        message:`Nonaktifkan seluruh Butir CP pada mata pelajaran ${nama}? Butir CP mata pelajaran lain tidak tersentuh. Tidak ada CP, nilai, Intrakurikuler, maupun deskripsi rapor yang dihapus — Butir CP hanya berhenti ditawarkan sampai Anda mengaktifkannya lagi satu per satu.`,
        confirmText:'Nonaktifkan Semua'}))return;
      try{
        const hasil=deactivateAllCpButir(session,mapelDiproses);
        draw();
        toast(`${hasil.dinonaktifkan} Butir CP ${nama} dinonaktifkan.`);
      }catch(error){toast(error.message,'error');}
    };
  }

  root.querySelector('[data-subject]').value=subjectId;root.querySelector('[data-subject]').onchange=event=>{subjectId=event.target.value;simpanMapelAktif(session,subjectId);draw();};
  draw();
  return root;
}
