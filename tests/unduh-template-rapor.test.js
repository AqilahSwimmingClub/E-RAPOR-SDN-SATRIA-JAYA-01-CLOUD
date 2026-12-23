import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root=new URL('../',import.meta.url);
const read=path=>readFileSync(new URL(path,root),'utf8');
function semuaJs(dir){return readdirSync(dir).flatMap(nama=>{const p=join(dir,nama);return statSync(p).isDirectory()?semuaJs(p):p.endsWith('.js')?[p]:[];});}

test('Download Template Nilai Rapor memakai saveFile (berfungsi di Android dan Windows)',()=>{
  const js=read('src/pages/reports.js');
  const fungsi=js.slice(js.indexOf('async function downloadTemplate()'),js.indexOf('async function uploadCsv()'));
  assert.match(fungsi,/await saveFile\(\{/);
  assert.match(fungsi,/reportTemplateXlsx\(session,subjectId\)/,'yang diunduh template Excel berformat, bukan CSV');
  assert.doesNotMatch(fungsi,/createObjectURL/);
  assert.match(js,/data-upload\]'\)\.onclick=uploadCsv/);
  assert.match(js,/await pickFile\(\{accept:'\.csv,\.xlsx,\.xls,text\/csv,text\/comma-separated-values,/,'CSV dan Excel dapat dipilih');
  /* v1.5.19: teks berkas dibaca dulu supaya mapel berkas dapat dikenali, lalu dipratinjau. */
  assert.match(js,/const teks=reportImportText\(file\);/);
  assert.match(js,/previewReportImport\(session,subjectId,teks\)/);
});

test('Tidak ada unduhan blob mentah di luar file-io.js (tidak berfungsi di WebView Android/Electron)',()=>{
  /* fileURLToPath, bukan .pathname: di Windows .pathname menghasilkan '/C:/...' yang tidak dapat dibaca.
     Garis miring juga diseragamkan karena join() memakai '\\' di Windows. */
  const pelanggar=semuaJs(fileURLToPath(new URL('src/',root))).map(p=>p.replace(/\\/g,'/'))
    .filter(p=>!p.endsWith('services/file-io.js'))
    .filter(p=>/createObjectURL|\.download=/.test(readFileSync(p,'utf8')));
  assert.deepEqual(pelanggar,[]);
});
