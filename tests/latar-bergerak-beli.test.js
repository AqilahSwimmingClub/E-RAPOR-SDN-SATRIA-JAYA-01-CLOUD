/* v1.5.44 - Latar bergerak halaman toko Djawas Tech (/beli). Yang dijaga: lapisan latar hanya
   hiasan (di belakang isi, tidak bisa diklik, tidak dibaca pembaca layar), gerak berhenti bila
   perangkat meminta "kurangi gerakan", tidak ikut tercetak, dan gerak memakai transform saja. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const baca=jalur=>readFileSync(new URL(`../${jalur}`,import.meta.url),'utf8');
const html=baca('public/beli/index.html');
const css=baca('public/beli/beli.css');
const js=baca('public/beli/tampilan.js');
const bagian=css.slice(css.indexOf('LATAR BERGERAK (v1.5.44)'));

test('A. Lapisan latar ada tepat satu, langsung di awal body, dan tersembunyi dari pembaca layar',()=>{
  assert.equal(html.match(/class="latar-gerak"/g).length,1);
  assert.match(html,/<body>\s*(<!--[\s\S]*?-->\s*)?<div class="latar-gerak" aria-hidden="true">/);
});

test('B. Latar di belakang seluruh isi dan tidak menghalangi klik',()=>{
  assert.match(bagian,/\.latar-gerak\{position:fixed;inset:0;z-index:-1;overflow:hidden;pointer-events:none/);
  assert.match(bagian,/body\{background:transparent\}/,'body transparan supaya lapisan latar terlihat');
});

test('C. Gerak berhenti saat "kurangi gerakan" dan latar tidak ikut tercetak',()=>{
  assert.match(bagian,/@media\(prefers-reduced-motion:reduce\)\{\s*\.lg-awan,\.lg-debu,\.lg-kilau\{animation:none!important\}/);
  assert.match(bagian,/@media print\{\.latar-gerak\{display:none\}\}/);
});

test('D. Animasi latar hanya memakai transform (ringan di HP)',()=>{
  const bingkai=[...bagian.matchAll(/@keyframes lg-[a-z0-9-]+\{([\s\S]*?\})\}/g)].map(m=>m[1]);
  assert.ok(bingkai.length>=7);
  for(const isi of bingkai)for(const [,prop] of isi.matchAll(/([a-z-]+):/g))assert.equal(prop,'transform',`hanya transform di keyframes: ${isi}`);
});

test('E. Efek ikut tetikus hanya untuk tetikus dan tidak aktif saat kurangi gerakan',()=>{
  assert.match(js,/if\(latarIkut&&!geraklambat&&globalThis\.matchMedia\?\.\('\(pointer: fine\)'\)\?\.matches\)/);
  assert.match(js,/\{passive:true\}/);
});
