/* v1.5.41 - menu Transkrip tanpa tombol ganda. Fungsi tetap ada: template & import di menu
   Import Data & Nilai, cetak langsung tampil tanpa tombol Preview. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const baca=p=>readFileSync(new URL(`../${p}`,import.meta.url),'utf8');

test('Import Data & Nilai: satu tombol Download Template, berdampingan dengan Upload File',()=>{
  const s=baca('src/pages/transcript.js');
  assert.equal((s.match(/data-template[ >]/g)||[]).length,1);
  assert.doesNotMatch(s,/data-template-inline/);
  assert.match(s,/data-template>\$\{icon\('download',16\)\} Download Template<\/button><button class="btn btn-primary" data-upload>/);
  assert.match(s,/data:documentImportTemplateBytes\(session,classId\)/);
});

test('Cetak Transkrip: tanpa tombol Preview, Cetak dan Simpan PDF langsung aktif',()=>{
  const s=baca('src/pages/transcript.js');
  assert.doesNotMatch(s,/data-preview/);
  assert.match(s,/if\(!students\.some\(item=>item\.id===studentId\)\)studentId=students\[0\]\.id;\n    previewed=true;/);
});

test('Nomor & Status: tombol Excel ganda diganti tautan ke Import Data & Nilai, isian langsung tetap ada',()=>{
  const s=baca('src/pages/transcript-admin.js');
  assert.doesNotMatch(s,/<button[^>]*data-(template|import)/);
  assert.match(s,/href="#transcript-import"/);
  assert.match(s,/function drawNumbers\(\)/);
});
