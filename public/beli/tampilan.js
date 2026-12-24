import { CONTACT_WHATSAPP, SUPPORT_URL, whatsappUrl } from '../src/data/app-identity.js';
import { LICENSE_PRICE_LABEL } from '../src/data/payment-config.js';

/* Tampilan halaman toko Djawas Tech (v1.4.82).

   Berkas ini HANYA mengatur tampilan: perpindahan menu yang dianimasikan, penanda menu aktif,
   hiasan kartu pembayaran & unduhan, jendela detail tutorial/produk, dan formulir pesan cepat
   yang membuka WhatsApp. Penyimpanan pesanan, data pembayaran, dan katalog unduhan tetap
   sepenuhnya diurus beli.js; berkas ini tidak menyentuh satu pun alurnya.

   Setiap menu adalah satu "layar" (<section class="layar">). Tanpa JavaScript seluruh layar
   tampil berurutan, jadi isi halaman tidak pernah hilang. */

const akar=document.documentElement;
const geraklambat=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
const DURASI_KELUAR=geraklambat?0:280;

/* ------------------------------------------------------------------------- Harga */
for(const tempat of document.querySelectorAll('[data-harga]'))tempat.textContent=LICENSE_PRICE_LABEL;

/* -------------------------------------------------------------- Layar & animasi menu */
const layar=[...document.querySelectorAll('.layar')];
const tautanNav=[...document.querySelectorAll('.nav-tautan')];
const daftarNav=document.querySelector('.nav-pil');
let aktif=null;

for(const satu of layar)
  [...satu.querySelectorAll('.anim')].forEach((el,i)=>el.style.setProperty('--i',String(Math.min(i,12))));

const penanda=document.createElement('span');
penanda.className='nav-penanda';
penanda.setAttribute('aria-hidden','true');
daftarNav?.prepend(penanda);

function geserPenanda(){
  const terpilih=tautanNav.find(tautan=>tautan.dataset.nav===aktif?.id);
  if(!terpilih||!daftarNav||!terpilih.offsetParent){penanda.style.opacity='0';return;}
  const kotakDaftar=daftarNav.getBoundingClientRect();
  const kotak=terpilih.getBoundingClientRect();
  penanda.style.opacity='1';
  penanda.style.width=`${kotak.width}px`;
  penanda.style.height=`${kotak.height}px`;
  penanda.style.transform=`translate(${kotak.left-kotakDaftar.left}px,${kotak.top-kotakDaftar.top}px)`;
}
function tandaiNav(){
  for(const tautan of tautanNav){
    const ya=tautan.dataset.nav===aktif?.id;
    tautan.classList.toggle('aktif',ya);
    if(ya)tautan.setAttribute('aria-current','page');else tautan.removeAttribute('aria-current');
  }
  geserPenanda();
}

const layarDari=el=>el?.closest?.('.layar')||null;

function gulirKe(target,halus){
  const lyr=layarDari(target);
  if(!target||target===lyr){globalThis.scrollTo({top:0,behavior:'instant'});return;}
  const nav=document.querySelector('#navbar')?.offsetHeight||0;
  const atas=target.getBoundingClientRect().top+globalThis.scrollY-nav-16;
  globalThis.scrollTo({top:Math.max(0,atas),behavior:halus&&!geraklambat?'smooth':'instant'});
}

function tampilkan(target,{animasi=true}={}){
  const baru=layarDari(target);
  if(!baru)return false;
  if(baru===aktif){gulirKe(target,true);return true;}
  const lama=aktif;
  aktif=baru;
  tandaiNav();
  const munculkan=()=>{
    for(const satu of layar)if(satu!==baru){satu.hidden=true;satu.classList.remove('keluar','masuk');}
    baru.hidden=false;
    baru.classList.remove('masuk');
    void baru.offsetWidth;
    if(animasi&&!geraklambat)baru.classList.add('masuk');
    gulirKe(target,false);
    geserPenanda();
  };
  if(lama&&animasi&&DURASI_KELUAR){
    lama.classList.add('keluar');
    setTimeout(munculkan,DURASI_KELUAR);
  }else munculkan();
  return true;
}

function dariAlamat({animasi}={animasi:true}){
  const id=decodeURIComponent(location.hash.slice(1));
  const target=(id&&document.getElementById(id))||document.querySelector('#beranda');
  if(!tampilkan(target,{animasi}))tampilkan(document.querySelector('#beranda'),{animasi});
}

