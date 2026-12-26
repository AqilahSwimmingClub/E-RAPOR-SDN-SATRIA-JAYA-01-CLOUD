import { SCHOOL_PLACEHOLDER } from '../data/constants.js';
import { APP_VERSION } from '../data/version.js';
import { CONTACT_WHATSAPP_DISPLAY, COPYRIGHT, DEVELOPER_CREDIT_LEAD, DEVELOPER_NAME, DEVELOPER_ROLE, whatsappUrl } from '../data/app-identity.js';
import { getSchoolMaster } from '../services/master.js';
import { listLoginSemesters } from '../services/references.js';
import { authenticate, ensureSecurityBootstrap, getSecurityStatus, recoverAdmin, resetAdminWithOwnerCode, saveSession } from '../services/auth.js';
import { getInstallationId } from '../services/installation.js';
import { refreshLicenseForLogin } from '../services/license.js';
import { salamWaktu } from '../services/theme.js';
import { animasiVerifikasi } from '../ui/animasi-verifikasi.js';
import { icon } from '../ui/icons.js';
import { IKON_JENDELA } from '../ui/ikon-jendela.js';
import { el, escapeHtml, qs, toast } from '../ui/dom.js';
/* Tombol mata "Robot" (v1.5.66): mata redup = password tersembunyi, mata menyala = terlihat.
   Gaya Retro tetap memakai mata lama (.mata-emoji); lihat src/styles/bentuk-tombol.css. */
const MATA_ROBOT='<svg class="mata-robot" viewBox="0 0 36 36" aria-hidden="true"><path d="M18 3v4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><circle class="lampu" cx="18" cy="3" r="2"/><rect x="5" y="8" width="26" height="22" rx="7" fill="rgb(223,230,243)" stroke="currentColor" stroke-width="1.8"/><rect x="2.4" y="15" width="3" height="8" rx="1.5" fill="currentColor"/><rect x="30.6" y="15" width="3" height="8" rx="1.5" fill="currentColor"/><rect x="9" y="12.5" width="18" height="9" rx="4.5" fill="rgb(27,31,46)"/><g class="buka"><circle cx="14" cy="17" r="2.4" fill="rgb(79,240,255)"/><circle cx="22" cy="17" r="2.4" fill="rgb(79,240,255)"/></g><g class="pejam" stroke="rgb(79,240,255)" stroke-width="1.6" stroke-linecap="round" opacity=".55"><path d="M11.8 17h4.4M19.8 17h4.4"/></g><path d="M13 25.5h10" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-dasharray="1.6 1.6"/></svg>';

/* HALAMAN MASUK 1.3.0 - SATU LATAR UTUH, TANPA SEKAT.

   Sampai 1.2.9 halaman ini dua kolom: kolom kiri memegang latar, kolom kanan punya latar
   sendiri, dan keduanya bertemu sebagai garis tegak di tengah layar. Susunan itu dibuang.
   Sekarang latar GAMBAR 1 dipasang satu kali pada seluruh bidang layar, dari tepi kiri sampai
   tepi kanan, dan tiga isi halaman berdiri DI ATAS latar yang sama: identitas sekolah di kiri
   atas, identitas pengembang di kiri bawah, dan kartu Masuk mengambang di kanan.

   Slogan papan tulis tidak lagi ditulis sebagai elemen halaman. Ia sudah menjadi bagian dari
   berkas latar itu sendiri, sehingga menuliskannya lagi di sini akan membuatnya muncul dua
   kali. Berkas latar dipakai apa adanya - tidak digambar ulang, tidak diubah komposisinya. */

const LOCK_ICON='<svg class="icon" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>';

