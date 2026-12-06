import { capaianPembelajaranFor } from '../services/learning-objectives.js';
import { aturTpSemester, listTpSekolah, MAKS_NAMA_BUTIR, semesterNumberOf } from '../services/cp-butir.js';
import { pickFile, saveFile } from '../services/file-io.js';
import { listActiveSubjects } from '../services/subjects.js';
import { tpBawaan } from '../data/tp-bawaan.js';
import { commitTpImport, pakaiTpBawaan, previewTpImport, rencanaTpBawaan, tpBawaanFileName, tpBawaanWorkbook, tpImportText, tpTemplateFileName, tpTemplateWorkbook } from '../services/tp-semester.js';
import { confirmDialog, el, escapeHtml, toast } from '../ui/dom.js';
import { icon } from '../ui/icons.js';

/* TAMPILAN TP SEMESTER SEKOLAH (v1.4.46) - dipakai halaman Capaian Pembelajaran (Guru) dan
   Pembelajaran / CP (Admin). Logikanya seluruhnya di services/cp-butir.js dan
   services/tp-semester.js; berkas ini hanya menampilkan. */

const MIME_XLSX='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export async function unduhTemplateTp(session){
  try{
    await saveFile({name:tpTemplateFileName(session),mime:MIME_XLSX,data:tpTemplateWorkbook(session)});
    toast('Template TP Semester berhasil disimpan.');
  }catch(error){toast(error.message,'error');}
}

/* TP BAWAAN (v1.4.47): TP turunan CP 046 per kelas dan semester. Hanya mengisi semester yang
   masih kosong; TP yang sudah diisi sekolah tidak ditimpa. */
export async function unduhTpBawaan(session){
  try{
    await saveFile({name:tpBawaanFileName(session),mime:MIME_XLSX,data:tpBawaanWorkbook(session)});
    toast('Daftar TP Bawaan berhasil disimpan. Boleh diedit di Excel lalu diimpor lewat Import TP.');
  }catch(error){toast(error.message,'error');}
}

export async function pakaiTpBawaanUi(session,done){
  let rencana;
  try{rencana=rencanaTpBawaan(session);}catch(error){toast(error.message,'error');return;}
  if(!rencana.entri.length){
    toast(rencana.kotakDilewati?'Semua mapel sudah berisi TP Semester. TP yang ada tidak ditimpa.':'Tidak ada TP Bawaan untuk mapel kelas ini.');
    return;
  }
  const sasaran=session.role==='admin'?`seluruh rombel (${rencana.rombel.length} rombel)`:`Kelas ${session.classId}`;
  if(!await confirmDialog({title:'Pakai TP Bawaan',
    message:`Isi ${rencana.entri.length} TP Bawaan (turunan CP Kepka BSKAP 046/H/KR/2025) ke ${sasaran}, Semester 1 dan 2? Hanya ${rencana.kotakDiisi} daftar mapel-semester yang masih kosong yang diisi${rencana.kotakDilewati?`; ${rencana.kotakDilewati} yang sudah berisi TP sekolah tidak diubah`:''}. Setelah itu TP masih dapat diedit lewat Isi TP Semester.`,
    confirmText:'Pakai TP Bawaan'}))return;
  try{
    const hasil=pakaiTpBawaan(session);
    toast(`${hasil.ditambah} TP Bawaan dipasang${hasil.diaktifkan?`, ${hasil.diaktifkan} diaktifkan kembali`:''}.`);
    done?.();
  }catch(error){toast(error.message,'error');}
}

const LABEL_STATUS={baru:'Baru',ada:'Sudah ada',dilewati:'Dilewati',salah:'Salah'};
const KELAS_STATUS={baru:'badge-active',ada:'badge-inactive',dilewati:'badge-inactive',salah:'badge-danger'};

