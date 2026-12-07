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
   anime, kartun, atau merek milik pihak lain, karena aplikasi ini dijual ke sekolah. Ilustrasi
   v1.4.41 dibuat oleh tools/tema-svg/*.py (bisa dibuat ulang persis sama). */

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
  /* v1.4.41: 14 ilustrasi asli baru (digambar sendiri dalam gaya foto contoh pemilik aplikasi). */
  {id:'peta',nama:'Peta Petualangan',keterangan:'Laut toska, pulau, dan kapal layar',gambar:'assets/tema/peta.svg',contoh:'linear-gradient(160deg,#5fd6d8,#11798f)',warna:{
    papan:'rgba(244,250,250,0.93)',teksPapan:'#153337',teksPapanRedup:'#39646a',papanHover:'rgba(215,240,244,0.95)',aktif:'#b3e7ef',teksAktif:'#0d3035',garis:'rgba(69,149,161,0.3)',kartu:'rgba(250,252,253,0.94)',kartu2:'rgba(232,245,247,0.95)',tinta:'#152e32',redup:'#41676c',isian:'#fbfdfe',utama:'#197c8a',utamaHover:'#13616c',teksUtama:'#ffffff',aksen:'#14626e',rona:'rgba(25,124,138,0.14)'}},
  {id:'kibor',nama:'Kota Keyboard',keterangan:'Tuts keyboard seperti kota',gambar:'assets/tema/kibor.svg',contoh:'linear-gradient(160deg,#e2ddd0,#5d6168)',warna:{
    papan:'rgba(250,248,244,0.93)',teksPapan:'#372a15',teksPapanRedup:'#6a5639',papanHover:'rgba(244,232,215,0.95)',aktif:'#efd7b3',teksAktif:'#35250d',garis:'rgba(161,124,69,0.3)',kartu:'rgba(253,251,250,0.94)',kartu2:'rgba(247,241,232,0.95)',tinta:'#322715',redup:'#6c5b41',isian:'#fefdfb',utama:'#86683c',utamaHover:'#6d5531',teksUtama:'#ffffff',aksen:'#6f5632',rona:'rgba(134,104,60,0.14)'}},
  {id:'citacita',nama:'Langit Cita-cita',keterangan:'Langit biru, rumus, dan semangat belajar',gambar:'assets/tema/citacita.svg',contoh:'linear-gradient(160deg,#8cc9f2,#2f8de0)',warna:{
    papan:'rgba(244,248,250,0.93)',teksPapan:'#152737',teksPapanRedup:'#39536a',papanHover:'rgba(215,230,244,0.95)',aktif:'#b3d3ef',teksAktif:'#0d2235',garis:'rgba(69,118,161,0.3)',kartu:'rgba(250,251,253,0.94)',kartu2:'rgba(232,240,247,0.95)',tinta:'#152532',redup:'#41586c',isian:'#fbfdfe',utama:'#1f75c1',utamaHover:'#1a63a2',teksUtama:'#ffffff',aksen:'#195d99',rona:'rgba(31,117,193,0.14)'}},
  {id:'danau',nama:'Danau Senja',keterangan:'Paviliun di tepi danau saat senja',gambar:'assets/tema/danau.svg',contoh:'linear-gradient(160deg,#f19a5c,#3d4a7a)',warna:{
    papan:'rgba(250,244,244,0.93)',teksPapan:'#371615',teksPapanRedup:'#6a3b39',papanHover:'rgba(244,216,215,0.95)',aktif:'#efb5b3',teksAktif:'#350f0d',garis:'rgba(161,72,69,0.3)',kartu:'rgba(253,250,250,0.94)',kartu2:'rgba(247,233,232,0.95)',tinta:'#321615',redup:'#6c4241',isian:'#fefbfb',utama:'#bb342f',utamaHover:'#9f2c28',teksUtama:'#ffffff',aksen:'#ab2f2b',rona:'rgba(187,52,47,0.14)'}},
  {id:'pondok',nama:'Pondok Senja',keterangan:'Rumah kayu, taman bunga, matahari terbenam',gambar:'assets/tema/pondok.svg',contoh:'linear-gradient(160deg,#ffc35a,#5a3c8c)',warna:{
    papan:'rgba(250,247,244,0.93)',teksPapan:'#372215',teksPapanRedup:'#6a4c39',papanHover:'rgba(244,226,215,0.95)',aktif:'#efcab3',teksAktif:'#351d0d',garis:'rgba(161,104,69,0.3)',kartu:'rgba(253,251,250,0.94)',kartu2:'rgba(247,238,232,0.95)',tinta:'#322015',redup:'#6c5241',isian:'#fefcfb',utama:'#af551d',utamaHover:'#914618',teksUtama:'#ffffff',aksen:'#934818',rona:'rgba(175,85,29,0.14)'}},
  {id:'sains',nama:'Sains Semesta',keterangan:'Atom, sel, magnet, dan tata surya',gambar:'assets/tema/sains.svg',gelap:true,contoh:'linear-gradient(160deg,#1b2450,#ffa22a)',warna:{
    papan:'rgba(17,23,50,0.93)',teksPapan:'#eef1fc',teksPapanRedup:'#bac3e8',papanHover:'rgba(38,50,100,0.95)',aktif:'#b3bfef',teksAktif:'#0d1535',garis:'rgba(153,168,230,0.32)',kartu:'rgba(250,250,253,0.94)',kartu2:'rgba(232,235,247,0.95)',tinta:'#151b32',redup:'#414a6c',isian:'#fbfcfe',utama:'#2f4bbc',utamaHover:'#28409f',teksUtama:'#ffffff',aksen:'#2b45ab',rona:'rgba(47,75,188,0.14)'}},
  {id:'kimia',nama:'Lab Kimia',keterangan:'Papan hijau, labu, dan unsur kimia',gambar:'assets/tema/kimia.svg',gelap:true,contoh:'linear-gradient(160deg,#1e3b34,#ef7a3f)',warna:{
    papan:'rgba(17,50,38,0.93)',teksPapan:'#eefcf7',teksPapanRedup:'#bae8d7',papanHover:'rgba(38,100,77,0.95)',aktif:'#b3efd9',teksAktif:'#0d3526',garis:'rgba(153,230,201,0.32)',kartu:'rgba(250,253,252,0.94)',kartu2:'rgba(232,247,242,0.95)',tinta:'#153227',redup:'#416c5c',isian:'#fbfefd',utama:'#297a5c',utamaHover:'#206048',teksUtama:'#ffffff',aksen:'#246b50',rona:'rgba(41,122,92,0.14)'}},
  {id:'matematika',nama:'Kertas Matematika',keterangan:'Kertas toska-kuning, pensil, dan angka',gambar:'assets/tema/matematika.svg',contoh:'linear-gradient(160deg,#1f5a57,#f6c933)',warna:{
    papan:'rgba(244,250,250,0.93)',teksPapan:'#153734',teksPapanRedup:'#396a66',papanHover:'rgba(215,244,241,0.95)',aktif:'#b3efea',teksAktif:'#0d3531',garis:'rgba(69,161,152,0.3)',kartu:'rgba(250,253,252,0.94)',kartu2:'rgba(232,247,246,0.95)',tinta:'#15322f',redup:'#416c68',isian:'#fbfefd',utama:'#1f7a71',utamaHover:'#185d57',teksUtama:'#ffffff',aksen:'#1b6962',rona:'rgba(31,122,113,0.14)'}},
  {id:'papantulis',nama:'Papan Tulis Sains',keterangan:'Coretan kapur warna-warni',gambar:'assets/tema/papantulis.svg',gelap:true,contoh:'linear-gradient(160deg,#17191b,#f06aa5)',warna:{
    papan:'rgba(50,17,33,0.93)',teksPapan:'#fceef5',teksPapanRedup:'#e8bad1',papanHover:'rgba(100,38,69,0.95)',aktif:'#efb3d1',teksAktif:'#350d21',garis:'rgba(230,153,191,0.32)',kartu:'rgba(253,250,251,0.94)',kartu2:'rgba(247,232,240,0.95)',tinta:'#321524',redup:'#6c4157',isian:'#fefbfc',utama:'#b73475',utamaHover:'#9b2c63',teksUtama:'#ffffff',aksen:'#9d2c65',rona:'rgba(183,52,117,0.14)'}},
  {id:'coretan',nama:'Coretan Sekolah',keterangan:'Ikon sekolah warna-warni di kertas kotak',gambar:'assets/tema/coretan.svg',contoh:'linear-gradient(160deg,#fbfdff,#e8542f)',warna:{
    papan:'rgba(244,247,250,0.93)',teksPapan:'#152537',teksPapanRedup:'#39506a',papanHover:'rgba(215,229,244,0.95)',aktif:'#b3d0ef',teksAktif:'#0d2035',garis:'rgba(69,113,161,0.3)',kartu:'rgba(250,251,253,0.94)',kartu2:'rgba(232,239,247,0.95)',tinta:'#152332',redup:'#41566c',isian:'#fbfcfe',utama:'#2672c5',utamaHover:'#2060a7',teksUtama:'#ffffff',aksen:'#1f5c9e',rona:'rgba(38,114,197,0.14)'}},
  {id:'doodle',nama:'Doodle Buku',keterangan:'Gambar garis buku dan bintang',gambar:'assets/tema/doodle.svg',contoh:'linear-gradient(160deg,#ffffff,#1d1d1f)',warna:{
    papan:'rgba(244,247,250,0.93)',teksPapan:'#152637',teksPapanRedup:'#39526a',papanHover:'rgba(215,230,244,0.95)',aktif:'#b3d1ef',teksAktif:'#0d2135',garis:'rgba(69,115,161,0.3)',kartu:'rgba(250,251,253,0.94)',kartu2:'rgba(232,240,247,0.95)',tinta:'#152432',redup:'#41576c',isian:'#fbfcfe',utama:'#4975a2',utamaHover:'#3e6389',teksUtama:'#ffffff',aksen:'#3a5f82',rona:'rgba(73,117,162,0.14)'}},
  {id:'biruilmu',nama:'Biru Ilmu',keterangan:'Ikon ilmu pengetahuan di latar biru',gambar:'assets/tema/biruilmu.svg',contoh:'linear-gradient(160deg,#9fd3f6,#174d86)',warna:{
    papan:'rgba(244,247,250,0.93)',teksPapan:'#152637',teksPapanRedup:'#39516a',papanHover:'rgba(215,229,244,0.95)',aktif:'#b3d1ef',teksAktif:'#0d2135',garis:'rgba(69,114,161,0.3)',kartu:'rgba(250,251,253,0.94)',kartu2:'rgba(232,240,247,0.95)',tinta:'#152432',redup:'#41576c',isian:'#fbfcfe',utama:'#2470bc',utamaHover:'#1f5e9e',teksUtama:'#ffffff',aksen:'#1f5fa0',rona:'rgba(36,112,188,0.14)'}},
  {id:'purnama',nama:'Purnama Magnolia',keterangan:'Bulan purnama, pohon merah, danau',gambar:'assets/tema/purnama.svg',gelap:true,contoh:'linear-gradient(160deg,#121a33,#a6243e)',warna:{
    papan:'rgba(50,17,23,0.93)',teksPapan:'#fceef1',teksPapanRedup:'#e8bac3',papanHover:'rgba(100,38,50,0.95)',aktif:'#efb3bf',teksAktif:'#350d15',garis:'rgba(230,153,168,0.32)',kartu:'rgba(253,250,250,0.94)',kartu2:'rgba(247,232,235,0.95)',tinta:'#32151b',redup:'#6c414a',isian:'#fefbfc',utama:'#c12948',utamaHover:'#a4233d',teksUtama:'#ffffff',aksen:'#a7243e',rona:'rgba(193,41,72,0.14)'}},
  {id:'negeri',nama:'Negeri Purnama',keterangan:'Bulan, kastel, dan sungai di malam hari',gambar:'assets/tema/negeri.svg',gelap:true,contoh:'linear-gradient(160deg,#16213a,#e8c47a)',warna:{
    papan:'rgba(17,25,50,0.93)',teksPapan:'#eef1fc',teksPapanRedup:'#bac6e8',papanHover:'rgba(38,53,100,0.95)',aktif:'#b3c2ef',teksAktif:'#0d1735',garis:'rgba(153,172,230,0.32)',kartu:'rgba(250,250,253,0.94)',kartu2:'rgba(232,236,247,0.95)',tinta:'#151d32',redup:'#414c6c',isian:'#fbfcfe',utama:'#415ba9',utamaHover:'#374d90',teksUtama:'#ffffff',aksen:'#3c539b',rona:'rgba(65,91,169,0.14)'}},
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

/* Folder tema (v1.4.57). Permintaan pemilik: tema dikelompokkan agar jendela Tema tidak menumpuk.
   Setiap tema WAJIB masuk tepat satu folder (dijaga test tema-folder). */
export const KATEGORI_TEMA=Object.freeze([
  Object.freeze({id:'pemandangan',nama:'Pemandangan',tema:Object.freeze(['sakura','malam','pantai','angkasa','hutan','danau','pondok','purnama','negeri'])}),
  Object.freeze({id:'edukasi',nama:'Edukasi',tema:Object.freeze(['sekolah','peta','citacita','sains','kimia','matematika','papantulis'])}),
  Object.freeze({id:'abstrak',nama:'Abstrak',tema:Object.freeze(['batik','kibor','coretan','doodle','biruilmu'])}),
  Object.freeze({id:'umum',nama:'Bawaan & Foto Sendiri',tema:Object.freeze([TEMA_BAWAAN,TEMA_SENDIRI])}),
]);
export function kategoriTema(id){return (KATEGORI_TEMA.find(k=>k.tema.includes(id))||KATEGORI_TEMA.at(-1)).id;}
