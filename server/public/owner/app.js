/* Owner Panel. Aplikasi terpisah dari e-Rapor sekolah, dengan autentikasi sendiri.
   Panel ini tidak pernah dibundel ke aplikasi sekolah dan tidak menyimpan rahasia apa pun:
   seluruh kewenangan diperiksa ulang oleh server pada setiap permintaan. */

const app=document.querySelector('#app');
const SESSION='erapor_owner_session';
let token=sessionStorage.getItem(SESSION)||'';
let tab='dashboard';
let pesan=null;

const esc=value=>String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const waktu=value=>value?new Date(value).toLocaleString('id-ID'):'—';

async function api(path,{method='GET',body=null}={}){
  const res=await fetch(`/api/v1${path}`,{method,
    headers:{...(body?{'content-type':'application/json'}:{}),...(token?{authorization:`Bearer ${token}`}:{})},
    body:body?JSON.stringify(body):undefined});
  const data=await res.json().catch(()=>({}));
  if(!res.ok){
    if(res.status===401){token='';sessionStorage.removeItem(SESSION);}
    /* v1.5.15: kode galat ikut dibawa supaya panel dapat menjelaskan sebabnya (mis. NOT_FOUND). */
    const galat=new Error(data?.error?.message||`Permintaan gagal (${res.status}).`);
    galat.code=data?.error?.code||'';galat.status=res.status;
    throw galat;
  }
  return data;
}

const IKON={dashboard:'M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3z',aktif:'M9 12l2 2 4-4M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z',
unused:'M15 7a3 3 0 1 1-3 3M12 10l-8 8v3h3l8-8M15 7l2 2',suspended:'M10 9v6M14 9v6M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z',
revoked:'M6 6l12 12M18 6 6 18M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z',developer:'M8 9l-4 3 4 3M16 9l4 3-4 3M13 6l-2 12',
orders:'M6 7h12l-1 13H7zM9 7a3 3 0 0 1 6 0',customers:'M4 21v-1a5 5 0 0 1 5-5h0a5 5 0 0 1 5 5v1M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M17 11a3 3 0 1 0 0-6M20 21v-1a4 4 0 0 0-3-3.9',
'admin-reset':'M4 12a8 8 0 1 0 2.3-5.7L4 8.6M4 4v4.6h4.6',downloads:'M12 4v11M7 10l5 5 5-5M5 20h14',versions:'M4 7h16M4 12h10M4 17h7M18 15l2 2 -2 2',events:'M12 7v5l3 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z'};
const ikon=id=>`<svg class="lc-ik" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${IKON[id]||IKON.dashboard}"/></svg>`;
const MEREK='<div class="lc-merek"><i>DT</i><span>DjawasTech<small>License Center</small></span></div>';
function lapor(teks,jenis='ok'){pesan={teks,jenis};render();}
/* v1.5.15: pesan lama di atas halaman dihapus setiap kali Pemilik memulai tindakan baru, supaya
   pesan merah dari tindakan sebelumnya tidak terlihat seperti hasil tindakan yang baru. */
function hapusPesan(){pesan=null;app.querySelectorAll('.lc-utama > .msg').forEach(el=>el.remove());}

/* v1.5.15: KONFIRMASI DI DALAM HALAMAN.
   confirm(), prompt(), dan alert() bawaan peramban dimatikan di sebagian peramban HP/tablet,
   aplikasi terpasang, dan peramban di dalam aplikasi lain. Di sana confirm() langsung menjawab
   "Batal" tanpa menampilkan apa pun, sehingga tombol Terbitkan/Tarik/Hapus tampak tidak berbuat
   apa-apa. Dialog ini digambar oleh panel sendiri, jadi selalu muncul.
   tanya(teks) -> true/false; tanya(teks,{isian:'Label'}) -> teks isian, atau null bila batal. */
function tanya(teks,{isian=null,ya='Ya, lanjutkan',bahaya=false}={}){
  return new Promise(selesai=>{
    const lapis=document.createElement('div');
    lapis.className='lc-dialog';
    lapis.setAttribute('role','dialog');lapis.setAttribute('aria-modal','true');
    lapis.innerHTML=`<form class="lc-dialog-kotak">
        <p>${esc(teks)}</p>
        ${isian!==null?`<label>${esc(isian)}<input name="isian" autocomplete="off"/></label>`:''}
        <div class="actions"><button type="button" class="btn ghost" data-batal>Batal</button>
          <button type="submit" class="btn ${bahaya?'danger':''}" data-ya>${esc(ya)}</button></div>
      </form>`;
    const tutup=nilai=>{lapis.remove();document.removeEventListener('keydown',esc_);selesai(nilai);};
    const esc_=event=>{if(event.key==='Escape')tutup(isian!==null?null:false);};
    lapis.querySelector('[data-batal]').onclick=()=>tutup(isian!==null?null:false);
    lapis.querySelector('form').onsubmit=event=>{event.preventDefault();
      tutup(isian!==null?String(event.currentTarget.isian.value||''):true);};
    document.addEventListener('keydown',esc_);
    document.body.appendChild(lapis);
    (lapis.querySelector('input')||lapis.querySelector('[data-ya]')).focus();
  });
}

/* v1.5.15: Ringkasan yang BENAR-BENAR diterima aplikasi sekolah, diambil dari endpoint yang sama
   dengan yang dipanggil aplikasi. Supaya Pemilik langsung tahu bila belum ada versi Diterbitkan. */
async function ringkasanSekolah(){
  const baris=await Promise.all(['android','windows'].map(async platform=>{
    try{
      const hasil=await api(`/updates/latest?platform=${platform}`);
      return {platform,versi:hasil.latestVersion||null};
    }catch{return {platform,versi:undefined};}
  }));
  const kosong=baris.some(item=>!item.versi);
  return `<div class="msg ${kosong?'err':'ok'}" data-ringkasan-sekolah><b>Yang diterima aplikasi sekolah sekarang:</b>
    ${baris.map(item=>`${item.platform==='android'?'Android':'Windows'} <b>${item.versi?esc(item.versi):item.versi===null?'belum ada versi Diterbitkan':'tidak dapat diperiksa'}</b>`).join(' · ')}
    ${kosong?'<br/>Aplikasi sekolah hanya melihat versi berstatus <b>Diterbitkan</b> di menu Versi Aplikasi. Tautan Unduhan hanya untuk halaman pembelian.':''}</div>`;
}

/* --------------------------------------------------------------------------- Masuk */