if(layar.length){
  akar.classList.add('mode-layar');
  dariAlamat({animasi:false});
  document.querySelector('#beranda')?.classList.add('masuk');
  document.addEventListener('click',peristiwa=>{
    const tautan=peristiwa.target.closest?.('a[href^="#"]');
    if(!tautan||peristiwa.defaultPrevented)return;
    const id=decodeURIComponent(tautan.getAttribute('href').slice(1));
    const target=id&&document.getElementById(id);
    if(!target||!layarDari(target))return;
    peristiwa.preventDefault();
    tutupJendela();
    tampilkan(target);
    if(location.hash!==`#${id}`)history.pushState(null,'',`#${id}`);
  });
  globalThis.addEventListener('popstate',()=>dariAlamat());
  globalThis.addEventListener('resize',geserPenanda);
  globalThis.addEventListener('load',geserPenanda);
  document.fonts?.ready?.then(geserPenanda);
}

/* v1.5.45: navbar bening di atas gambar Beranda; begitu halaman digulir, navbar mendapat
   latar kaca supaya menu tetap terbaca di atas isi halaman. */
const bilahNav=document.querySelector('#navbar');
const cekGulirNav=()=>bilahNav?.classList.toggle('tergulir',(globalThis.scrollY||0)>8);
globalThis.addEventListener('scroll',cekGulirNav,{passive:true});
cekGulirNav();

/* --------------------------------------------------------- Hiasan kartu pembayaran */
const aset=nama=>`/beli/assets/djawas/${nama}`;
function daftarPoin(baris){
  const ul=document.createElement('ul');
  ul.className='bayar-poin';
  for(const teks of baris){const li=document.createElement('li');li.textContent=teks;ul.append(li);}
  return ul;
}
function gambarHias(nama,kelas){
  const img=document.createElement('img');
  img.src=aset(nama);img.alt='';img.className=kelas;img.loading='lazy';img.decoding='async';
  return img;
}
const HIAS_BAYAR={
  mandiri:{no:'1.',bantu:'Bank Mandiri',gambar:'bayar-mandiri.webp',sub:'Instruksi pembayaran via Mandiri',
    poin:['Pilih Transfer ke rekening Mandiri di atas',`Masukkan nominal ${LICENSE_PRICE_LABEL}`,'Simpan bukti transfer']},
  gopay:{no:'2.',bantu:'GoPay',gambar:'bayar-gopay.webp',sub:'Instruksi pembayaran digital',
    poin:['Kirim ke nomor GoPay di atas',`Pastikan nominal ${LICENSE_PRICE_LABEL}`,'Simpan bukti pembayaran']},
  qris:{no:'3.',ikon:'<svg viewBox="0 0 120 120" aria-hidden="true"><rect x="34" y="8" width="52" height="96" rx="10" fill="#2f343b"/><rect x="39" y="18" width="42" height="74" rx="4" fill="#e9f3f7"/><path d="M45 30v-7h7M68 23h7v7M75 80v7h-7M52 87h-7v-7" fill="none" stroke="#e23a3a" stroke-width="3" stroke-linecap="round"/><path d="M44 55h32" stroke="#22a7c7" stroke-width="3" stroke-linecap="round"/><circle cx="60" cy="98" r="2.5" fill="#8b9098"/><path d="M14 46a46 46 0 0 1 10-18M106 46a46 46 0 0 0-10-18M14 74a46 46 0 0 0 10 18M106 74a46 46 0 0 1-10 18" fill="none" stroke="#c8a77a" stroke-width="3" stroke-linecap="round"/></svg>',sub:'Pindai dengan aplikasi bank atau dompet digital',
    poin:[`Pastikan nominal ${LICENSE_PRICE_LABEL} tertera`,'Lakukan pembayaran, lalu simpan buktinya']},
};
for(const kartu of document.querySelectorAll('.kartu-bayar')){
  const hias=HIAS_BAYAR[kartu.dataset.metode];
  if(!hias)continue;
  kartu.classList.add('papan','papan-terang','anim');
  const judul=kartu.querySelector('h3');
  if(judul){const no=document.createElement('span');no.className='bayar-no';no.textContent=hias.no;judul.prepend(no);}
  if(hias.gambar)kartu.prepend(gambarHias(hias.gambar,'bayar-ilustrasi'));
  else if(hias.ikon){const ikon=document.createElement('div');ikon.className='bayar-ilustrasi-ikon';ikon.setAttribute('aria-hidden','true');ikon.innerHTML=hias.ikon;kartu.prepend(ikon);}
  const kaki=kartu.querySelector('.bayar-kaki');
  const sub=document.createElement('p');sub.className='bayar-sub';sub.textContent=hias.sub;
  kartu.querySelector('.bayar-kepala')?.after(sub);
  kartu.insertBefore(daftarPoin(hias.poin),kaki||null);
  /* Kartu transfer & GoPay: kotak "kirim bukti" mengisi ruang supaya ketiga kartu sama rapi. */
  if(hias.bantu){
    const bantu=document.createElement('div');bantu.className='bayar-bantu';
    const teks=document.createElement('p');const tebal=document.createElement('b');tebal.textContent='Sudah membayar?';
    teks.append(tebal,'Kirim bukti pembayaran ke Developer lewat WhatsApp.');
    const tombol=document.createElement('a');tombol.className='btn btn-gelap';tombol.target='_blank';tombol.rel='noopener noreferrer';
    tombol.href=whatsappUrl(`Halo Pak Fahmi, saya sudah membayar lisensi e-Rapor lewat ${hias.bantu}. Berikut bukti pembayarannya.`,CONTACT_WHATSAPP);
    tombol.textContent='Kirim Bukti Bayar ↗';
    bantu.append(teks,tombol);
    kartu.insertBefore(bantu,kaki||null);
  }
}

