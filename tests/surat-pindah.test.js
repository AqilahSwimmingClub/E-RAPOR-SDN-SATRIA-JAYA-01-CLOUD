/* v1.5.30: Pelengkap Rapor > tab Surat Pindah. Blanko "Keterangan Pindah Sekolah" KELUAR dan
   MASUK mengikuti lembar rapor cetak sekolah (permintaan pemilik, dengan contoh foto). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { suratPindahKeluarHtml, suratPindahMasukHtml } from '../src/pages/print.js';

const hitung=(teks,pola)=>(teks.match(pola)||[]).length;

test('A: tab Surat Pindah ada di Pelengkap Rapor, di antara Perlengkapan dan Kelengkapan Rapor',()=>{
  const sumber=readFileSync(new URL('../src/pages/print.js',import.meta.url),'utf8');
  assert.match(sumber,/\['equipment','Perlengkapan'\],\['transfer','Surat Pindah'\],\['completeness','Kelengkapan Rapor'\]/);
  assert.match(sumber,/if\(tab==='transfer'\)\{drawTransfer\(\);/);
  assert.match(readFileSync(new URL('../src/ui/panduan-menu.js',import.meta.url),'utf8'),/Surat Pindah/);
});

test('B: lembar KELUAR - judul, nama, 4 kolom sesuai contoh, 3 baris dengan tanda tangan Kepala Sekolah & Orang Tua/Wali',()=>{
  const html=suratPindahKeluarHtml('Andi Saputra');
  assert.match(html,/KETERANGAN PINDAH SEKOLAH/);
  assert.match(html,/Nama Peserta Didik<\/span><span>:<\/span><span class="sp-nama-isi">Andi Saputra</);
  assert.match(html,/<th colspan="4">KELUAR<\/th>/);
  for(const kolom of ['Tanggal','Kelas yang ditinggalkan','Sebab-sebab Keluar atau Atas Permintaan (Tertulis)','Tanda Tangan Kepala Sekolah, Stempel Sekolah, dan Tanda Tangan Orang Tua/Wali'])
    assert.ok(html.includes(`<th>${kolom}</th>`),kolom);
  assert.equal(hitung(html,/<tbody>.*?<\/tbody>/s)&&hitung(html.split('<tbody>')[1],/<tr>/g),3);
  assert.equal(hitung(html,/<span>Kepala Sekolah,<\/span>/g),3);
  assert.equal(hitung(html,/Orang Tua\/Wali,/g),3);
  assert.equal(hitung(html,/NIP\./g),3);
});

test('C: lembar MASUK - kolom NO, 3 blok berisi 5 isian (4a Tanggal, 4b Di Kelas), tanda tangan Kepala Sekolah',()=>{
  const html=suratPindahMasukHtml('Andi Saputra');
  assert.match(html,/<th>NO<\/th><th colspan="3">MASUK<\/th>/);
  for(const label of ['Nama Siswa','Nomor Induk','Nama Sekolah','Masuk di Sekolah ini:','a. Tanggal','b. Di Kelas','Tahun Pelajaran'])
    assert.equal(hitung(html,new RegExp(`<span>${label.replace('.','\\.')}</span>`,'g')),3,label);
  assert.equal(hitung(html,/<span>Kepala Sekolah,<\/span>/g),3);
  assert.equal(hitung(html,/Orang Tua\/Wali/g),0,'lembar MASUK hanya ditandatangani Kepala Sekolah');
  /* 6 garis isian per blok (baris "Masuk di Sekolah ini:" tanpa garis). */
  assert.equal(hitung(html,/class="sp-isi"/g),18);
});

test('D: Blanko - nama kosong berupa titik-titik; nama siswa di-escape',()=>{
  for(const html of [suratPindahKeluarHtml(''),suratPindahMasukHtml('  ')])
    assert.match(html,/<span class="sp-nama-isi">\.{20,}<\/span>/);
  assert.match(suratPindahKeluarHtml('<b>Budi</b>'),/&lt;b&gt;Budi&lt;\/b&gt;/);
});

test('E: gaya cetak tersedia dan Perlengkapan lama tetap utuh',()=>{
  const css=readFileSync(new URL('../src/styles/app.css',import.meta.url),'utf8');
  assert.match(css,/\.sp-keluar tbody td\{height:74mm\}/);
  const sumber=readFileSync(new URL('../src/pages/print.js',import.meta.url),'utf8');
  assert.match(sumber,/\$\{transferOutSheet\(doc\)\}\$\{transferInSheet\(doc\)\}/,'lembar pindah di tab Perlengkapan tidak dihapus');
});
