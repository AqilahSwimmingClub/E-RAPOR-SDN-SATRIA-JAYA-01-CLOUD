import { namaSemesterDapodik, normalizeDapodikDataset, semesterDapodikDariSesi } from '../services/dapodik-adapter.js';
import { clearDapodikConfig, dapodikPlatform, getDapodikPublicConfig, pullDapodikData, pushDapodikValues, saveDapodikConfig, testDapodikConnection } from '../services/dapodik-bridge.js';
import { MODE_GURU, applyDapodikPreview, buildDapodikPreview, buildDapodikScoreQueue, listDapodikSyncLogs, recordDapodikPushResult, retryableDapodikScores } from '../services/dapodik-sync.js';
import { CLASSES } from '../data/constants.js';
import { confirmDialog, el, escapeHtml, toast } from '../ui/dom.js';
import { icon } from '../ui/icons.js';

/* Halaman Dapodik milik Admin. Tiga mode mengikuti tiga entri sidebar.
   Bridge tersedia di aplikasi Windows dan (sejak v1.5.7) aplikasi Android. Di Web/PWA halaman
   hanya menampilkan arahan dan tidak pernah mencoba permintaan jaringan Dapodik. */

const DAPODIK_MODES=Object.freeze({
  service:{title:'Web Service Dapodik',lead:'Alamat, token, NPSN, dan semester Dapodik pada komputer ini.'},
  pull:{title:'Ambil Data Dapodik',lead:'Tarik data Dapodik menjadi pratinjau sebelum apa pun berubah.'},
  push:{title:'Kirim Nilai ke Dapodik',lead:'Status pengiriman Nilai Rapor ke Dapodik.'}
});

const ACTION_GROUPS=[
  ['create','Siswa Baru','Akan ditambahkan ke Data Siswa.'],
  ['update','Perubahan Data','Data lokal akan disesuaikan dengan Dapodik.'],
  ['archive','Dinonaktifkan','Tidak ada di Dapodik. Record tetap disimpan, hanya dinonaktifkan.'],
  ['conflict','Perlu Diperiksa','Tidak diterapkan otomatis. Rapikan data lokal terlebih dahulu.'],
  ['unchanged','Tanpa Perubahan','Sudah sama dengan Dapodik.']
];

function windowsRequiredCard(reason){
  return el(`<div><div class="page-head"><div><h1>Dapodik</h1><p>Sinkronisasi Dapodik tersedia pada aplikasi Windows dan Android e-Rapor.</p></div></div><section class="card empty-state dapodik-fallback"><div class="placeholder-icon">${icon('database',26)}</div><h3>Buka melalui aplikasi Windows atau Android</h3><p>${escapeHtml(reason)}</p><p class="muted">Dapodik berjalan sebagai layanan lokal di komputer sekolah, sehingga hanya aplikasi Windows atau Android e-Rapor di jaringan sekolah yang dapat menghubunginya. Data yang sudah tersimpan di perangkat ini tetap aman dan tidak berubah.</p></section></div>`);
}