/* ----------------------------------------------------------- Hiasan kartu unduhan */
const HIAS_UNDUH={
  windows:{gambar:'unduh-laptop-bersih.webp',judul:'Versi Windows',sub:'(PC / Laptop)',
    poin:['Minimum: Windows 10 (64-bit)','Pemasangan cepat dan mudah','Mendukung offline-first']},
  android:{gambar:'unduh-hp.webp',judul:'Versi Android',sub:'(Smartphone / Tablet)',
    poin:['Minimum: Android 7.0','Tampilan menyesuaikan layar HP','Aktivasi sekali, data tersimpan di perangkat']},
};
function hiasUnduhan(){
  for(const kartu of document.querySelectorAll('.kartu-unduh:not([data-hias])')){
    const hias=HIAS_UNDUH[kartu.dataset.platform];
    kartu.dataset.hias='ya';
    if(!hias)continue;
    kartu.classList.add('papan','papan-terang');
    const judul=kartu.querySelector('h3');
    if(judul){
      judul.dataset.label=judul.textContent;
      judul.textContent=`${hias.judul} `;
      const kecil=document.createElement('small');kecil.textContent=hias.sub;judul.append(kecil);
    }
    kartu.prepend(gambarHias(hias.gambar,'unduh-ilustrasi'));
    kartu.insertBefore(daftarPoin(hias.poin),kartu.querySelector('.btn-unduh'));
  }
}
const daftarUnduh=document.querySelector('#daftar-unduh');
if(daftarUnduh){
  hiasUnduhan();
  new MutationObserver(hiasUnduhan).observe(daftarUnduh,{childList:true});
}

/* -------------------------------------------------------------- Jendela detail */
const jendela=document.querySelector('#jendela');
const badanJendela=document.querySelector('#jendela-badan');
let pemicuTerakhir=null;
function bukaJendela(isi,pemicu){
  if(!jendela||!badanJendela)return;
  pemicuTerakhir=pemicu||null;
  badanJendela.replaceChildren(isi);
  jendela.hidden=false;
  void jendela.offsetWidth;
  jendela.classList.add('buka');
  jendela.querySelector('.jendela-tutup')?.focus();
}
function tutupJendela(){
  if(!jendela||jendela.hidden)return;
  jendela.classList.remove('buka');
  setTimeout(()=>{jendela.hidden=true;badanJendela?.replaceChildren();},geraklambat?0:220);
  pemicuTerakhir?.focus?.();
}
jendela?.addEventListener('click',peristiwa=>{if(peristiwa.target.closest('[data-tutup-jendela]'))tutupJendela();});
document.addEventListener('keydown',peristiwa=>{if(peristiwa.key==='Escape')tutupJendela();});

