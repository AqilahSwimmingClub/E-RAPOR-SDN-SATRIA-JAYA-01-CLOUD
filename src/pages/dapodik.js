import { namaSemesterDapodik, normalizeDapodikDataset, semesterDapodikDariSesi } from '../services/dapodik-adapter.js';
import { clearDapodikConfig, dapodikPlatform, discoverDapodik, getDapodikPublicConfig, pullDapodikData, pushDapodikValues, saveDapodikConfig, testDapodikConnection } from '../services/dapodik-bridge.js';
import { MODE_GURU, applyDapodikPreview, buildDapodikPreview, buildDapodikScoreQueue, listDapodikSyncLogs, recordDapodikPushResult, retryableDapodikScores, selectableDapodikActions } from '../services/dapodik-sync.js';
import { listStudents } from '../services/students.js';
import { CLASSES } from '../data/constants.js';
import { confirmDialog, el, escapeHtml, toast } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { navigate } from '../core/router.js';
import { pasangLihatSandi } from '../ui/lihat-sandi.js';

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

/* v1.5.35: hanya satu pengiriman pada satu waktu. Disimpan di luar halaman supaya kuncinya tetap
   berlaku walau Admin berpindah menu selagi nilai masih dikirim. */
let pengiriman=null;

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
    if(config?.semesterId&&semesterSesi&&config.semesterId!==semesterSesi)return {cocok:false,keterangan:`Kolom Semester pada Web Service Dapodik diisi ${namaSemesterDapodik(config.semesterId)}, sedangkan e-Rapor dibuka pada ${namaSemesterDapodik(semesterSesi)}. Kosongkan kolom Semester supaya otomatis, atau masuk pada semester yang sama.`};
    if(config?.semesterId)return {cocok:true,keterangan:`semester ${namaSemesterDapodik(config.semesterId)} cocok`};
    if(!dapodik)return {cocok:true,keterangan:'semester dicocokkan saat Ambil Semua Data'};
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

  /* TAMPILAN SEPERTI e-RAPOR KEMENDIKBUD (v1.5.13).
     Ambil Data dan Kirim Nilai dibuka dengan kartu "ULR Dapodik · Token / Key · NPSN · Semester"
     seperti aplikasi resmi. Bedanya satu: token TIDAK pernah ditampilkan (aplikasi resmi
     menampilkannya terbuka); di sini hanya keterangan "tersimpan", karena token adalah kunci
     masuk ke Dapodik sekolah. Semester mengikuti periode e-Rapor yang sedang dibuka supaya nilai
     tidak terkirim ke semester yang salah. */
  function hostDari(url){try{return new URL(url).hostname||'—';}catch{return String(url||'').replace(/^https?:\/\//,'').split(/[:/]/)[0]||'—';}}
  function namaSemesterAktif(){const id=config?.semesterId||semesterSesi;return id?namaSemesterDapodik(id):'Otomatis mengikuti Dapodik';}
  function tokenTertutup(){return config?.tokenConfigured?'•••••••••••• (tersimpan, disembunyikan)':'Belum diisi';}
  function kartuKoneksi(judul,{proses=false,tombol=''}={}){
    const baca=(label,nilai)=>`<div class="field"><label>${escapeHtml(label)}</label><input class="input" value="${escapeHtml(nilai)}" readonly/></div>`;
    const pilihanProses=proses?`<div class="field form-span-2"><label for="prosesDapodik">Proses :</label><select class="input" id="prosesDapodik" data-proses><option value="tes">Tes Koneksi Dapodik</option><option value="semester">Ambil Semester Saja</option><option value="semua">Ambil Semua Data</option></select></div>`:'';
    const belumTerisi=!config?.baseUrl||!config?.tokenConfigured;
    const catatan=belumTerisi
      ? 'Kolom di bawah hanya tampilan dan tidak bisa diketik di sini. Alamat, Token, dan NPSN diisi di menu <strong>Web Service Dapodik</strong> — tekan tombol di bawah.'
      : 'Kolom di bawah hanya tampilan. Untuk mengubah alamat, token, atau NPSN, buka menu <strong>Web Service Dapodik</strong>.';
    return `<section class="card dapodik-kartu-koneksi" data-kartu-koneksi><div class="section-head"><div><h3>${escapeHtml(judul)}</h3><p class="dapodik-kartu-catatan">${catatan}</p></div></div><div class="form-grid">${baca('URL Dapodik :',config?.baseUrl||'Belum diisi')}${baca('Token / Key :',tokenTertutup())}${baca('NPSN :',config?.npsn||'Belum diisi')}<div class="field"><label>Semester :</label><select class="input" disabled><option>${escapeHtml(namaSemesterAktif())}</option></select></div>${pilihanProses}</div><div class="dapodik-result" data-hasil-kartu>${pesanKartu}</div><div class="actions"><button class="btn ${belumTerisi?'btn-primary':'btn-light'}" type="button" data-ke-service>${icon('settings',16)} ${belumTerisi?'Isi di Web Service Dapodik':'Ubah di Web Service Dapodik'}</button>${tombol}</div></section>`;
  }
  let pesanKartu='';
  async function tesDariKartu(hasil,{semesterSaja=false}={}){
    hasil.innerHTML='<div class="source-banner">Menguji koneksi ke Dapodik...</div>';
    try{
      const uji=await testDapodikConnection();const cek=cocokkanSemester(uji);
      connectionMatches=uji.matches===true&&cek.cocok;
      alasanTerkunci=connectionMatches?'':(uji.matches===true?cek.keterangan:`NPSN atau semester Dapodik berbeda dari pengaturan (NPSN ${uji.school?.npsn||'kosong'}, semester ${uji.school?.semesterId||'kosong'}).`);
      const semesterDapodik=uji?.school?.semesterId?namaSemesterDapodik(uji.school.semesterId):'tidak dikirim Dapodik';
      hasil.innerHTML=connectionMatches
        ?`<div class="source-banner">${semesterSaja?`Semester aktif Dapodik: <strong>${escapeHtml(semesterDapodik)}</strong>. `:''}Terhubung ke ${escapeHtml(uji.school?.name||'sekolah Dapodik')} · NPSN ${escapeHtml(uji.school?.npsn||'')} · ${escapeHtml(cek.keterangan)}.</div>`
        :`<div class="source-banner warning-banner">${escapeHtml(alasanTerkunci)}</div>`;
    }catch(error){connectionMatches=false;alasanTerkunci=error.message;hasil.innerHTML=`<div class="source-banner warning-banner">${escapeHtml(error.message)}</div>`;}
    pesanKartu=hasil.innerHTML;
    return connectionMatches;
  }

  async function muatConfig(){
    try{config=await getDapodikPublicConfig();}
    catch(error){config=null;toast(error.message,'error');}
    return config;
  }

  function drawService(){
    const isi=config||{baseUrl:'',npsn:'',semesterId:'',tokenConfigured:false};
    actions.innerHTML='';
    /* Tabel koneksi seperti "WEB SERVICE APLIKASI DAPODIK" milik e-Rapor resmi. Aplikasi ini
       menyimpan satu koneksi per perangkat; Key tidak ditampilkan. */
    const adaKoneksi=Boolean(isi.baseUrl);
    const tabelKoneksi=`<section class="card dapodik-tabel-koneksi" data-tabel-koneksi><div class="section-head"><div><h3>Web Service Aplikasi Dapodik</h3><p>Koneksi yang tersimpan di perangkat ini.</p></div></div><div class="table-scroll"><table class="data-table"><thead><tr><th>No</th><th>Nama Koneksi</th><th>IP Address Server e-Rapor</th><th>IP Address Server Dapodik</th><th>Key</th><th>NPSN Sekolah</th><th>Opsi</th></tr></thead><tbody>${adaKoneksi?`<tr><td>1</td><td>Koneksi e-Rapor</td><td>localhost</td><td>${escapeHtml(hostDari(isi.baseUrl))}</td><td>${isi.tokenConfigured?'•••••••• (tersimpan)':'Belum diisi'}</td><td>${escapeHtml(isi.npsn||'—')}</td><td><div class="actions"><button class="btn btn-light" type="button" data-edit-koneksi>${icon('edit',15)} Edit</button><button class="btn btn-light" type="button" data-hapus-koneksi>${icon('trash',15)} Hapus</button></div></td></tr>`:'<tr><td colspan="7" class="muted">Belum ada koneksi. Isi formulir di bawah, lalu tekan Simpan Konfigurasi.</td></tr>'}</tbody></table></div><div class="actions"><button class="btn btn-light" type="button" data-tes-tabel ${adaKoneksi?'':'disabled'}>${icon('shuffle',16)} Tes Koneksi</button></div><div class="dapodik-result" data-hasil-tabel></div></section>`;
    view.innerHTML=tabelKoneksi+`<form class="card dapodik-form" data-config><div class="section-head"><div><h3>Profil Koneksi Dapodik</h3><p>Token disimpan terenkripsi pada perangkat ini (aplikasi Windows atau Android) dan tidak pernah dikirim kembali ke halaman ini.</p></div><span class="badge ${isi.tokenConfigured?'badge-active':'badge-inactive'}">${isi.tokenConfigured?'Token tersimpan':'Token belum diisi'}</span></div><div class="form-grid"><div class="field form-span-2"><label>Alamat Web Service Dapodik</label><input class="input" name="baseUrl" value="${escapeHtml(isi.baseUrl||'')}" placeholder="http://192.168.1.10:5774" required/><small class="muted" data-petunjuk-alamat>Aplikasi rapor tidak harus dipasang di laptop Dapodik: tekan <strong>Cari Dapodik di Jaringan</strong> atau isi alamatnya. Dapodik di komputer ini: <code>http://localhost:5774</code> · Dapodik di komputer lain (WiFi sekolah yang sama): <code>http://192.168.x.x:5774</code> · Lewat Radmin VPN: <code>http://26.x.x.x:5774</code>, dan komputer ini harus tersambung ke Radmin VPN sekolah.</small><div class="actions" style="margin-top:8px"><button class="btn btn-light" type="button" data-discover>${icon('database',16)} Cari Dapodik di Jaringan</button></div><div data-discover-result></div></div><div class="field"><label>NPSN</label><input class="input" name="npsn" value="${escapeHtml(isi.npsn||'')}" required/></div><div class="field"><label>Semester Dapodik</label><input class="input" name="semesterId" value="${escapeHtml(isi.semesterId||'')}" placeholder="Kosongkan = otomatis" inputmode="numeric" data-semester/><small class="muted">Kosongkan supaya otomatis ikut semester aktif Dapodik setiap ganti semester dan tahun pelajaran. Token tidak perlu diisi ulang.</small></div><div class="field form-span-2"><label>Token Dapodik</label><input class="input" type="password" name="token" placeholder="${isi.tokenConfigured?'Terisi. Ketik ulang hanya bila ingin mengganti.':'Tempel token Dapodik'}" autocomplete="off"/></div></div><div class="dapodik-result" data-result></div><div class="actions"><button class="btn btn-light" type="button" data-reset>Reset Form Data</button><button class="btn btn-light" type="button" data-test>${icon('shuffle',16)} Tes Koneksi</button><button class="btn btn-primary" type="submit">${icon('save',16)} Simpan Konfigurasi</button></div></form>`;
    const form=view.querySelector('[data-config]'),hasil=view.querySelector('[data-result]');
    /* Tombol mata hanya mengubah tampilan ketikan token. Token yang sudah tersimpan tetap tidak
       pernah ditampilkan: kolomnya kosong dan hanya tertulis "tersimpan" di placeholder. */
    pasangLihatSandi(form.elements.token);
    form.onsubmit=async event=>{
      event.preventDefault();const fields=event.currentTarget.elements;
      const input={baseUrl:fields.baseUrl.value,npsn:fields.npsn.value,semesterId:fields.semesterId.value.replace(/\D/g,''),token:fields.token.value};
      if(!input.token&&isi.tokenConfigured)delete input.token;
      try{config=await saveDapodikConfig(input);connectionMatches=false;drawService();toast('Konfigurasi Dapodik tersimpan.');}
      catch(error){toast(error.message,'error');}
    };
    const tempatCari=view.querySelector('[data-discover-result]');
    view.querySelector('[data-discover]').onclick=async event=>{
      const tombol=event.currentTarget;tombol.disabled=true;
      tempatCari.innerHTML='<div class="source-banner">Mencari Dapodik di jaringan... (sekitar 5–15 detik)</div>';
      try{
        const hasilCari=await discoverDapodik();
        const daftar=hasilCari.found||[];
        if(!daftar.length){
          tempatCari.innerHTML=`<div class="source-banner warning-banner">Dapodik tidak ditemukan di jaringan ${escapeHtml((hasilCari.networks||[]).join(', ')||'komputer ini')}. Periksa: (1) laptop Dapodik menyala dan aplikasi Dapodik sudah dibuka; (2) kedua perangkat tersambung ke WiFi/kabel yang sama; (3) di laptop Dapodik, Firewall Windows mengizinkan port 5774.</div>`;
          return;
        }
        tempatCari.innerHTML=`<div class="source-banner">Ditemukan ${daftar.length} komputer dengan layanan Dapodik. Tekan Pakai untuk mengisi alamat.</div><div class="actions" style="flex-wrap:wrap;margin-top:6px">${daftar.map(item=>`<button class="btn btn-light" type="button" data-pakai="${escapeHtml(item.url)}">Pakai ${escapeHtml(item.url)}${item.thisComputer?' (komputer ini)':''}</button>`).join('')}</div>`;
        tempatCari.querySelectorAll('[data-pakai]').forEach(button=>{button.onclick=()=>{form.elements.baseUrl.value=button.dataset.pakai;toast('Alamat diisi. Tekan Simpan Konfigurasi, lalu Tes Koneksi.');};});
      }catch(error){tempatCari.innerHTML=`<div class="source-banner warning-banner">${escapeHtml(error.message)}</div>`;}
      finally{tombol.disabled=false;}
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
    const hapusKoneksi=async()=>{
      if(!await confirmDialog({title:'Reset Form Data',message:'Hapus alamat, NPSN, semester, dan token Dapodik dari komputer ini? Data siswa dan nilai tidak terpengaruh.',confirmText:'Reset',danger:true}))return;
      try{config=await clearDapodikConfig();connectionMatches=false;drawService();toast('Konfigurasi Dapodik dihapus.','warning');}
      catch(error){toast(error.message,'error');}
    };
    view.querySelector('[data-reset]').onclick=hapusKoneksi;
    const tombolHapus=view.querySelector('[data-hapus-koneksi]');if(tombolHapus)tombolHapus.onclick=hapusKoneksi;
    const tombolEdit=view.querySelector('[data-edit-koneksi]');if(tombolEdit)tombolEdit.onclick=()=>{form.scrollIntoView({behavior:'smooth',block:'start'});form.elements.baseUrl.focus();};
    const tesTabel=view.querySelector('[data-tes-tabel]');if(tesTabel)tesTabel.onclick=()=>tesDariKartu(view.querySelector('[data-hasil-tabel]'));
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
    return `<section class="card dapodik-mode" data-dapodik-mode><div class="section-head"><div><h3>Data yang diambil</h3><p>Seperti e-Rapor resmi: <strong>data sekolah</strong>, <strong>siswa</strong>, <strong>guru</strong>, <strong>kode mata pelajaran</strong>, dan <strong>daftar ekstrakurikuler</strong>. Setiap bagian bisa dicentang atau tidak. Nilai, predikat ekskul, dan kokurikuler di e-Rapor tidak disentuh.</p></div></div><div class="dapodik-mode-pilihan">${MODE_GURU.map(mode=>`<label class="dapodik-mode-opsi${modeGuru===mode?' aktif':''}"><input type="radio" name="modeGuru" value="${mode}" data-mode-guru ${modeGuru===mode?'checked':''}/><span><strong>${escapeHtml(label[mode][0])}</strong><small>${escapeHtml(label[mode][1])}</small></span></label>`).join('')}</div></section>`;
  }

  function previewGuru(){
    const daftar=preview.daftarGuru||[];
    const wali=preview.waliRombel||[];
    const bagianDaftar=`<section class="card dapodik-group" data-preview-guru><div class="section-head"><div><h3>Daftar Nama Guru</h3><p>Disimpan sebagai pilihan nama di Data Guru. Tidak membuat akun dan tidak mengubah penugasan.</p></div><span class="badge badge-a">${daftar.length} guru</span></div>${daftar.length?`<div class="table-scroll"><table class="data-table"><thead><tr><th>Nama</th><th>NIP</th></tr></thead><tbody>${daftar.map(item=>`<tr><td><strong>${escapeHtml(item.name)}</strong></td><td>${escapeHtml(item.nip||'—')}</td></tr>`).join('')}</tbody></table></div>`:'<p class="muted">Dapodik tidak mengirim data guru.</p>'}</section>`;
    if(preview.modeGuru!=='rombel')return bagianDaftar;
    const bagianWali=`<section class="card dapodik-group" data-preview-wali><div class="section-head"><div><h3>Wali Kelas dari Dapodik</h3><p>Hanya baris yang dicentang yang mengisi wali kelas. Rombel yang tidak dicentang tetap seperti sekarang dan bisa diisi guru lain di Data Guru.</p></div><span class="badge badge-a">${wali.length} rombel</span></div>${wali.length?`<div class="table-scroll"><table class="data-table"><thead><tr><th>Terapkan</th><th>Rombel</th><th>Guru Dapodik</th><th>Sekarang di e-Rapor</th><th>Catatan</th></tr></thead><tbody>${wali.map(item=>`<tr${item.ganda.length?' class="dapodik-ganda"':''}><td>${item.action==='set'?`<input type="checkbox" data-action-id="${escapeHtml(item.id)}" ${accepted.has(item.id)?'checked':''}/>`:'—'}</td><td><strong>${escapeHtml(item.classId)}</strong></td><td>${escapeHtml(item.name)}${item.nip?`<span>NIP ${escapeHtml(item.nip)}</span>`:''}</td><td>${escapeHtml(item.localName||'(belum diisi)')}</td><td>${item.ganda.length?`<span class="badge badge-inactive">${item.ganda.length+1} rombel</span> `:''}${escapeHtml(item.action==='unchanged'?'Sudah sama.':item.reason||'—')}</td></tr>`).join('')}</tbody></table></div>`:'<p class="muted">Tidak ada rombel Dapodik yang wali kelasnya tercatat.</p>'}</section>`;
    return bagianWali+bagianDaftar;
  }

  const centang=item=>`<input type="checkbox" data-action-id="${escapeHtml(item.id)}" ${accepted.has(item.id)?'checked':''}/>`;
  function kartu(judul,keterangan,badge,isi){return `<section class="card dapodik-group"><div class="section-head"><div><h3>${escapeHtml(judul)}</h3><p>${escapeHtml(keterangan)}</p></div><span class="badge badge-a">${escapeHtml(badge)}</span></div><div class="table-scroll"><table class="data-table">${isi}</table></div></section>`;}

  /* Bagian di luar siswa dan guru, seperti e-Rapor resmi: sekolah, mapel, ekstrakurikuler. */
  function referenceGroups(){
    const bagian=[];
    for(const item of preview.school||[]){
      bagian.push(kartu('Data Sekolah','Identitas sekolah dan kepala sekolah dari Dapodik.',`${item.changes.length} kolom`,
        `<thead><tr><th>${centang(item)}</th><th>Kolom</th><th>Sekarang</th><th>Dari Dapodik</th></tr></thead><tbody>${item.changes.map(change=>`<tr><td></td><td><strong>${escapeHtml(change.label)}</strong></td><td>${escapeHtml(change.local||'—')}</td><td>${escapeHtml(change.remote)}</td></tr>`).join('')}</tbody>`));
    }
    const mapel=(preview.subjectMappings||[]);
    if(mapel.length){
      bagian.push(kartu('Mata Pelajaran','Pasangan mapel aplikasi dengan kode mapel Dapodik, dipakai saat Kirim Nilai.',`${mapel.filter(item=>item.action!=='unmatched').length} dari ${mapel.length} cocok`,
        `<thead><tr><th>Terapkan</th><th>Mapel</th><th>Kode Dapodik</th><th>Catatan</th></tr></thead><tbody>${mapel.map(item=>`<tr><td>${item.action==='update'?centang(item):'—'}</td><td><strong>${escapeHtml(item.name)}</strong></td><td>${escapeHtml(item.candidates.join(', ')||'—')}</td><td>${escapeHtml(item.action==='unchanged'?'Sudah sama':item.reason||'Akan dipasangkan')}</td></tr>`).join('')}</tbody>`));
    }
    const ekskul=(preview.extracurriculars||[]);
    if(ekskul.length){
      bagian.push(kartu('Ekstrakurikuler','Kelompok ekskul dan anggotanya. Muncul sebagai pilihan cepat pada Input Ekstrakurikuler; predikat dan deskripsi tetap diisi guru.',`${ekskul.length} ekskul`,
        `<thead><tr><th>Terapkan</th><th>Ekskul</th><th>Anggota</th></tr></thead><tbody>${ekskul.map(item=>`<tr><td>${centang(item)}</td><td><strong>${escapeHtml(item.name)}</strong></td><td>${item.members.length} siswa</td></tr>`).join('')}</tbody>`));
    }
    return bagian.join('');
  }

  let prosesTerpilih='tes';
  function drawPull(){
    actions.innerHTML='';
    view.innerHTML=kartuKoneksi('Ambil Data Dapodik',{proses:true,tombol:`<button class="btn btn-primary" type="button" data-proses-jalan>${icon('database',16)} Proses</button>`})+(connectionMatches?pilihanModeGuru():'')+(connectionMatches
      ?(preview?`<section class="card dapodik-summary"><div class="section-head"><div><h3>Pratinjau Perubahan</h3><p>Tidak ada data yang berubah sampai Anda menekan Terapkan Data.</p></div><span class="badge badge-a">${preview.students.length} baris</span></div>${(preview.peringatan||[]).map(teks=>`<div class="source-banner warning-banner">${escapeHtml(teks)}</div>`).join('')}<div class="assessment-summary">${ACTION_GROUPS.map(([action,judul])=>`<article class="stat-card"><div class="stat-label">${escapeHtml(judul)}</div><div class="stat-value">${preview.counts[action]}</div></article>`).join('')}</div><div class="actions"><button class="btn btn-primary" data-apply>${icon('save',16)} Terapkan Data</button></div></section>${referenceGroups()}${previewGroups()}${previewGuru()}`
        :'<section class="card empty-state"><h3>Belum ada pratinjau</h3><p>Tekan Ambil Data Dapodik untuk menarik data terbaru menjadi pratinjau. Bila ada siswa baru (kelas 1 atau pindahan), cukup tekan lagi kapan saja.</p></section>')
      :lockedNotice());
    view.querySelector('[data-ke-service]')?.addEventListener('click',()=>navigate('dapodik-service'));
    view.querySelectorAll('[data-rombel-pratinjau]').forEach(tombol=>tombol.onclick=()=>{rombelPratinjau=tombol.dataset.rombelPratinjau;drawPull();});
    view.querySelectorAll('[data-mode-guru]').forEach(radio=>radio.onchange=()=>{
      if(!radio.checked)return;
      modeGuru=radio.value;
      /* Pratinjau lama dibuat dengan pilihan lain; Admin menarik ulang supaya isinya sesuai. */
      if(preview){preview=null;accepted=new Set();}
      drawPull();
    });
    /* Proses seperti e-Rapor resmi: Tes Koneksi Dapodik / Ambil Semester Saja / Ambil Semua Data.
       Ambil Semua Data tetap berhenti di PRATINJAU; tidak ada yang berubah sebelum Terapkan Data. */
    const pilihProses=view.querySelector('[data-proses]');
    if(pilihProses)pilihProses.value=prosesTerpilih;
    view.querySelector('[data-proses-jalan]').onclick=async()=>{
      prosesTerpilih=pilihProses.value;
      const hasilKartu=view.querySelector('[data-hasil-kartu]');
      const tersambung=await tesDariKartu(hasilKartu,{semesterSaja:prosesTerpilih==='semester'});
      if(prosesTerpilih!=='semua'||!tersambung){drawPull();return;}
      await tarikData();
    };
    async function tarikData(){
      view.innerHTML='<section class="card empty-state"><h3>Mengambil data dari Dapodik...</h3></section>';
      try{
        const mentah=await pullDapodikData({semesterId:String(config?.semesterId||semesterSesi||'')});
        const dataset=normalizeDapodikDataset(mentah);
        preview=buildDapodikPreview(session,dataset,konteksHarapan(),{modeGuru});
        /* Konflik sengaja tidak dicentang otomatis: Admin harus memutuskannya sendiri. Wali kelas
           yang namanya sudah diketik Admin juga tidak dicentang otomatis. */
        accepted=new Set(selectableDapodikActions(preview)
          .filter(item=>item.action!=='conflict'&&(item.defaultAccepted!==false))
          .map(item=>item.id));
        drawPull();
        toast(`Pratinjau siap: ${preview.counts.create} baru, ${preview.counts.update} berubah, ${preview.counts.conflict} perlu diperiksa.`);
      }catch(error){preview=null;drawPull();toast(error.message,'error');}
    }
    view.querySelectorAll('[data-action-id]').forEach(box=>box.onchange=()=>{
      if(box.checked)accepted.add(box.dataset.actionId);else accepted.delete(box.dataset.actionId);
    });
    const terapkan=view.querySelector('[data-apply]');
    if(terapkan)terapkan.onclick=async()=>{
      const dipilih=[...accepted];
      const adaGuru=(preview.daftarGuru||[]).length>0;
      if(!dipilih.length&&!adaGuru){toast('Belum ada baris yang dipilih untuk diterapkan.','error');return;}
      const hitung=daftar=>(daftar||[]).filter(item=>accepted.has(item.id)).length;
      const jumlahWali=hitung(preview.waliRombel);
      const jumlahSiswa=hitung(preview.students);
      const lain=[hitung(preview.school)?'data sekolah':'',hitung(preview.subjectMappings)?`${hitung(preview.subjectMappings)} kode mapel`:'',hitung(preview.extracurriculars)?`${hitung(preview.extracurriculars)} ekskul`:''].filter(Boolean);
      if(!await confirmDialog({title:'Terapkan Data Dapodik',message:`Terapkan ${jumlahSiswa} perubahan Data Siswa${adaGuru?`, simpan ${preview.daftarGuru.length} nama guru`:''}${jumlahWali?`, isi ${jumlahWali} wali kelas`:''}${lain.length?`, serta ${lain.join(', ')}`:''}? Data lama dipulihkan otomatis bila gagal, dan siswa manual tidak akan terhapus.`,confirmText:'Terapkan'}))return;
      try{
        const hasil=applyDapodikPreview(session,preview,{acceptedActionIds:dipilih});
        preview=null;accepted=new Set();drawPull();
        const u=hasil.updated;
        toast(`Diterapkan: ${hasil.created.students} siswa baru, ${u.students} diperbarui, ${hasil.archived.students} dinonaktifkan, ${hasil.teachers?.listed??0} nama guru${hasil.teachers?.assigned?`, ${hasil.teachers.assigned} wali kelas`:''}${u.school?', data sekolah':''}${u.subjects?`, ${u.subjects} mapel`:''}${u.extracurriculars?`, ${u.extracurriculars} ekskul`:''}.`);
      }catch(error){toast(error.message,'error');}
    };
  }

  function pushSummaryCards(summary){
    return `<div class="assessment-summary dapodik-status-grid"><article class="stat-card"><div class="stat-label">Siap Kirim</div><div class="stat-value">${summary.ready}</div></article><article class="stat-card"><div class="stat-label">Berhasil</div><div class="stat-value">${summary.success}</div></article><article class="stat-card"><div class="stat-label">Gagal</div><div class="stat-value">${summary.failed}</div></article><article class="stat-card"><div class="stat-label">Belum Terpetakan</div><div class="stat-value">${summary.blocked}</div></article></div>`;
  }

  const BLOCK_REASONS={STUDENT_NOT_MAPPED:'Siswa belum punya ID Dapodik. Jalankan Ambil Data Dapodik terlebih dahulu.',SUBJECT_NOT_MAPPED:'Mata pelajaran belum dipetakan ke Dapodik.',NO_SCORE:'Nilai rapor siswa masih kosong, jadi tidak dikirim.',RELIGION_MISMATCH:'Mapel agama tidak sesuai agama siswa di Data Siswa, jadi tidak dikirim.',RELIGION_EMPTY:'Agama siswa belum diisi di Data Siswa. Isi dahulu supaya nilai agamanya bisa dikirim.'};
  const FAIL_REASONS={AUTH:'Token atau IP ditolak Dapodik.',TIMEOUT:'Dapodik tidak menjawab tepat waktu.',NETWORK:'Tidak dapat terhubung ke Dapodik.',SEMESTER_MISMATCH:'Rombel Dapodik berasal dari semester lain.',STUDENT_NOT_IN_ROMBEL:'Siswa tidak ada di rombel reguler Dapodik semester ini.',LESSON_NOT_FOUND:'Pembelajaran mapel ini tidak ada di rombel Dapodik.',INVALID_SCORE:'Nilai di luar 0 sampai 100.',MATEV_REJECTED:'Dapodik menolak pendaftaran mata evaluasi.',REJECTED:'Dapodik menolak nilai ini.',SCORE_LIST_FAILED:'Daftar nilai lama di Dapodik gagal dibaca, jadi tidak dikirim agar tidak ganda.',NOT_VERIFIED:'Dapodik menerima kiriman, tetapi nilainya tidak terbaca kembali. Periksa di Dapodik.'};

  const barisKirim=daftar=>daftar.map(item=>({queueId:item.queueId,dapodikStudentId:item.dapodikStudentId,dapodikSubjectId:item.dapodikSubjectId,dapodikSubjectIds:item.dapodikSubjectIds,subjectName:item.subjectName,finalScore:item.finalScore,kktp:item.kktp,masteryStatus:item.masteryStatus}));

  const teksKemajuan=()=>pengiriman.selesai?`${pengiriman.selesai} dari ${pengiriman.total} nilai diproses.`:`Menyiapkan ${pengiriman.total} nilai...`;
  function mulaiKirim(label,total){
    if(pengiriman){toast('Pengiriman sebelumnya masih berjalan. Tunggu sampai selesai.','error');return false;}
    pengiriman={label,total,selesai:0,segarkan:drawPush};
    drawPush();
    return true;
  }
  function catatKemajuan(selesai){
    if(!pengiriman)return;
    pengiriman.selesai=selesai;
    const teks=globalThis.document?.querySelector?.('[data-kemajuan]');
    if(teks)teks.textContent=teksKemajuan();
  }
  function selesaiKirim(){const segarkan=pengiriman?.segarkan;pengiriman=null;segarkan?.();}
  function kartuSedangKirim(){
    if(!pengiriman)return '';
    return `<section class="card dapodik-group" data-sedang-kirim role="status"><div class="section-head"><div><h3>Sedang berjalan: ${escapeHtml(pengiriman.label)}</h3><p><strong data-kemajuan>${escapeHtml(teksKemajuan())}</strong></p><p>Bisa memakan waktu beberapa menit. Biarkan aplikasi ini tetap terbuka dan layar menyala sampai selesai.</p></div></div></section>`;
  }

  /* Langkah 2 alur resmi e-Rapor: daftarkan mata evaluasi (rombel + mapel) ke Dapodik.
     Matev yang sudah ada di Dapodik dipakai ulang, tidak dibuat dua kali. */
  async function kirimMatev(daftar){
    if(!daftar.length){toast('Tidak ada nilai yang memerlukan Matev.','error');return;}
    if(!await confirmDialog({title:'Kirim Matev',message:`Daftarkan mata evaluasi rapor Kelas ${kelasKirim} ke Dapodik? Nilai belum dikirim pada langkah ini.`,confirmText:'Kirim Matev'}))return;
    if(!mulaiKirim(`Kirim Matev Kelas ${kelasKirim}`,daftar.length))return;
    try{
      const hasil=await pushDapodikValues({mode:'matev',semesterId:String(config?.semesterId||semesterSesi||''),scores:barisKirim(daftar)});
      if(hasil?.error){toast(`Kirim Matev gagal (${hasil.error}).`,'error');return;}
      const m=hasil?.matev||{sent:0,existing:0,failed:0};
      toast(`Matev: ${m.sent} baru dikirim, ${m.existing} sudah ada, ${m.failed} gagal.`,m.failed?'warning':'success');
    }catch(error){toast(error.message,'error');}finally{selesaiKirim();}
  }

  async function kirim(daftar,label){
    if(!daftar.length){toast('Tidak ada nilai yang perlu dikirim.','error');return;}
    if(!await confirmDialog({title:label,message:`Kirim ${daftar.length} Nilai Rapor Kelas ${kelasKirim} ke Dapodik? Nilai yang sudah berhasil terkirim tidak dikirim ulang.`,confirmText:'Kirim'}))return;
    if(!mulaiKirim(label,daftar.length))return;
    try{
      const hasil=await pushDapodikValues({mode:'nilai',semesterId:String(config?.semesterId||semesterSesi||''),scores:barisKirim(daftar)},catatKemajuan);
      /* Bridge mengembalikan status per item walau sebagian gagal, sehingga yang berhasil
         tetap tercatat berhasil dan tidak ikut dikirim ulang. */
      if(!Array.isArray(hasil?.items))throw new Error('Hasil pengiriman tidak terbaca. Periksa nilainya di Dapodik sebelum mengirim lagi.');
      const items=hasil.items;
      const ringkas=recordDapodikPushResult(session,{items});
      toast(`Terkirim ${ringkas.sent}, gagal ${ringkas.failed}.`,ringkas.failed?'warning':'success');
    }catch(error){toast(error.message,'error');}finally{selesaiKirim();}
  }

  const namaSiswaKirim=item=>listStudents(session).find(siswa=>siswa.dapodikId===item?.dapodikStudentId)?.name||'siswa';

  /* Kirim per kelas: sengaja tidak ada kelas bawaan, supaya tidak ada nilai yang terkirim
     sebelum Admin memilih kelasnya sendiri. */
  let kelasKirim='';
  function pilihanKelas(){
    const antrean=buildDapodikScoreQueue(session).items;
    const jumlah=new Map();
    for(const item of antrean)jumlah.set(item.classId,(jumlah.get(item.classId)||0)+1);
    const opsi=CLASSES.map(id=>`<option value="${escapeHtml(id)}" ${id===kelasKirim?'selected':''}>Kelas ${escapeHtml(id)} (${jumlah.get(id)||0} nilai belum terkirim)</option>`).join('');
    return `<section class="card dapodik-group"><div class="field"><label for="kelasKirimDapodik">Kelas yang dikirim :</label><select class="input" id="kelasKirimDapodik" data-kelas-kirim><option value="">Pilih kelas dahulu</option>${opsi}</select><small class="muted">Semua tombol kirim hanya berlaku untuk kelas yang dipilih.</small></div></section>`;
  }

  /* Nilai agama yang telanjur ada di Dapodik tidak dihapus otomatis: Admin menghapusnya di Dapodik. */
  function kartuAgamaTerkirim(daftar){
    if(!daftar.length)return '';
    const siswa=new Map(listStudents(session).map(item=>[item.id,item]));
    const baris=daftar.map(item=>({...item,nama:siswa.get(item.studentId)?.name||'Siswa nonaktif',agama:siswa.get(item.studentId)?.religion||''}))
      .sort((a,b)=>a.classId.localeCompare(b.classId)||a.subjectName.localeCompare(b.subjectName,'id')||a.nama.localeCompare(b.nama,'id'));
    return `<section class="card dapodik-group" data-agama-terkirim><div class="section-head"><div><h3>Nilai Agama yang Perlu Dihapus di Dapodik</h3><p>Nilai berikut pernah terkirim, tetapi tidak sesuai agama siswa di Data Siswa. Hapus di Dapodik lewat Nilai, Rapor. Bila agama siswa yang salah atau kosong, perbaiki Data Siswa. Daftar ini tetap tampil walau nilainya sudah dihapus di Dapodik.</p></div><span class="badge badge-inactive">${baris.length} nilai</span></div><div class="table-scroll"><table class="data-table"><thead><tr><th>Kelas</th><th>Siswa</th><th>Agama siswa</th><th>Mapel yang terkirim</th></tr></thead><tbody>${baris.map(item=>`<tr><td>${escapeHtml(item.classId)}</td><td>${escapeHtml(item.nama)}</td><td>${escapeHtml(item.agama||'Belum diisi')}</td><td>${escapeHtml(item.subjectName)}</td></tr>`).join('')}</tbody></table></div></section>`;
  }

  function drawPush(){
    if(pengiriman)pengiriman.segarkan=drawPush;
    const tombolTes=`<button class="btn btn-light" type="button" data-tes-kirim>${icon('shuffle',16)} Tes Koneksi</button>`;
    if(!connectionMatches){actions.innerHTML='';view.innerHTML=kartuKoneksi('Kirim Data Nilai ke Dapodik',{tombol:tombolTes})+lockedNotice();view.querySelector('[data-ke-service]')?.addEventListener('click',()=>navigate('dapodik-service'));view.querySelector('[data-tes-kirim]').onclick=async()=>{await tesDariKartu(view.querySelector('[data-hasil-kartu]'));drawPush();};return;}
    const queue=buildDapodikScoreQueue(session,{classId:kelasKirim});
    const gagal=retryableDapodikScores(session,{classId:kelasKirim});
    const siap=queue.items.filter(item=>item.status!=='failed');
    actions.innerHTML='';
    const tombolKartu=tombolTes+`<button class="btn btn-light" data-matev ${kelasKirim&&queue.items.length?'':'disabled'}>Kirim Matev</button><button class="btn btn-light" data-push-satu ${kelasKirim&&siap.length?'':'disabled'}>Uji Kirim 1 Nilai</button><button class="btn btn-primary" data-push ${kelasKirim&&siap.length?'':'disabled'}>${icon('upload',16)} ${kelasKirim?`Kirim Nilai Kelas ${escapeHtml(kelasKirim)}`:'Kirim Nilai ke Dapodik'}</button>${kelasKirim&&gagal.length?`<button class="btn btn-light" data-retry>Coba Ulang Data Gagal</button>`:''}`;
    const logs=listDapodikSyncLogs(session).filter(item=>item.operation==='push').slice(-10).reverse();
    view.innerHTML=kartuKoneksi('Kirim Data Nilai ke Dapodik',{tombol:tombolKartu})+kartuSedangKirim()+pilihanKelas()+`<section class="card dapodik-summary"><div class="section-head"><div><h3>Status Pengiriman Nilai ${kelasKirim?`Kelas ${escapeHtml(kelasKirim)}`:'Semua Kelas'}</h3><p>Nilai yang sudah berhasil terkirim tidak pernah dikirim ulang. Nilai yang direvisi masuk antrean lagi secara otomatis.</p></div></div>${pushSummaryCards(queue.summary)}</section>${kartuAgamaTerkirim(queue.agamaTerkirim)}${queue.blocked.length?`<section class="card dapodik-group"><div class="section-head"><div><h3>Belum Bisa Dikirim</h3><p>Baris berikut tidak dikirim sampai datanya lengkap.</p></div><span class="badge badge-inactive">${queue.blocked.length} baris</span></div><div class="table-scroll"><table class="data-table"><thead><tr><th>Kode</th><th>Penjelasan</th><th>Jumlah</th></tr></thead><tbody>${Object.entries(queue.blocked.reduce((acc,item)=>({...acc,[item.reasonCode]:(acc[item.reasonCode]||0)+1}),{})).map(([kode,jumlah])=>`<tr><td><strong>${escapeHtml(kode)}</strong></td><td>${escapeHtml(BLOCK_REASONS[kode]||'Perlu diperiksa.')}</td><td>${jumlah}</td></tr>`).join('')}</tbody></table></div></section>`:''}${gagal.length?`<section class="card dapodik-group"><div class="section-head"><div><h3>Gagal Terkirim</h3><p>Alasan dari percobaan terakhir.</p></div><span class="badge badge-inactive">${gagal.length} baris</span></div><div class="table-scroll"><table class="data-table"><thead><tr><th>Kode</th><th>Penjelasan</th><th>Jumlah</th></tr></thead><tbody>${Object.entries(gagal.reduce((acc,item)=>({...acc,[item.reasonCode]:(acc[item.reasonCode]||0)+1}),{})).map(([kode,jumlah])=>`<tr><td><strong>${escapeHtml(kode)}</strong></td><td>${escapeHtml(FAIL_REASONS[kode]||'Dapodik menolak permintaan.')}</td><td>${jumlah}</td></tr>`).join('')}</tbody></table></div></section>`:''}${logs.length?`<section class="card dapodik-group"><div class="section-head"><div><h3>Riwayat Pengiriman</h3><p>Sepuluh percobaan terakhir.</p></div></div><div class="table-scroll"><table class="data-table"><thead><tr><th>Waktu</th><th>Status</th><th>Terkirim</th><th>Gagal</th></tr></thead><tbody>${logs.map(item=>`<tr><td>${escapeHtml(String(item.finishedAt||'').replace('T',' ').slice(0,19))}</td><td>${escapeHtml(item.status)}</td><td>${item.counts?.sent?.scores??0}</td><td>${item.counts?.failed?.scores??0}</td></tr>`).join('')}</tbody></table></div></section>`:''}`;
    view.querySelector('[data-ke-service]')?.addEventListener('click',()=>navigate('dapodik-service'));
    view.querySelector('[data-tes-kirim]').onclick=async()=>{await tesDariKartu(view.querySelector('[data-hasil-kartu]'));drawPush();};
    view.querySelector('[data-kelas-kirim]').onchange=event=>{kelasKirim=CLASSES.includes(event.target.value)?event.target.value:'';drawPush();};
    const tombolMatev=view.querySelector('[data-matev]');
    if(tombolMatev)tombolMatev.onclick=()=>kirimMatev(queue.items);
    const tombolSatu=view.querySelector('[data-push-satu]');
    if(tombolSatu)tombolSatu.onclick=()=>kirim(siap.slice(0,1),`Uji Kirim 1 Nilai: ${namaSiswaKirim(siap[0])} - ${siap[0]?.subjectName||'mapel'} = ${siap[0]?.finalScore}`);
    const tombolKirim=view.querySelector('[data-push]');
    if(tombolKirim)tombolKirim.onclick=()=>kirim(siap,`Kirim Nilai Kelas ${kelasKirim}`);
    const tombolUlang=view.querySelector('[data-retry]');
    if(tombolUlang)tombolUlang.onclick=()=>kirim(gagal,`Coba Ulang Data Gagal Kelas ${kelasKirim}`);
    if(pengiriman)for(const tombol of view.querySelectorAll('[data-tes-kirim],[data-matev],[data-push-satu],[data-push],[data-retry],[data-kelas-kirim]'))tombol.disabled=true;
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