export async function imporTp(session,done){
  let file;
  try{file=await pickFile({accept:`.xlsx,.xls,.csv,text/csv,${MIME_XLSX},application/vnd.ms-excel`});}
  catch(error){toast(error.message,'error');return;}
  if(!file)return;
  let preview;
  try{preview=previewTpImport(session,tpImportText(file));}
  catch(error){toast(error.message,'error');return;}
  const sasaran=preview.rombel.length?preview.rombel.join(', '):'-';
  const modal=el(`<div class="modal-backdrop"><div class="modal-card modal-extra-wide tp-import-modal" role="dialog" aria-modal="true">
    <div class="modal-head"><div><h3>Preview Import TP Semester</h3>
      <p>${escapeHtml(file.name||'')} · ${preview.baru} TP baru · ${preview.ada} sudah ada · ${preview.dilewati} dilewati · ${preview.salah} salah</p></div>
      <button type="button" class="btn btn-light btn-icon" data-close aria-label="Tutup">${icon('x',17)}</button></div>
    ${preview.salah?'<div class="login-error">Perbaiki baris berstatus <strong>Salah</strong> di berkas, lalu impor ulang. Belum ada yang disimpan.</div>':''}
    ${preview.baru?`<p class="objective-picker-note">TP baru akan masuk ke rombel: <strong>${escapeHtml(sasaran)}</strong>. TP yang sudah ada tidak digandakan dan tidak ada TP yang dihapus.</p>`:''}
    <div class="table-scroll"><table class="data-table tp-import-table"><thead><tr><th>Baris</th><th>Kelas</th><th>Sem</th><th>Mata Pelajaran</th><th>Tujuan Pembelajaran</th><th>Elemen CP</th><th>Status</th></tr></thead>
    <tbody>${preview.rows.map(row=>`<tr><td>${row.rowNumber}</td><td>${escapeHtml(row.kelas)}</td><td>${escapeHtml(String(row.semester))}</td>
      <td>${escapeHtml(row.subjectName||row.mapel||'')}</td><td>${escapeHtml(row.tp)}</td><td>${escapeHtml(row.elementName||'')}</td>
      <td><span class="badge ${KELAS_STATUS[row.status]}">${LABEL_STATUS[row.status]}</span>${row.pesan?`<small class="tp-import-pesan">${escapeHtml(row.pesan)}</small>`:''}</td></tr>`).join('')
      ||'<tr><td colspan="7">Tidak ada baris TP yang terisi di berkas ini.</td></tr>'}</tbody></table></div>
    <div class="modal-actions"><button type="button" class="btn btn-light" data-cancel>Batal</button>
      <button type="button" class="btn btn-primary" data-commit${preview.canCommit?'':' disabled'}>Simpan ${preview.baru} TP</button></div></div></div>`);
  document.body.append(modal);
  const tutup=()=>modal.remove();
  modal.querySelector('[data-close]').onclick=tutup;
  modal.querySelector('[data-cancel]').onclick=tutup;
  modal.querySelector('[data-commit]').onclick=async()=>{
    if(!preview.canCommit)return;
    if(!await confirmDialog({title:'Simpan TP Semester',
      message:`Simpan ${preview.baru} TP ke rombel ${sasaran}? Bila semester berjalan sudah punya TP, penilaian dan deskripsi rapor memakai TP tersebut. Nilai yang sudah ada tidak berubah.`,
      confirmText:'Simpan TP'}))return;
    try{
      const hasil=commitTpImport(session,preview);
      tutup();
      toast(`${hasil.ditambah} TP disimpan${hasil.diaktifkan?`, ${hasil.diaktifkan} diaktifkan kembali`:''}.`);
      done?.();
    }catch(error){toast(error.message,'error');}
  };
}

/* ISI TP SEMESTER - seluruh mata pelajaran kelas Guru, Semester 1 dan 2, dalam satu layar.
   Satu TP per baris. Yang ditulis di kotak menjadi daftar TP aktif semester itu. */
