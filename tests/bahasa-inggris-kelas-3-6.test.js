import test from 'node:test';
import assert from 'node:assert/strict';
import { phaseForClassId } from '../src/data/learning-objective-defaults.js';
import { cpBerlaku, cpElements } from '../src/data/curriculum-cp.js';
import { naskahCp } from '../src/data/curriculum-cp-naskah.js';
import { defaultCpButir } from '../src/data/cp-butir-defaults.js';

/* BAHASA INGGRIS BERLAKU DI KELAS 3, 4, 5, DAN 6 (v1.4.21).

   Fase B = kelas III-IV, Fase C = kelas V-VI (Diktum KEEMPAT Kepka BSKAP 046/H/KR/2025).
   Dokumen resmi salah ketik pada judul Bahasa Inggris Fase C ("Kelas III dan IV"); judul di
   aplikasi dibetulkan agar guru kelas 5-6 tidak bingung. */

test('1. Kelas 3-6 memiliki CP, elemen, dan Butir CP Bahasa Inggris; kelas 1-2 tidak',()=>{
  for(const kelas of ['3A','4B','5A','6C']){
    const fase=phaseForClassId(kelas);
    assert.equal(cpBerlaku('bing',fase),true,kelas);
    assert.equal(cpElements('bing',fase).length,3,kelas);
    assert.ok(defaultCpButir('bing',fase).length>0,kelas);
    assert.ok(naskahCp('bing',fase),kelas);
  }
  for(const kelas of ['1A','2B'])assert.equal(cpBerlaku('bing',phaseForClassId(kelas)),false,kelas);
});

test('2. Judul Fase C Bahasa Inggris menyebut kelas V dan VI',()=>{
  const judul=naskahCp('bing','C').split('\n')[0];
  assert.match(judul,/Fase C \(Umumnya untuk Kelas V dan VI/);
  assert.doesNotMatch(judul,/Kelas III dan IV/);
  assert.match(naskahCp('bing','B').split('\n')[0],/Fase B \(Umumnya untuk Kelas III dan IV/);
});