function tampilanLogin(){
  app.innerHTML=`<section class="card login lc-login"><div class="lc-form">
    <h1>Masuk</h1>
    <form>
      <div class="lc-isian"><label for="lc-user">Username Pemilik</label><input id="lc-user" name="username" autocomplete="username" required/></div>
      <div class="lc-isian"><label for="lc-sandi">Password</label><div class="lc-sandi"><input id="lc-sandi" name="password" type="password" autocomplete="current-password" required/><button type="button" class="lc-mata" data-mata aria-label="Lihat password"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg></button></div></div>
      <div class="actions"><button class="btn" type="submit">Masuk</button></div>
      ${pesan?`<div class="msg ${pesan.jenis}">${esc(pesan.teks)}</div>`:''}
      <p class="lc-garis"><span>atau buka</span></p>
      <div class="lc-sosial"><a href="/beli" target="_blank" rel="noopener" title="Toko Djawas Tech" aria-label="Toko Djawas Tech"><svg viewBox="0 0 24 24" fill="none" stroke="#3b63f6" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9l1.5-5h13L20 9M4 9h16v11H4zM4 9a2.7 2.7 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0 2.7 2.7 0 0 0 5.3 0M10 20v-5h4v5"/></svg></a><a href="/" target="_blank" rel="noopener" title="Aplikasi e-Rapor" aria-label="Aplikasi e-Rapor"><img src="/assets/app-icon-192.png" alt="" width="22" height="22"/></a></div>
      <p class="lc-lupa">DjawasTech License Center · khusus Pemilik</p>
    </form></div><div class="lc-seni" aria-hidden="true"></div></section>`;
  const mata=app.querySelector('[data-mata]');
  mata.onclick=()=>{const k=app.querySelector('#lc-sandi');const lihat=k.type==='password';k.type=lihat?'text':'password';mata.setAttribute('aria-label',lihat?'Sembunyikan password':'Lihat password');mata.classList.toggle('aktif',lihat);};
  app.querySelector('form').onsubmit=async event=>{
    event.preventDefault();
    const tombol=event.currentTarget.querySelector('button');
    tombol.disabled=true;
    try{
      const hasil=await api('/owner/login',{method:'POST',body:{
        username:event.currentTarget.username.value,password:event.currentTarget.password.value}});
      token=hasil.token;sessionStorage.setItem(SESSION,token);pesan=null;render();
    }catch(error){tombol.disabled=false;lapor(error.message,'err');}
  };
}

/* ------------------------------------------------------------------------ Kerangka */

async function render(){
  if(!token)return tampilanLogin();
  const DAFTAR_TAB=[['dashboard','Dashboard'],['aktif','Lisensi Aktif'],['unused','Belum Digunakan'],
      ['suspended','Ditangguhkan'],['revoked','Lisensi Dicabut'],['developer','Lisensi Developer'],
      ['orders','Pesanan Lisensi'],['customers','Sekolah/Pembeli'],['admin-reset','Reset Admin Pembeli'],
      ['downloads','Tautan Unduhan'],['versions','Versi Aplikasi'],['events','Riwayat']];
  const jam=new Date().getHours(),salam=jam<11?'Selamat pagi':jam<15?'Selamat siang':jam<18?'Selamat sore':'Selamat malam';
  app.innerHTML=`<aside class="lc-samping">${MEREK}<nav class="tabs">${DAFTAR_TAB.map(([id,label])=>`<button class="tab ${tab===id?'active':''}" data-tab="${id}" title="${label}">${ikon(id)}<span>${label}</span></button>`).join('')}</nav>
    <a class="lc-toko" href="/beli" target="_blank" rel="noopener"><b>Toko Djawas Tech</b><small>Lihat halaman pembelian lisensi</small><span>Buka toko →</span></a></aside>
    <div class="lc-utama"><div class="topbar">
      <div><h1>${esc((DAFTAR_TAB.find(t=>t[0]===tab)||DAFTAR_TAB[0])[1])}</h1><p class="sub">DjawasTech License Center · Satu lisensi = satu perangkat aktif.</p></div>
      <div class="lc-pengguna"><i>PM</i><span>Pemilik<small>DjawasTech License Center</small></span><button class="btn ghost" data-keluar>Keluar</button></div>
    </div>
    ${tab==='dashboard'?`<section class="lc-sapa"><div><small>${salam}, Pemilik 👋</small><h2>Kelola lisensi dengan<br/>rapi hari ini.</h2><p>Berikut ringkasan lisensi, perangkat, dan pesanan Anda.</p></div><div class="lc-kubus" aria-hidden="true"></div><blockquote>“Data rapi,<br/>sekolah tenang.”</blockquote></section>`:''}
    ${pesan?`<div class="msg ${pesan.jenis}">${esc(pesan.teks)}</div>`:''}
    <div data-isi><p class="loading">Memuat…</p></div></div>`;
  app.querySelector('[data-keluar]').onclick=async()=>{
    try{await api('/owner/logout',{method:'POST'});}catch{}
    token='';sessionStorage.removeItem(SESSION);pesan=null;render();
  };
  app.querySelectorAll('[data-tab]').forEach(btn=>btn.onclick=()=>{tab=btn.dataset.tab;pesan=null;render();});
  const isi=app.querySelector('[data-isi]');
  try{
    if(tab==='dashboard')await gambarDashboard(isi);
    else if(tab==='aktif')await gambarLisensi(isi,{status:'ACTIVE',type:'CUSTOMER',judul:'Lisensi Aktif',
      sub:'Lisensi pembeli yang sedang terikat pada satu perangkat aktif.'});
    else if(tab==='unused')await gambarLisensi(isi,{status:'UNUSED',type:'CUSTOMER',judul:'Belum Digunakan',
      sub:'Sudah diterbitkan, menunggu diaktivasi pada perangkat sekolah.',buat:true});
    else if(tab==='suspended')await gambarLisensi(isi,{status:'SUSPENDED',type:'CUSTOMER',judul:'Ditangguhkan',
      sub:'Ditahan sementara. Data akademik sekolah tidak pernah dihapus.'});
    else if(tab==='revoked')await gambarLisensi(isi,{status:'REVOKED',type:'CUSTOMER',judul:'Lisensi Dicabut',
      sub:'Dicabut permanen tetapi tidak dihapus; masih dapat dipulihkan bila diperlukan.'});
    else if(tab==='developer')await gambarLisensi(isi,{type:'DEVELOPER',judul:'Lisensi Developer',
      sub:'Lisensi resmi milik pemilik aplikasi untuk QA dan demo. Bukan penjualan, dan bukan jalan pintas: aktivasi, ikatan perangkat, dan auditnya sama seperti lisensi pembeli.',buatDeveloper:true});
    else if(tab==='orders')await gambarPesanan(isi);
    else if(tab==='downloads')await gambarUnduhan(isi);
    else if(tab==='customers')await gambarPelanggan(isi);
    else if(tab==='versions')await gambarVersi(isi);
    else if(tab==='admin-reset')gambarResetAdmin(isi);
    else await gambarRiwayat(isi);
  }catch(error){isi.innerHTML=`<div class="msg err">${esc(error.message)}</div>`;}
}

/* ---------------------------------------------------------------------- Dashboard

   Angka penjualan hanya menghitung lisensi PEMBELI. Lisensi Developer dilaporkan pada panel
   tersendiri supaya tidak pernah tercampur ke statistik penjualan. */

