import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { adaBerkasMasuk, ambilBerkasMasuk, periksaBerkasMasuk, sidikBerkas } from '../src/services/berkas-masuk.js';

const baca=(p)=>readFileSync(new URL(`../${p}`,import.meta.url),'utf8');

test('A: berkas dari NativeFileIO.ambilBerkasMasuk diubah ke bentuk pickFile dan hanya diambil sekali',()=>{
  const isi=new TextEncoder().encode('No,Nama Siswa,NIS\n1,Ani,001\n');
  let antrean=JSON.stringify({name:'nilai_mtk.xlsx',lastModified:1765000000000,base64:Buffer.from(isi).toString('base64')});
  const native={ambilBerkasMasuk(){const x=antrean;antrean='';return x;}};
  assert.equal(periksaBerkasMasuk(native),true);
  assert.equal(adaBerkasMasuk(),true);
  const berkas=ambilBerkasMasuk();
  assert.equal(berkas.name,'nilai_mtk.xlsx');
  assert.equal(berkas.lastModified,1765000000000);
  assert.deepEqual([...berkas.bytes],[...isi]);
  assert.equal(berkas.arrayBuffer.byteLength,isi.length);
  assert.match(berkas.text,/Nama Siswa/);
  assert.equal(adaBerkasMasuk(),false);
  assert.equal(ambilBerkasMasuk(),null);
  assert.equal(periksaBerkasMasuk(native),false);
});

test('B: tanpa jembatan native, JSON rusak, atau berkas kosong tidak ada berkas masuk',()=>{
  assert.equal(periksaBerkasMasuk(undefined),false);
  assert.equal(periksaBerkasMasuk({ambilBerkasMasuk:()=>'{rusak'}),false);
  assert.equal(periksaBerkasMasuk({ambilBerkasMasuk:()=>JSON.stringify({name:'a.xlsx',base64:''})}),false);
  assert.equal(periksaBerkasMasuk({ambilBerkasMasuk:()=>{throw new Error('x');}}),false);
  assert.equal(adaBerkasMasuk(),false);
});

test('C: sidik berkas berbeda untuk isi berbeda walau nama sama',()=>{
  const kosong=sidikBerkas({name:'t.xlsx',bytes:new Uint8Array([1,2,3])});
  const terisi=sidikBerkas({name:'t.xlsx',bytes:new Uint8Array([1,2,4])});
  assert.match(kosong,/^3 B · kode [0-9A-F]{8}$/);
  assert.notEqual(kosong,terisi);
  assert.equal(sidikBerkas({text:'abc'}),sidikBerkas({bytes:new TextEncoder().encode('abc')}));
  assert.match(sidikBerkas({bytes:new Uint8Array(2048)}),/^2 KB · kode /);
  assert.equal(sidikBerkas(null),'');
});

test('D: Android mendaftarkan "Buka dengan" dan "Bagikan" untuk Excel/CSV dan jembatannya tanpa evaluateJavascript',()=>{
  const manifest=baca('android/app/src/main/AndroidManifest.xml');
  assert.match(manifest,/android\.intent\.action\.VIEW/);
  assert.match(manifest,/android\.intent\.action\.SEND"/);
  assert.match(manifest,/application\/vnd\.openxmlformats-officedocument\.spreadsheetml\.sheet/);
  assert.match(manifest,/application\/vnd\.ms-excel/);
  assert.match(manifest,/text\/csv/);
  const java=baca('android/app/src/main/java/id/sch/sdn/satriajaya01/erapor/MainActivity.java');
  assert.match(java,/protected void onNewIntent\(Intent intent\)/);
  assert.match(java,/@JavascriptInterface\s+public String ambilBerkasMasuk\(\)/);
  assert.match(java,/PENANDA_BERKAS/);
  assert.doesNotMatch(java,/evaluateJavascript/);
});

test('E: halaman Import memproses berkas masuk dan aplikasi memantaunya',()=>{
  const reports=baca('src/pages/reports.js');
  assert.match(reports,/if\(adaBerkasMasuk\(\)\)prosesBerkas\(ambilBerkasMasuk\(\)\);/);
  assert.match(reports,/function prosesBerkas\(file\)/);
  assert.match(reports,/data-sidik-berkas/);
  const app=baca('src/app.js');
  assert.match(app,/pantauBerkasMasuk\(berkasDatang\)/);
  assert.match(app,/navigate\('report-import'\)/);
  assert.match(baca('sw.js'),/'\.\/src\/services\/berkas-masuk\.js'/);
});
