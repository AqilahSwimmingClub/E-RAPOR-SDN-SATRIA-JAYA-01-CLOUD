/* Jendela Tema Tampilan (v1.4.26). Dibuka dari tombol palet di topbar, tersedia untuk Admin
   maupun Guru, di HP, tablet, laptop, dan PC. Setiap pilihan langsung terlihat di belakang
   jendela dan langsung tersimpan di perangkat ini. */
import { el, escapeHtml, toast } from './dom.js';
import { bukaPemotongGambar } from './image-cropper.js';
import { icon } from './icons.js';
import {
  BATAS_KECERAHAN, BENTUK_TOMBOL, DAFTAR_TEMA, FOLDER_GAYA_DASHBOARD, NAMA_GAYA_DASHBOARD, TEMA_BAWAAN, TEMA_SENDIRI, bacaPreferensiTema,
  BATAS_GERAK_MB, bacaGambarAsliSendiri, bingkaiVideo, deteksiPitaHitam, hapusGambarSendiri, hapusGambarDalam, simpanGambarDalam, urlGambarDalamSaatIni, periksaGambarGerak, simpanGerakSendiri, muatTemaAwal, pasangTema, potongUlangGambarSendiri, simpanGambarSendiri, simpanPreferensiTema, urlGambarSendiriSaatIni, warnaUntuk,
} from '../services/theme.js';
import { KATEGORI_TEMA, kategoriTema, temaById } from '../data/themes.js';

function contohWarna(warna){
  if(!warna)return '';
  return `<span class="contoh-warna-tema" aria-hidden="true"><i style="background:${warna.utama}"></i><i style="background:${warna.aktif}"></i><i style="background:${warna.papan}"></i></span>`;
}

function latarTema(tema){
  const urlSendiri=tema.id===TEMA_SENDIRI?urlGambarSendiriSaatIni():null;
  return tema.gambar?`url('${tema.gambar}')`:urlSendiri?`url('${urlSendiri}')`:tema.contoh;
}

/* Folder tema (v1.4.57): sampulnya tiga gambar tema pertama di folder itu, ditumpuk. Folder yang
   berisi tema yang sedang dipakai diberi tanda "Dipakai". */
function kartuFolder(kategori,folder,pref){
  const daftar=kategori.tema.map(temaById).filter(Boolean);
  const sampul=daftar.slice(0,3).map(tema=>`<i style="background-image:${escapeHtml(latarTema(tema))}"></i>`).join('');
  return `<button type="button" class="folder-tema" data-folder-tema="${kategori.id}" aria-pressed="${kategori.id===folder}">
    <span class="sampul-folder" aria-hidden="true">${sampul}</span>
    <span class="nama-folder">${icon('folder',14)} ${escapeHtml(kategori.nama)}</span>
    <span class="jumlah-folder">${daftar.length} tema${kategori.tema.includes(pref.id)?' • Dipakai':''}</span>
  </button>`;
}

/* Gaya Dashboard (v1.4.60): pratinjau berupa kotak-kotak CSS (tanpa gambar) yang
   menggambarkan susunan dashboard, dikelompokkan dalam folder Klasik / Bergambar / Fokus Kerja. */