async function gambarDashboard(host){
  const s=await api('/owner/summary');
  const dev=s.developer||{total:0};
  const ringkas=l=>`<tr>${barisIdentitas(l)}
    <td><code>${esc(l.license_hint)}</code></td>
    <td><span class="pill ${esc(l.status)}">${esc(l.status)}</span></td></tr>`;
  const [aktif,dicabut,developer]=await Promise.all([
    api('/owner/licenses?status=ACTIVE&type=CUSTOMER'),
    api('/owner/licenses?status=REVOKED&type=CUSTOMER'),
    api('/owner/licenses?type=DEVELOPER'),
  ]);
  const tabel=(judul,daftar,kosong)=>`<section class="card"><h2>${judul}</h2>
    <div class="scroll">${daftar.length
      ?`<table><thead><tr><th>Pemilik Lisensi</th><th>Kunci</th><th>Status</th></tr></thead>
        <tbody>${daftar.slice(0,5).map(ringkas).join('')}</tbody></table>`
      :`<p class="sub">${kosong}</p>`}</div></section>`;

  host.innerHTML=`<div class="stats lc-stats-utama">
      ${[['Total Lisensi Pembeli',s.total],['Aktif',s.ACTIVE],['Belum Digunakan',s.UNUSED],
         ['Ditangguhkan',s.SUSPENDED],['Dicabut',s.REVOKED],['Perangkat Aktif',s.devices]]
        .map(([label,nilai],i)=>`<div class="stat"><em class="lc-st-ik">${ikon(['aktif','aktif','unused','suspended','revoked','downloads'][i])}</em><span>${label}</span><b>${nilai??0}</b>${i?`<small class="lc-bagian"><i style="width:${s.total?Math.round((nilai||0)/s.total*100):0}%"></i>${s.total?Math.round((nilai||0)/s.total*100):0}% dari total</small>`:'<small class="lc-bagian lc-penuh"><i style="width:100%"></i>semua lisensi pembeli</small>'}</div>`).join('')}
    </div>
    <div class="lc-grid"><section class="card lc-dev"><h2>Lisensi Developer</h2>
      <p class="sub">Lisensi milik pemilik aplikasi untuk QA dan demo. TIDAK dihitung sebagai penjualan.</p>
      <div class="stats" style="margin-top:12px">
        ${[['Total Developer',dev.total],['Aktif',dev.ACTIVE||0],['Belum Digunakan',dev.UNUSED||0]]
          .map(([label,nilai])=>`<div class="stat"><span>${label}</span><b>${nilai}</b></div>`).join('')}
      </div>
      <div class="scroll" style="margin-top:12px">${developer.licenses.length
        ?`<table><thead><tr><th>Pemilik</th><th>Kunci</th><th>Status</th></tr></thead>
          <tbody>${developer.licenses.map(ringkas).join('')}</tbody></table>`
        :'<p class="sub">Belum ada Lisensi Developer. Buat pada halaman Lisensi Developer.</p>'}</div>
    </section>
    ${tabel('Lisensi Aktif Terbaru',aktif.licenses,'Belum ada lisensi pembeli yang aktif.')}
    ${tabel('Lisensi Dicabut Terbaru',dicabut.licenses,'Belum ada lisensi yang dicabut.')}</div>`;
}

/* ------------------------------------------------------------------------ Lisensi

   Setiap status punya halamannya sendiri sehingga satu lisensi tidak pernah muncul di dua
   kategori. Identitas pemiliknya selalu ikut ditampilkan supaya kunci yang sudah terbit dapat
   ditelusuri milik siapa.

   Yang menentukan sebuah lisensi adalah PEMBELINYA, bukan sekolahnya: aplikasi dijual per
   guru. Karena itu hanya Nama Pembeli yang wajib. Sekolah dan NPSN adalah keterangan
   tambahan - berguna untuk penagihan dan dukungan, tetapi tidak pernah menjadi dasar berapa
   perangkat yang boleh dipakai. Dua guru dari satu sekolah membeli dua lisensi. */

