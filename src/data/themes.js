/* TEMA TAMPILAN (v1.4.26).

   Tema hanya mengubah TAMPILAN LAYAR: gambar latar, warna papan (sidebar, topbar, kartu), warna
   tombol, dan warna teks. Database, nilai, deskripsi, dan lembar cetak tidak tersentuh sama
   sekali - seluruh aturan tema berada di dalam @media screen, sehingga Cetak dan Simpan PDF
   selalu putih resmi.

   SETIAP TEMA MEMAKAI SATU SET WARNA YANG SAMA BENTUKNYA. Tombol, papan, dan teks tidak diberi
   warna satu per satu, tetapi diambil dari set ini, sehingga tombol selalu sewarna temanya dan
   teks selalu ditulis dengan pasangan warnanya sendiri:

     papan  / teksPapan / teksPapanRedup   sidebar, topbar, papan judul halaman, footer
     papanHover                            menu yang disorot, tombol di atas papan
     aktif  / teksAktif                    menu yang sedang dibuka
     kartu  / kartu2 / tinta / redup       kartu, tabel, kepala tabel, isi
     isian                                 kotak isian dan tombol terang
     utama  / utamaHover / teksUtama       tombol utama, tab aktif
     aksen  / rona                         teks berwarna tema dan latar lencana/ikon
     garis                                 garis tepi

   Seluruh pasangan teks dan papannya diuji kontras WCAG >= 4,5 : 1 di
   tests/tema-tampilan.test.js, termasuk papan tembus pandang yang diuji di atas latar hitam
   DAN putih - jadi gambar apa pun di belakangnya, teks tetap terbaca.

   Gambar latar adalah ilustrasi asli milik e-Rapor (assets/tema/*.svg). Tidak memakai karakter
   anime, kartun, atau merek milik pihak lain, karena aplikasi ini dijual ke sekolah. */

export const TEMA_BAWAAN='langit';
export const TEMA_SENDIRI='sendiri';

