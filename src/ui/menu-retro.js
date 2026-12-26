/* MENU ATAS GAYA RETRO (v1.5.59).

   Permintaan pemilik: pada gaya dashboard Retro Pastel dan Retro Klasik, baris menu
   Berkas/Edit/Lihat/Rapor/Alat/Bantuan, tombol Simpan/Cetak Rapor/Leger/Kirim Dapodik, dan kotak
   "Cari siswa atau mapel" HARUS benar-benar berfungsi, bukan hiasan.

   Prinsip pengamanan fungsi rapor:
   - Semua isi menu hanyalah JALAN PINTAS ke halaman yang memang ada di menu samping peran itu
     (diambil dari navigation.js). Menu yang tidak dimiliki peran tidak pernah tampil, jadi guru
     tidak bisa membuka halaman Admin lewat menu atas, dan sebaliknya.
   - Tidak ada data yang ditulis dari sini. Tombol "Simpan" hanya menekan tombol Simpan milik
     halaman itu sendiri bila tombolnya satu dan jelas; bila ada beberapa, guru diminta memilih
     sendiri. Kotak Cari hanya MEMBACA daftar siswa dan mapel.
   - Elemen selalu dipasang tetapi disembunyikan CSS pada gaya selain retro, sehingga gaya lain
     tampil persis seperti sebelumnya. */
import { flattenNavigation, menuRoleOf, navigationForRole } from '../data/navigation.js';
import { APP_NAME } from '../data/app-identity.js';
import { APP_VERSION, BUILD_TAG, VERSION_CODE } from '../data/version.js';
import { listStudents } from '../services/students.js';
import { listActiveSubjects } from '../services/subjects.js';
import { el, escapeHtml, toast } from './dom.js';
import { icon } from './icons.js';
import { IKON_JENDELA } from './ikon-jendela.js';

export const KUNCI_CARI_SISWA='erapor:cari-siswa';

/* Rute halaman Data Siswa menurut peran. Guru Mapel tidak memegang data siswa. */
export function ruteDataSiswa(role){return role==='admin'?'reference-students':role==='teacher'?'student-update':null;}

/* Isi tiap menu: daftar rute kandidat (urutan tampil) dan tindakan khusus. Rute yang tidak ada di
   menu samping peran itu dibuang oleh susunMenuRetro(). */
const RANCANGAN_MENU=Object.freeze([
  {id:'berkas',label:'Berkas',isi:['report-import','print-report','print-supplement','print-ledger','transcript-print','backup','|',{aksi:'keluar',label:'Keluar'}]},
  {id:'edit',label:'Edit',isi:['student-update','reference-students','reference-school','reference-classes','reference-teachers','teacher-assignments','reference-subjects','|','profile','account-settings']},
  {id:'lihat',label:'Lihat',isi:['dashboard',{aksi:'alur',label:'Alur Rapor'},'|','saved-scores','saved-descriptions','assessment-status','teacher-status','assessment-statistics','teacher-achievement','admin-progress-graph','teacher-score-graph','teacher-readiness','|',{aksi:'tema',label:'Tema Tampilan'}]},
  {id:'rapor',label:'Rapor',isi:[{aksi:'alur-kerja'}]},
  {id:'alat',label:'Alat',isi:['dapodik-push','dapodik-pull','dapodik-service','lan-server','backup','|','account-settings']},
  {id:'bantuan',label:'Bantuan',isi:[{aksi:'panduan',label:'Cara Pakai Menu Ini'},'about-updates',{aksi:'tentang',label:'Tentang e-Rapor'}]}
]);

/* Tombol bilah alat: Simpan selalu ada, lalu maksimal 4 jalan pintas yang dimiliki peran. */
const RANCANGAN_ALAT=Object.freeze(['print-report','print-ledger','dapodik-push','report-input','assessment-status','saved-scores','backup']);
const LABEL_ALAT=Object.freeze({'print-report':'Cetak Rapor','print-ledger':'Leger','dapodik-push':'Kirim Dapodik','report-input':'Input Nilai','assessment-status':'Status Penilaian','saved-scores':'Cek Nilai','backup':'Backup'});

const rapikanJudulGrup=label=>String(label||'').replace(/\s*\(OPSIONAL\)/i,'').trim();