export function renderDapodik(session,mode='service'){
  if(session?.role!=='admin')throw new Error('Hanya Admin yang dapat membuka Dapodik.');
  const platform=dapodikPlatform();
  if(!platform.available)return windowsRequiredCard(platform.reason);
  const bagian=Object.hasOwn(DAPODIK_MODES,mode)?mode:'service';
  const info=DAPODIK_MODES[bagian];
  const root=el(`<div><div class="page-head"><div><h1>${escapeHtml(info.title)}</h1><p>${escapeHtml(info.lead)}</p></div><div class="actions" data-actions></div></div><div data-view><section class="card empty-state"><h3>Memuat konfigurasi Dapodik...</h3></section></div></div>`);
  const view=root.querySelector('[data-view]'),actions=root.querySelector('[data-actions]');

  /* Ambil dan Kirim tetap terkunci sampai tes koneksi terakhir cocok NPSN dan semesternya. */
  let connectionMatches=false;
  let config=null;
  let preview=null;
  let accepted=new Set();
  let modeGuru='nama';
  const semesterSesi=semesterDapodikDariSesi(session);

  /* Semester otomatis: semester aktif Dapodik dibandingkan dengan periode e-Rapor yang sedang
     dibuka, supaya data semester lain tidak masuk ke periode yang salah. */
  function cocokkanSemester(uji){
    const dapodik=String(uji?.school?.semesterId||'').trim();
    if(config?.semesterId)return {cocok:true,keterangan:`semester ${namaSemesterDapodik(config.semesterId)} cocok`};
    if(!dapodik)return {cocok:true,keterangan:'semester otomatis mengikuti Dapodik'};
    if(!semesterSesi||dapodik===semesterSesi)return {cocok:true,keterangan:`semester otomatis: ${namaSemesterDapodik(dapodik)}`};
    return {cocok:false,keterangan:`Terhubung, tetapi Dapodik sedang di ${namaSemesterDapodik(dapodik)}, sedangkan e-Rapor dibuka pada ${namaSemesterDapodik(semesterSesi)}. Keluar lalu masuk ke e-Rapor pada semester yang sama dengan Dapodik.`};
  }
  function konteksHarapan(){
    return config?.semesterId
      ?{npsn:config?.npsn,semesterId:config.semesterId}
      :{npsn:config?.npsn,semesterId:semesterSesi,otomatis:true};
  }

  let alasanTerkunci='';
  function lockedNotice(){
    if(alasanTerkunci)return `<section class="card empty-state dapodik-locked"><div class="placeholder-icon">${icon('shield',26)}</div><h3>Belum terhubung ke Dapodik</h3><p data-alasan-terkunci>${escapeHtml(alasanTerkunci)}</p></section>`;
    return `<section class="card empty-state dapodik-locked"><div class="placeholder-icon">${icon('shield',26)}</div><h3>Jalankan Tes Koneksi terlebih dahulu</h3><p>Buka Web Service Dapodik, isi alamat dan token, lalu tekan Tes Koneksi. NPSN dan semester harus cocok sebelum Ambil Data atau Kirim Nilai dapat dijalankan.</p></section>`;
  }

  async function muatConfig(){
    try{config=await getDapodikPublicConfig();}
    catch(error){config=null;toast(error.message,'error');}
    return config;
  }

  function drawService(){
    const isi=config||{baseUrl:'',npsn:'',semesterId:'',tokenConfigured:false};
    actions.innerHTML='';
    view.innerHTML=`<form class="card dapodik-form" data-config><div class="section-head"><div><h3>Profil Koneksi Dapodik</h3><p>Token disimpan terenkripsi pada perangkat ini (aplikasi Windows atau Android) dan tidak pernah dikirim kembali ke halaman ini.</p></div><span class="badge ${isi.tokenConfigured?'badge-active':'badge-inactive'}">${isi.tokenConfigured?'Token tersimpan':'Token belum diisi'}</span></div><div class="form-grid"><div class="field form-span-2"><label>Alamat Web Service Dapodik</label><input class="input" name="baseUrl" value="${escapeHtml(isi.baseUrl||'')}" placeholder="http://localhost:5774" required/><small class="muted" data-petunjuk-alamat>Dapodik di komputer ini: <code>http://localhost:5774</code> · Dapodik di komputer lain (WiFi sekolah yang sama): <code>http://192.168.x.x:5774</code> · Lewat Radmin VPN: <code>http://26.x.x.x:5774</code>, dan komputer ini harus tersambung ke Radmin VPN sekolah.</small></div><div class="field"><label>NPSN</label><input class="input" name="npsn" value="${escapeHtml(isi.npsn||'')}" required/></div><div class="field"><label>Semester Dapodik</label><input class="input" name="semesterId" value="${escapeHtml(isi.semesterId||'')}" placeholder="Kosongkan = otomatis" inputmode="numeric" data-semester/><small class="muted">Kosongkan supaya otomatis ikut semester aktif Dapodik setiap ganti semester dan tahun pelajaran. Token tidak perlu diisi ulang.</small></div><div class="field form-span-2"><label>Token Dapodik</label><input class="input" type="password" name="token" placeholder="${isi.tokenConfigured?'Terisi. Ketik ulang hanya bila ingin mengganti.':'Tempel token Dapodik'}" autocomplete="off"/></div></div><div class="dapodik-result" data-result></div><div class="actions"><button class="btn btn-light" type="button" data-reset>Reset Form Data</button><button class="btn btn-light" type="button" data-test>${icon('shuffle',16)} Tes Koneksi</button><button class="btn btn-primary" type="submit">${icon('save',16)} Simpan Konfigurasi</button></div></form>`;
    const form=view.querySelector('[data-config]'),hasil=view.querySelector('[data-result]');
    form.onsubmit=async event=>{
      event.preventDefault();const fields=event.currentTarget.elements;
      const input={baseUrl:fields.baseUrl.value,npsn:fields.npsn.value,semesterId:fields.semesterId.value.replace(/\D/g,''),token:fields.token.value};
      if(!input.token&&isi.tokenConfigured)delete input.token;
      try{config=await saveDapodikConfig(input);connectionMatches=false;drawService();toast('Konfigurasi Dapodik tersimpan.');}
      catch(error){toast(error.message,'error');}
    };
    view.querySelector('[data-test]').onclick=async()=>{
      hasil.innerHTML='<div class="source-banner">Menguji koneksi ke Dapodik...</div>';
      try{
        const uji=await testDapodikConnection();
        const cek=cocokkanSemester(uji);
        connectionMatches=uji.matches===true&&cek.cocok;
        hasil.innerHTML=connectionMatches
          ?`<div class="source-banner">Terhubung ke ${escapeHtml(uji.school?.name||'sekolah Dapodik')} · NPSN ${escapeHtml(uji.school?.npsn||'')} · ${escapeHtml(cek.keterangan)}. Ambil Data dan Kirim Nilai kini aktif.</div>`
          :uji.matches===true
            ?`<div class="source-banner warning-banner">${escapeHtml(cek.keterangan)}</div>`
            :`<div class="source-banner warning-banner">Terhubung, tetapi NPSN atau semester berbeda dari pengaturan (NPSN ${escapeHtml(uji.school?.npsn||'kosong')}, semester ${escapeHtml(uji.school?.semesterId||'kosong')}). Perbaiki dahulu sebelum menarik atau mengirim data.${config?.semesterId?' Kosongkan kolom Semester supaya otomatis ikut Dapodik.':''}</div>`;
      }catch(error){connectionMatches=false;hasil.innerHTML=`<div class="source-banner warning-banner">${escapeHtml(error.message)}</div>`;}
    };
    view.querySelector('[data-reset]').onclick=async()=>{
      if(!await confirmDialog({title:'Reset Form Data',message:'Hapus alamat, NPSN, semester, dan token Dapodik dari komputer ini? Data siswa dan nilai tidak terpengaruh.',confirmText:'Reset',danger:true}))return;
      try{config=await clearDapodikConfig();connectionMatches=false;drawService();toast('Konfigurasi Dapodik dihapus.','warning');}
      catch(error){toast(error.message,'error');}
    };
  }

  /* Pratinjau siswa ditampilkan PER ROMBEL supaya tidak memanjang sampai bawah: Admin memilih
     rombel (1A, 1B, ... 6D) dan hanya siswa rombel itu yang tampil, sehingga kecocokan data
     siswa tiap rombel mudah dicek. Siswa tanpa rombel yang dikenali dikumpulkan pada
     "Perlu Diperiksa". Centang di rombel lain tetap tersimpan saat berpindah rombel. */
  const TANPA_ROMBEL='PERIKSA';
  const LABEL_AKSI=Object.fromEntries(ACTION_GROUPS.map(([action,judul])=>[action,judul]));
  let rombelPratinjau='';
  function kunciRombel(item){return CLASSES.includes(item.classId)?item.classId:TANPA_ROMBEL;}
  function rombelDenganData(){
    const ada=new Set(preview.students.map(kunciRombel));
    return [...CLASSES.filter(id=>ada.has(id)),...(ada.has(TANPA_ROMBEL)?[TANPA_ROMBEL]:[])];
  }
  function previewGroups(){
    const daftar=rombelDenganData();
    if(!daftar.length)return '<section class="card empty-state"><h3>Dapodik tidak mengirim data siswa</h3></section>';
    if(!daftar.includes(rombelPratinjau))rombelPratinjau=daftar[0];
    const tombol=daftar.map(id=>{
      const baris=preview.students.filter(item=>kunciRombel(item)===id);
      const baru=baris.filter(item=>item.action==='create').length;
      return `<button type="button" class="rombel-chip${rombelPratinjau===id?' aktif':''}${id===TANPA_ROMBEL?' periksa':''}" data-rombel-pratinjau="${id}" aria-pressed="${rombelPratinjau===id}">${id===TANPA_ROMBEL?'Perlu Diperiksa':id} <b>${baris.length}</b>${baru?`<small>+${baru} baru</small>`:''}</button>`;
    }).join('');
    const rows=preview.students.filter(item=>kunciRombel(item)===rombelPratinjau)
      .sort((a,b)=>ACTION_GROUPS.findIndex(g=>g[0]===a.action)-ACTION_GROUPS.findIndex(g=>g[0]===b.action)||a.name.localeCompare(b.name,'id'));
    const judul=rombelPratinjau===TANPA_ROMBEL?'Siswa Perlu Diperiksa':`Siswa Kelas ${rombelPratinjau}`;
    return `<section class="card dapodik-group" data-pratinjau-rombel><div class="section-head"><div><h3>${escapeHtml(judul)}</h3><p>Pilih rombel untuk mencocokkan data siswanya dengan data nyata di sekolah.</p></div><span class="badge badge-a">${rows.length} siswa</span></div><nav class="rombel-chips" aria-label="Pilih rombel pratinjau">${tombol}</nav><div class="table-scroll"><table class="data-table"><thead><tr><th>Terapkan</th><th>No</th><th>Nama</th><th>NISN</th><th>JK</th><th>Status</th><th>Catatan</th></tr></thead><tbody>${rows.map((item,i)=>`<tr><td>${item.action==='unchanged'?'—':`<input type="checkbox" data-action-id="${escapeHtml(item.id)}" ${accepted.has(item.id)?'checked':''}/>`}</td><td>${i+1}</td><td><strong>${escapeHtml(item.name)}</strong></td><td>${escapeHtml(item.nisn||'—')}</td><td>${escapeHtml(item.gender||'—')}</td><td><span class="badge ${item.action==='conflict'?'badge-inactive':'badge-a'}">${escapeHtml(LABEL_AKSI[item.action]||item.action)}</span></td><td>${escapeHtml(item.reason||'—')}</td></tr>`).join('')}</tbody></table></div></section>`;
  }

  function pilihanModeGuru(){
    const label={nama:['Nama guru saja','Daftar nama guru disimpan sebagai pilihan di Data Guru. Wali kelas tiap rombel tidak diubah.'],
      rombel:['Guru langsung ke rombel','Wali kelas diisi dari Dapodik. Guru yang tercatat di 2 rombel ditandai dan bisa tidak dicentang, lalu rombelnya diisi guru lain di Data Guru.']};
    return `<section class="card dapodik-mode" data-dapodik-mode><div class="section-head"><div><h3>Data yang diambil</h3><p>Hanya data yang dipakai e-Rapor: <strong>data siswa</strong> dan <strong>data guru</strong>. Data lain di Dapodik dibiarkan, dan ekstrakurikuler, kokurikuler, serta nilai di e-Rapor tidak disentuh.</p></div></div><div class="dapodik-mode-pilihan">${MODE_GURU.map(mode=>`<label class="dapodik-mode-opsi${modeGuru===mode?' aktif':''}"><input type="radio" name="modeGuru" value="${mode}" data-mode-guru ${modeGuru===mode?'checked':''}/><span><strong>${escapeHtml(label[mode][0])}</strong><small>${escapeHtml(label[mode][1])}</small></span></label>`).join('')}</div></section>`;
  }

  function previewGuru(){
    const daftar=preview.daftarGuru||[];
    const wali=preview.waliRombel||[];
    const bagianDaftar=`<section class="card dapodik-group" data-preview-guru><div class="section-head"><div><h3>Daftar Nama Guru</h3><p>Disimpan sebagai pilihan nama di Data Guru. Tidak membuat akun dan tidak mengubah penugasan.</p></div><span class="badge badge-a">${daftar.length} guru</span></div>${daftar.length?`<div class="table-scroll"><table class="data-table"><thead><tr><th>Nama</th><th>NIP</th></tr></thead><tbody>${daftar.map(item=>`<tr><td><strong>${escapeHtml(item.name)}</strong></td><td>${escapeHtml(item.nip||'—')}</td></tr>`).join('')}</tbody></table></div>`:'<p class="muted">Dapodik tidak mengirim data guru.</p>'}</section>`;
    if(preview.modeGuru!=='rombel')return bagianDaftar;
    const bagianWali=`<section class="card dapodik-group" data-preview-wali><div class="section-head"><div><h3>Wali Kelas dari Dapodik</h3><p>Hanya baris yang dicentang yang mengisi wali kelas. Rombel yang tidak dicentang tetap seperti sekarang dan bisa diisi guru lain di Data Guru.</p></div><span class="badge badge-a">${wali.length} rombel</span></div>${wali.length?`<div class="table-scroll"><table class="data-table"><thead><tr><th>Terapkan</th><th>Rombel</th><th>Guru Dapodik</th><th>Sekarang di e-Rapor</th><th>Catatan</th></tr></thead><tbody>${wali.map(item=>`<tr${item.ganda.length?' class="dapodik-ganda"':''}><td>${item.action==='set'?`<input type="checkbox" data-action-id="${escapeHtml(item.id)}" ${accepted.has(item.id)?'checked':''}/>`:'—'}</td><td><strong>${escapeHtml(item.classId)}</strong></td><td>${escapeHtml(item.name)}${item.nip?`<span>NIP ${escapeHtml(item.nip)}</span>`:''}</td><td>${escapeHtml(item.localName||'(belum diisi)')}</td><td>${item.ganda.length?`<span class="badge badge-inactive">${item.ganda.length+1} rombel</span> `:''}${escapeHtml(item.action==='unchanged'?'Sudah sama.':item.reason||'—')}</td></tr>`).join('')}</tbody></table></div>`:'<p class="muted">Tidak ada rombel Dapodik yang wali kelasnya tercatat.</p>'}</section>`;
    return bagianWali+bagianDaftar;
  }

  function drawPull(){
    actions.innerHTML=`<button class="btn btn-primary" data-pull ${connectionMatches?'':'disabled'}>${icon('download',16)} Ambil Data Dapodik</button>`;
    view.innerHTML=(connectionMatches?pilihanModeGuru():'')+(connectionMatches
      ?(preview?`<section class="card dapodik-summary"><div class="section-head"><div><h3>Pratinjau Perubahan</h3><p>Tidak ada data yang berubah sampai Anda menekan Terapkan Data.</p></div><span class="badge badge-a">${preview.students.length} baris</span></div><div class="assessment-summary">${ACTION_GROUPS.map(([action,judul])=>`<article class="stat-card"><div class="stat-label">${escapeHtml(judul)}</div><div class="stat-value">${preview.counts[action]}</div></article>`).join('')}</div><div class="actions"><button class="btn btn-primary" data-apply>${icon('save',16)} Terapkan Data</button></div></section>${previewGroups()}${previewGuru()}`
        :'<section class="card empty-state"><h3>Belum ada pratinjau</h3><p>Tekan Ambil Data Dapodik untuk menarik data terbaru menjadi pratinjau. Bila ada siswa baru (kelas 1 atau pindahan), cukup tekan lagi kapan saja.</p></section>')
      :lockedNotice());
    view.querySelectorAll('[data-rombel-pratinjau]').forEach(tombol=>tombol.onclick=()=>{rombelPratinjau=tombol.dataset.rombelPratinjau;drawPull();});
    view.querySelectorAll('[data-mode-guru]').forEach(radio=>radio.onchange=()=>{
      if(!radio.checked)return;
      modeGuru=radio.value;
      /* Pratinjau lama dibuat dengan pilihan lain; Admin menarik ulang supaya isinya sesuai. */
      if(preview){preview=null;accepted=new Set();}
      drawPull();
    });
    const tarik=actions.querySelector('[data-pull]');
    if(tarik)tarik.onclick=async()=>{
      view.innerHTML='<section class="card empty-state"><h3>Mengambil data dari Dapodik...</h3></section>';
      try{
        const mentah=await pullDapodikData();
        const dataset=normalizeDapodikDataset(mentah);
        preview=buildDapodikPreview(session,dataset,konteksHarapan(),{modeGuru});
        /* Konflik sengaja tidak dicentang otomatis: Admin harus memutuskannya sendiri. Wali kelas
           yang namanya sudah diketik Admin juga tidak dicentang otomatis. */
        accepted=new Set([
          ...preview.students.filter(item=>item.action!=='conflict'&&item.action!=='unchanged').map(item=>item.id),
          ...preview.waliRombel.filter(item=>item.defaultAccepted).map(item=>item.id)
        ]);
        drawPull();
        toast(`Pratinjau siap: ${preview.counts.create} baru, ${preview.counts.update} berubah, ${preview.counts.conflict} perlu diperiksa.`);
      }catch(error){preview=null;drawPull();toast(error.message,'error');}
    };
    view.querySelectorAll('[data-action-id]').forEach(box=>box.onchange=()=>{
      if(box.checked)accepted.add(box.dataset.actionId);else accepted.delete(box.dataset.actionId);
    });
    const terapkan=view.querySelector('[data-apply]');
    if(terapkan)terapkan.onclick=async()=>{
      const dipilih=[...accepted];
      const adaGuru=(preview.daftarGuru||[]).length>0;
      if(!dipilih.length&&!adaGuru){toast('Belum ada baris yang dipilih untuk diterapkan.','error');return;}
      const jumlahWali=(preview.waliRombel||[]).filter(item=>accepted.has(item.id)).length;
      const jumlahSiswa=dipilih.length-jumlahWali;
      if(!await confirmDialog({title:'Terapkan Data Dapodik',message:`Terapkan ${jumlahSiswa} perubahan Data Siswa${adaGuru?`, simpan ${preview.daftarGuru.length} nama guru`:''}${jumlahWali?`, dan isi ${jumlahWali} wali kelas`:''}? Data lama dipulihkan otomatis bila gagal, dan siswa manual tidak akan terhapus.`,confirmText:'Terapkan'}))return;
      try{
        const hasil=applyDapodikPreview(session,preview,{acceptedActionIds:dipilih});
        preview=null;accepted=new Set();drawPull();
        toast(`Diterapkan: ${hasil.created.students} siswa baru, ${hasil.updated.students} diperbarui, ${hasil.archived.students} dinonaktifkan, ${hasil.teachers?.listed??0} nama guru${hasil.teachers?.assigned?`, ${hasil.teachers.assigned} wali kelas`:''}.`);
      }catch(error){toast(error.message,'error');}
    };
  }

  function pushSummaryCards(summary){
    return `<div class="assessment-summary dapodik-status-grid"><article class="stat-card"><div class="stat-label">Siap Kirim</div><div class="stat-value">${summary.ready}</div></article><article class="stat-card"><div class="stat-label">Berhasil</div><div class="stat-value">${summary.success}</div></article><article class="stat-card"><div class="stat-label">Gagal</div><div class="stat-value">${summary.failed}</div></article><article class="stat-card"><div class="stat-label">Belum Terpetakan</div><div class="stat-value">${summary.blocked}</div></article></div>`;
  }

  const BLOCK_REASONS={STUDENT_NOT_MAPPED:'Siswa belum punya ID Dapodik. Jalankan Ambil Data Dapodik terlebih dahulu.',SUBJECT_NOT_MAPPED:'Mata pelajaran belum dipetakan ke Dapodik.'};

  async function kirim(daftar,label){
    if(!daftar.length){toast('Tidak ada nilai yang perlu dikirim.','error');return;}
    if(!await confirmDialog({title:label,message:`Kirim ${daftar.length} Nilai Rapor ke Dapodik? Nilai yang sudah berhasil terkirim tidak dikirim ulang.`,confirmText:'Kirim'}))return;
    try{
      const hasil=await pushDapodikValues({semesterId:String(config?.semesterId||semesterSesi||''),scores:daftar.map(item=>({queueId:item.queueId,dapodikStudentId:item.dapodikStudentId,dapodikSubjectId:item.dapodikSubjectId,finalScore:item.finalScore,kktp:item.kktp,masteryStatus:item.masteryStatus}))});
      /* Bridge mengembalikan status per item walau sebagian gagal, sehingga yang berhasil
         tetap tercatat berhasil dan tidak ikut dikirim ulang. */
      const items=Array.isArray(hasil?.items)?hasil.items:daftar.map(item=>({queueId:item.queueId,status:'success'}));
      const ringkas=recordDapodikPushResult(session,{items});
      drawPush();
      toast(`Terkirim ${ringkas.sent}, gagal ${ringkas.failed}.`,ringkas.failed?'warning':'success');
    }catch(error){toast(error.message,'error');}
  }

  function drawPush(){
    if(!connectionMatches){actions.innerHTML='';view.innerHTML=lockedNotice();return;}
    const queue=buildDapodikScoreQueue(session);
    const gagal=retryableDapodikScores(session);
    const siap=queue.items.filter(item=>item.status!=='failed');
    actions.innerHTML=`<button class="btn btn-primary" data-push ${siap.length?'':'disabled'}>${icon('upload',16)} Kirim Nilai ke Dapodik</button>${gagal.length?`<button class="btn btn-light" data-retry>Coba Ulang Data Gagal</button>`:''}`;
    const logs=listDapodikSyncLogs(session).filter(item=>item.operation==='push').slice(-10).reverse();
    view.innerHTML=`<section class="card dapodik-summary"><div class="section-head"><div><h3>Status Pengiriman Nilai</h3><p>Nilai yang sudah berhasil terkirim tidak pernah dikirim ulang. Nilai yang direvisi masuk antrean lagi secara otomatis.</p></div></div>${pushSummaryCards(queue.summary)}</section>${queue.blocked.length?`<section class="card dapodik-group"><div class="section-head"><div><h3>Belum Terpetakan</h3><p>Baris berikut tidak dikirim sampai pemetaannya tersedia.</p></div><span class="badge badge-inactive">${queue.blocked.length} baris</span></div><div class="table-scroll"><table class="data-table"><thead><tr><th>Kode</th><th>Penjelasan</th><th>Jumlah</th></tr></thead><tbody>${Object.entries(queue.blocked.reduce((acc,item)=>({...acc,[item.reasonCode]:(acc[item.reasonCode]||0)+1}),{})).map(([kode,jumlah])=>`<tr><td><strong>${escapeHtml(kode)}</strong></td><td>${escapeHtml(BLOCK_REASONS[kode]||'Perlu diperiksa.')}</td><td>${jumlah}</td></tr>`).join('')}</tbody></table></div></section>`:''}${logs.length?`<section class="card dapodik-group"><div class="section-head"><div><h3>Riwayat Pengiriman</h3><p>Sepuluh percobaan terakhir.</p></div></div><div class="table-scroll"><table class="data-table"><thead><tr><th>Waktu</th><th>Status</th><th>Terkirim</th><th>Gagal</th></tr></thead><tbody>${logs.map(item=>`<tr><td>${escapeHtml(String(item.finishedAt||'').replace('T',' ').slice(0,19))}</td><td>${escapeHtml(item.status)}</td><td>${item.counts?.sent?.scores??0}</td><td>${item.counts?.failed?.scores??0}</td></tr>`).join('')}</tbody></table></div></section>`:''}`;
    const tombolKirim=actions.querySelector('[data-push]');
    if(tombolKirim)tombolKirim.onclick=()=>kirim(siap,'Kirim Nilai ke Dapodik');
    const tombolUlang=actions.querySelector('[data-retry]');
    if(tombolUlang)tombolUlang.onclick=()=>kirim(gagal,'Coba Ulang Data Gagal');
  }

  /* Halaman Ambil Data dan Kirim Nilai menguji koneksi sendiri saat dibuka memakai token yang
     sudah tersimpan, sehingga Admin cukup menekan Ambil Data setiap ingin menyegarkan data
     (mis. ada siswa kelas 1 atau siswa pindahan baru) tanpa mengulang Tes Koneksi. */
  async function ujiOtomatis(){
    if(!config?.baseUrl||!config?.tokenConfigured){alasanTerkunci='';return;}
    view.innerHTML='<section class="card empty-state"><h3>Menghubungkan ke Dapodik...</h3></section>';
    try{
      const uji=await testDapodikConnection();
      const cek=cocokkanSemester(uji);
      connectionMatches=uji.matches===true&&cek.cocok;
      alasanTerkunci=connectionMatches?'':(uji.matches===true?cek.keterangan:`NPSN atau semester Dapodik berbeda dari pengaturan (NPSN ${uji.school?.npsn||'kosong'}, semester ${uji.school?.semesterId||'kosong'}). Periksa Web Service Dapodik.`);
    }catch(error){connectionMatches=false;alasanTerkunci=`${error.message} Pastikan aplikasi Dapodik sedang berjalan, lalu buka halaman ini lagi.`;}
  }

  muatConfig().then(async()=>{
    if(bagian!=='service')await ujiOtomatis();
    if(bagian==='service')drawService();
    else if(bagian==='pull')drawPull();
    else drawPush();
  });
  return root;
}
