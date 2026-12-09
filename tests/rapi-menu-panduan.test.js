import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PANDUAN_MENU } from '../src/ui/panduan-menu.js';
import { ASSESSMENT_TYPES } from '../src/services/assessment.js';
import { flattenNavigation } from '../src/data/navigation.js';

const baca=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('Penilaian Harian berganti nama menjadi Penilaian Kehadiran (id tetap "daily")',()=>{
  const daily=ASSESSMENT_TYPES.find(item=>item.id==='daily');
  assert.equal(daily.label,'Penilaian Kehadiran');
  assert.ok(!ASSESSMENT_TYPES.some(item=>item.label==='Penilaian Harian'));
});

test('Kokurikuler: pilihan "Ketik kegiatan sendiri" ada paling atas daftar kegiatan',()=>{
  const src=baca('src/pages/cocurricular-input.js');
  const posisiKetik=src.indexOf('Ketik kegiatan sendiri',src.indexOf('data-activity>'));
  const posisiDaftar=src.indexOf('choices.map',src.indexOf('data-activity>'));
  assert.ok(posisiKetik>0&&posisiDaftar>0&&posisiKetik<posisiDaftar,'opsi ketik sendiri harus sebelum daftar kegiatan');
});

test('Setiap menu kerja guru punya panduan singkat yang dipasang di layout',()=>{
  const ruteGuru=flattenNavigation('teacher').map(item=>item.route??item.id);
  for(const route of ['student-update','objectives','weights','assessment','attitudes','intracurricular-input','cocurricular-input','extra-input','attendance','report-input','report-import','homeroom-note','promotion-input','print-report','print-supplement','print-ledger']){
    assert.ok(Array.isArray(PANDUAN_MENU[route])&&PANDUAN_MENU[route].length>=2,route);
    assert.ok(ruteGuru.includes(route),route+' harus rute guru');
  }
  assert.match(baca('src/ui/layout.js'),/pasangPanduanMenu\(content,route,session\)/);
  assert.match(baca('sw.js'),/'\.\/src\/ui\/panduan-menu\.js'/);
  assert.match(baca('src/styles/app.css'),/@media print\{\.panduan-menu\{display:none!important\}\}/);
});
