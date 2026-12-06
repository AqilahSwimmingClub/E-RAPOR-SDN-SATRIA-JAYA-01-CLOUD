import { APP_NAME } from '../data/app-identity.js';
import { aturKakiRapor, aturKakiRaporAndroid, pasangKakiRaporSaatCetak } from './kaki-rapor.js';
/* Preview dokumen selalu tersedia DI DALAM aplikasi sebelum dialog cetak perangkat dibuka.
   Electron/Chromium memang tidak menyertakan print preview bawaan, sehingga dialog Windows
   menampilkan "This app doesn't support print preview". Preview palsu tidak dibuat; alurnya
   dibalik menjadi: dokumen tampil di aplikasi, guru memeriksa, baru dialog cetak dibuka. */
export function isDesktop(){return Boolean(globalThis.desktopBridge?.printCurrent);}

/* Menggulirkan dokumen ke layar sehingga yang akan dicetak benar-benar terlihat lebih dulu. */
export function showDocumentPreview(){
  const sheet=globalThis.document?.querySelector('.document-sheet');
  if(!sheet)return false;
  sheet.scrollIntoView({behavior:'smooth',block:'start'});
  return true;
}

/* ORIENTASI KERTAS YANG SEDANG DIMINTA HALAMAN (v1.4.28).
   Halaman Cetak menulis @page (mis. "A4 landscape" untuk Leger) ke <style id=erapor-print-page-size>.
   Browser dan Windows mematuhinya, tetapi dialog cetak Android dibuka dengan atribut kertasnya
   sendiri dan selalu mulai dari potret - Leger lalu tercetak potret dan tabelnya terpotong.
   Orientasi ini karena itu diteruskan juga ke Android. */
export const ID_GAYA_HALAMAN_CETAK='erapor-print-page-size';
export function orientasiCetak(){
  const teks=globalThis.document?.getElementById?.(ID_GAYA_HALAMAN_CETAK)?.textContent||'';
  return /\blandscape\b/.test(teks)?'landscape':'portrait';
}

export function printCurrentDocument({title=APP_NAME,savePdf=false}={}){
  /* Garis kaki rapor diturunkan ke dasar halaman terakhir tiap siswa (v1.4.49). */
  /* Di Android margin printer baru diketahui setelah dialog terbuka; dialog lalu menghitung
     ulang lewat eRaporAturKakiRapor (v1.4.50). */
  try{if(globalThis.NativePrint)aturKakiRaporAndroid();else aturKakiRapor();}catch{/* posisi lama tetap dipakai */}
  if(globalThis.desktopBridge?.printCurrent){
    /* Simpan PDF memakai printToPDF Electron; Cetak membuka dialog perangkat setelah
       dokumennya lebih dulu ditampilkan di aplikasi. */
    if(!savePdf)showDocumentPreview();
    return globalThis.desktopBridge.printCurrent({title,savePdf});
  }
  /* APK baru punya printDocument(judul, orientasi); APK lama hanya printCurrentDocument(judul). */
  if(typeof globalThis.NativePrint?.printDocument==='function'){
    const orientation=orientasiCetak();
    globalThis.NativePrint.printDocument(title,orientation);
    return Promise.resolve({platform:'android',requested:true,orientation});
  }
  if(globalThis.NativePrint?.printCurrentDocument){globalThis.NativePrint.printCurrentDocument(title);return Promise.resolve({platform:'android',requested:true});}
  globalThis.print();return Promise.resolve({platform:'web',requested:true,savePdf});
}
/* PRINTER LANGSUNG DARI APLIKASI (v1.4.24).

   Tombol Cetak tidak pernah mengunduh berkas: ia membuka dialog cetak bawaan perangkat, yang
   menampilkan printer yang sudah dikenal perangkat itu. Di Android tujuan bawaan dialog selalu
   "Simpan sebagai PDF"; printer baru muncul bila layanan cetak (Default Print Service, Mopria,
   atau plugin HP/Epson/Canon/Brother) aktif dan printer satu jaringan Wi-Fi. Aplikasi tidak dapat
   - dan tidak boleh - membaca printer sendiri, jadi aplikasi membantu guru sampai ke sana. */
export function platformCetak(){
  if(globalThis.desktopBridge?.printCurrent)return 'windows-app';
  if(globalThis.NativePrint?.printCurrentDocument)return 'android';
  const ua=String(globalThis.navigator?.userAgent||'');
  if(/Android/i.test(ua))return 'android-browser';
  if(/iPhone|iPad|iPod|Macintosh.*Mobile/i.test(ua))return 'ios';
  return 'browser';
}
export function bisaBukaPengaturanPrinter(){return typeof globalThis.NativePrint?.openPrinterSettings==='function';}
export function bukaPengaturanPrinter(){
  if(!bisaBukaPengaturanPrinter())return false;
  try{return String(globalThis.NativePrint.openPrinterSettings())==='OK';}catch{return false;}
}
export function petunjukPilihPrinter(){
  const p=platformCetak();
  if(p==='android'||p==='android-browser')return 'Di dialog cetak, ketuk tulisan "Simpan sebagai PDF" di bagian atas, lalu pilih printer Anda (atau "Semua printer"). Tidak ada printer? Tekan "Printer tidak muncul?".';
  if(p==='ios')return 'Di dialog cetak, ketuk "Printer" lalu pilih printer AirPrint Anda.';
  return 'Di dialog cetak, ubah "Tujuan"/"Destination" dari "Simpan sebagai PDF" ke nama printer Anda.';
}
export const LANGKAH_PRINTER=Object.freeze({
  android:[
    'Nyalakan printer dan sambungkan ke Wi-Fi yang SAMA dengan tablet/HP (printer USB: pakai kabel OTG).',
    'Tekan "Buka Pengaturan Printer" di bawah, lalu aktifkan "Layanan Cetak Default" / "Default Print Service" atau "Mopria Print Service".',
    'Bila printer belum muncul, pasang plugin merek printer dari Play Store (HP Smart / HP Print Service Plugin, Epson Print Enabler, Canon Print Service, Brother Print Service Plugin), lalu aktifkan di pengaturan yang sama.',
    'Kembali ke e-Rapor, tekan Cetak, ketuk "Simpan sebagai PDF" di atas dialog, lalu pilih printer Anda.',
  ],
  windows:[
    'Pastikan printer sudah terpasang di Windows: Settings > Bluetooth & devices > Printers & scanners (atau Control Panel > Devices and Printers) dan bisa mencetak halaman uji.',
    'Di e-Rapor tekan Cetak. Pada dialog cetak, ubah "Tujuan"/"Destination" dari "Simpan sebagai PDF" ke nama printer (pilih "Lihat selengkapnya…" bila tidak terlihat).',
    'Atur ukuran kertas (A4/F4) sesuai Pengaturan Cetak e-Rapor, lalu tekan Cetak.',
  ],
  ios:[
    'Pastikan printer mendukung AirPrint dan satu Wi-Fi dengan iPhone/iPad.',
    'Tekan Cetak, ketuk "Printer", pilih printer, lalu Cetak.',
  ],
});
pasangKakiRaporSaatCetak();
export const PrintService=Object.freeze({printCurrentDocument,showDocumentPreview,isDesktop,platformCetak,bukaPengaturanPrinter,petunjukPilihPrinter});
