import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bisaBukaPengaturanPrinter, bukaPengaturanPrinter, LANGKAH_PRINTER, petunjukPilihPrinter,
  platformCetak, printCurrentDocument } from '../src/services/print-service.js';

/* CETAK LANGSUNG KE PRINTER (v1.4.24).

   Keluhan pemilik: saat Cetak, yang muncul hanya "Simpan sebagai PDF", printer tidak terbaca.
   Tombol Cetak memang membuka dialog cetak perangkat (tidak mengunduh). Printer muncul di sana
   bila perangkat mengenalnya; aplikasi kini memandu guru dan, di Android, membuka langsung
   pengaturan Pencetakan. */

function bersihkan(){delete globalThis.NativePrint;delete globalThis.desktopBridge;}
test.afterEach(bersihkan);

test('1. Cetak di Android memanggil dialog cetak sistem, bukan unduhan',async()=>{
  let dipanggil=null;
  globalThis.NativePrint={printCurrentDocument:t=>{dipanggil=t;},openPrinterSettings:()=>'OK'};
  const hasil=await printCurrentDocument({title:'Rapor Andi'});
  assert.equal(dipanggil,'Rapor Andi');assert.equal(hasil.platform,'android');
  assert.equal(platformCetak(),'android');
});

test('2. Tombol Buka Pengaturan Printer hanya tersedia di APK yang mendukungnya',()=>{
  assert.equal(bisaBukaPengaturanPrinter(),false);
  assert.equal(bukaPengaturanPrinter(),false);
  globalThis.NativePrint={printCurrentDocument(){},openPrinterSettings:()=>'OK'};
  assert.equal(bisaBukaPengaturanPrinter(),true);
  assert.equal(bukaPengaturanPrinter(),true);
  globalThis.NativePrint.openPrinterSettings=()=>'GAGAL:x';
  assert.equal(bukaPengaturanPrinter(),false);
});

test('3. Petunjuk memilih printer sesuai perangkat',()=>{
  globalThis.NativePrint={printCurrentDocument(){}};
  assert.match(petunjukPilihPrinter(),/ketuk tulisan "Simpan sebagai PDF".*pilih printer/);
  bersihkan();
  assert.match(petunjukPilihPrinter(),/Tujuan.*Destination.*nama printer/);
  for(const jenis of ['android','windows','ios'])assert.ok(LANGKAH_PRINTER[jenis].length>=2);
  assert.match(LANGKAH_PRINTER.android.join(' '),/Default Print Service|Mopria/);
});

test('4. APK menyediakan openPrinterSettings ke pengaturan Pencetakan Android',()=>{
  const java=readFileSync(new URL('../android/app/src/main/java/id/sch/sdn/satriajaya01/erapor/MainActivity.java',import.meta.url),'utf8');
  assert.match(java,/@JavascriptInterface public String openPrinterSettings\(\)/);
  assert.match(java,/Settings\.ACTION_PRINT_SETTINGS/);
  assert.match(java,/createPrintDocumentAdapter/);
});

test('5. Halaman cetak punya tombol "Printer tidak muncul?" dan petunjuk saat Cetak',()=>{
  const page=readFileSync(new URL('../src/pages/print.js',import.meta.url),'utf8');
  assert.ok((page.match(/data-printer-help>Printer tidak muncul\?/g)||[]).length>=2);
  assert.match(page,/if\(!savePdf&&!isDesktop\(\)\)toast\(petunjukPilihPrinter\(\)\)/);
});