export function renderLogin({onSuccess,onActivate,onLicenseBlocked}){
  let role='admin';let adminActivated=true;
  const semesters=listLoginSemesters();
  /* Identitas sekolah selalu dibaca dari master. Sebelum Setup Awal selesai, halaman ini
     memakai label netral dan lambang bawaan aplikasi, bukan identitas sekolah mana pun. */
  const school=getSchoolMaster();
  const schoolName=String(school.name||'').trim();
  const schoolLabel=schoolName||SCHOOL_PLACEHOLDER;
  const schoolLogo=String(school.schoolLogo||'').trim();
  const crest=schoolLogo||'./assets/app-icon-192.png';
  const crestAlt=schoolName?`Logo ${schoolName}`:'Lambang sekolah belum diunggah';
  /* TIGA LOGO PADA FORM MASUK, URUTANNYA TETAP: Tut Wuri, lambang daerah, lalu logo sekolah.
     Yang berubah pada 1.2.8 HANYA sumber gambarnya. Dua logo pertama dulu ditulis mati ke
     berkas bawaan, sehingga unggahan Admin tidak pernah terpakai dan sekolah di luar Kabupaten
     Bekasi terpaksa memasang lambang daerah yang bukan miliknya. Sekarang ketiganya membaca
     master Admin lebih dulu, dan berkas bawaan hanya menjadi cadangan bila Admin belum
     mengunggah - atau menghapus unggahannya. Ukuran, jarak, posisi, dan urutannya tidak
     disentuh sama sekali. */
  const ministryUpload=String(school.ministryLogo||'').trim();
  const regionUpload=String(school.regionLogo||'').trim();
  const ministryLogo=ministryUpload||'./assets/logo-tut-wuri-handayani.png';
  /* Sejak v1.4.76 TIDAK ADA lambang daerah bawaan: aplikasi dipakai sekolah dari berbagai
     daerah, dan lambang daerah bawaan milik sekolah pertama membuat pembeli dari daerah lain bingung.
     Slot lambang daerah hanya tampil bila sekolah mengunggah lambangnya di Data Sekolah. */
  const regionLogo=regionUpload;
  /* BERKAS UNGGAHAN MENYESUAIKAN SLOT, BUKAN SEBALIKNYA.

     Ketiga lambang bawaan aplikasi berbentuk hampir persegi, dan slot lambang daerah bahkan
     sengaja dibuat lebih tinggi dengan margin negatif untuk mengimbangi ruang kosong pada
     berkas bawaannya. Kompensasi itu hanya benar untuk berkas itu: logo unggahan yang melebar
     atau memanjang akan tumbuh melewati tetangganya dan barisnya berantakan.

     Karena itu unggahan dipasang pada kotak berukuran tetap dengan object-fit: contain. Tinggi
     area, jarak, posisi, dan urutan barisnya sama persis berapa pun rasio berkas yang diunggah
     sekolah - yang menyesuaikan adalah gambarnya. */
  const kelasUnggahan=nilai=>nilai?' login-crest-upload':'';
  const root=el(`<main class="login-stage">
    <div class="login-veil" aria-hidden="true"></div>
    <div class="login-layout">
      <div class="login-brand">
        <div class="login-brand-mark">
          <img class="login-logo" src="${escapeHtml(crest)}" alt="${escapeHtml(crestAlt)}" data-login-logo/>
          <span class="login-logo-fallback hidden" aria-hidden="true">${icon('school',26)}</span>
        </div>
        <div class="login-brand-text">
          <span class="login-brand-app">e-Rapor</span>
          <strong>${escapeHtml(schoolLabel.toUpperCase())}</strong>
        </div>
      </div>
      <div class="login-sapa">
        <h1 class="login-sapa-salam" data-sapa>${escapeHtml(salamWaktu())}</h1>
        <p class="login-sapa-teks">Selamat datang di e-Rapor. Silakan masuk untuk melanjutkan.</p>
      </div>
      <div class="login-credit">
        <span class="login-credit-lead">${escapeHtml(DEVELOPER_CREDIT_LEAD)}</span>
        <strong class="login-credit-name">${escapeHtml(DEVELOPER_NAME)}</strong>
        <span class="login-credit-role">${escapeHtml(DEVELOPER_ROLE)}</span>
        <span class="login-credit-copy">${escapeHtml(COPYRIGHT)}</span>
      </div>
      <div class="login-card-slot">
        <div class="login-shell">
          <span class="retro-jendela-masuk" aria-hidden="true"><i>${IKON_JENDELA.kecil}</i><i>${IKON_JENDELA.penuh}</i><i>${IKON_JENDELA.tutup}</i></span>
          <div class="login-shell-head">
            <div class="login-crest-row">
              <img class="login-crest${kelasUnggahan(ministryUpload)}" src="${escapeHtml(ministryLogo)}" alt="Logo Tut Wuri Handayani" data-crest="ministry"/>
              ${regionLogo?`<img class="login-crest login-crest-upload" src="${escapeHtml(regionLogo)}" alt="Logo Kabupaten/Kota/Provinsi" data-crest="region"/>`:''}
              <img class="login-crest${kelasUnggahan(schoolLogo)}" src="${escapeHtml(crest)}" alt="${escapeHtml(crestAlt)}" data-crest="school"/>
            </div>
            <h2>Masuk ke e-Rapor</h2>
            <p>Pilih peran, semester, lalu masukkan akun Anda.</p>
          </div>
          <form class="login-form" id="loginForm" novalidate>
            <div class="role-switch" role="tablist">
              <button type="button" class="role-btn active" data-role="admin" role="tab" aria-selected="true">Admin</button>
              <button type="button" class="role-btn" data-role="teacher" role="tab" aria-selected="false">Guru / Wali Kelas</button>
            </div>
            <div class="login-field login-anim" style="--rise:1">
              <span class="login-field-icon">${icon('school',15)}</span>
              <input class="input" id="loginSchool" value="${escapeHtml(schoolLabel)}" aria-label="Sekolah" readonly/>
            </div>
            <div class="login-field login-anim" style="--rise:2">
              <span class="login-field-icon">${icon('calendar',15)}</span>
              <select class="input" id="semester" aria-label="Semester Aktif">${semesters.map(value=>`<option>${escapeHtml(value)}</option>`).join('')}</select>
            </div>
            <div class="login-field login-anim" style="--rise:3">
              <span class="login-field-icon">${icon('user',15)}</span>
              <input class="input" id="username" autocomplete="username" placeholder="Username" aria-label="Username" required/>
            </div>
            <div class="login-field login-anim" style="--rise:4">
              <span class="login-field-icon">${LOCK_ICON}</span>
              <input class="input" id="password" type="password" autocomplete="current-password" placeholder="Password" aria-label="Password" required/>
              <button class="password-toggle tombol-mata" type="button" aria-label="Tampilkan password" aria-pressed="false" data-lihat="0"><span class="mata-emoji" aria-hidden="true">👁</span>${MATA_ROBOT}</button>
            </div>
            <div class="login-error hidden" id="loginError" role="alert"></div>
            <button class="login-submit login-anim" style="--rise:5" type="submit" data-login>MASUK</button>
            <button class="login-link" type="button" id="forgot">Lupa Password?</button>
            <button class="login-ghost hidden" type="button" data-activate>Buat Password Admin Pertama</button>
            <div class="login-help" id="loginHelp">Memeriksa keamanan akun lokal...</div>
          </form>
          <span class="login-version">v${escapeHtml(APP_VERSION)}</span>
        </div>
      </div>
    </div>
  </main>`);

  function help(){const activation=root.querySelector('[data-activate]');activation.classList.toggle('hidden',role!=='admin'||adminActivated);qs('#loginHelp',root).innerHTML=role==='admin'?(adminActivated?'Gunakan akun Admin dan password lokal yang sudah dibuat.':'Lisensi sudah aktif. Buat password Admin pertama untuk melanjutkan.'):'Gunakan username akun rombel, atau username Guru selama credential bootstrap masih aktif.';}
  async function refreshStatus(){try{await ensureSecurityBootstrap();const status=await getSecurityStatus();adminActivated=status.adminActivated;if(!adminActivated){onActivate?.();return;}help();}catch(error){const box=qs('#loginError',root);box.textContent=error.message;box.classList.remove('hidden');}}
  function showRecoveryCode(code,title){const modal=el(`<div class="modal-backdrop"><div class="modal-card"><h3>${escapeHtml(title)}</h3><p>Simpan kode ini di tempat aman. Kode tidak disimpan dalam bentuk plaintext dan hanya ditampilkan sekali.</p><div class="recovery-code">${escapeHtml(code)}</div><div class="modal-actions"><button class="btn btn-primary" data-close>Saya Sudah Menyimpan</button></div></div></div>`);document.body.append(modal);modal.querySelector('[data-close]').onclick=()=>modal.remove();}
  function passwordFields(){return `<div class="field"><label>Password Baru</label><input class="input" type="password" name="newPassword" autocomplete="new-password" required/></div><div class="field"><label>Ulangi Password</label><input class="input" type="password" name="confirmPassword" autocomplete="new-password" required/></div>`;}
  function openAdminRecovery(){const modal=el(`<div class="modal-backdrop"><form class="modal-card"><div class="modal-head"><div><h3>Recovery Admin Lokal</h3><p>Masukkan kode recovery yang disimpan saat pembuatan Admin atau recovery sebelumnya.</p></div><button type="button" class="btn btn-light btn-icon" data-close>${icon('x',17)}</button></div><div class="field"><label>Kode Recovery</label><input class="input" name="recovery" autocomplete="off" required/></div>${passwordFields()}<div class="login-error hidden" data-error></div><button class="login-link" type="button" data-lupa-recovery>Lupa kode recovery juga? Minta Kode Reset ke pemilik aplikasi</button><div class="modal-actions"><button type="button" class="btn btn-light" data-cancel>Batal</button><button class="btn btn-primary" type="submit">Pulihkan Admin</button></div></form></div>`);document.body.append(modal);const form=modal.querySelector('form');const close=()=>modal.remove();modal.querySelector('[data-close]').onclick=close;modal.querySelector('[data-cancel]').onclick=close;modal.querySelector('[data-lupa-recovery]').onclick=()=>{close();openOwnerReset();};form.onsubmit=async event=>{event.preventDefault();if(form.elements.newPassword.value!==form.elements.confirmPassword.value){const box=modal.querySelector('[data-error]');box.textContent='Konfirmasi password tidak sama.';box.classList.remove('hidden');return;}try{const result=await recoverAdmin(form.elements.recovery.value,form.elements.newPassword.value);close();showRecoveryCode(result.recoveryCode,'Kode Recovery Baru');toast('Password Admin berhasil dipulihkan.');}catch(error){const box=modal.querySelector('[data-error]');box.textContent=error.message;box.classList.remove('hidden');}};}

  /* LUPA PASSWORD DAN KODE RECOVERY SEKALIGUS.

     Pembeli mengirim Kode Perangkat kepada pemilik aplikasi, pemilik membuat Kode Reset Admin di
     panel pemilik, lalu kode itu ditempel di sini. Kodenya hanya berlaku untuk perangkat ini, 24 jam,
     dan sekali pakai. Seluruh data sekolah tetap utuh. */
  function openOwnerReset(){
    const kodePerangkat=getInstallationId();
    const sekolah=getSchoolMaster().name||'';
    const pesan=`Halo, saya Admin e-Rapor${sekolah?` ${sekolah}`:''}. Saya lupa password Admin dan kode recovery. Mohon dibuatkan Kode Reset Admin.\n\nKode Perangkat: ${kodePerangkat}`;
    const modal=el(`<div class="modal-backdrop"><form class="modal-card modal-wide"><div class="modal-head"><div><h3>Reset Admin dengan Bantuan Pemilik Aplikasi</h3><p>Untuk Admin yang lupa password <strong>dan</strong> kode recovery. Seluruh data sekolah tetap utuh.</p></div><button type="button" class="btn btn-light btn-icon" data-close>${icon('x',17)}</button></div>
      <div class="field"><label>Langkah 1 · Kirim Kode Perangkat ini kepada pemilik aplikasi</label><div class="recovery-code" data-kode-perangkat style="user-select:all;word-break:break-all">${escapeHtml(kodePerangkat)}</div>
        <div class="modal-actions" style="justify-content:flex-start"><button type="button" class="btn btn-light" data-salin>Salin Kode Perangkat</button><a class="btn btn-primary" target="_blank" rel="noopener noreferrer" href="${escapeHtml(whatsappUrl(pesan))}">Kirim lewat WhatsApp (${escapeHtml(CONTACT_WHATSAPP_DISPLAY)})</a></div></div>
      <div class="field"><label>Langkah 2 · Tempel Kode Reset Admin yang Anda terima</label><textarea class="input" name="kodeReset" rows="3" autocomplete="off" spellcheck="false" required placeholder="Tempel seluruh kode dari pemilik aplikasi di sini"></textarea><p class="muted" style="font-size:12px">Kode hanya berlaku untuk perangkat ini, selama 24 jam, dan sekali pakai.</p></div>
      ${passwordFields()}<div class="login-error hidden" data-error></div><div class="modal-actions"><button type="button" class="btn btn-light" data-cancel>Batal</button><button class="btn btn-primary" type="submit">Reset Password Admin</button></div></form></div>`);
    document.body.append(modal);const form=modal.querySelector('form');const close=()=>modal.remove();
    const galat=teks=>{const box=modal.querySelector('[data-error]');box.textContent=teks;box.classList.remove('hidden');};
    modal.querySelector('[data-close]').onclick=close;modal.querySelector('[data-cancel]').onclick=close;
    modal.querySelector('[data-salin]').onclick=async()=>{
      try{await navigator.clipboard.writeText(kodePerangkat);toast('Kode Perangkat disalin.');}
      catch{const sel=window.getSelection();const range=document.createRange();range.selectNodeContents(modal.querySelector('[data-kode-perangkat]'));sel.removeAllRanges();sel.addRange(range);toast('Kode Perangkat sudah ditandai. Salin secara manual.','warning');}
    };
    form.onsubmit=async event=>{
      event.preventDefault();
      if(form.elements.newPassword.value!==form.elements.confirmPassword.value){galat('Konfirmasi password tidak sama.');return;}
      try{const result=await resetAdminWithOwnerCode(form.elements.kodeReset.value,form.elements.newPassword.value);close();showRecoveryCode(result.recoveryCode,'Kode Recovery Baru');toast('Password Admin berhasil direset.');}
      catch(error){galat(error.message);}
    };
  }

  /* Peralihan Admin dan Guru hanya menukar kelas serta isian, tanpa membangun ulang panel,
     sehingga tidak ada lompatan tata letak saat guru sedang mengisi. */
  root.querySelectorAll('[data-role]').forEach(button=>button.onclick=()=>{
    role=button.dataset.role;
    root.querySelectorAll('[data-role]').forEach(item=>{const aktif=item===button;item.classList.toggle('active',aktif);item.setAttribute('aria-selected',String(aktif));});
    qs('#username',root).value=role==='admin'?'Admin':'Guru';
    qs('#username',root).placeholder=role==='admin'?'Admin':'Guru atau Guru5B';
    qs('#password',root).value='';
    help();
  });

  qs('.password-toggle',root).onclick=()=>{const password=qs('#password',root);const tampil=password.type==='password';password.type=tampil?'text':'password';const tombol=qs('.password-toggle',root);tombol.setAttribute('aria-label',tampil?'Sembunyikan password':'Tampilkan password');tombol.setAttribute('aria-pressed',String(tampil));tombol.dataset.lihat=tampil?'1':'0';};
  root.querySelector('[data-activate]').onclick=()=>onActivate?.();
  qs('#forgot',root).onclick=()=>{if(role==='teacher'){toast('Password Guru direset oleh Admin melalui menu Akun Guru & Penugasan.','warning');return;}if(!adminActivated){onActivate?.();return;}openAdminRecovery();};
  /* Animasi verifikasi (v1.4.73) hanya tampilan; fungsinya tidak pernah melempar galat. */
  const animasi=animasiVerifikasi(root.querySelector('.login-shell'));
  let sedangMasuk=false;
  qs('#loginForm',root).onsubmit=async event=>{
    event.preventDefault();
    if(sedangMasuk)return;
    sedangMasuk=true;
    const errorBox=qs('#loginError',root),button=root.querySelector('[data-login]');
    errorBox.classList.add('hidden');button.disabled=true;button.textContent='Memverifikasi...';
    animasi.mulai();
    try{
      /* SETIAP percobaan masuk menyegarkan status lisensi ke server lebih dulu.

         Inilah yang membuat pencabutan oleh Owner benar-benar terasa: pengguna yang keluar lalu
         mencoba masuk lagi akan tertolak, bukan terus memakai status lama yang tersimpan.
         Kegagalan jaringan tidak dianggap pencabutan, sehingga sekolah yang sedang offline
         tidak ikut terkunci. */
      await refreshLicenseForLogin();
      const session=await authenticate({role,username:qs('#username',root).value,password:qs('#password',root).value,semester:qs('#semester',root).value});
      saveSession(session);
      await animasi.berhasil();
      onSuccess(session);
    }catch(error){
      /* Lisensi yang tidak berlaku mengembalikan pengguna ke halaman Aktivasi Lisensi, bukan
         sekadar menampilkan pesan galat di kotak login. */
      if(error.code==='LICENSE_BLOCKED'){animasi.tutup();onLicenseBlocked?.(error);return;}
      await animasi.gagal(error.message);
      errorBox.textContent=error.message;errorBox.classList.remove('hidden');
      /* Getaran sekali pada kotak galat saja, panel tetap diam. */
      errorBox.classList.remove('login-shake');void errorBox.offsetWidth;errorBox.classList.add('login-shake');
    }finally{sedangMasuk=false;button.disabled=false;button.textContent='Masuk';}
  };
  const logo=root.querySelector('[data-login-logo]');
  if(logo)logo.onerror=()=>{logo.classList.add('hidden');root.querySelector('.login-logo-fallback')?.classList.remove('hidden');};
  /* GAMBAR RUSAK TIDAK BOLEH SAMPAI KE LAYAR. Unggahan yang gagal dimuat jatuh kembali ke
     berkas bawaan aplikasi sekali saja; bila yang bawaan pun tidak ada, slotnya disembunyikan
     sehingga barisnya tetap rapi - bukan menampilkan ikon gambar patah. Slot yang disembunyikan
     tidak mengubah urutan dua logo lainnya. */
  const CADANGAN_CREST={ministry:'./assets/logo-tut-wuri-handayani.png',school:'./assets/app-icon-192.png'};
  root.querySelectorAll('[data-crest]').forEach(image=>{
    image.onerror=()=>{
      const cadangan=CADANGAN_CREST[image.dataset.crest];
      if(cadangan&&!image.dataset.fallbackDipakai&&!image.src.endsWith(cadangan.replace('./',''))){
        image.dataset.fallbackDipakai='1';image.src=cadangan;return;
      }
      image.classList.add('hidden');
    };
  });
  refreshStatus();
  /* Salam Kartu Sapaan mengikuti jam perangkat dan diperbarui tiap menit, jadi bila halaman
     dibiarkan terbuka dari sore ke malam, salamnya ikut berganti. Berhenti saat halaman ditutup. */
  const salam=qs('[data-sapa]',root);
  const jamSalam=setInterval(()=>{
    if(!root.isConnected){clearInterval(jamSalam);return;}
    const baru=salamWaktu();if(salam&&salam.textContent!==baru)salam.textContent=baru;
  },60000);
  return root;
}