/* Langkah tutorial: membuka salinan panduan langkah itu. */
const artikelTutorial=[...document.querySelectorAll('#tutor-lengkap .tutorial')];
for(const tombol of document.querySelectorAll('[data-buka-tutorial]')){
  tombol.addEventListener('click',()=>{
    const artikel=artikelTutorial[Number(tombol.dataset.bukaTutorial)-1];
    if(!artikel)return;
    const salinan=artikel.cloneNode(true);
    salinan.classList.add('tutorial-jendela');
    for(const el of salinan.querySelectorAll('[id]'))el.removeAttribute('id');
    salinan.querySelector('h3')?.setAttribute('id','jendela-judul');
    bukaJendela(salinan,tombol);
  });
}
const panduanLengkap=document.querySelector('#tutor-lengkap');
document.querySelector('[data-baca-panduan]')?.addEventListener('click',()=>{
  panduanLengkap?.classList.add('terbuka');
  gulirKe(panduanLengkap,true);
});
document.querySelector('[data-cetak-panduan]')?.addEventListener('click',()=>{
  panduanLengkap?.classList.add('terbuka');
  document.body.classList.add('cetak-tutorial');
  const selesai=()=>{document.body.classList.remove('cetak-tutorial');globalThis.removeEventListener('afterprint',selesai);};
  globalThis.addEventListener('afterprint',selesai);
  globalThis.print();
});

/* Produk yang belum tersedia: keterangan singkat dan jalan bertanya lewat WhatsApp. */
for(const tombol of document.querySelectorAll('[data-detail-produk]')){
  tombol.addEventListener('click',()=>{
    const kartu=tombol.closest('.produk-kartu');
    const isi=document.createElement('div');
    isi.className='produk-detail';
    const judul=document.createElement('h3');judul.id='jendela-judul';judul.textContent=tombol.dataset.detailProduk;
    const label=document.createElement('span');label.className='label-status';label.textContent='Segera Hadir';
    const ket=document.createElement('p');ket.textContent=kartu?.querySelector('p')?.textContent||'';
    const nota=document.createElement('p');
    nota.textContent='Produk ini sedang disiapkan Djawas Tech. Tanyakan jadwal rilisnya atau sampaikan kebutuhan sekolah Anda lewat WhatsApp.';
    const wa=document.createElement('a');
    wa.className='btn btn-hijau btn-blok';wa.href=SUPPORT_URL;wa.target='_blank';wa.rel='noopener noreferrer';
    wa.textContent='Tanya via WhatsApp';
    const gambar=kartu?.querySelector('img')?.cloneNode(true);
    isi.append(...[gambar,label,judul,ket,nota,wa].filter(Boolean));
    bukaJendela(isi,tombol);
  });
}

/* ----------------------------------------------------------- Formulir pesan cepat */
const formCepat=document.querySelector('#form-pesan-cepat');
formCepat?.addEventListener('submit',peristiwa=>{
  peristiwa.preventDefault();
  const nilai=nama=>String(formCepat.elements[nama]?.value||'').trim();
  const galat=formCepat.querySelector('#cepat-galat');
  if(!nilai('nama')||!nilai('isi')){
    if(galat){galat.hidden=false;galat.textContent='Isi Nama Anda dan Isi Pesan terlebih dahulu.';}
    (nilai('nama')?formCepat.elements.isi:formCepat.elements.nama)?.focus();
    return;
  }
  if(galat)galat.hidden=true;
  const teks=[
    'Halo Pak Fahmi, saya ingin bertanya.',
    '',
    `Nama: ${nilai('nama')}`,
    nilai('sekolah')?`Sekolah/Instansi: ${nilai('sekolah')}`:'',
    nilai('topik')?`Topik: ${nilai('topik')}`:'',
    '',
    nilai('isi'),
  ].filter((baris,i,semua)=>baris!==''||(semua[i-1]!==''&&i>0)).join('\n');
  globalThis.open(whatsappUrl(teks,CONTACT_WHATSAPP),'_blank','noopener,noreferrer');
});


/* ------------------------------------------------------------ Latar bergerak (v1.5.44) */
/* Cahaya latar ikut bergeser sedikit mengikuti arah tetikus (hanya di laptop/PC dan bila
   perangkat tidak meminta "kurangi gerakan"). Diperbarui paling banyak sekali per frame. */
const latarIkut=document.querySelector('.latar-gerak');
if(latarIkut&&!geraklambat&&globalThis.matchMedia?.('(pointer: fine)')?.matches){
  let tunda=0;
  addEventListener('pointermove',e=>{
    if(tunda)return;
    tunda=requestAnimationFrame(()=>{
      tunda=0;
      latarIkut.style.setProperty('--mx',((e.clientX/innerWidth)*2-1).toFixed(3));
      latarIkut.style.setProperty('--my',((e.clientY/innerHeight)*2-1).toFixed(3));
    });
  },{passive:true});
}