export function bukaEditorTp(session,done){
  const semesterIni=semesterNumberOf(session);
  const mapel=listActiveSubjects(session).filter(subject=>{
    const cp=capaianPembelajaranFor(session,subject.id);
    return cp&&cp.available!==false&&cp.elements?.length;
  });
  const isiAwal=(subjectId,semester)=>listTpSekolah(session,subjectId,{tpSemester:semester})
    .filter(item=>item.active!==false).map(item=>item.name).join('\n');
  /* Kotak cukup tinggi untuk seluruh TP-nya (TP panjang memakan dua baris). */
  const tinggiKotak=teks=>Math.min(12,Math.max(3,String(teks||'').split('\n').reduce((n,baris)=>n+Math.ceil((baris.length||1)/60),0)+1));
  const kotak=(subject,semester)=>`<div class="field"><label for="tp-${escapeHtml(subject.id)}-${semester}">Semester ${semester} (${semester===1?'Ganjil':'Genap'})${semester===semesterIni?' <span class="badge badge-active">semester berjalan</span>':''}</label>
    <textarea class="input tp-editor-isi" id="tp-${escapeHtml(subject.id)}-${semester}" data-tp="${escapeHtml(subject.id)}" data-semester="${semester}" rows="${tinggiKotak(isiAwal(subject.id,semester))}" placeholder="Satu TP per baris. Contoh: Menentukan persamaan kata (sinonim) dan lawan kata (antonim) dari daftar kata sifat.">${escapeHtml(isiAwal(subject.id,semester))}</textarea></div>`;
  const modal=el(`<div class="modal-backdrop"><form class="modal-card modal-extra-wide tp-editor" role="dialog" aria-modal="true" aria-labelledby="tpEditorJudul">
    <div class="modal-head"><div><h3 id="tpEditorJudul">Isi TP Semester</h3>
      <p>Kelas ${escapeHtml(session.classId)} · ${escapeHtml(session.academicYear)} · ${mapel.length} mata pelajaran</p></div>
      <button type="button" class="btn btn-light btn-icon" data-close aria-label="Tutup">${icon('x',17)}</button></div>
    <p class="objective-picker-note">Tulis Tujuan Pembelajaran dari sekolah, <strong>satu TP per baris</strong>. Bila semester berjalan sudah berisi TP, penilaian dan deskripsi rapor memakai TP itu. Kotak yang dikosongkan kembali memakai Butir CP aktif. TP yang dihapus dari kotak hanya dinonaktifkan; nilai yang sudah tersimpan tidak hilang.</p>
    <div class="tp-editor-daftar">${mapel.map(subject=>`<section class="tp-editor-mapel"><h4>${escapeHtml(subject.name)}</h4>
      <div class="tp-editor-semester">${kotak(subject,1)}${kotak(subject,2)}</div></section>`).join('')
      ||'<p>Tidak ada mata pelajaran aktif yang memiliki CP pada kelas ini.</p>'}</div>
    <div class="login-error hidden" data-error></div>
    <div class="modal-actions"><button type="button" class="btn btn-light tp-editor-bawaan" data-bawaan${mapel.length?'':' disabled'}>Isi Kotak Kosong dari TP Bawaan</button>
      <button type="button" class="btn btn-light" data-cancel>Batal</button>
      <button type="submit" class="btn btn-primary"${mapel.length?'':' disabled'}>Simpan TP Semester</button></div></form></div>`);
  document.body.append(modal);
  const tutup=()=>modal.remove();
  modal.querySelector('[data-close]').onclick=tutup;
  modal.querySelector('[data-cancel]').onclick=tutup;
  /* Hanya mengisi kotak yang masih kosong di layar; belum tersimpan sebelum guru menekan Simpan. */
  modal.querySelector('[data-bawaan]').onclick=()=>{
    let diisi=0;
    for(const area of modal.querySelectorAll('[data-tp]')){
      if(area.value.trim())continue;
      const daftar=tpBawaan(area.dataset.tp,session.classId,Number(area.dataset.semester));
      if(daftar.length){area.value=daftar.map(item=>item.name).join('\n');area.rows=tinggiKotak(area.value);diisi+=1;}
    }
    toast(diisi?`${diisi} kotak diisi TP Bawaan. Periksa atau ubah, lalu tekan Simpan TP Semester.`:'Tidak ada kotak kosong yang dapat diisi TP Bawaan.');
  };
  modal.querySelector('form').onsubmit=event=>{
    event.preventDefault();
    const galat=modal.querySelector('[data-error]');galat.classList.add('hidden');
    const kotakBerubah=[...modal.querySelectorAll('[data-tp]')]
      .filter(area=>area.value.trim()!==isiAwal(area.dataset.tp,Number(area.dataset.semester)).trim());
    const terlalu=kotakBerubah.flatMap(area=>area.value.split(/\r?\n/)).find(baris=>baris.trim().length>MAKS_NAMA_BUTIR);
    if(terlalu){galat.textContent=`Satu TP terlalu panjang (maksimal ${MAKS_NAMA_BUTIR} karakter): "${terlalu.trim().slice(0,60)}…"`;galat.classList.remove('hidden');return;}
    const total={ditambah:0,diubah:0,dinonaktifkan:0,diaktifkan:0};
    try{
      for(const area of kotakBerubah){
        const hasil=aturTpSemester(session,area.dataset.tp,Number(area.dataset.semester),area.value);
        for(const kunci of Object.keys(total))total[kunci]+=hasil[kunci]||0;
      }
    }catch(error){galat.textContent=error.message;galat.classList.remove('hidden');return;}
    tutup();
    toast(kotakBerubah.length
      ?`TP Semester tersimpan: ${total.ditambah} baru, ${total.diubah} diubah, ${total.dinonaktifkan} dinonaktifkan.`
      :'Tidak ada perubahan TP.');
    done?.();
  };
}

/* Kartu ringkas di halaman Capaian Pembelajaran (Guru). */
export function kartuTpSemester(session,subjectId){
  const semester=semesterNumberOf(session);
  let jumlah={1:0,2:0};
  try{for(const s of [1,2])jumlah[s]=listTpSekolah(session,subjectId,{tpSemester:s}).filter(item=>item.active!==false).length;}catch{}
  const status=jumlah[semester]
    ?`Semester ${semester} memakai <strong>${jumlah[semester]} TP sekolah</strong>; Butir CP lain tidak dinilai dan tidak masuk deskripsi rapor semester ini.`
    :`Semester ${semester} belum berisi TP sekolah, jadi penilaian dan deskripsi rapor memakai Butir CP aktif.`;
  return `<section class="card tp-semester-card"><div class="section-head"><div><h3>TP Semester Sekolah</h3>
    <p>${status} Mapel ini: Semester 1 ${jumlah[1]} TP · Semester 2 ${jumlah[2]} TP.</p></div>
    <div class="row-actions"><button class="btn btn-primary btn-small" data-tp-isi>${icon('edit',15)} Isi TP Semester</button>
      <button class="btn btn-light btn-small" data-tp-bawaan>Pakai TP Bawaan</button>
      <button class="btn btn-light btn-small" data-tp-template>Download Template TP</button>
      <button class="btn btn-light btn-small" data-tp-bawaan-unduh>Download TP Bawaan</button>
      <button class="btn btn-light btn-small" data-tp-import>Import TP</button></div></div></section>`;
}
