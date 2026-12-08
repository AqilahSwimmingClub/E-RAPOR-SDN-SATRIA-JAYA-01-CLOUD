/* METODE PEMBAYARAN RESMI. PERMANEN.

   Berkas ini adalah satu-satunya sumber data pembayaran. Nilainya diberikan langsung oleh
   pemilik aplikasi dan ditulis apa adanya. TIDAK ADA satu pun nomor rekening, nomor GoPay,
   atau kode QRIS yang boleh dikarang, ditebak, atau diisi dengan contoh.

   HARGA LISENSI (v1.4.82). Pemilik aplikasi menetapkan harga seratus lima puluh ribu rupiah per lisensi dan
   meminta harga itu ditampilkan di halaman pembelian. Angkanya ditulis SATU KALI di sini
   (LICENSE_PRICE) lalu diformat; halaman tidak menulis angka sendiri. Bila harga berubah,
   cukup ubah LICENSE_PRICE.

   Berkas gambar QRIS adalah berkas asli milik pemilik aplikasi. Ia TIDAK digambar ulang,
   TIDAK diubah warnanya, TIDAK dipotong, dan TIDAK dibuatkan penggantinya. Berkas itu sudah
   berupa kartu QRIS resmi lengkap - memuat logo QRIS, logo GPN, nama merchant, dan NMID -
   sehingga identitas QRIS memang datang dari berkasnya sendiri, bukan dari hiasan tambahan.

   LOGO METODE. `logo` menunjuk berkas lambang resmi milik penyelenggara. Berkas itu TIDAK
   dibuat sendiri dan TIDAK diambil dari tautan acak: ia harus disimpan sebagai aset lokal
   proyek. Bila berkasnya belum ada, kartu tetap tampil rapi dengan nama metode dan warna
   aksennya - lebih baik tanpa lambang daripada memakai lambang karangan. */

export const PAYMENT_ACCOUNT_NAME='FAHMI DJAWAS';

export const PAYMENT_METHODS=Object.freeze([
  Object.freeze({
    id:'qris',
    label:'QRIS',
    kind:'qris',
    subtitle:'Pindai dari aplikasi bank atau dompet digital mana pun',
    accountName:PAYMENT_ACCOUNT_NAME,
    /* Alamat relatif terhadap MODUL yang menggambarnya (public/beli/), bukan terhadap alamat
       halaman. Lihat catatan panjang di beli.js: inilah yang dulu membuat QRIS rusak di
       produksi ketika halaman dibuka sebagai /beli tanpa garis miring. */
    image:'./assets/qris-fahmi-djawas.jpg',
    imageAlt:'Kartu QRIS resmi atas nama FAHMI DJAWAS, EDUKASI',
    /* Lambang QRIS sudah menjadi bagian dari berkas kartunya, jadi tidak ada berkas lambang
       terpisah untuk metode ini. */
    logo:null,
    brandColor:'#e2231a',
  }),
  Object.freeze({
    id:'gopay',
    label:'GoPay',
    kind:'nomor',
    subtitle:'Kirim ke nomor GoPay berikut',
    accountName:PAYMENT_ACCOUNT_NAME,
    accountNumber:'087776015915',
    /* Berkas lambang resmi yang dikirim pemilik aplikasi, disimpan sebagai aset lokal.
       Latar putihnya dijadikan transparan supaya tidak ada kotak warna ketika dipakai sebagai
       ikon; bentuk, warna, dan perbandingan sisi lambangnya sendiri TIDAK diubah. */
    logo:'./assets/logo-gopay.png',
    logoAlt:'Logo GoPay',
    brandColor:'#00aed6',
  }),
  Object.freeze({
    id:'mandiri',
    label:'Bank Mandiri',
    kind:'rekening',
    subtitle:'Transfer ke rekening berikut',
    accountName:PAYMENT_ACCOUNT_NAME,
    accountNumber:'1560024948665',
    /* Berkas lambang resmi dari pemilik aplikasi. Bidang navy-nya IKUT DIPERTAHANKAN karena
       wordmark "mandiri" berwarna putih - tanpa bidang itu tulisannya hilang di atas kartu
       putih. Yang dibuang hanya kanvas putih di sekelilingnya, sehingga tidak ada kotak putih
       yang tersisa saat lambang ini dipakai sebagai ikon. */
    logo:'./assets/logo-bank-mandiri.png',
    logoAlt:'Logo Bank Mandiri',
    brandColor:'#003d79',
  }),
]);