/* Menyusun isi menu atas untuk satu sesi. Diekspor supaya dapat diuji tanpa browser. */
export function susunMenuRetro(session){
  const role=menuRoleOf(session);
  const item=new Map(flattenNavigation(role).map(entri=>[entri.route,entri]));
  const grup=navigationForRole(role);
  return RANCANGAN_MENU.map(menu=>{
    const isi=[];
    for(const bagian of menu.isi){
      if(bagian==='|'){if(isi.length&&isi.at(-1).jenis!=='garis')isi.push({jenis:'garis'});continue;}
      if(typeof bagian==='string'){
        const entri=item.get(bagian);
        if(entri&&!isi.some(x=>x.route===entri.route))isi.push({jenis:'rute',route:entri.route,label:entri.label,icon:entri.icon});
        continue;
      }
      if(bagian.aksi==='alur-kerja'){
        /* Menu Rapor = seluruh langkah kerja bernomor (sama urutannya dengan menu samping). */
        grup.filter(g=>/^\d+\./.test(g.label)).forEach(g=>{
          isi.push({jenis:'judul',label:rapikanJudulGrup(g.label)});
          g.children.forEach(entri=>isi.push({jenis:'rute',route:entri.route,label:entri.label,icon:entri.icon}));
        });
        continue;
      }
      if(bagian.aksi==='keluar'||bagian.aksi==='tema'||bagian.aksi==='panduan'||bagian.aksi==='tentang'||bagian.aksi==='alur')isi.push({jenis:'aksi',aksi:bagian.aksi,label:bagian.label});
    }
    while(isi.length&&isi.at(-1).jenis==='garis')isi.pop();
    while(isi.length&&isi[0].jenis==='garis')isi.shift();
    return {id:menu.id,label:menu.label,isi};
  }).filter(menu=>menu.isi.some(x=>x.jenis!=='garis'&&x.jenis!=='judul'));
}

export function susunAlatRetro(session){
  const rute=new Set(flattenNavigation(menuRoleOf(session)).map(entri=>entri.route));
  return RANCANGAN_ALAT.filter(r=>rute.has(r)).slice(0,4).map(route=>({route,label:LABEL_ALAT[route]}));
}

const normal=teks=>String(teks||'').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').trim();

/* Hasil pencarian: menu, siswa, lalu mapel. Hanya membaca data. */
export function cariRetro(session,kata,{siswa=null,mapel=null}={}){
  const q=normal(kata);
  if(q.length<2)return [];
  const role=menuRoleOf(session);
  const hasil=[];
  for(const entri of flattenNavigation(role)){
    if(normal(entri.label).includes(q))hasil.push({jenis:'menu',label:entri.label,ket:'Menu',route:entri.route});
  }
  const ruteSiswa=ruteDataSiswa(role);
  if(ruteSiswa){
    for(const s of (siswa||[])){
      const cocok=[s.name,s.nis,s.nisn].some(v=>normal(v).includes(q));
      if(cocok)hasil.push({jenis:'siswa',label:s.name,ket:`Siswa${s.classId?` · Kelas ${s.classId}`:''}${s.nis?` · NIS ${s.nis}`:''}`,route:ruteSiswa,cari:s.name});
    }
  }
  const ruteMapel=role==='admin'?'reference-subjects':'report-input';
  for(const m of (mapel||[])){
    if(normal(m.name).includes(q))hasil.push({jenis:'mapel',label:m.name,ket:role==='admin'?'Mapel · Mata Pelajaran':'Mapel · Input Nilai Rapor',route:ruteMapel});
  }
  /* Batas per jenis supaya daftar tidak memanjang. */
  const batas={menu:6,siswa:8,mapel:6};const hitung={};
  return hasil.filter(h=>(hitung[h.jenis]=(hitung[h.jenis]||0)+1)<=batas[h.jenis]);
}

function bacaSiswa(session){
  const role=menuRoleOf(session);
  if(!ruteDataSiswa(role))return [];
  try{return listStudents(session,{classId:role==='admin'?'ALL':session.classId});}catch{return [];}
}
function bacaMapel(session){try{return listActiveSubjects(session)||[];}catch{return [];}}

