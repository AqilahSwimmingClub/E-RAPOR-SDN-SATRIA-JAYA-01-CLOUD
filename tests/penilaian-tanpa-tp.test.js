import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

/* HALAMAN PENILAIAN TIDAK LAGI MENAMPILKAN TUJUAN PEMBELAJARAN (v1.4.45).

   Pemilik membandingkan aplikasi dengan Keputusan Kepala BSKAP Nomor 046/H/KR/2025: CP-nya
   sesuai, tetapi TP yang tampil di Penilaian tidak. Kotak itu peninggalan masa TP - menunjuk
   menu Tujuan Pembelajaran yang sudah tidak ada, dan isinya tidak dipakai nilai maupun
   deskripsi rapor. Yang tampil kini hanya Butir CP. */

const halaman=readFileSync(new URL('../src/pages/assessment.js',import.meta.url),'utf8');
const kode=halaman.replace(/\/\*[\s\S]*?\*\//g,'');

test('A. Tidak ada kotak, tombol, maupun pesan Tujuan Pembelajaran di Penilaian',()=>{
  for(const pola of [/data-objectives/,/data-view-tp/,/Tujuan Pembelajaran/,/TP aktif/,/listActiveObjectives/,/objective-reference/])
    assert.equal(pola.test(kode),false,String(pola));
});

test('B. Penilaian tetap memakai Butir CP yang dinilai',()=>{
  assert.match(kode,/Butir CP yang Dinilai/);
  assert.match(kode,/drawButir\(\)/);
});