async function gambarLisensi(host,{status='',type='',judul='Lisensi',sub='',buat=false,buatDeveloper=false}={}){
  const {customers}=buat?await api('/owner/customers'):{customers:[]};
  const formBuat=buat?`<section class="card">
      <h2>Buat License Key Pembeli</h2>
      <p class="sub">Kunci ditampilkan utuh satu kali saja di sini. Simpan sebelum menutup halaman.
        Satu lisensi berlaku untuk SATU pembeli: 1 aktivasi Windows dan 1 aktivasi Android.
        Hanya Nama Pembeli yang wajib; sekolah dan NPSN sekadar keterangan.</p>
      <form class="row" data-buat style="margin-top:12px">
        <div><label>Nama Pembeli *</label><input name="buyerName" placeholder="Budi Santoso" required/></div>
        <div><label>Nama Sekolah (opsional)</label><input name="schoolName" placeholder="SDN Maju Jaya 01"/></div>
        <div><label>NPSN (opsional)</label><input name="npsn" placeholder="12345678" inputmode="numeric" pattern="\\d{8}"/></div>
        <div><label>Jumlah</label><input name="count" type="number" min="1" max="500" value="1" required/></div>
        <div><label>Pembeli terdaftar (opsional)</label><select name="customerId"><option value="">—</option>
          ${customers.map(c=>`<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('')}</select></div>
        <div><button class="btn" type="submit">Generate</button></div>
      </form>
      <div data-hasil></div>
    </section>`:'';
  const formDeveloper=buatDeveloper?`<section class="card">
      <h2>Buat Lisensi Developer</h2>
      <p class="sub">Lisensi resmi milik pemilik aplikasi. Tidak melalui /beli dan tidak dihitung
        sebagai penjualan, tetapi tetap wajib diaktivasi di perangkat seperti lisensi pembeli.</p>
      <form class="row" data-buat-dev style="margin-top:12px">
        <div><label>Nama Pemilik</label><input name="buyerName" value="FAHMI DJAWAS, S.Pd." required/></div>
        <div><label>Keterangan</label><input name="notes" value="Development / QA / Demo"/></div>
        <div><button class="btn" type="submit">Buat Lisensi Developer</button></div>
      </form>
      <div data-hasil-dev></div>
    </section>`:'';

  host.innerHTML=`${formBuat}${formDeveloper}
    <section class="card">
      <h2>${esc(judul)}</h2>
      ${sub?`<p class="sub">${esc(sub)}</p>`:''}
      <form class="row" data-cari style="margin-top:12px">
        <div><label>Cari</label><input name="q" placeholder="nama pembeli, sekolah, NPSN, hint kunci"/></div>
        <div><button class="btn ghost" type="submit">Cari</button></div>
      </form>
      <div class="scroll" data-tabel style="margin-top:12px"></div>
    </section>`;

  if(buat)host.querySelector('[data-buat]').onsubmit=async event=>{
    event.preventDefault();
    const form=event.currentTarget,tombol=form.querySelector('button');
    tombol.disabled=true;
    try{
      const hasil=await api('/owner/licenses',{method:'POST',body:{
        count:Number(form.count.value),buyerName:form.buyerName.value,schoolName:form.schoolName.value,
        npsn:form.npsn.value,customerId:form.customerId.value||null}});
      host.querySelector('[data-hasil]').innerHTML=`<div class="msg ok">${hasil.created} License Key dibuat untuk ${esc(form.buyerName.value)}.</div>
        <div class="keylist">${hasil.licenses.map(l=>esc(l.key)).join('\n')}</div>
        <p class="warn">Salin sekarang. Setelah halaman ditutup, kunci utuh hanya dapat diambil lewat tombol Lihat Key.</p>`;
      form.reset();
      await muatTabel(host,{status,type});
    }catch(error){host.querySelector('[data-hasil]').innerHTML=`<div class="msg err">${esc(error.message)}</div>`;}
    tombol.disabled=false;
  };

  if(buatDeveloper)host.querySelector('[data-buat-dev]').onsubmit=async event=>{
    event.preventDefault();
    const form=event.currentTarget,tombol=form.querySelector('button');
    tombol.disabled=true;
    try{
      const hasil=await api('/owner/licenses',{method:'POST',body:{
        count:1,licenseType:'DEVELOPER',buyerName:form.buyerName.value,notes:form.notes.value}});
      host.querySelector('[data-hasil-dev]').innerHTML=`<div class="msg ok">Lisensi Developer dibuat.</div>
        <div class="keylist">${hasil.licenses.map(l=>esc(l.key)).join('\n')}</div>
        <p class="warn">Salin sekarang, lalu masukkan pada halaman Aktivasi aplikasi seperti lisensi biasa.</p>`;
      await muatTabel(host,{status,type});
    }catch(error){host.querySelector('[data-hasil-dev]').innerHTML=`<div class="msg err">${esc(error.message)}</div>`;}
    tombol.disabled=false;
  };

  host.querySelector('[data-cari]').onsubmit=event=>{event.preventDefault();muatTabel(host,{status,type});};
  await muatTabel(host,{status,type});
}

/* ------------------------------------------------------------------------- Pesanan

   Pesanan datang dari Web Pembelian dan BUKAN lisensi. Ia hanya menjadi lisensi ketika Pemilik
   menekan Buat Lisensi di sini - tidak pernah otomatis, dan tidak pernah oleh halaman publik.

   NPSN yang sama boleh muncul berkali-kali. Itu bukan duplikat yang perlu diblokir: satu
   sekolah wajar memesan lagi untuk perangkat kedua, untuk tahun berikutnya, atau karena
   pesanan sebelumnya batal. Yang membedakan satu transaksi dari transaksi lain adalah Order ID. */

const LABEL_STATUS_PESANAN=Object.freeze({BARU:'Baru',MENUNGGU_PEMBAYARAN:'Menunggu Pembayaran',
  DIVERIFIKASI:'Diverifikasi',LISENSI_DITERBITKAN:'Lisensi Diterbitkan',DIBATALKAN:'Dibatalkan'});
const LABEL_BAYAR=Object.freeze({BELUM_BAYAR:'Belum Bayar',MENUNGGU_KONFIRMASI:'Menunggu Konfirmasi',
  LUNAS:'Lunas',DIBATALKAN:'Dibatalkan'});
const LABEL_METODE=Object.freeze({qris:'QRIS',gopay:'GoPay',mandiri:'Bank Mandiri','belum-dipilih':'Belum dipilih'});

async function gambarPesanan(host){
  host.innerHTML=`<section class="card">
      <h2>Pesanan Lisensi</h2>
      <p class="sub">Pesanan yang masuk dari halaman pembelian. Pesanan disimpan lebih dulu di server,
        jadi daftar ini tetap lengkap walaupun pesan WhatsApp pembeli tidak pernah terkirim.
        Satu NPSN boleh memiliki beberapa pesanan; identitas transaksinya adalah Order ID.</p>
      <div class="stats" data-ringkas style="margin-top:12px"></div>
      <form class="row" data-cari-pesanan style="margin-top:12px">
        <div><label>Cari</label><input name="q" placeholder="Order ID, sekolah, NPSN, pemesan, WhatsApp"/></div>
        <div><label>Status Pesanan</label><select name="status"><option value="">Semua</option>
          ${Object.entries(LABEL_STATUS_PESANAN).map(([id,label])=>`<option value="${id}">${label}</option>`).join('')}</select></div>
        <div><label>Status Pembayaran</label><select name="payment_status"><option value="">Semua</option>
          ${Object.entries(LABEL_BAYAR).map(([id,label])=>`<option value="${id}">${label}</option>`).join('')}</select></div>
        <div><button class="btn ghost" type="submit">Terapkan</button></div>
      </form>
      <div class="scroll" data-tabel-pesanan style="margin-top:12px"></div>
      <div data-hasil-pesanan></div>
    </section>`;
  host.querySelector('[data-cari-pesanan]').onsubmit=event=>{event.preventDefault();muatPesanan(host);};
  await muatPesanan(host);
}

async function muatPesanan(host){
  const form=host.querySelector('[data-cari-pesanan]');
  const {orders,summary}=await api(`/owner/orders?q=${encodeURIComponent(form.q.value)}`
    +`&status=${encodeURIComponent(form.status.value)}&payment_status=${encodeURIComponent(form.payment_status.value)}`);

  host.querySelector('[data-ringkas]').innerHTML=[['Total Pesanan',summary.total],
    ...Object.entries(LABEL_STATUS_PESANAN).map(([id,label])=>[label,summary.per_status[id]||0])]
    .map(([label,nilai])=>`<div class="stat"><span>${esc(label)}</span><b>${nilai}</b></div>`).join('');

  host.querySelector('[data-tabel-pesanan]').innerHTML=orders.length?`<table><thead><tr>
      <th>Order ID</th><th>Sekolah &amp; Pemesan</th><th>Kontak</th><th>Status</th>
      <th>Pembayaran</th><th>Masuk</th><th>Aksi</th>
    </tr></thead><tbody>${orders.map(o=>`<tr>
      <td><code>${esc(o.order_code)}</code>
        ${o.license_id?`<br/><small style="color:var(--muted)">Lisensi ${esc(o.license_id)}</small>`:''}</td>
      <td><strong>${esc(o.school_name)}</strong>
        <br/><small style="color:var(--muted)">NPSN ${esc(o.npsn)}</small>
        <br/><small>${esc(o.contact_name)}</small>
        <br/><small style="color:var(--muted)">${esc(o.city||'—')}, ${esc(o.province||'—')}</small></td>
      <td><small>${esc(o.whatsapp)}</small>${o.email?`<br/><small style="color:var(--muted)">${esc(o.email)}</small>`:''}
        <br/><small style="color:var(--muted)">Metode: ${esc(LABEL_METODE[o.payment_method]||o.payment_method||'—')}</small></td>
      <td><span class="pill ${o.status==='DIBATALKAN'?'REVOKED':o.status==='LISENSI_DITERBITKAN'?'ACTIVE':'UNUSED'}">${esc(LABEL_STATUS_PESANAN[o.status]||o.status)}</span></td>
      <td><span class="pill ${o.payment_status==='LUNAS'?'ACTIVE':o.payment_status==='DIBATALKAN'?'REVOKED':'UNUSED'}">${esc(LABEL_BAYAR[o.payment_status]||o.payment_status)}</span></td>
      <td><small>${waktu(o.created_at)}</small>
        ${o.notes?`<br/><small style="color:var(--muted)">${esc(o.notes)}</small>`:''}</td>
      <td><div class="actions">
        ${o.status==='LISENSI_DITERBITKAN'?'<small style="color:var(--muted)">Selesai</small>':`
          ${o.status!=='DIVERIFIKASI'&&o.status!=='DIBATALKAN'?`<button class="btn ghost" data-pesanan="verify" data-id="${esc(o.id)}">Verifikasi Data</button>`:''}
          ${o.status!=='DIBATALKAN'&&o.payment_status!=='MENUNGGU_KONFIRMASI'&&o.payment_status!=='LUNAS'?`<button class="btn ghost" data-pesanan="await-payment" data-id="${esc(o.id)}">Menunggu Pembayaran</button>`:''}
          ${o.status!=='DIBATALKAN'&&o.payment_status!=='LUNAS'?`<button class="btn ghost" data-pesanan="mark-paid" data-id="${esc(o.id)}">Tandai Lunas</button>`:''}
          ${o.payment_status==='LUNAS'?`<button class="btn ghost" data-pesanan="mark-unpaid" data-id="${esc(o.id)}">Batalkan Lunas</button>`:''}
          ${o.status==='DIBATALKAN'
            ?`<button class="btn ghost" data-pesanan="reopen" data-id="${esc(o.id)}">Buka Kembali</button>`
            :`<button class="btn danger" data-pesanan="cancel" data-id="${esc(o.id)}">Batalkan</button>`}
          ${o.status!=='DIBATALKAN'?`<button class="btn" data-pesanan="issue-license" data-id="${esc(o.id)}">Buat Lisensi</button>`:''}`}
      </div></td></tr>`).join('')}</tbody></table>`
    :'<p class="sub">Belum ada pesanan yang masuk.</p>';

  host.querySelectorAll('[data-pesanan]').forEach(btn=>btn.onclick=async()=>{
    const aksi=btn.dataset.pesanan;
    /* Penerbitan lisensi dan pembatalan dikonfirmasi lebih dulu: keduanya tidak dapat
       dibatalkan begitu saja - lisensi yang sudah terbit tidak dihapus, dan pesanan yang
       dibatalkan tidak lagi dapat diterbitkan tanpa dibuka kembali. */
    const konfirmasi={'issue-license':'Terbitkan License Key untuk pesanan ini? Kunci utuh hanya ditampilkan SEKALI setelah ini.',
      cancel:'Batalkan pesanan ini? Catatannya tetap tersimpan dan dapat dibuka kembali.'}[aksi];
    if(konfirmasi&&!await tanya(konfirmasi,{bahaya:aksi==='cancel'}))return;
    btn.disabled=true;
    const hasilKotak=host.querySelector('[data-hasil-pesanan]');
    try{
      const hasil=await api(`/owner/orders/${btn.dataset.id}/${aksi}`,{method:'POST',body:{}});
      hasilKotak.innerHTML=hasil.license
        ? `<div class="msg ok">License Key untuk ${esc(hasil.order.order_code)} berhasil dibuat.</div>
           <div class="keylist">${esc(hasil.license.key)}</div>
           <p class="warn">Salin sekarang. Setelah halaman ditutup, kunci utuh hanya dapat diambil lewat tombol Lihat Key pada daftar lisensi.</p>`
        : `<div class="msg ok">Pesanan ${esc(hasil.order.order_code)} diperbarui.</div>`;
      await muatPesanan(host);
    }catch(error){hasilKotak.innerHTML=`<div class="msg err">${esc(error.message)}</div>`;btn.disabled=false;}
  });
}

/* ------------------------------------------------------------------- Tautan unduhan

   Yang disimpan hanya ALAMAT berkas pemasang, bukan berkasnya. Alamat yang dikosongkan membuat
   halaman pembelian berkata "Belum tersedia" apa adanya - tidak pernah diisi tautan karangan. */

async function gambarUnduhan(host){
  const {downloads}=await api('/owner/downloads');
  const ringkasan=await ringkasanSekolah();
  host.innerHTML=`${ringkasan}<section class="card">
      <h2>Tautan Unduhan Resmi</h2>
      <p class="sub">Alamat berkas pemasang yang ditampilkan di halaman pembelian. Berkasnya sendiri
        tidak disimpan di server ini, sehingga penyimpanannya dapat berpindah tanpa merilis ulang
        aplikasi. Kosongkan alamat bila platformnya memang belum tersedia — halaman pembelian akan
        menyatakannya apa adanya, bukan menyembunyikannya.</p>
      ${downloads.map(item=>`<form class="row" data-unduh="${esc(item.platform)}" style="margin-top:14px">
        <div><label>Platform</label><input value="${item.platform==='android'?'Android (APK)':'Windows (Installer)'}" disabled/></div>
        <div style="flex:2 1 320px"><label>Alamat unduhan (https://…)</label>
          <input name="url" value="${esc(item.url)}" placeholder="Kosongkan bila belum tersedia"/></div>
        <div><label>Versi</label><input name="version" value="${esc(item.version)}" placeholder="1.3.2"/></div>
        <div><label>Ukuran berkas</label><input name="sizeText" value="${esc(item.size_text)}" placeholder="22 MB"/></div>
        <div style="flex:2 1 260px"><label>Catatan</label><input name="notes" value="${esc(item.notes)}" placeholder="Opsional"/></div>
        <div><button class="btn" type="submit">Simpan</button></div>
        <div style="flex:1 1 100%"><small style="color:var(--muted)">
          ${item.available?`Tersedia sejak ${waktu(item.updated_at)}`:'Belum tersedia — halaman pembelian menampilkan "Belum tersedia".'}</small></div>
      </form>`).join('')}
      <div data-hasil-unduh></div>
    </section>`;

  host.querySelectorAll('[data-unduh]').forEach(form=>form.onsubmit=async event=>{
    event.preventDefault();
    const tombol=form.querySelector('button');
    tombol.disabled=true;hapusPesan();
    try{
      await api('/owner/downloads',{method:'POST',body:{platform:form.dataset.unduh,
        url:form.url.value,version:form.version.value,sizeText:form.sizeText.value,notes:form.notes.value}});
      lapor(`Tautan unduhan ${form.dataset.unduh} disimpan.`,'ok');
    }catch(error){
      host.querySelector('[data-hasil-unduh]').innerHTML=`<div class="msg err">${esc(error.message)}</div>`;
      tombol.disabled=false;
    }
  });
}

function barisIdentitas(l){
  /* Lisensi Developer tidak dijual, jadi tidak punya pembeli maupun NPSN. Menampilkan tiga
     tanda strip untuk lisensi itu terbaca seperti data yang hilang, padahal memang tidak ada. */
  if(String(l.license_type||'CUSTOMER').toUpperCase()==='DEVELOPER')
    return `<td>
      <strong>${esc(l.buyer_name||'Lisensi Developer')}</strong>
      <br/><small style="color:var(--muted)">${esc(l.notes||'Milik pemilik aplikasi — bukan penjualan.')}</small>
    </td>`;
  return `<td>
      <strong>${esc(l.buyer_name||'—')}</strong>
      <br/><small>${esc(l.school_name||'—')}</small>
      <br/><small style="color:var(--muted)">NPSN ${esc(l.npsn||'—')}</small>
      ${l.customer_name?`<br/><small style="color:var(--muted)">${esc(l.customer_name)}</small>`:''}
    </td>`;
}

/* Status perangkat per SLOT. Satu lisensi pembelian melayani tepat satu perangkat Android dan
   satu perangkat Windows, jadi keduanya selalu ditampilkan - termasuk ketika masih kosong -
   supaya Admin Lisensi tahu slot mana yang sebenarnya terpakai sebelum menekan Reset.

   Yang ditampilkan adalah Installation ID, yaitu nilai yang SUDAH di-hash di sisi aplikasi.
   Identitas perangkat mentah tidak pernah dikirim ke server, jadi tidak ada yang dapat bocor
   dari layar ini. */
function selSlot(nama,installation){
  return installation
    ?`<div><strong>${nama}</strong> terikat<br/><code>${esc(installation)}</code></div>`
    :`<div style="color:var(--muted)"><strong>${nama}</strong> belum terikat</div>`;
}
function selPerangkat(l){
  if(l.unlimited_devices)
    return `<div>${Number(l.active_devices||0)} perangkat aktif</div>
      <small style="color:var(--muted)">Lisensi OWNER - tanpa batas slot</small>`;
  return `${selSlot('ANDROID',l.android_installation)}${selSlot('WINDOWS',l.windows_installation)}
    <small style="color:var(--muted)">terlihat ${waktu(l.active_last_seen)}</small>`;
}

async function muatTabel(host,{status='',type=''}={}){
  const form=host.querySelector('[data-cari]');
  const {licenses}=await api(`/owner/licenses?q=${encodeURIComponent(form.q.value)}`
    +`&status=${encodeURIComponent(status)}&type=${encodeURIComponent(type)}`);
  const dicabut=status==='REVOKED';
  host.querySelector('[data-tabel]').innerHTML=licenses.length?`<table><thead><tr>
      <th>Pemilik Lisensi</th><th>Kunci (tersamar)</th><th>Status</th>
      <th>Perangkat Aktif</th><th>${dicabut?'Dibuat / Dicabut':'Dibuat / Aktivasi'}</th><th>Aksi</th>
    </tr></thead><tbody>${licenses.map(l=>`<tr>
      ${barisIdentitas(l)}
      <td><code>${esc(l.license_hint)}</code>
        ${l.license_type==='DEVELOPER'?'<br/><span class="pill ACTIVE">DEVELOPER</span>':''}
        <br/><small style="color:var(--muted)">${esc(l.id)}</small></td>
      <td><span class="pill ${esc(l.status)}">${esc(l.status)}</span></td>
      <td>${selPerangkat(l)}</td>
      <td><small>${waktu(l.created_at)}</small>
        <br/><small style="color:var(--muted)">${dicabut?waktu(l.revoked_at):waktu(l.activated_at)}</small>
        ${dicabut&&l.revoke_reason?`<br/><small style="color:var(--muted)">${esc(l.revoke_reason)}</small>`:''}</td>
      <td><div class="actions">
        ${l.android_bound?`<button class="btn ghost" data-aksi="reset-device-android" data-id="${esc(l.id)}">Reset Android</button>`:''}
        ${l.windows_bound?`<button class="btn ghost" data-aksi="reset-device-windows" data-id="${esc(l.id)}">Reset Windows</button>`:''}
        ${l.unlimited_devices&&l.active_devices?`<button class="btn ghost" data-aksi="reset-device" data-id="${esc(l.id)}">Reset Semua Perangkat</button>`:''}
        ${l.status==='SUSPENDED'
          ?`<button class="btn ghost" data-aksi="reactivate" data-id="${esc(l.id)}">Aktifkan</button>`
          :l.status!=='REVOKED'?`<button class="btn ghost" data-aksi="suspend" data-id="${esc(l.id)}">Tangguhkan</button>`:''}
        ${l.status==='REVOKED'?`<button class="btn ghost" data-aksi="reactivate" data-id="${esc(l.id)}">Pulihkan</button>`:''}
        ${l.status!=='REVOKED'?`<button class="btn danger" data-aksi="revoke" data-id="${esc(l.id)}">Cabut</button>`:''}
        <button class="btn ghost" data-aksi="recover" data-id="${esc(l.id)}">Lihat Key</button>
      </div></td></tr>`).join('')}</tbody></table>`
    :'<p class="sub">Belum ada lisensi pada kategori ini.</p>';

  host.querySelectorAll('[data-aksi]').forEach(btn=>btn.onclick=async()=>{
    const aksi=btn.dataset.aksi;
    /* Tiga reset yang berbeda dan tidak pernah saling menyentuh: melepas Android tidak
       memutus perangkat Windows sekolah, dan sebaliknya. Yang dilepas hanya ikatan perangkat -
       data akademik sekolah tidak pernah ikut terhapus. */
    const konfirmasi={'reset-device':'Lepaskan SELURUH perangkat aktif dari lisensi ini? Identitas pembeli, sekolah, dan riwayatnya tetap tersimpan.',
      'reset-device-android':'Lepaskan slot ANDROID dari lisensi ini? Perangkat Windows pada lisensi yang sama TIDAK ikut dilepas, dan tidak ada data sekolah yang dihapus.',
      'reset-device-windows':'Lepaskan slot WINDOWS dari lisensi ini? Perangkat Android pada lisensi yang sama TIDAK ikut dilepas, dan tidak ada data sekolah yang dihapus.',
      suspend:'Tangguhkan lisensi ini? Data akademik sekolah tidak dihapus.',
      revoke:'Cabut lisensi ini? Catatannya tetap tersimpan dan masih dapat dipulihkan.',
      reactivate:'Pulihkan lisensi ini sehingga dapat dipakai lagi?',
      recover:'Tampilkan License Key utuh? Tindakan ini tercatat di Riwayat.'}[aksi];
    let alasan='';
    if(aksi==='recover'){if(!await tanya(konfirmasi))return;}
    else{
      alasan=await tanya(konfirmasi,{isian:'Alasan (masuk audit log, boleh kosong)',bahaya:aksi==='revoke'});
      if(alasan===null)return;
    }
    btn.disabled=true;hapusPesan();
    try{
      const hasil=await api(`/owner/licenses/${btn.dataset.id}/${aksi}`,{method:'POST',body:{reason:alasan}});
      if(aksi==='recover'){
        const kunci=hasil.recovery.license_key;
        let tersalin=false;
        try{await navigator.clipboard.writeText(kunci);tersalin=true;}catch{}
        lapor(tersalin?'License Key disalin ke papan klip dan tercatat di audit log.':'License Key ditampilkan di bawah dan tercatat di audit log.','ok');
        /* Ditampilkan di halaman, bukan lewat alert(), yang dapat dimatikan peramban. */
        const kotak=document.createElement('div');
        kotak.innerHTML=`<div class="keylist" data-kunci-pulih>${esc(kunci)}</div>`;
        app.querySelector('.lc-utama > .msg')?.after(kotak.firstElementChild);
      }else lapor('Tindakan berhasil dijalankan.','ok');
    }catch(error){
      btn.disabled=false;
      /* Daftar di layar sudah basi, mis. diubah dari tab License Center lain. lapor() menggambar
         ulang halaman sehingga daftar langsung dimuat ulang. */
      if(error.code==='NOT_FOUND')lapor(`${error.message} Daftar sudah dimuat ulang; periksa lagi sebelum melanjutkan.`,'err');
      else lapor(error.message,'err');
    }
  });
}

/* ---------------------------------------------------------------- Reset Admin pembeli

   Untuk pembeli yang lupa password Admin DAN kode recovery-nya. Pembeli mengirim Kode Perangkat
   dari layar "Lupa kode recovery juga?" di aplikasinya. Server mencari sendiri lisensi yang
   mengikat perangkat itu, lalu menerbitkan kode bertanda tangan: hanya untuk perangkat itu,
   24 jam, sekali pakai. Setiap penerbitan tercatat di Riwayat. */
function gambarResetAdmin(host){
  host.innerHTML=`<section class="card"><h2>Reset Admin Pembeli</h2>
      <p class="sub">Dipakai bila pembeli lupa password Admin <strong>dan</strong> kode recovery. Pastikan dulu yang meminta memang pembeli/Admin sekolah tersebut (misalnya dari nomor WhatsApp yang terdaftar). Data sekolah tidak tersentuh.</p>
      <form data-reset style="margin-top:12px;display:grid;gap:10px;max-width:640px">
        <div><label>Kode Perangkat dari pembeli</label><input name="installation_id" required placeholder="inst_…" autocomplete="off" spellcheck="false"/></div>
        <div><label>Alasan / catatan (masuk Riwayat)</label><input name="reason" placeholder="mis. Admin SDN ... lupa password, permintaan via WA"/></div>
        <div><button class="btn" type="submit">Buat Kode Reset Admin</button></div>
      </form>
      <div data-hasil style="margin-top:16px"></div></section>`;
  const form=host.querySelector('[data-reset]');
  form.onsubmit=async event=>{
    event.preventDefault();
    const tombol=form.querySelector('button');tombol.disabled=true;
    const hasilBox=host.querySelector('[data-hasil]');
    try{
      const hasil=await api('/owner/admin-reset',{method:'POST',body:{installation_id:form.installation_id.value,reason:form.reason.value}});
      const pesanWa=`Kode Reset Admin e-Rapor${hasil.school_name?` untuk ${hasil.school_name}`:''}:\n\n${hasil.code}\n\nCara memakai: buka aplikasi, pilih Admin, tekan Lupa Password? lalu "Lupa kode recovery juga?", tempel kode ini, dan buat password baru. Kode berlaku sampai ${waktu(hasil.expires_at)} dan hanya sekali pakai.`;
      hasilBox.innerHTML=`<div class="msg ok">Kode dibuat untuk <strong>${esc(hasil.school_name||hasil.buyer_name||hasil.license_hint)}</strong> (${esc(hasil.slot||'perangkat')}) · berlaku sampai ${esc(waktu(hasil.expires_at))}.</div>
        <label>Pesan untuk dikirim ke pembeli</label><textarea readonly rows="8" style="width:100%;font-family:monospace" data-pesan>${esc(pesanWa)}</textarea>
        <div style="margin-top:8px"><button class="btn" type="button" data-salin>Salin Pesan</button></div>`;
      hasilBox.querySelector('[data-salin]').onclick=async()=>{
        const area=hasilBox.querySelector('[data-pesan]');
        try{await navigator.clipboard.writeText(area.value);}catch{area.select();document.execCommand('copy');}
        hasilBox.querySelector('[data-salin]').textContent='Tersalin ✓';
      };
    }catch(error){hasilBox.innerHTML=`<div class="msg err">${esc(error.message)}</div>`;}
    finally{tombol.disabled=false;}
  };
}

/* ------------------------------------------------------------- Sekolah dan riwayat */

async function gambarPelanggan(host){
  const {customers}=await api('/owner/customers');
  host.innerHTML=`<section class="card"><h2>Tambah Sekolah / Pembeli</h2>
      <form class="row" data-tambah style="margin-top:12px">
        <div><label>Nama Sekolah / Pembeli</label><input name="name" required/></div>
        <div><label>NPSN</label><input name="npsn"/></div>
        <div><label>Kontak</label><input name="contact" placeholder="WhatsApp / email"/></div>
        <div><button class="btn" type="submit">Simpan</button></div>
      </form></section>
    <section class="card"><h2>Daftar Sekolah / Pembeli</h2><div class="scroll">
      ${customers.length?`<table><thead><tr><th>Nama</th><th>NPSN</th><th>Kontak</th><th>Jumlah Lisensi</th><th>Dibuat</th></tr></thead>
        <tbody>${customers.map(c=>`<tr><td>${esc(c.name)}</td><td>${esc(c.npsn||'—')}</td><td>${esc(c.contact||'—')}</td>
          <td>${c.license_count}</td><td>${waktu(c.created_at)}</td></tr>`).join('')}</tbody></table>`
        :'<p class="sub">Belum ada data pembeli.</p>'}</div></section>`;
  host.querySelector('[data-tambah]').onsubmit=async event=>{
    event.preventDefault();const form=event.currentTarget;
    try{
      await api('/owner/customers',{method:'POST',body:{name:form.name.value,npsn:form.npsn.value,contact:form.contact.value}});
      lapor('Data pembeli tersimpan.','ok');
    }catch(error){lapor(error.message,'err');}
  };
}

/* --------------------------------------------------------------- Versi aplikasi (Tahap 9)

   Katalog rilis resmi. Hanya Pemilik yang dapat membukanya: seluruh endpoint di bawah menuntut
   sesi Pemilik, dan server memvalidasi ulang setiap masukan. Panel ini tidak pernah mengunggah
   berkas rilis; yang disimpan hanyalah metadata beserta alamat unduhan resmi. */

async function gambarVersi(host){
  const ringkasan=await ringkasanSekolah();
  host.innerHTML=`${ringkasan}<section class="card">
      <h2>Tambah Versi Aplikasi</h2>
      <p class="sub">Alamat unduhan wajib https dari GitHub Release atau Google Drive (bagikan sebagai "Siapa saja yang memiliki link"). Sekolah hanya menerima
        versi yang sudah Diterbitkan. Biarkan "Langsung terbitkan" tercentang, atau hapus centangnya
        untuk menyimpan sebagai Draf lalu tekan Terbitkan nanti.</p>
      <form class="row" data-tambah style="margin-top:12px">
        <div><label>Platform</label><select name="platform" required>
          <option value="android">android</option><option value="windows">windows</option></select></div>
        <div><label>Versi</label><input name="version" placeholder="1.2.2" required/></div>
        <div><label>Version Code</label><input name="versionCode" type="number" min="0" placeholder="14"/></div>
        <div><label>Minimum Didukung</label><input name="minSupportedVersion" placeholder="1.2.0"/></div>
        <div><label>Tanggal Rilis</label><input name="releasedAt" type="date"/></div>
        <div style="flex:1 1 100%"><label>Alamat Unduhan Resmi</label>
          <input name="downloadUrl" placeholder="https://drive.google.com/file/d/…/view"/></div>
        <div style="flex:1 1 100%"><label>Catatan Rilis</label>
          <textarea name="notes" rows="3" placeholder="Ringkasan perubahan yang dibaca sekolah."></textarea></div>
        <div style="flex:1 1 100%"><label class="lc-centang"><input type="checkbox" name="published" checked/>
          Langsung terbitkan ke sekolah (alamat unduhan wajib diisi)</label></div>
        <div><button class="btn" type="submit">Simpan Versi</button></div>
      </form>
      <div data-hasil></div>
    </section>
    <section class="card"><h2>Daftar Versi</h2><div class="scroll" data-tabel style="margin-top:12px"></div></section>`;

  host.querySelector('[data-tambah]').onsubmit=async event=>{
    event.preventDefault();
    const form=event.currentTarget,tombol=form.querySelector('button');
    tombol.disabled=true;hapusPesan();
    try{
      await api('/owner/app-versions',{method:'POST',body:{
        platform:form.platform.value,version:form.version.value,versionCode:form.versionCode.value,
        minSupportedVersion:form.minSupportedVersion.value,releasedAt:form.releasedAt.value,
        downloadUrl:form.downloadUrl.value,notes:form.notes.value,published:form.published.checked}});
      const terbit=form.published.checked;
      /* Digambar ulang seluruhnya supaya ringkasan "yang diterima sekolah" ikut diperbarui. */
      await gambarVersi(host);
      host.querySelector('[data-hasil]').innerHTML=terbit
        ?'<div class="msg ok">Versi tersimpan dan sudah Diterbitkan. Aplikasi sekolah menerimanya pada pemeriksaan pembaruan berikutnya.</div>'
        :'<div class="msg ok">Versi tersimpan sebagai Draf. Tekan Terbitkan agar sekolah menerimanya.</div>';
      return;
    }catch(error){host.querySelector('[data-hasil]').innerHTML=`<div class="msg err">${esc(error.message)}</div>`;}
    tombol.disabled=false;
  };
  await muatVersi(host);
}

async function muatVersi(host){
  const {versions}=await api('/owner/app-versions');
  host.querySelector('[data-tabel]').innerHTML=versions.length?`<table><thead><tr>
      <th>Platform</th><th>Versi</th><th>Minimum Didukung</th><th>Rilis</th><th>Unduhan</th><th>Status</th><th>Aksi</th>
    </tr></thead><tbody>${versions.map(v=>`<tr>
      <td><code>${esc(v.platform)}</code></td>
      <td><b>${esc(v.version)}</b>${v.versionCode!==null?`<br/><small style="color:var(--muted)">code ${esc(v.versionCode)}</small>`:''}</td>
      <td>${esc(v.minSupportedVersion||'—')}</td>
      <td>${waktu(v.releasedAt)}</td>
      <td>${v.downloadUrl?`<a href="${esc(v.downloadUrl)}" target="_blank" rel="noopener noreferrer">berkas rilis</a>`:'<span style="color:var(--muted)">belum diisi</span>'}</td>
      <td><span class="pill ${v.published?'ACTIVE':'UNUSED'}">${v.published?'Diterbitkan':'Draf'}</span></td>
      <td><div class="actions">
        <button class="btn ghost" data-versi="${v.published?'unpublish':'publish'}" data-id="${esc(v.id)}">${v.published?'Tarik':'Terbitkan'}</button>
        <button class="btn danger" data-versi="delete" data-id="${esc(v.id)}">Hapus</button>
      </div></td></tr>`).join('')}</tbody></table>`
    :'<p class="sub">Belum ada versi yang terdaftar.</p>';

  host.querySelectorAll('[data-versi]').forEach(btn=>btn.onclick=async()=>{
    const aksi=btn.dataset.versi;
    const konfirmasi={publish:'Terbitkan versi ini ke seluruh sekolah?',
      unpublish:'Tarik versi ini sehingga sekolah tidak lagi menerimanya?',
      delete:'Hapus catatan versi ini secara permanen?'}[aksi];
    if(!await tanya(konfirmasi,{bahaya:aksi==='delete'}))return;
    btn.disabled=true;hapusPesan();
    try{
      await api(`/owner/app-versions/${btn.dataset.id}/${aksi}`,{method:'POST'});
      lapor('Katalog versi diperbarui.','ok');
    }catch(error){
      btn.disabled=false;
      /* Daftar di layar sudah basi, mis. diubah dari tab License Center lain. lapor() menggambar
         ulang halaman sehingga daftar langsung dimuat ulang. */
      if(error.code==='NOT_FOUND')lapor(`${error.message} Daftar sudah dimuat ulang; periksa lagi sebelum melanjutkan.`,'err');
      else lapor(error.message,'err');
    }
  });
}

async function gambarRiwayat(host){
  const {events}=await api('/owner/events');
  host.innerHTML=`<section class="card"><h2>Riwayat / Audit Log</h2>
    <p class="sub">Seluruh tindakan penting tercatat: pembuatan lisensi, aktivasi, penolakan, reset, tangguh, cabut, dan pemulihan kunci.</p>
    <div class="scroll" style="margin-top:12px">${events.length?`<table><thead><tr><th>Waktu</th><th>Jenis</th><th>Aktor</th><th>Lisensi</th><th>Detail</th></tr></thead>
      <tbody>${events.map(e=>`<tr><td>${waktu(e.created_at)}</td><td><code>${esc(e.type)}</code></td><td>${esc(e.actor)}</td>
        <td><small>${esc(e.license_id||'—')}</small></td><td><small>${esc(e.detail||'')}</small></td></tr>`).join('')}</tbody></table>`
      :'<p class="sub">Belum ada riwayat.</p>'}</div></section>`;
}

render();
