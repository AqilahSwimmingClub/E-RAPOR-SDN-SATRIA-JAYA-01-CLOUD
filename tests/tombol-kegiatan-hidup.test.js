import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

/* Tombol pada halaman kegiatan dulu hanya ditentukan sekali saat halaman digambar:
   - Intrakurikuler: mencentang Butir CP tidak menyalakan "Isi Otomatis Semua Siswa", dan
     mengetik deskripsi sendiri tidak menyalakan "Simpan Semua";
   - Kokurikuler & Ekstrakurikuler: mengetik deskripsi sendiri tidak menyalakan "Simpan Semua".
   Guru pada pemakaian pertama tidak dapat menyimpan apa pun. */
const baca=path=>readFileSync(new URL(`../${path}`,import.meta.url),'utf8');

test('Intrakurikuler menyalakan tombol menurut pilihan Butir CP dan draf saat ini',()=>{
  const src=baca('src/pages/intracurricular-input.js');
  assert.match(src,/const segarkanTombol=\(\)=>\{[\s\S]*?\[data-fill-all\][\s\S]*?disabled=!adaButirTerpilih\(\)[\s\S]*?\[data-save-all\][\s\S]*?disabled=draf\.size===0/);
  assert.match(src,/const hitungButir=\(\)=>\{\s*segarkanTombol\(\);/,'mencentang Butir CP menyegarkan tombol');
  assert.match(src,/oninput=event=>\{catatDraf\(event\.target\.value\);segarkanTombol\(\);\}/,'mengetik deskripsi menyegarkan tombol');
});

for(const path of ['src/pages/cocurricular-input.js','src/pages/extracurricular-input.js'])
  test(`${path}: mengetik deskripsi menyalakan Simpan Semua`,()=>{
    assert.match(baca(path),/\[data-description\]'\)\.oninput=event=>\{\s*catatDraf\(event\.target\.value\);[\s\S]{0,160}simpanSemua\.disabled=isian\.size===0/);
  });