const SKEMA_DASHBOARD={
  ceria:'<span style="display:flex;gap:3px;flex:1 1 auto"><i style="width:22%;background:rgba(170,205,190,.9);border-radius:6px"></i><span style="flex:1;display:flex;flex-direction:column;gap:3px"><i style="height:16px;border-radius:6px;background:linear-gradient(90deg,rgba(14,165,233,.5) 0 34%,rgba(253,200,170,.95) 34%)"></i><i style="height:12px;background:repeating-linear-gradient(90deg,rgba(170,215,190,.95) 0 23%,transparent 23% 25.5%,rgba(253,190,170,.95) 25.5% 48.5%,transparent 48.5% 51%,rgba(253,226,150,.95) 51% 74%,transparent 74% 76.5%,rgba(180,200,240,.95) 76.5%)"></i><i class="s-isi" style="flex:1;background:rgba(255,252,246,.98);border:1px solid rgba(15,23,42,.12);border-radius:6px"></i></span></span>',
  lukis:'<span style="display:flex;gap:3px;flex:1 1 auto"><i style="width:22%;height:70%;align-self:flex-start;background:rgba(80,86,78,.8);border-radius:4px"></i><span style="flex:1;display:flex;flex-direction:column;gap:3px"><i class="s-gbr" style="height:12px"></i><i style="height:14px;background:repeating-linear-gradient(90deg,rgba(214,160,110,.75) 0 22%,transparent 22% 26%)"></i><i class="s-isi" style="flex:1;background:rgba(245,236,224,.95);border:1px solid rgba(15,23,42,.15)"></i></span></span>',
  standar:'<i class="s-gbr" style="height:16px"></i><i class="s-judul"></i><i class="s-alur"></i><i class="s-angka"></i><i class="s-isi"></i>',
  ringkas:'<i class="s-judul"></i><i class="s-alur"></i><i class="s-angka"></i><i class="s-isi"></i>',
  sampul:'<i class="s-gbr" style="height:28px"></i><i class="s-judul" style="margin:-8px 6px 0"></i><i class="s-alur"></i><i class="s-isi"></i>',
  sapa:'<i class="s-gbr" style="height:30px;box-shadow:inset 0 -10px 0 rgba(0,0,0,.35)"></i><i class="s-angka"></i><i class="s-alur"></i><i class="s-isi"></i>',
  panggung:'<i class="s-gbr" style="height:26px"></i><i class="s-panggung" style="flex:1 1 auto;margin:-12px 4px 0;padding:3px;display:flex;flex-direction:column;gap:3px;background:rgba(15,23,42,.85);border:1px solid rgba(234,190,110,.9)"><b class="s-angka" style="display:block;height:8px;background:repeating-linear-gradient(90deg,rgba(234,190,110,.7) 0 22%,transparent 22% 26%)"></b><b style="display:block;flex:1;border-radius:2px;background:rgba(255,255,255,.75)"></b></i>',
  fokus:'<i class="s-gbr" style="height:8px"></i><i class="s-alur" style="height:22px"></i><i class="s-judul"></i><i class="s-isi"></i>',
  angka:'<i class="s-gbr" style="height:10px"></i><i class="s-judul"></i><i class="s-angka" style="height:16px"></i><i class="s-alur"></i><i class="s-isi"></i>',
  'retro-pastel':'<i style="display:block;height:7px;background:linear-gradient(90deg,#2f55b8,#6d93e0)"></i><i style="display:block;height:5px;background:#f3eee6;border-bottom:1px solid #8f877a"></i><i style="display:flex;flex:1;gap:3px;padding:3px;background:#f3eee6"><b style="width:28%;background:#fff;border:1px solid #8f877a;box-shadow:inset 0 3px 0 #f8d3dc"></b><b style="flex:1;display:flex;flex-direction:column;gap:3px"><b style="height:9px;background:repeating-linear-gradient(90deg,#e7849f 0 22%,transparent 22% 26%)"></b><b style="flex:1;background:#fff;border:1px solid #8f877a"></b></b></i>',
  'retro-klasik':'<i style="display:block;height:7px;background:linear-gradient(90deg,#0a1f84,#1e5fd6)"></i><i style="display:block;height:5px;background:#c3c3c3;border-bottom:1px solid #404040"></i><i style="display:flex;flex:1;gap:3px;padding:3px;background:#c3c3c3"><b style="width:28%;background:#fff;border:1px solid #404040;box-shadow:inset 0 3px 0 #0a1f84"></b><b style="flex:1;display:flex;flex-direction:column;gap:3px"><b style="height:9px;background:repeating-linear-gradient(90deg,#0a1f84 0 22%,transparent 22% 26%)"></b><b style="flex:1;background:#fff;border:1px solid #404040"></b></b></i>',
  'kaca-embun':'<i style="display:flex;flex:1;gap:4px;padding:4px;background:linear-gradient(135deg,#c9d6f2,#efe4f4)"><b style="width:26%;border-radius:6px;background:rgba(255,255,255,.7);border:1px solid #fff"></b><b style="flex:1;display:flex;flex-direction:column;gap:4px"><b style="height:10px;display:flex;gap:3px"><b style="flex:1;border-radius:4px;background:rgba(255,255,255,.75)"></b><b style="flex:1;border-radius:4px;background:rgba(255,255,255,.75)"></b><b style="flex:1;border-radius:4px;background:rgba(255,255,255,.75)"></b></b><b style="flex:1;border-radius:6px;background:rgba(255,255,255,.65);border:1px solid #fff"></b></b></i>'
};
const KET_GAYA_DASHBOARD={
  standar:'Susunan biasa dengan pita gambar tema.',
  ringkas:'Tanpa pita gambar, rapat, hemat layar HP.',
  sampul:'Gambar tema besar, judul menumpang di bawahnya.',
  sapa:'Salam sesuai waktu dan nama di atas gambar.',
  panggung:'Gambar lebar di atas, isi dalam bingkai kaca gelap bertepi cahaya.',
  lukis:'Papan menu melayang, kartu krem berhias bukit warna tema, judul huruf klasik.',
  ceria:'Menu pastel melayang dengan sapaan, spanduk bergambar, kartu pastel timbul.',
  fokus:'Alur Pengerjaan Rapor paling atas.',
  angka:'Kartu angka besar tepat di bawah judul.',
  'retro-pastel':'Jendela komputer klasik pink-biru, menu Berkas/Edit/Lihat & kotak Cari aktif.',
  'retro-klasik':'Jendela komputer klasik abu-abu biru tua, menu Berkas/Edit/Lihat & kotak Cari aktif.',
  'kaca-embun':'Panel kaca buram melayang di atas gambar tema, sudut bulat, tombol biru lembut. Paling cocok dengan Gambar Sendiri.'
};
function folderGayaDashboard(gaya){return FOLDER_GAYA_DASHBOARD.find(f=>f.isi.includes(gaya))?.id||FOLDER_GAYA_DASHBOARD[0].id;}

