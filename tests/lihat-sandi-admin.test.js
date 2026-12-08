/* v1.4.76: Buat Password Admin Pertama bisa melihat password yang diketik, dengan syarat dan
   tanda cocok; slogan & lambang daerah bawaan sekolah pertama dihapus dari halaman Masuk. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { periksaSandi, statusCocok, SYARAT_SANDI } from '../src/ui/lihat-sandi.js';

const read=path=>readFileSync(new URL(`../${path}`,import.meta.url),'utf8');

test('Syarat di layar sama dengan aturan password Admin yang sesungguhnya',()=>{
  assert.deepEqual(SYARAT_SANDI.map(s=>s.kunci),['panjang','besar','kecil','angka']);
  assert.deepEqual(periksaSandi('Sekolah2026'),{panjang:true,besar:true,kecil:true,angka:true});
  assert.deepEqual(periksaSandi('abc'),{panjang:false,besar:false,kecil:true,angka:false});
  assert.deepEqual(periksaSandi(undefined),{panjang:false,besar:false,kecil:false,angka:false});
  /* Aturan di auth.js tidak berubah. */
  assert.match(read('src/services/auth.js'),/password\.length<8\|\|!\/\[a-z\]\/\.test\(password\)\|\|!\/\[A-Z\]\/\.test\(password\)\|\|!\/\\d\/\.test\(password\)/);
});

test('Tanda cocok: kosong, sama, atau beda',()=>{
  assert.equal(statusCocok('Abc12345',''),'');
  assert.equal(statusCocok('Abc12345','Abc12345'),'sama');
  assert.equal(statusCocok('Abc12345','Abc12346'),'beda');
});

test('Halaman Buat Password Admin Pertama memasang tombol mata pada kedua kolom',()=>{
  const src=read('src/pages/activation.js');
  assert.match(src,/import \{ pasangLihatSandi, pasangPanduanSandi \} from '\.\.\/ui\/lihat-sandi\.js';/);
  assert.match(src,/pasangLihatSandi\(sandi\);pasangLihatSandi\(ulang\);pasangPanduanSandi\(sandi,ulang\);/);
  /* Penyimpanan password tetap lewat setupFirstAdmin, tidak diubah. */
  assert.match(src,/const result=await setupFirstAdmin\(password\);/);
  assert.match(read('sw.js'),/'\.\/src\/ui\/lihat-sandi\.js'/);
  assert.match(read('package.json'),/node --check src\/ui\/lihat-sandi\.js/);
});

test('Halaman Masuk tanpa slogan dan tanpa lambang daerah bawaan',()=>{
  const login=read('src/pages/login.js');
  assert.equal(login.includes('Berkarakter'),false);
  assert.equal(login.includes('logo-kabupaten-bekasi'),false);
  assert.match(login,/\$\{regionLogo\?`<img class="login-crest login-crest-upload"/);
  /* Tanggal cetak rapor tanpa kota: titik-titik, bukan "Bekasi". */
  assert.equal(read('src/pages/print.js').includes("settings.city||'Bekasi'"),false);
});