export const DAFTAR_TEMA=Object.freeze([
  {id:'langit',nama:'Langit Biru',keterangan:'Tampilan bawaan e-Rapor',gambar:null,contoh:'linear-gradient(160deg,#e6f8f2,#b6e6f5)',warna:null},
  {id:'sakura',nama:'Sakura',keterangan:'Bunga sakura merah muda',gambar:'assets/tema/sakura.svg',contoh:'linear-gradient(160deg,#ffe9f1,#e3d4f5)',warna:{
    papan:'rgba(255,244,249,.93)',teksPapan:'#4f1a37',teksPapanRedup:'#7f3a5e',papanHover:'rgba(250,214,231,.95)',
    aktif:'#f7b6d2',teksAktif:'#4a1030',garis:'rgba(196,84,134,.3)',
    kartu:'rgba(255,250,252,.94)',kartu2:'rgba(253,232,242,.95)',tinta:'#3d1a2c',redup:'#7a4060',isian:'#fffafc',
    utama:'#b4366e',utamaHover:'#962a5a',teksUtama:'#ffffff',aksen:'#a12f62',rona:'rgba(212,88,138,.16)'}},
  {id:'malam',nama:'Malam Berbintang',keterangan:'Gelap, bulan dan bintang',gambar:'assets/tema/malam.svg',gelap:true,contoh:'linear-gradient(160deg,#0e1438,#26306e)',warna:{
    papan:'rgba(15,21,58,.93)',teksPapan:'#eef1ff',teksPapanRedup:'#b9c3f2',papanHover:'rgba(44,56,128,.95)',
    aktif:'#ffd66b',teksAktif:'#2a2005',garis:'rgba(150,170,255,.32)',
    kartu:'rgba(246,248,255,.95)',kartu2:'rgba(226,231,252,.96)',tinta:'#151c45',redup:'#47507e',isian:'#fbfcff',
    utama:'#3f4fc4',utamaHover:'#2f3da3',teksUtama:'#ffffff',aksen:'#3443b0',rona:'rgba(74,91,212,.14)'}},
  {id:'pantai',nama:'Pantai Senja',keterangan:'Laut, senja, dan pohon kelapa',gambar:'assets/tema/pantai.svg',contoh:'linear-gradient(160deg,#ffb38a,#7a5fa0)',warna:{
    papan:'rgba(255,246,238,.93)',teksPapan:'#4a2030',teksPapanRedup:'#7f4552',papanHover:'rgba(255,221,200,.95)',
    aktif:'#ffc58a',teksAktif:'#43200c',garis:'rgba(200,100,90,.3)',
    kartu:'rgba(255,251,247,.94)',kartu2:'rgba(255,234,220,.95)',tinta:'#3e1f2a',redup:'#7a4552',isian:'#fffbf7',
    utama:'#b8433a',utamaHover:'#99352d',teksUtama:'#ffffff',aksen:'#a63a32',rona:'rgba(226,104,90,.15)'}},
  {id:'sekolah',nama:'Sekolahku',keterangan:'Gedung sekolah dan Merah Putih',gambar:'assets/tema/sekolah.svg',contoh:'linear-gradient(160deg,#8fd3ff,#7cc96b)',warna:{
    papan:'rgba(244,251,255,.93)',teksPapan:'#0f3558',teksPapanRedup:'#3a6286',papanHover:'rgba(214,236,252,.95)',
    aktif:'#ffe27a',teksAktif:'#3d2e00',garis:'rgba(40,120,200,.28)',
    kartu:'rgba(250,253,255,.94)',kartu2:'rgba(226,242,255,.95)',tinta:'#0f2e4a',redup:'#3f6486',isian:'#fbfdff',
    utama:'#c23a2e',utamaHover:'#a12f25',teksUtama:'#ffffff',aksen:'#b03328',rona:'rgba(217,72,59,.13)'}},
  {id:'angkasa',nama:'Luar Angkasa',keterangan:'Gelap, planet dan roket',gambar:'assets/tema/angkasa.svg',gelap:true,contoh:'linear-gradient(160deg,#180c3a,#4a237e)',warna:{
    papan:'rgba(26,14,62,.93)',teksPapan:'#f3ecff',teksPapanRedup:'#cbb9f2',papanHover:'rgba(62,36,128,.95)',
    aktif:'#f5c27a',teksAktif:'#2e1a00',garis:'rgba(200,160,255,.32)',
    kartu:'rgba(250,247,255,.95)',kartu2:'rgba(237,228,255,.96)',tinta:'#22124a',redup:'#57457f',isian:'#fcfbff',
    utama:'#6c35c9',utamaHover:'#5728a8',teksUtama:'#ffffff',aksen:'#5f2db5',rona:'rgba(138,79,224,.14)'}},
  {id:'hutan',nama:'Hutan Tropis',keterangan:'Dedaunan hijau segar',gambar:'assets/tema/hutan.svg',contoh:'linear-gradient(160deg,#c9f2d4,#1f7a46)',warna:{
    papan:'rgba(240,251,243,.93)',teksPapan:'#0f3d24',teksPapanRedup:'#3a6a4e',papanHover:'rgba(206,240,216,.95)',
    aktif:'#bfe98a',teksAktif:'#173300',garis:'rgba(30,120,70,.3)',
    kartu:'rgba(248,254,249,.94)',kartu2:'rgba(222,245,229,.95)',tinta:'#103a22',redup:'#3d6a50',isian:'#fafffb',
    utama:'#1c7341',utamaHover:'#155c33',teksUtama:'#ffffff',aksen:'#196a3c',rona:'rgba(31,138,76,.14)'}},
  {id:'batik',nama:'Batik Nusantara',keterangan:'Motif kawung cokelat-emas',gambar:'assets/tema/batik.svg',contoh:'linear-gradient(160deg,#f2dfbf,#8b4a22)',warna:{
    papan:'rgba(252,245,232,.94)',teksPapan:'#3e2210',teksPapanRedup:'#6f4628',papanHover:'rgba(240,222,190,.96)',
    aktif:'#e9bd6a',teksAktif:'#311a05',garis:'rgba(120,70,30,.3)',
    kartu:'rgba(255,252,245,.95)',kartu2:'rgba(246,233,208,.96)',tinta:'#3a2010',redup:'#6c4829',isian:'#fffdf8',
    utama:'#87461f',utamaHover:'#6c3818',teksUtama:'#ffffff',aksen:'#7f421d',rona:'rgba(139,74,34,.14)'}},
  {id:TEMA_SENDIRI,nama:'Gambar Sendiri',keterangan:'Foto dari galeri HP / laptop',gambar:null,contoh:'repeating-linear-gradient(45deg,#e7edf2 0 8px,#f6f8fa 8px 16px)',warna:null},
]);

/* Pasangan teks-papan yang WAJIB terbaca. [teks, papan, lapisan-di-bawah-papan]. Lapisan bawah
   'latar' berarti papan itu tembus pandang di atas gambar, jadi diuji di atas hitam dan putih. */
export const PASANGAN_KONTRAS=Object.freeze([
  ['teksPapan','papan','latar'],
  ['teksPapanRedup','papan','latar'],
  ['teksPapan','papanHover','papan'],
  ['teksAktif','aktif',null],
  ['tinta','kartu','latar'],
  ['redup','kartu','latar'],
  ['tinta','kartu2','kartu'],
  ['redup','kartu2','kartu'],
  ['tinta','isian',null],
  ['redup','isian',null],
  ['teksUtama','utama',null],
  ['teksUtama','utamaHover',null],
  ['aksen','kartu','latar'],
  ['aksen','rona','kartu'],
  ['aksen','isian',null],
]);

export function temaById(id){return DAFTAR_TEMA.find(tema=>tema.id===id)||null;}