function bukaTentang(){
  const modal=el(`<div class="modal-backdrop" data-retro-tentang><div class="modal-card" role="dialog" aria-modal="true" aria-label="Tentang e-Rapor"><div class="modal-head"><div><h3>Tentang ${escapeHtml(APP_NAME)}</h3><p>Aplikasi rapor Kurikulum Merdeka.</p></div><button class="btn btn-light btn-icon" type="button" data-tutup aria-label="Tutup">${icon('x',17)}</button></div><p>Versi <b>${escapeHtml(APP_VERSION)}</b> (kode ${VERSION_CODE})<br/><small class="muted">Build ${escapeHtml(BUILD_TAG)}</small></p><div class="modal-actions"><button class="btn btn-primary" type="button" data-tutup>OK</button></div></div></div>`);
  const tutup=()=>modal.remove();
  modal.querySelectorAll('[data-tutup]').forEach(b=>b.onclick=tutup);
  modal.addEventListener('click',e=>{if(e.target===modal)tutup();});
  document.body.append(modal);
  modal.querySelector('.btn-primary')?.focus();
}

/* Tombol Simpan bilah alat: menekan tombol Simpan halaman bila hanya ada satu yang jelas. */
export function tombolSimpanHalaman(konten){
  if(!konten)return {jenis:'kosong',tombol:[]};
  const terlihat=b=>!b.disabled&&b.offsetParent!==null&&!b.closest('[hidden]');
  const semua=[...konten.querySelectorAll('button,[role="button"]')].filter(b=>/^\s*simpan\b/i.test(b.textContent||'')&&terlihat(b));
  if(semua.length===1)return {jenis:'satu',tombol:semua};
  const semuaSiswa=semua.filter(b=>/^\s*simpan\s+semua\b/i.test(b.textContent||''));
  if(semuaSiswa.length===1)return {jenis:'satu',tombol:semuaSiswa};
  return {jenis:semua.length?'banyak':'kosong',tombol:semua};
}

let lepasPendengar=null;

