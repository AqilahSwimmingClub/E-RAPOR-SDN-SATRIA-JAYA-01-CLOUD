import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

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
  assert.match(js,/previewReportImport\(session,subjectId,reportImportText\(file\)\)/);
});

test('Tidak ada unduhan blob mentah di luar file-io.js (tidak berfungsi di WebView Android/Electron)',()=>{
  const pelanggar=semuaJs(new URL('src/',root).pathname)
    .filter(p=>!p.endsWith('services/file-io.js'))
    .filter(p=>/createObjectURL|\.download=/.test(readFileSync(p,'utf8')));
  assert.deepEqual(pelanggar,[]);
});
