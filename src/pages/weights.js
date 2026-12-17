import { ASSESSMENT_TYPES, getAssessmentSettings, resetAssessmentSettings, saveAllAssessmentSettings, saveAssessmentSettings, saveKatrolAllSubjects, saveKatrolSettings } from '../services/assessment.js';
import { KATROL_METHODS, bacaKatrol, labelKatrol, normalizeKatrol, terapkanKatrol } from '../services/katrol.js';
import { defaultReportRubric, NILAI_MAKSIMUM, NILAI_MINIMUM, normalizeReportRubric,
  REPORT_CATEGORIES, rubricConsistency, suggestReportRubricForKktp } from '../services/report-rubric.js';
import { ATTENDANCE_CONVERSION_DEFAULT, calculateReportSheet, getAttendanceConversion, getDailyAttendanceMode, resetAttendanceConversion, saveAttendanceConversion, saveDailyAttendanceMode } from '../services/report.js';
import { listActiveSubjects } from '../services/subjects.js';
import { ringkasanDeskripsi, selaraskanRaporTersimpan } from '../services/report-bulk.js';
import { confirmDialog, el, escapeHtml, toast } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { bacaMapelAktif, simpanMapelAktif } from '../ui/mapel-aktif.js';

export function renderWeights(session){
  const subjects=listActiveSubjects(session);
  /* v1.5.28: mapel yang terakhir dipilih diingat (src/ui/mapel-aktif.js). */
  let subjectId=bacaMapelAktif(session,subjects);
  const root=el(`<div>
    <div class="page-head"><div><h1>Bobot Penilaian & KKTP</h1><p>Atur bobot, KKTP, dan rubrik kategori Deskripsi Rapor per mata pelajaran untuk Kelas ${escapeHtml(session.classId)} · ${escapeHtml(session.semester)}.</p></div><div class="actions"><button class="btn btn-light" data-reset>${icon('rotate',17)} Reset Default</button><button class="btn btn-primary" data-save>${icon('save',17)} Simpan Bobot</button></div></div>
    <div class="report-tabs weights-tabs"><button class="tab active" data-wtab="single">Per Mata Pelajaran</button><button class="tab" data-wtab="all">Semua Mapel Sekaligus</button></div><div data-single-view><section class="card module-filter"><div class="field compact-field"><label for="weightSubject">Mata Pelajaran Aktif</label><select class="input" id="weightSubject" data-subject>${subjects.map(subject=>`<option value="${escapeHtml(subject.id)}" ${subject.id===subjectId?'selected':''}>${escapeHtml(subject.name)}</option>`).join('')}</select></div><div class="scope-note">Kelas ${escapeHtml(session.classId)}<span>${escapeHtml(session.semester)} · ${escapeHtml(session.academicYear)}</span></div></section>
    <div data-editor></div><div data-katrol></div></div><div data-all-view class="hidden"></div>
  </div>`);
  const editor=root.querySelector('[data-editor]');const saveButton=root.querySelector('[data-save]');const resetButton=root.querySelector('[data-reset]');
  if(!subjects.length){
    root.querySelector('[data-subject]').disabled=true;saveButton.disabled=true;resetButton.disabled=true;
    editor.innerHTML='<section class="card empty-state"><h3>Tidak ada mata pelajaran aktif</h3><p>Aktifkan mata pelajaran melalui Mapping Mata Pelajaran.</p></section>';
    return root;
  }

    const allView=root.querySelector('[data-all-view]');const singleView=root.querySelector('[data-single-view]');
  function drawAll(){
    const baris=subjects.map(subject=>({subject,settings:getAssessmentSettings(session,subject.id)}));
    allView.innerHTML=`<section class="card weights-bulk-card"><div class="section-head"><div><h3>Bobot & KKTP Seluruh Mata Pelajaran</h3><p>Ubah semua bobot lebih dulu, lalu simpan sekali. Total bobot tiap mapel harus tepat 100%.</p></div><span class="badge badge-active">${baris.length} mapel</span></div><div class="table-scroll"><table class="data-table weights-bulk-table"><thead><tr><th>Mata Pelajaran</th>${ASSESSMENT_TYPES.map(type=>`<th>${escapeHtml(type.label)}</th>`).join('')}<th>Total</th><th>Pakai Bobot</th><th>KKTP</th></tr></thead><tbody>${baris.map(({subject,settings})=>`<tr data-row="${escapeHtml(subject.id)}"><td><strong>${escapeHtml(subject.name)}</strong><span>Kelompok ${escapeHtml(subject.group)}</span></td>${ASSESSMENT_TYPES.map(type=>`<td><input class="input score-input" type="number" min="0" max="100" data-w="${type.id}" value="${Number(settings[type.id])}"/></td>`).join('')}<td><b data-total>0</b></td><td><label class="switch switch-compact"><input type="checkbox" data-use-weights ${settings.useWeights?'checked':''}/></label></td><td><input class="input score-input" type="number" min="0" max="100" data-kktp value="${Number(settings.kktp)}"/></td></tr>`).join('')}</tbody></table></div><div class="actions"><button class="btn btn-primary" data-save-all>${icon('save',17)} Simpan Semua Bobot</button></div></section>`;
    const hitung=row=>{const total=[...row.querySelectorAll('[data-w]')].reduce((sum,input)=>sum+(Number(input.value)||0),0);const cell=row.querySelector('[data-total]');cell.textContent=`${total}%`;cell.className=total===100?'status-ok':'status-error';return total;};
    const rows=[...allView.querySelectorAll('[data-row]')];
    rows.forEach(row=>{hitung(row);row.querySelectorAll('[data-w]').forEach(input=>input.oninput=()=>hitung(row));});
    allView.querySelector('[data-save-all]').onclick=()=>{
      const entri=rows.map(row=>({subjectId:row.dataset.row,kktp:row.querySelector('[data-kktp]').value,
        useWeights:row.querySelector('[data-use-weights]').checked,
        ...Object.fromEntries([...row.querySelectorAll('[data-w]')].map(input=>[input.dataset.w,input.value]))}));
      try{const hasil=saveAllAssessmentSettings(session,entri);let sesuai='';try{sesuai=ringkasanDeskripsi(selaraskanRaporTersimpan(session).deskripsi).join(' · ');}catch{sesuai='';}drawAll();draw();toast(`Bobot dan KKTP ${hasil.length} mata pelajaran berhasil disimpan.${sesuai?` ${sesuai}.`:''}`);}
      catch(error){toast(error.message,'error');}
    };
  }
  root.querySelectorAll('[data-wtab]').forEach(button=>button.onclick=()=>{
    const semua=button.dataset.wtab==='all';
    root.querySelectorAll('[data-wtab]').forEach(item=>item.classList.toggle('active',item===button));
    singleView.classList.toggle('hidden',semua);allView.classList.toggle('hidden',!semua);
    root.querySelector('.page-head .actions').classList.toggle('hidden',semua);
    if(semua)drawAll();
  });
let berubah=false;
  function tandaiBerubah(){
    berubah=true;const status=editor.querySelector('[data-simpan-status]');
    if(status){status.textContent='Ada perubahan yang BELUM disimpan - tekan Simpan KKTP & Rubrik.';status.className='status-error';}
  }
  function statusTersimpan(settings){
    if(!settings?.updatedAt)return 'Masih angka bawaan aplikasi (belum pernah disimpan untuk mapel ini).';
    const waktu=new Date(settings.updatedAt);
    return `Tersimpan ${Number.isNaN(waktu.getTime())?'':waktu.toLocaleString('id-ID',{day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'})} · KKTP ${settings.kktp} · Cukup ${settings.rubric.find(item=>item.category==='CUKUP')?.min??'-'}-${settings.rubric.find(item=>item.category==='CUKUP')?.max??'-'}`;
  }
function draw(){
    drawKatrol();
    const settings=getAssessmentSettings(session,subjectId);const conversion=getAttendanceConversion(session);const dailyMode=getDailyAttendanceMode(session,subjectId);
    editor.innerHTML=`<section class="card weights-card"><div class="section-head"><div><h3>${escapeHtml(subjects.find(subject=>subject.id===subjectId)?.name||'')}</h3><p>Seluruh bobot harus berjumlah tepat 100%.</p></div><div class="weight-total" data-total><span>Total Bobot</span><strong>100%</strong></div></div><div class="daily-source-panel"><div><h3>Gunakan Bobot Penilaian</h3><p>ON menggunakan persentase bobot untuk menghitung Nilai Akhir. OFF menggunakan rata-rata komponen penilaian.</p></div><label class="switch"><input type="checkbox" data-use-weights ${settings.useWeights?'checked':''}/> ${settings.useWeights?'ON':'OFF'}</label></div><div class="weight-grid">${ASSESSMENT_TYPES.map(type=>`<div class="weight-item"><label for="weight-${type.id}">${escapeHtml(type.label)}</label><div class="number-suffix"><input class="input" type="number" min="0" max="100" step="0.01" id="weight-${type.id}" data-weight="${type.id}" value="${settings[type.id]}"/><span>%</span></div>${type.opsional?'<small class="weight-opsional" data-weight-opsional>Opsional - isi 0% bila sekolah tidak mengadakan Sumatif Tengah Semester.</small>':''}</div>`).join('')}</div><div class="kktp-panel"><div><h3>KKTP Mata Pelajaran</h3><p>Kriteria Ketercapaian Tujuan Pembelajaran untuk mapel terpilih.</p></div><div class="number-suffix kktp-input"><input class="input" type="number" min="0" max="100" step="0.01" data-kktp value="${settings.kktp}"/><span>nilai</span></div></div><div class="rubric-panel"><div class="section-head"><div><h3>Rubrik Kategori Deskripsi Rapor</h3><p>Rentang nilai yang menentukan kategori pada kalimat Deskripsi Rapor mata pelajaran ini. Nilai bawaan aplikasi, bukan ketentuan resmi - silakan sesuaikan. KKTP di atas tidak terpengaruh.</p></div><div class="row-actions"><button class="btn btn-light btn-small" type="button" data-align-rubric>${icon('target',15)} Sesuaikan dengan KKTP</button><button class="btn btn-light btn-small" type="button" data-reset-rubric>${icon('rotate',15)} Reset Rubrik</button></div></div><div class="rubric-grid">${settings.rubric.map(item=>`<div class="rubric-row" data-rubric="${escapeHtml(item.category)}"><span class="rubric-name">${escapeHtml(item.category)}</span><div class="number-suffix"><input class="input" type="number" min="${NILAI_MINIMUM}" max="${NILAI_MAKSIMUM}" step="1" data-rubric-min value="${Number(item.min)}"/><span>s.d.</span></div><div class="number-suffix"><input class="input" type="number" min="${NILAI_MINIMUM}" max="${NILAI_MAKSIMUM}" step="1" data-rubric-max value="${Number(item.max)}"/><span>nilai</span></div></div>`).join('')}</div><div class="rubric-status" data-rubric-status></div></div><div class="kktp-simpan-bar" data-simpan-bar><div><strong data-simpan-mapel>${escapeHtml(subjects.find(subject=>subject.id===subjectId)?.name||'')}</strong><span data-simpan-status>${escapeHtml(statusTersimpan(settings))}</span></div><button class="btn btn-primary" type="button" data-save-bawah>${icon('save',17)} Simpan KKTP &amp; Rubrik</button></div><div class="daily-source-panel"><div><h3>Penilaian Kehadiran dari Absensi</h3><p>ON menggunakan hasil konversi kehadiran. Nilai manual dan data absensi asli tidak diubah.</p></div><label class="switch"><input type="checkbox" data-daily-mode ${dailyMode?'checked':''}/> ${dailyMode?'ON':'OFF'}</label></div><div class="attendance-conversion"><div class="section-head"><div><h3>Konversi Kehadiran Terpusat</h3><p>Berlaku untuk semua mapel yang mengaktifkan opsi di atas pada scope ini.</p></div><button class="btn btn-light btn-small" data-reset-conversion>${icon('rotate',15)} Reset Konversi</button></div><div class="conversion-grid">${Object.keys(ATTENDANCE_CONVERSION_DEFAULT).map(status=>`<div class="weight-item"><label>${status}</label><div class="number-suffix"><input class="input" type="number" min="0" max="100" step="0.01" data-conversion="${status}" value="${conversion[status]}"/><span>nilai</span></div></div>`).join('')}</div></div><div class="login-error hidden" data-error></div></section>`;
    berubah=false;
    editor.querySelector('[data-save-bawah]').onclick=()=>saveButton.click();
    /* Setiap perubahan di formulir ditandai "belum disimpan" sampai Simpan ditekan. */
    editor.addEventListener('input',event=>{if(event.target.closest('[data-rubric],[data-weight],[data-kktp],[data-use-weights],[data-daily-mode],[data-conversion]'))tandaiBerubah();});
    editor.addEventListener('change',event=>{if(event.target.closest('[data-use-weights],[data-daily-mode]'))tandaiBerubah();});
    editor.querySelectorAll('[data-weight]').forEach(input=>input.oninput=updateTotal);updateTotal();
    editor.querySelectorAll('[data-rubric] input').forEach(input=>input.oninput=updateTotal);
    /* KKTP ikut memicu pemeriksaan: mengubah KKTP dapat membuat rubrik yang tadinya selaras
       menjadi bertentangan, dan guru harus melihatnya seketika - bukan setelah rapor tercetak. */
    /* v1.5.28: selama rubrik di layar masih rubrik bawaan untuk KKTP sebelumnya, mengubah KKTP
       ikut menggeser batas Cukup / Perlu Bimbingan. Rubrik yang sudah disusun guru tidak diubah. */
    let kktpSebelum=Number(settings.kktp);
    editor.querySelector('[data-kktp]').oninput=()=>{
      const kktpBaru=Number(editor.querySelector('[data-kktp]').value);
      const bawaanLama=suggestReportRubricForKktp(defaultReportRubric(),kktpSebelum)||defaultReportRubric();
      const layar=rubricValue().map(item=>`${item.category}:${Number(item.min)}-${Number(item.max)}`).join('|');
      if(Number.isFinite(kktpBaru)&&kktpBaru>0&&layar===bawaanLama.map(item=>`${item.category}:${item.min}-${item.max}`).join('|')){
        const usul=suggestReportRubricForKktp(defaultReportRubric(),kktpBaru);
        if(usul){isiRubrik(usul);kktpSebelum=kktpBaru;}
      }
      updateTotal();
    };
    editor.querySelector('[data-align-rubric]').onclick=async()=>{
      const kktp=Number(editor.querySelector('[data-kktp]').value);
      const usul=suggestReportRubricForKktp(rubricValue(),kktp);
      if(!usul){toast(`Rubrik tidak dapat diselaraskan dengan KKTP ${editor.querySelector('[data-kktp]').value}. Periksa kembali KKTP mata pelajaran ini.`,'error');return;}
      if(!await confirmDialog({title:'Sesuaikan Rubrik dengan KKTP',
        message:`Ubah rentang menjadi ${usul.map(item=>`${item.category} ${item.min}-${item.max}`).join(', ')}? Perubahan baru tersimpan setelah Anda menekan Simpan.`,
        confirmText:'Sesuaikan'}))return;
      isiRubrik(usul);
      toast('Rubrik diselaraskan dengan KKTP. Tekan Simpan untuk menyimpannya.','warning');
    };
    editor.querySelector('[data-reset-rubric]').onclick=async()=>{
      if(!await confirmDialog({title:'Reset Rubrik Deskripsi Rapor',
        message:`Kembalikan rentang menjadi ${defaultReportRubric().map(item=>`${item.category} ${item.min}-${item.max}`).join(', ')}?`,
        confirmText:'Reset'}))return;
      isiRubrik(defaultReportRubric());
      toast('Rubrik dikembalikan ke nilai bawaan. Tekan Simpan untuk menyimpannya.','warning');
    };
    editor.querySelector('[data-daily-mode]').onchange=event=>{event.target.parentElement.lastChild.textContent=event.target.checked?' ON':' OFF';};
    /* Bobotnya tetap dapat disunting saat OFF: angkanya disimpan apa adanya dan langsung
       dipakai lagi begitu toggle dinyalakan kembali. Yang berubah hanya cara menghitung. */
    editor.querySelector('[data-use-weights]').onchange=event=>{event.target.parentElement.lastChild.textContent=event.target.checked?' ON':' OFF';};
    editor.querySelector('[data-reset-conversion]').onclick=async()=>{if(!await confirmDialog({title:'Reset Konversi Kehadiran',message:'Kembalikan Hadir 100, Sakit 80, Izin 80, dan Alpa 0?',confirmText:'Reset'}))return;resetAttendanceConversion(session);draw();toast('Konversi kehadiran dikembalikan ke default.','warning');};
  }
  /* Rubrik dibaca apa adanya dari layar; pemeriksaannya satu-satunya ada di layanan, sehingga
     aturan yang berlaku di UI dan yang berlaku saat menyimpan tidak mungkin berbeda. */
  function rubricValue(){
    return [...editor.querySelectorAll('[data-rubric]')].map(row=>({category:row.dataset.rubric,
      min:row.querySelector('[data-rubric-min]').value,max:row.querySelector('[data-rubric-max]').value}));
  }
  function formValue(){
    const result={kktp:editor.querySelector('[data-kktp]').value,rubric:rubricValue(),
      useWeights:editor.querySelector('[data-use-weights]').checked};
    editor.querySelectorAll('[data-weight]').forEach(input=>{result[input.dataset.weight]=input.value;});return result;
  }
  /* Guru diberi tahu SEBELUM menekan Simpan, dengan kalimat yang sama persis dengan kalimat
     penolakan layanan - termasuk rentang mana yang bertumpang tindih atau mana yang berlubang. */
  function updateRubricStatus(){
    const kotak=editor.querySelector('[data-rubric-status]');
    if(!kotak)return true;
    let rubrik;
    try{
      rubrik=normalizeReportRubric(rubricValue());
    }catch(error){
      kotak.className='rubric-status rubric-invalid';
      kotak.textContent=error.message;
      return false;
    }
    /* Struktur rubrik sah. Sekarang keselarasannya dengan KKTP - PERINGATAN, bukan penolakan:
       sekolah tetap boleh menyimpannya, tetapi tidak boleh tanpa diberi tahu. */
    const selaras=rubricConsistency(rubrik,Number(editor.querySelector('[data-kktp]').value));
    if(!selaras.consistent){
      kotak.className='rubric-status rubric-warning';
      kotak.textContent=`${selaras.message} Tekan Sesuaikan dengan KKTP untuk memperbaikinya.`;
      return true;
    }
    kotak.className='rubric-status rubric-valid';
    kotak.textContent=`Rubrik sah dan selaras dengan KKTP ${selaras.kktp}: setiap nilai ${NILAI_MINIMUM} sampai ${NILAI_MAKSIMUM} masuk tepat satu kategori.`;
    return true;
  }
  /* Mengisi kotak rubrik dengan usulan; guru tetap harus menekan Simpan sendiri. Tidak ada
     satu angka pun yang berubah di penyimpanan sebelum itu. */
  function isiRubrik(daftar){
    daftar.forEach(item=>{
      const row=editor.querySelector(`[data-rubric="${item.category}"]`);
      if(!row)return;
      row.querySelector('[data-rubric-min]').value=item.min;
      row.querySelector('[data-rubric-max]').value=item.max;
    });
    updateTotal();
  }
  function updateTotal(){
    const total=[...editor.querySelectorAll('[data-weight]')].reduce((sum,input)=>sum+(Number(input.value)||0),0);
    const valid=Math.abs(total-100)<0.000001;const totalNode=editor.querySelector('[data-total]');
    totalNode.className=`weight-total ${valid?'weight-valid':'weight-invalid'}`;totalNode.querySelector('strong').textContent=`${Number(total.toFixed(2))}%`;
    /* Simpan hanya terbuka bila bobot DAN rubrik keduanya sah. */
    saveButton.disabled=!valid||!updateRubricStatus();
    const bawah=editor.querySelector('[data-save-bawah]');if(bawah)bawah.disabled=saveButton.disabled;
  }
  /* KATROL NILAI RAPOR (v1.4.94). Panel tersendiri dengan tombol simpan sendiri, supaya
     memilih cara katrol tidak ikut menyimpan bobot yang sedang disunting, dan sebaliknya.
     Pratinjau di bawahnya memakai nilai murni kelas ini dan rumus yang sama persis dengan
     perhitungan rapor (terapkanKatrol), jadi angka pratinjau = angka rapor. */
  const katrolHost=root.querySelector('[data-katrol]');
  function drawKatrol(){
    if(!subjectId){katrolHost.innerHTML='';return;}
    const settings=getAssessmentSettings(session,subjectId);
    const katrol=bacaKatrol(settings.katrol);
    katrolHost.innerHTML=`<section class="card katrol-card"><div class="section-head"><div><h3>Katrol Nilai Rapor</h3><p>Menaikkan nilai rapor mata pelajaran ini. Nilai harian, formatif, praktik, sumatif, dan nilai murni tidak diubah, dan katrol tidak pernah menurunkan nilai. Pilih <b>Tidak dikatrol</b> untuk kembali ke nilai murni.</p></div><span class="badge ${katrol.method==='none'?'badge-inactive':'badge-active'}" data-katrol-aktif>${escapeHtml(labelKatrol(katrol.method))}</span></div>
      <div class="katrol-pilihan">${KATROL_METHODS.map(item=>`<label class="katrol-opsi${item.id===katrol.method?' aktif':''}"><input type="radio" name="katrol-cara" value="${item.id}" data-katrol-cara ${item.id===katrol.method?'checked':''}/><span><b>${escapeHtml(item.label)}</b><small>${escapeHtml(item.keterangan)}</small></span></label>`).join('')}</div>
      <div class="katrol-angka"><label data-katrol-untuk="minmax">Nilai terendah jadi <input class="input score-input" type="number" min="0" max="100" data-katrol-min value="${katrol.min}"/></label><label data-katrol-untuk="minmax">Nilai tertinggi jadi <input class="input score-input" type="number" min="0" max="100" data-katrol-max value="${katrol.max}"/></label><label data-katrol-untuk="points">Tambahan poin <input class="input score-input" type="number" min="1" max="100" data-katrol-poin value="${katrol.points}"/></label><span class="muted" data-katrol-untuk="kktp">KKTP mapel ini: <b>${escapeHtml(String(settings.kktp))}</b></span></div>
      <div class="actions"><button class="btn btn-primary" type="button" data-katrol-simpan>${icon('save',16)} Simpan Katrol</button><button class="btn btn-light" type="button" data-katrol-semua>Terapkan ke semua mapel</button></div>
      <div class="table-scroll"><table class="data-table katrol-pratinjau"><thead><tr><th>No</th><th>Siswa</th><th>Nilai murni</th><th>Nilai rapor</th><th>Ketuntasan</th></tr></thead><tbody data-katrol-pratinjau></tbody></table></div></section>`;
    const bacaForm=()=>({method:katrolHost.querySelector('[data-katrol-cara]:checked')?.value||'none',
      min:katrolHost.querySelector('[data-katrol-min]').value,max:katrolHost.querySelector('[data-katrol-max]').value,
      points:katrolHost.querySelector('[data-katrol-poin]').value});
    const pratinjau=()=>{
      const form=bacaForm();
      katrolHost.querySelectorAll('[data-katrol-untuk]').forEach(node=>{node.hidden=node.dataset.katrolUntuk!==form.method;});
      katrolHost.querySelectorAll('.katrol-opsi').forEach(node=>node.classList.toggle('aktif',node.querySelector('input').checked));
      let cara;try{cara=normalizeKatrol(form);}catch(error){katrolHost.querySelector('[data-katrol-pratinjau]').innerHTML=`<tr><td colspan="5" class="status-error">${escapeHtml(error.message)}</td></tr>`;return;}
      let baris=[];try{baris=calculateReportSheet(session,subjectId);}catch{baris=[];}
      const murni=baris.map(row=>row.roundedScore).filter(v=>v!==null);
      const kelas=murni.length?{terendah:Math.min(...murni),tertinggi:Math.max(...murni)}:null;
      const kktp=Number(settings.kktp);
      katrolHost.querySelector('[data-katrol-pratinjau]').innerHTML=baris.length?baris.map((row,index)=>{
        const rapor=terapkanKatrol(row.roundedScore,cara,{kktp,kelas});
        const naik=rapor!==null&&rapor!==row.roundedScore;
        return `<tr><td>${index+1}</td><td>${escapeHtml(row.studentName)}</td><td>${row.roundedScore??'—'}</td><td><strong>${rapor??'—'}</strong>${naik?` <span class="status-ok">naik ${rapor-row.roundedScore}</span>`:''}</td><td>${rapor===null?'—':rapor>=kktp?'<span class="status-ok">TUNTAS</span>':'<span class="status-error">BELUM TUNTAS</span>'}</td></tr>`;
      }).join(''):'<tr><td colspan="5" class="muted">Belum ada siswa.</td></tr>';
    };
    katrolHost.querySelectorAll('[data-katrol-cara],[data-katrol-min],[data-katrol-max],[data-katrol-poin]').forEach(input=>{input.oninput=pratinjau;input.onchange=pratinjau;});
    katrolHost.querySelector('[data-katrol-simpan]').onclick=()=>{
      try{const hasil=saveKatrolSettings(session,subjectId,bacaForm());drawKatrol();
        toast(hasil.katrol.method==='none'?'Katrol dimatikan. Rapor memakai nilai murni.':`Katrol "${labelKatrol(hasil.katrol.method)}" tersimpan untuk mapel ini. Rapor dan Leger memakai nilai setelah katrol.`);}
      catch(error){toast(error.message,'error');}
    };
    katrolHost.querySelector('[data-katrol-semua]').onclick=async()=>{
      const form=bacaForm();
      try{normalizeKatrol(form);}catch(error){toast(error.message,'error');return;}
      if(!await confirmDialog({title:'Terapkan katrol ke semua mapel?',message:`Cara "${labelKatrol(form.method)}" akan dipakai untuk ${subjects.length} mata pelajaran aktif di kelas ini. Nilai murni tidak diubah.`,confirmText:'Terapkan'}))return;
      try{const hasil=saveKatrolAllSubjects(session,subjects.map(item=>item.id),form);drawKatrol();toast(`Katrol "${labelKatrol(hasil.katrol.method)}" diterapkan ke ${hasil.jumlah} mata pelajaran.`);}
      catch(error){toast(error.message,'error');}
    };
    pratinjau();
  }
  root.querySelector('[data-subject]').onchange=async event=>{
    const tujuan=event.target.value;
    if(berubah&&!await confirmDialog({title:'Perubahan belum disimpan',
      message:`KKTP/rubrik ${subjects.find(subject=>subject.id===subjectId)?.name||''} yang Anda ubah belum disimpan. Pindah mapel tanpa menyimpan? Tekan Batal lalu "Simpan KKTP & Rubrik" untuk menyimpannya.`,
      confirmText:'Pindah tanpa menyimpan'})){event.target.value=subjectId;return;}
    subjectId=tujuan;simpanMapelAktif(session,subjectId);draw();};
  saveButton.onclick=()=>{
    const errorBox=editor.querySelector('[data-error]');errorBox.classList.add('hidden');
    try{saveAssessmentSettings(session,subjectId,formValue());saveDailyAttendanceMode(session,subjectId,editor.querySelector('[data-daily-mode]').checked);saveAttendanceConversion(session,Object.fromEntries([...editor.querySelectorAll('[data-conversion]')].map(input=>[input.dataset.conversion,input.value])));simpanMapelAktif(session,subjectId);berubah=false;
      /* v1.5.26: deskripsi rapor langsung menyesuaikan KKTP/rubrik yang baru disimpan, tidak
         menunggu halaman rapor dibuka. Deskripsi yang ditulis sendiri/dikunci guru tidak diubah. */
      let sesuai='';try{sesuai=ringkasanDeskripsi(selaraskanRaporTersimpan(session).deskripsi).join(' · ');}catch{sesuai='';}
      draw();toast(`Bobot, KKTP, rubrik Deskripsi Rapor, dan pengaturan absensi berhasil disimpan.${sesuai?` ${sesuai}.`:''}`);}
    catch(error){errorBox.textContent=error.message;errorBox.classList.remove('hidden');toast(error.message,'error');}
  };
  resetButton.onclick=async()=>{
    if(!await confirmDialog({title:'Reset Bobot & KKTP',message:'Kembalikan bobot menjadi 30%, 20%, 20%, 15%, 15%, KKTP menjadi 75, dan rubrik Deskripsi Rapor ke nilai bawaan untuk mata pelajaran ini?',confirmText:'Reset'}))return;
    resetAssessmentSettings(session,subjectId);saveDailyAttendanceMode(session,subjectId,false);draw();toast('Bobot, KKTP, rubrik Deskripsi Rapor, dan sumber Penilaian Kehadiran dikembalikan ke default.','warning');
  };
  draw();return root;
}