function kartuTema(tema,pref){
  const dipilih=pref.id===tema.id;
  const urlSendiri=tema.id===TEMA_SENDIRI?urlGambarSendiriSaatIni():null;
  const latar=latarTema(tema);
  const warna=tema.id===TEMA_SENDIRI?warnaUntuk(pref.id===TEMA_SENDIRI?pref:{...pref,id:TEMA_SENDIRI}):tema.warna;
  const ket=tema.id===TEMA_SENDIRI&&!urlSendiri?'Belum ada gambar - ketuk untuk memilih':tema.id===TEMA_SENDIRI&&pref.bergerak?'Bergerak di halaman Masuk, diam di dalam aplikasi':tema.keterangan;
  return `<button type="button" class="pilihan-tema" data-pilih-tema="${tema.id}" aria-pressed="${dipilih}">
    <span class="contoh-tema" style="background-image:${escapeHtml(latar)}">${tema.id===TEMA_SENDIRI&&!urlSendiri?`<span style="display:grid;place-items:center;height:100%;color:#40505c">${icon('image',30)}</span>`:''}</span>
    <span class="tanda-tema">${icon('check',15)}</span>
    <span class="nama-tema">${escapeHtml(tema.nama)}</span>
    <span class="ket-tema">${escapeHtml(ket)}</span>
    ${contohWarna(warna)}
  </button>`;
}

