/* Folder tema (v1.4.57): tema dikelompokkan (Pemandangan, Edukasi, Abstrak, Bawaan & Foto Sendiri)
   supaya jendela Tema tidak menumpuk. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DAFTAR_TEMA, KATEGORI_TEMA, TEMA_BAWAAN, TEMA_SENDIRI, kategoriTema } from '../src/data/themes.js';

const read=p=>readFileSync(new URL(`../${p}`,import.meta.url),'utf8');

test('A. empat folder dengan nama yang diminta',()=>{
  assert.deepEqual(KATEGORI_TEMA.map(k=>k.nama),['Pemandangan','Edukasi','Abstrak','Bawaan & Foto Sendiri']);
  for(const k of KATEGORI_TEMA)assert.ok(k.tema.length>0,k.id);
});

test('B. setiap tema masuk TEPAT satu folder, tidak ada id folder yang salah ketik',()=>{
  const semua=KATEGORI_TEMA.flatMap(k=>k.tema);
  assert.equal(new Set(semua).size,semua.length,'tidak ada tema di dua folder');
  assert.deepEqual([...semua].sort(),DAFTAR_TEMA.map(t=>t.id).sort(),'semua tema punya folder');
});

test('C. folder awal = folder tema yang sedang dipakai',()=>{
  assert.equal(kategoriTema('sakura'),'pemandangan');
  assert.equal(kategoriTema('kimia'),'edukasi');
  assert.equal(kategoriTema('batik'),'abstrak');
  assert.equal(kategoriTema(TEMA_BAWAAN),'umum');
  assert.equal(kategoriTema(TEMA_SENDIRI),'umum');
  assert.equal(kategoriTema('tidak-ada'),'umum');
});

test('D. jendela Tema hanya menampilkan isi folder yang dibuka',()=>{
  const ui=read('src/ui/theme-picker.js');
  assert.match(ui,/let folder=kategoriTema\(pref\.id\);/);
  assert.match(ui,/daftar\.innerHTML=DAFTAR_TEMA\.filter\(tema=>isi\.includes\(tema\.id\)\)/);
  assert.match(ui,/data-folder-tema="\$\{kategori\.id\}" aria-pressed="\$\{kategori\.id===folder\}"/);
  assert.ok(!/daftar\.innerHTML=DAFTAR_TEMA\.map/.test(ui),'tidak lagi menampilkan semua tema sekaligus');
  const css=read('src/styles/tema.css');
  assert.match(css,/\.baris-folder-tema\{display:grid;grid-template-columns:repeat\(4,minmax\(0,1fr\)\)/);
});