export function pasangMenuRetro(shell,{session,route,judul,onNavigate,onTema,onKeluar}){
  const host=shell.querySelector('[data-retro]');
  if(!host)return;
  const menus=susunMenuRetro(session);
  const alat=susunAlatRetro(session);
  const role=menuRoleOf(session);
  host.innerHTML=`<div class="retro-judul"><span class="retro-judul-teks">${icon('file',15)} ${escapeHtml(APP_NAME)} — ${escapeHtml(judul)} · ${escapeHtml(session.semester||'')}</span><span class="retro-jendela"><button type="button" class="retro-kotak" data-retro-sembunyi title="Sembunyikan / tampilkan menu samping" aria-label="Sembunyikan atau tampilkan menu samping">${IKON_JENDELA.kecil}</button><button type="button" class="retro-kotak" data-retro-penuh title="Layar penuh" aria-label="Layar penuh">${IKON_JENDELA.penuh}</button><button type="button" class="retro-kotak" data-retro-tutup title="Keluar" aria-label="Keluar">${IKON_JENDELA.tutup}</button></span></div>
  <div class="retro-menubar" role="menubar" aria-label="Menu utama">${menus.map(m=>`<div class="retro-menu" data-retro-menu="${m.id}"><button type="button" class="retro-menu-btn" role="menuitem" aria-haspopup="true" aria-expanded="false" data-retro-buka="${m.id}"><u>${escapeHtml(m.label[0])}</u>${escapeHtml(m.label.slice(1))}</button><div class="retro-dropdown" role="menu" hidden>${m.isi.map(x=>x.jenis==='garis'?'<hr/>':x.jenis==='judul'?`<div class="retro-dd-judul">${escapeHtml(x.label)}</div>`:x.jenis==='rute'?`<button type="button" role="menuitem" class="retro-dd-item${x.route===route?' aktif':''}" data-retro-rute="${escapeHtml(x.route)}">${icon(x.icon||'file',15)}<span>${escapeHtml(x.label)}</span></button>`:`<button type="button" role="menuitem" class="retro-dd-item" data-retro-aksi="${x.aksi}">${icon({keluar:'logout',tema:'palette',panduan:'clipboard',tentang:'bell',alur:'activity'}[x.aksi]||'file',15)}<span>${escapeHtml(x.label)}</span></button>`).join('')}</div></div>`).join('')}</div>
  <div class="retro-alat"><button type="button" class="retro-tombol" data-retro-simpan>${icon('save',16)}<span>Simpan</span></button>${alat.map(a=>`<button type="button" class="retro-tombol${a.route===route?' aktif':''}" data-retro-rute="${escapeHtml(a.route)}">${icon({'print-report':'printer','print-ledger':'file','dapodik-push':'upload','report-input':'edit','assessment-status':'check','saved-scores':'check','backup':'database'}[a.route]||'file',16)}<span>${escapeHtml(a.label)}</span></button>`).join('')}<span class="retro-pemisah" aria-hidden="true"></span>
  <div class="retro-cari"><input class="retro-cari-isi" type="search" placeholder="${ruteDataSiswa(role)?'Cari siswa atau mapel…':'Cari mapel atau menu…'}" aria-label="Cari siswa, mapel, atau menu" autocomplete="off" data-retro-cari/><button type="button" class="retro-tombol" data-retro-cari-tombol>${icon('search',16)}<span>Cari</span></button><div class="retro-hasil" role="listbox" hidden data-retro-hasil></div></div></div>`;

  /* ---------- menu tarik-turun ---------- */
  let terbuka=null;
  const tutupMenu=()=>{if(!terbuka)return;terbuka.querySelector('.retro-dropdown').hidden=true;terbuka.querySelector('.retro-menu-btn').setAttribute('aria-expanded','false');terbuka.classList.remove('buka');terbuka=null;};
  const bukaMenu=menu=>{tutupMenu();terbuka=menu;menu.classList.add('buka');menu.querySelector('.retro-dropdown').hidden=false;menu.querySelector('.retro-menu-btn').setAttribute('aria-expanded','true');};
  host.querySelectorAll('[data-retro-buka]').forEach(tombol=>{
    const menu=tombol.closest('.retro-menu');
    tombol.onclick=e=>{e.stopPropagation();if(terbuka===menu)tutupMenu();else bukaMenu(menu);};
    /* Seperti menu klasik: bila satu menu sudah terbuka, menyorot menu lain langsung membukanya. */
    tombol.onmouseenter=()=>{if(terbuka&&terbuka!==menu)bukaMenu(menu);};
  });
  /* Pendengar dokumen dilepas setiap kali kerangka digambar ulang (pindah halaman), supaya tidak
     menumpuk. */
  lepasPendengar?.();
  const diLuar=e=>{if(!host.contains(e.target)){tutupMenu();tutupHasil();}};
  const tekanEsc=e=>{if(e.key==='Escape'){tutupMenu();tutupHasil();}};
  document.addEventListener('pointerdown',diLuar);
  document.addEventListener('keydown',tekanEsc);
  lepasPendengar=()=>{document.removeEventListener('pointerdown',diLuar);document.removeEventListener('keydown',tekanEsc);};

  const pergi=rute=>{tutupMenu();tutupHasil();onNavigate(rute);};
  host.querySelectorAll('[data-retro-rute]').forEach(b=>{b.onclick=()=>pergi(b.dataset.retroRute);});
  host.querySelectorAll('[data-retro-aksi]').forEach(b=>{b.onclick=()=>{tutupMenu();jalankanAksi(b.dataset.retroAksi);};});

  function jalankanAksi(aksi){
    if(aksi==='keluar'){onKeluar();return;}
    if(aksi==='tema'){onTema();return;}
    if(aksi==='tentang'){bukaTentang();return;}
    if(aksi==='alur'){
      const gulir=()=>document.querySelector('[data-alur-rapor]')?.scrollIntoView({behavior:'smooth',block:'start'});
      if(route==='dashboard')gulir();else{onNavigate('dashboard');setTimeout(gulir,450);}
      return;
    }
    if(aksi==='panduan'){
      const papan=shell.querySelector('[data-panduan-menu]');
      if(papan){papan.open=true;papan.scrollIntoView({behavior:'smooth',block:'center'});}
      else toast('Halaman ini belum punya panduan. Panduan tersedia di menu-menu langkah kerja rapor.','warning');
    }
  }

  /* ---------- tombol jendela ---------- */
  host.querySelector('[data-retro-sembunyi]').onclick=()=>{
    if(window.matchMedia?.('(max-width:767px)').matches){shell.querySelector('[data-menu]')?.click();return;}
    shell.classList.toggle('retro-tanpa-samping');
  };
  host.querySelector('[data-retro-penuh]').onclick=()=>{
    const d=document;
    try{if(d.fullscreenElement)d.exitFullscreen?.();else d.documentElement.requestFullscreen?.();}catch{toast('Layar penuh tidak didukung di perangkat ini.','warning');}
  };
  host.querySelector('[data-retro-tutup]').onclick=()=>onKeluar();

  /* ---------- tombol Simpan ---------- */
  host.querySelector('[data-retro-simpan]').onclick=()=>{
    const konten=shell.querySelector('[data-content]');
    const {jenis,tombol}=tombolSimpanHalaman(konten);
    if(jenis==='satu'){tombol[0].scrollIntoView({behavior:'smooth',block:'center'});tombol[0].click();return;}
    if(jenis==='banyak'){
      tombol.forEach(b=>{b.classList.add('retro-sorot');setTimeout(()=>b.classList.remove('retro-sorot'),2400);});
      tombol[0].scrollIntoView({behavior:'smooth',block:'center'});
      toast(`Ada ${tombol.length} tombol Simpan di halaman ini. Klik langsung tombol Simpan yang Anda maksud (sudah ditandai).`,'warning');
      return;
    }
    toast('Halaman ini tidak punya tombol Simpan. Data tersimpan dari halaman pengisian masing-masing.','warning');
  };

  /* ---------- kotak Cari ---------- */
  const input=host.querySelector('[data-retro-cari]');
  const kotak=host.querySelector('[data-retro-hasil]');
  let dataSiswa=null,dataMapel=null,hasil=[],pilih=-1;
  const muatData=()=>{if(dataSiswa===null)dataSiswa=bacaSiswa(session);if(dataMapel===null)dataMapel=bacaMapel(session);};
  function tutupHasil(){kotak.hidden=true;pilih=-1;}
  function gambarHasil(){
    if(normal(input.value).length<2){tutupHasil();return;}
    muatData();
    hasil=cariRetro(session,input.value,{siswa:dataSiswa,mapel:dataMapel});
    pilih=hasil.length?0:-1;
    kotak.innerHTML=hasil.length?hasil.map((h,i)=>`<button type="button" role="option" class="retro-hasil-item${i===pilih?' pilih':''}" data-i="${i}">${icon(h.jenis==='siswa'?'user':h.jenis==='mapel'?'clipboard':'grid',15)}<span><b>${escapeHtml(h.label)}</b><small>${escapeHtml(h.ket)}</small></span></button>`).join(''):`<div class="retro-hasil-kosong">Tidak ditemukan "${escapeHtml(input.value.trim())}".</div>`;
    kotak.hidden=false;
    kotak.querySelectorAll('[data-i]').forEach(b=>{b.onclick=()=>bukaHasil(hasil[Number(b.dataset.i)]);});
  }
  function bukaHasil(h){
    if(!h)return;
    if(h.jenis==='siswa'){try{sessionStorage.setItem(KUNCI_CARI_SISWA,h.cari);}catch{/* abaikan */}}
    input.value='';tutupHasil();
    if(h.route===route&&h.jenis==='siswa'){onNavigate(h.route);return;}
    pergi(h.route);
  }
  input.addEventListener('input',gambarHasil);
  input.addEventListener('focus',()=>{if(input.value)gambarHasil();});
  input.addEventListener('keydown',e=>{
    if(e.key==='ArrowDown'||e.key==='ArrowUp'){
      if(kotak.hidden||!hasil.length)return;
      e.preventDefault();
      pilih=(pilih+(e.key==='ArrowDown'?1:-1)+hasil.length)%hasil.length;
      kotak.querySelectorAll('[data-i]').forEach((b,i)=>b.classList.toggle('pilih',i===pilih));
    }else if(e.key==='Enter'){
      e.preventDefault();
      if(kotak.hidden)gambarHasil();
      if(hasil.length)bukaHasil(hasil[Math.max(0,pilih)]);
    }
  });
  host.querySelector('[data-retro-cari-tombol]').onclick=()=>{
    if(normal(input.value).length<2){input.focus();toast('Ketik minimal 2 huruf nama siswa, mapel, atau menu.','warning');return;}
    gambarHasil();
    if(hasil.length===1)bukaHasil(hasil[0]);
  };
}