let bagianTerakhir='tema';
export function bukaPemilihTema(){
  document.querySelector('[data-pemilih-tema]')?.remove();
  const overlay=el(`<div class="modal-backdrop" data-pemilih-tema><div class="modal-card pemilih-tema" role="dialog" aria-modal="true" aria-labelledby="judul-tema">
    <div class="modal-head"><div><h3 id="judul-tema">Tema Tampilan</h3><p>Hanya mengubah tampilan layar di perangkat ini. Nilai, data siswa, dan hasil cetak rapor tidak berubah.</p></div>
      <button class="btn btn-light btn-icon" type="button" data-cancel aria-label="Tutup">${icon('x',17)}</button></div>
    <div class="tab-bagian-tema" role="tablist" aria-label="Bagian pengaturan tema" data-tab-bagian>
      <button type="button" class="tab" role="tab" data-buka-bagian="tema">${icon('image',14)} Tema</button>
      <button type="button" class="tab" role="tab" data-buka-bagian="masuk">${icon('user',14)} Halaman Masuk</button>
      <button type="button" class="tab" role="tab" data-buka-bagian="dashboard">${icon('grid',14)} Dashboard</button>
      <button type="button" class="tab" role="tab" data-buka-bagian="gambar">${icon('image',14)} Gambar Sendiri</button>
      <button type="button" class="tab" role="tab" data-buka-bagian="tombol">${icon('grid',14)} Bentuk Tombol</button>
    </div>
    <section class="bagian-tema" data-bagian-tema="tema">
    <div class="baris-folder-tema" role="group" aria-label="Folder tema" data-baris-folder></div>
    <div class="daftar-tema" data-daftar-tema></div>
    <div class="pengaturan-tema">
      <div class="field"><label for="kecerahan-tema">Kecerahan gambar latar</label>
        <input id="kecerahan-tema" type="range" min="${-BATAS_KECERAHAN}" max="${BATAS_KECERAHAN}" step="5" data-kecerahan-tema/>
        <span class="muted" style="display:flex;justify-content:space-between;font-size:11px"><span>Lebih gelap</span><span>Normal</span><span>Lebih terang</span></span></div>
    </div></section>
    <section class="bagian-tema pengaturan-tema" data-bagian-tema="masuk" hidden>
      <div class="field"><label>Gaya halaman Masuk</label>
        <div class="pilihan-gaya-masuk" role="group" aria-label="Gaya halaman Masuk">
          <button type="button" class="tab" data-pilih-gaya="kaca" aria-pressed="false">Kaca</button>
          <button type="button" class="tab" data-pilih-gaya="bingkai" aria-pressed="false">Bingkai Sobek</button>
          <button type="button" class="tab" data-pilih-gaya="panel" aria-pressed="false">Panel Gambar</button>
          <button type="button" class="tab" data-pilih-gaya="sapa" aria-pressed="false">Kartu Sapaan</button>
          <button type="button" class="tab" data-pilih-gaya="miring" aria-pressed="false">Panel Miring</button>
          <button type="button" class="tab" data-pilih-gaya="belah" aria-pressed="false">Kartu Belah</button>
          <button type="button" class="tab" data-pilih-gaya="sorot" aria-pressed="false">Sorot Gambar</button>
          <button type="button" class="tab" data-pilih-gaya="sorot-terang" aria-pressed="false">Sorot Terang</button>
          <button type="button" class="tab" data-pilih-gaya="sorot-gelap" aria-pressed="false">Sorot Gelap</button>
        </div>
        <span class="muted" style="font-size:11px;line-height:1.5" data-ket-gaya-masuk>Tampilan halaman Masuk saat tema dipakai. Kaca: papan tembus pandang. Bingkai Sobek: gambar dibingkai, formulir di atas kertas bertepi sobek. Panel Gambar: kartu besar dengan jendela gambar di kiri dan formulir di kanan. Kartu Sapaan: kartu terang berisi salam sesuai waktu (pagi/siang/sore/malam) dan gambar tema, formulir di panel gelap di tepi kanan. Panel Miring: kartu terang dengan jendela gambar bertepi miring di kiri, salam besar dan formulir di kanan. Kartu Belah: kartu kaca di atas gambar, jendela gambar di kiri dan formulir di kanan. Sorot Gambar: gambar penuh di dalam kartu, hanya kolom Masuk di atasnya. Sorot Terang / Sorot Gelap: gambar penuh dengan papan formulir putih / gelap di kanan.</span></div>
    </section>
    <section class="bagian-tema pengaturan-tema" data-bagian-tema="dashboard" hidden>
      <div class="field"><label>Gaya Dashboard</label>
        <div class="pilihan-gaya-masuk" role="group" aria-label="Folder gaya Dashboard" data-folder-dashboard>
          ${FOLDER_GAYA_DASHBOARD.map(f=>`<button type="button" class="tab" data-folder-gaya-dashboard="${f.id}" aria-pressed="false">${icon('folder',13)} ${escapeHtml(f.nama)}</button>`).join('')}
        </div>
        <div class="pilihan-gaya-dashboard" role="group" aria-label="Gaya Dashboard" data-daftar-gaya-dashboard></div>
        <span class="muted" style="font-size:11px;line-height:1.5">Susunan halaman Dashboard, mengikuti gambar dan warna tema (termasuk foto sendiri). Pada tampilan bawaan Langit Biru, gambarnya sama dengan gambar halaman Masuk. Tersimpan di perangkat ini saja. Dashboard selalu diam, tanpa animasi, supaya ringan di HP, tablet, dan Windows.</span></div>
    </section>
    <section class="bagian-tema pengaturan-tema" data-bagian-tema="tombol" hidden>
      <div class="field"><label>Bentuk Tombol</label>
        <div class="pilihan-gaya-masuk" role="group" aria-label="Bentuk Tombol">
          <button type="button" class="tab" data-pilih-bentuk="" aria-pressed="false">Bawaan</button>
          <button type="button" class="tab" data-pilih-bentuk="lembut" aria-pressed="false">Timbul Putih</button>
          <button type="button" class="tab" data-pilih-bentuk="tebal" aria-pressed="false">Timbul Ubin</button>
        </div>
        <span class="muted" style="font-size:11px;line-height:1.5">Bentuk tombol, menu, tab, dan kolom isian di dalam aplikasi dan di halaman Masuk, di tema apa pun. Timbul Putih: tombol putih lembut yang menonjol, kolom isian cekung. Timbul Ubin: ubin tebal bertepi yang turun saat ditekan. Tidak berlaku pada gaya Retro (tetap tampil retro). Hanya tampilan di perangkat ini; nilai dan hasil cetak rapor tidak berubah.</span></div>
    </section>
    <section class="bagian-tema pengaturan-tema" data-bagian-tema="gambar" hidden>
      <div class="field"><label>Gambar Sendiri</label>
        <div class="gambar-sendiri-aksi">
          <button class="btn btn-primary" type="button" data-pilih-gambar>${icon('image',17)} Pilih Gambar dari Galeri</button>
          <button class="btn btn-light" type="button" data-atur-potongan>${icon('image',17)} Atur Potongan</button>
          <button class="btn btn-light" type="button" data-hapus-gambar>${icon('trash',17)} Hapus Gambar</button>
        </div>
        <input type="file" accept="image/*,video/mp4,video/webm" hidden data-berkas-gambar/>
        <div class="geser-gambar" data-geser-gambar>
          <label for="geser-x">Geser gambar kiri - kanan</label><input id="geser-x" type="range" min="0" max="100" step="5" data-posisi="posisiX"/>
          <label for="geser-y">Geser gambar atas - bawah</label><input id="geser-y" type="range" min="0" max="100" step="5" data-posisi="posisiY"/>
        </div>
        <div class="gambar-sendiri-aksi" data-aksi-dalam>
          <button class="btn btn-light" type="button" data-pilih-dalam>${icon('image',17)} Gambar Dalam Aplikasi</button>
          <button class="btn btn-light" type="button" data-hapus-dalam>${icon('trash',17)} Hapus Gambar Dalam</button>
        </div>
        <input type="file" accept="image/*" hidden data-berkas-dalam/>
        <span class="muted" style="font-size:11px;line-height:1.5" data-ket-dalam>Gambar Dalam Aplikasi (opsional): gambar kedua untuk Dashboard dan halaman lain di dalam aplikasi. Gambar pertama tetap untuk halaman Masuk. Pilih gambar pertama dulu.</span>
        <span class="muted" style="font-size:11px;line-height:1.5">Gunakan foto milik sendiri (misalnya foto sekolah atau kelas). Warna tombol dan papan menyesuaikan warna foto secara otomatis, dan tulisan tetap dijaga agar jelas terbaca. Gambar bergerak (GIF, atau video MP4/WEBM maksimal ${BATAS_GERAK_MB} MB) hanya bergerak di halaman Masuk; di dalam aplikasi tetap diam.</span></div>
    </section>
    <div class="modal-actions"><button class="btn btn-light" type="button" data-tema-bawaan>Kembalikan Tampilan Bawaan</button><button class="btn btn-primary" type="button" data-tema-selesai>Selesai</button></div>
  </div></div>`);
  document.body.append(overlay);
  const daftar=overlay.querySelector('[data-daftar-tema]');
  const slider=overlay.querySelector('[data-kecerahan-tema]');
  const berkas=overlay.querySelector('[data-berkas-gambar]');
  let pref=bacaPreferensiTema();
  /* Folder yang terbuka: mula-mula folder tema yang sedang dipakai. */
  let folder=kategoriTema(pref.id);
  const barisFolder=overlay.querySelector('[data-baris-folder]');
  let folderDash=folderGayaDashboard(pref.gayaDashboard);
  const daftarGayaDash=overlay.querySelector('[data-daftar-gaya-dashboard]');

  const gambar=()=>{
    barisFolder.innerHTML=KATEGORI_TEMA.map(kategori=>kartuFolder(kategori,folder,pref)).join('');
    const isi=KATEGORI_TEMA.find(kategori=>kategori.id===folder)?.tema||[];
    daftar.innerHTML=DAFTAR_TEMA.filter(tema=>isi.includes(tema.id)).map(tema=>kartuTema(tema,pref)).join('');
    slider.value=String(pref.kecerahan);
    slider.disabled=pref.id===TEMA_BAWAAN;
    overlay.querySelector('[data-hapus-gambar]').disabled=!urlGambarSendiriSaatIni();
    overlay.querySelector('[data-atur-potongan]').disabled=!urlGambarSendiriSaatIni();
    overlay.querySelector('[data-geser-gambar]').hidden=pref.id!==TEMA_SENDIRI;
    overlay.querySelector('[data-pilih-dalam]').disabled=pref.id!==TEMA_SENDIRI||!urlGambarSendiriSaatIni();
    overlay.querySelector('[data-hapus-dalam]').disabled=!urlGambarDalamSaatIni();
    overlay.querySelectorAll('[data-posisi]').forEach(input=>{input.value=String(pref[input.dataset.posisi]??50);});
    overlay.querySelectorAll("[data-pilih-gaya]").forEach(b=>{b.setAttribute('aria-pressed',String(b.dataset.pilihGaya===pref.gayaMasuk));b.disabled=pref.id===TEMA_BAWAAN;});
    overlay.querySelectorAll('[data-pilih-bentuk]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.pilihBentuk===(pref.bentukTombol||''))));
    overlay.querySelectorAll('[data-folder-gaya-dashboard]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.folderGayaDashboard===folderDash)));
    const isiDash=FOLDER_GAYA_DASHBOARD.find(f=>f.id===folderDash)?.isi||[];
    daftarGayaDash.innerHTML=isiDash.map(gaya=>`<button type="button" class="kartu-gaya-dashboard" data-pilih-gaya-dashboard="${gaya}" aria-pressed="${gaya===pref.gayaDashboard}">
      <span class="skema-dash" aria-hidden="true">${SKEMA_DASHBOARD[gaya]}</span>
      <span>${escapeHtml(NAMA_GAYA_DASHBOARD[gaya])}</span>
      <span class="muted" style="font-size:11px;font-weight:400;line-height:1.35">${escapeHtml(KET_GAYA_DASHBOARD[gaya])}</span>
    </button>`).join('');
  };
  const terapkan=perubahan=>{pref=simpanPreferensiTema(perubahan);pasangTema(pref);gambar();};

  barisFolder.addEventListener('click',event=>{
    const id=event.target.closest('[data-folder-tema]')?.dataset.folderTema;
    if(!id||id===folder)return;
    folder=id;gambar();
  });
  daftar.addEventListener('click',event=>{
    const id=event.target.closest('[data-pilih-tema]')?.dataset.pilihTema;
    if(!id)return;
    if(id===TEMA_SENDIRI&&(!urlGambarSendiriSaatIni()||!pref.warnaSendiri)){berkas.click();return;}
    terapkan({id});
  });
  slider.addEventListener('input',()=>{pref=simpanPreferensiTema({kecerahan:+slider.value});pasangTema(pref);});
  overlay.querySelectorAll('[data-posisi]').forEach(input=>input.addEventListener('input',()=>{
    pref=simpanPreferensiTema({[input.dataset.posisi]:+input.value});pasangTema(pref);
  }));
  overlay.querySelectorAll("[data-pilih-gaya]").forEach(b=>b.addEventListener('click',()=>terapkan({gayaMasuk:b.dataset.pilihGaya})));
  overlay.querySelectorAll('[data-pilih-bentuk]').forEach(b=>b.addEventListener('click',()=>{
    const bentuk=b.dataset.pilihBentuk;terapkan({bentukTombol:BENTUK_TOMBOL.includes(bentuk)?bentuk:''});
  }));
  overlay.querySelectorAll('[data-folder-gaya-dashboard]').forEach(b=>b.addEventListener('click',()=>{folderDash=b.dataset.folderGayaDashboard;gambar();}));
  daftarGayaDash.addEventListener('click',event=>{
    const gaya=event.target.closest('[data-pilih-gaya-dashboard]')?.dataset.pilihGayaDashboard;
    if(gaya)terapkan({gayaDashboard:gaya});
  });
  overlay.querySelector('[data-pilih-gambar]').onclick=()=>berkas.click();
  /* Gambar baru: jendela Atur Potongan dibuka DULU. Batal = tidak ada yang berubah. */
  let sibuk=false;
  berkas.addEventListener('change',async()=>{
    const file=berkas.files?.[0];berkas.value='';
    if(!file||sibuk)return;
    sibuk=true;
    try{
      if(!/^image\//.test(file.type||'')&&!/^video\/(mp4|webm)$/i.test(file.type||''))throw new Error('Pilih berkas gambar (JPG, PNG, WEBP, GIF) atau video MP4/WEBM.');
      /* Gambar bergerak: jendela potong & latar di dalam aplikasi memakai bingkai diamnya. */
      const bergerak=await periksaGambarGerak(file);
      const diam=bergerak==='video'?await bingkaiVideo(file):file;
      /* Pita hitam di tepi (rekaman layar HP) langsung dibuang dari potongan awal. */
      const awal=await deteksiPitaHitam(diam).catch(()=>null);
      const potong=await bukaPemotongGambar({sumber:diam,potongan:awal,judul:bergerak?'Atur Potongan Gambar Bergerak':undefined});
      if(!potong)return;
      const hasil=await simpanGambarSendiri(diam,{potong});
      let gerak=null,catatan='';
      try{if(bergerak){await simpanGerakSendiri(file);gerak=bergerak;}else await simpanGerakSendiri(null);}
      catch(error){catatan=` ${error?.message||'Berkas bergerak tidak dapat disimpan.'} Dipasang sebagai gambar diam.`;try{await simpanGerakSendiri(null);}catch{}}
      terapkan({id:TEMA_SENDIRI,...hasil,bergerak:gerak});
      toast(gerak?'Gambar bergerak dipasang. Bergerak di halaman Masuk, diam di dalam aplikasi.':`Gambar dipasang sebagai tema.${catatan}`,catatan?'warning':undefined);
    }catch(error){toast(error?.message||'Gambar tidak dapat dipasang.','error');}
    finally{sibuk=false;}
  });
  /* Potong ulang dari salinan asli, tanpa memilih foto lagi. */
  overlay.querySelector('[data-atur-potongan]').onclick=async()=>{
    if(sibuk)return;sibuk=true;
    try{
      const sumber=await bacaGambarAsliSendiri();
      if(!sumber){toast('Belum ada gambar sendiri. Pilih gambar dari galeri dulu.','error');return;}
      const potong=await bukaPemotongGambar({sumber,potongan:pref.potongan});
      if(!potong)return;
      const hasil=await potongUlangGambarSendiri(potong);
      terapkan({id:TEMA_SENDIRI,...hasil});
      toast('Potongan gambar diperbarui.');
    }catch(error){toast(error?.message||'Potongan tidak dapat disimpan.','error');}
    finally{sibuk=false;}
  };
  overlay.querySelector('[data-hapus-gambar]').onclick=async()=>{
    try{await hapusGambarSendiri();}catch{}
    terapkan({id:pref.id===TEMA_SENDIRI?TEMA_BAWAAN:pref.id,warnaSendiri:null,potongan:null,bergerak:null});
    toast('Gambar sendiri dihapus dari perangkat ini.');
  };
  /* Gambar kedua: dipasang utuh, tanpa jendela potong; tidak mengubah warna tema. */
  const berkasDalam=overlay.querySelector('[data-berkas-dalam]');
  overlay.querySelector('[data-pilih-dalam]').onclick=()=>berkasDalam.click();
  berkasDalam.addEventListener('change',async()=>{
    const file=berkasDalam.files?.[0];berkasDalam.value='';
    if(!file||sibuk)return;
    sibuk=true;
    try{await simpanGambarDalam(file);terapkan({});toast('Gambar dalam aplikasi dipasang. Halaman Masuk tetap memakai gambar pertama.');}
    catch(error){toast(error?.message||'Gambar tidak dapat dipasang.','error');}
    finally{sibuk=false;}
  });
  overlay.querySelector('[data-hapus-dalam]').onclick=async()=>{
    try{await hapusGambarDalam();}catch{}
    terapkan({});toast('Gambar dalam aplikasi dihapus. Dalam aplikasi kembali memakai gambar pertama.');
  };
  overlay.querySelector('[data-tema-bawaan]').onclick=()=>terapkan({id:TEMA_BAWAAN,kecerahan:0,gayaDashboard:'standar',bentukTombol:''});
  /* Bagian (v1.5.65): satu bagian tampil sekaligus supaya jendela tidak menumpuk. Bagian terakhir
     yang dibuka diingat selama aplikasi terbuka. */
  const bukaBagian=id=>{
    bagianTerakhir=id;
    overlay.querySelectorAll('[data-bagian-tema]').forEach(b=>{b.hidden=b.dataset.bagianTema!==id;});
    overlay.querySelectorAll('[data-buka-bagian]').forEach(b=>{const aktif=b.dataset.bukaBagian===id;b.classList.toggle('active',aktif);b.setAttribute('aria-selected',String(aktif));});
    overlay.querySelector('.pemilih-tema').scrollTop=0;
  };
  overlay.querySelectorAll('[data-buka-bagian]').forEach(b=>b.addEventListener('click',()=>bukaBagian(b.dataset.bukaBagian)));
  bukaBagian(bagianTerakhir);
  const tutup=()=>overlay.remove();
  overlay.querySelector('[data-cancel]').onclick=tutup;
  overlay.querySelector('[data-tema-selesai]').onclick=tutup;
  overlay.addEventListener('click',event=>{if(event.target===overlay)tutup();});

  /* Gambar milik guru mungkin belum dimuat (dibuka sebelum muatTemaAwal selesai). */
  if(!urlGambarSendiriSaatIni()&&pref.id===TEMA_SENDIRI){
    muatTemaAwal().then(()=>gambar()).catch(()=>{});
  }
  gambar();
}