export const PAYMENT_METHOD_IDS=Object.freeze(PAYMENT_METHODS.map(item=>item.id));

/* Harga satu lisensi dalam rupiah, ditetapkan pemilik aplikasi. */
export const LICENSE_PRICE=150000;
export const LICENSE_PRICE_LABEL=`Rp ${LICENSE_PRICE.toLocaleString('id-ID')}`;

/* Pembayaran tetap dikonfirmasi Developer lewat WhatsApp setelah pesanan masuk. */
export const PAYMENT_AMOUNT_NOTE=`Harga ${LICENSE_PRICE_LABEL} per lisensi. Pembayaran dikonfirmasi langsung oleh Developer melalui WhatsApp setelah pesanan Anda masuk.`;

export const PAYMENT_STEPS=Object.freeze([
  'Isi formulir pemesanan sampai lengkap, lalu tekan Kirim Pesanan. Pesanan Anda tersimpan lebih dulu di server dan Anda menerima Order ID.',
  'Order ID itulah identitas transaksi Anda. Simpan dan sebutkan pada setiap komunikasi berikutnya.',
  'Developer mengonfirmasi nominal dan metode pembayaran melalui WhatsApp.',
  'Lakukan pembayaran memakai salah satu metode di atas, lalu kirimkan bukti pembayarannya.',
  'Setelah pembayaran diverifikasi, License Key resmi diterbitkan dan dikirimkan kepada Anda.',
]);

export function findPaymentMethod(id){
  return PAYMENT_METHODS.find(item=>item.id===String(id||'').toLowerCase())||null;
}

/* --------------------------------------------------------------- Cakupan satu lisensi

   Hanya memuat aturan yang MEMANG sudah berjalan di kode: satu lisensi memberi satu slot
   Android dan satu slot Windows (server/src/licenses.js, DEVICE_SLOTS), dan reset slot hanya
   dapat dilakukan Pemilik. Tidak ada satu pun janji fitur yang belum ada.

   Aplikasi DIJUAL PER GURU. Kalimat "satu lisensi untuk satu sekolah" pernah ada di sini dan
   itu keliru dua arah sekaligus: ia menjanjikan kepada sekolah sesuatu yang tidak diberikan
   kode - seluruh gurunya TIDAK mendapat akses dari satu kunci - sekaligus membuat guru yang
   membeli sendiri mengira ia tidak berhak. Yang dijaga kode adalah jumlah PERANGKAT per
   kunci, dan itulah yang ditulis di sini. */
export const LICENSE_SCOPE=Object.freeze([
  'Satu lisensi berlaku untuk satu pembeli, yaitu satu guru. Dua guru membeli dua lisensi.',
  'Satu lisensi memberi dua slot perangkat sekaligus: satu Android dan satu Windows.',
  'Guru lain yang membuka aplikasi lewat browser dari komputer Windows berlisensi (Server LAN) tidak memakai slot aktivasi.',
  'Aktivasi Android dan Windows berdiri sendiri. Reset perangkat Android tidak menghapus aktivasi Windows, dan sebaliknya.',
  'Pemindahan lisensi ke perangkat lain dilakukan lewat reset slot oleh Developer.',
  'Data akademik sekolah tersimpan di perangkat sekolah sendiri, bukan di server lisensi.',
  'Aplikasi tetap dapat dipakai luring; sambungan internet hanya diperlukan saat aktivasi dan pemeriksaan berkala.',
]);
