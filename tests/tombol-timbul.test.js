/* Tombol timbul + kilau teknologi saat diklik (v1.4.61). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LAMA_KILAU_MS, PEMILIH_TOMBOL_TEK, pasangKilauTombol } from '../src/ui/tombol-tek.js';

const read=p=>readFileSync(new URL(`../${p}`,import.meta.url),'utf8');
const css=read('src/styles/tema.css');
const bagian=css.slice(css.indexOf('Tombol timbul + kilau teknologi'));

test('A. kilau dipasang sebentar saat ditekan, lalu dilepas; tombol nonaktif diabaikan',async()=>{
  let dengar=null;
  const doc={addEventListener:(jenis,fn,opsi)=>{assert.equal(jenis,'pointerdown');assert.equal(opsi.passive,true);dengar=fn;}};
  assert.equal(pasangKilauTombol(doc),true);
  assert.equal(pasangKilauTombol(doc),false,'hanya satu pendengar');
  const kelas=new Set();
  const tombol={disabled:false,offsetWidth:10,classList:{add:k=>kelas.add(k),remove:k=>kelas.delete(k)}};
  dengar({target:{closest:p=>{assert.equal(p,PEMILIH_TOMBOL_TEK);return tombol;}}});
  assert.ok(kelas.has('tek-klik'));
  await new Promise(r=>setTimeout(r,LAMA_KILAU_MS+50));
  assert.ok(!kelas.has('tek-klik'));
  tombol.disabled=true;dengar({target:{closest:()=>tombol}});
  assert.ok(!kelas.has('tek-klik'));
  dengar({target:{closest:()=>null}});
});

test('B. lapisan timbul di bawah tulisan dan berprioritas nol (tidak menggeser tata letak)',()=>{
  assert.match(bagian,/:where\(\.btn,\.tab,\.role-btn,\.nav-item/);
  assert.match(bagian,/isolation:isolate/);
  assert.match(bagian,/::before\{\s*content:"";position:absolute;inset:0;z-index:-1;border-radius:inherit;pointer-events:none/);
});

test('C. warna cahaya mengikuti tema, menghormati pengurangan gerak, tidak ikut tercetak',()=>{
  assert.match(bagian,/--tek:var\(--t-aktif,/);
  assert.match(bagian,/@media \(prefers-reduced-motion:reduce\)/);
  assert.match(bagian,/@media print\{\.tek-klik::after\{display:none\}\}/);
});

test('D. dipasang sekali oleh app.js dan ikut cache offline',()=>{
  assert.equal((read('src/app.js').match(/pasangKilauTombol\(\)/g)||[]).length,1);
  assert.match(read('sw.js'),/'\.\/src\/ui\/tombol-tek\.js'/);
});

test('E. v1.4.62: SEMUA tombol menu navigasi timbul, bukan hanya yang aktif',()=>{
  assert.match(bagian,/:where\(\.btn,\.tab,\.role-btn,\.alur-item,\.folder-tema,\.kartu-gaya-dashboard,\.pilihan-tema,\.nav-item,\.nav-group-toggle,[^)]*\)::before\{/);
  assert.match(bagian,/:where\(\.nav-item:not\(\.active\),\.nav-group-toggle:not\(\.active\)[^)]*\)::before\{/);
});

test('F. v1.4.66: semua yang bisa diklik ikut timbul, termasuk di halaman Masuk',()=>{
  const daftar=bagian.match(/:where\(([^)]*)\)::before\{\s*content:"";position:absolute;inset:0;z-index:-1/)[1].split(',');
  for(const kelas of ['.login-submit','.login-ghost','.login-link','.password-toggle','.tombol-tema','.mobile-menu',
    '.admin-class-status','.completion-subject','.handover-row','.objective-reference-item'])
    {assert.ok(daftar.includes(kelas),`${kelas} belum timbul`);assert.ok(PEMILIH_TOMBOL_TEK.split(',').includes(kelas),`${kelas} belum berkilau`);}
  assert.match(bagian,/:where\(\.login-field\)::before\{content:"";position:absolute;inset:0;z-index:-1/,'kotak isian halaman Masuk');
  assert.match(bagian,/:where\(\.switch\)::before\{/,'sakelar ON');
  assert.match(bagian,/:where\(input\[type="checkbox"\],input\[type="radio"\]\)\{filter:drop-shadow/,'kotak centang');
  assert.match(bagian,/::file-selector-button\{/,'tombol pilih file');
  assert.match(bagian,/:where\(\.input:not\(\.login-shell \.input\)/,'kotak isian & pilihan di aplikasi');
});
