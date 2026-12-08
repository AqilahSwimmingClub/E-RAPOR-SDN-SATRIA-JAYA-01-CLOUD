/* v1.4.74: data siswa sekolah lain tidak boleh muncul di perangkat yang baru memasang aplikasi.

   Kejadian nyata: tablet yang baru memasang e-Rapor sudah berisi 33 nama siswa kelas 5B milik
   pemilik aplikasi. Penyebabnya android:allowBackup="true": Android menyalin data WebView
   (localStorage berisi seluruh database rapor) ke Google Drive dan memulihkannya otomatis saat
   aplikasi dipasang lagi, atau saat tablet diatur dengan "salin data dari perangkat lama". */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const read=path=>readFileSync(new URL(`../${path}`,import.meta.url),'utf8');

test('Android: backup otomatis & penyalinan antar-perangkat dimatikan untuk seluruh data',()=>{
  const manifest=read('android/app/src/main/AndroidManifest.xml');
  assert.match(manifest,/android:allowBackup="false"/);
  assert.doesNotMatch(manifest,/android:allowBackup="true"/);
  assert.match(manifest,/android:fullBackupContent="@xml\/backup_rules"/);
  assert.match(manifest,/android:dataExtractionRules="@xml\/data_extraction_rules"/);
  const aturan=read('android/app/src/main/res/xml/data_extraction_rules.xml');
  for(const bagian of ['cloud-backup','device-transfer']){
    const isi=aturan.match(new RegExp(`<${bagian}>([\\s\\S]*?)</${bagian}>`))?.[1]||'';
    for(const domain of ['root','file','database','sharedpref','external'])
      assert.match(isi,new RegExp(`<exclude domain="${domain}" path="\\." />`),`${bagian} mengecualikan ${domain}`);
  }
  const lama=read('android/app/src/main/res/xml/backup_rules.xml');
  for(const domain of ['root','file','database','sharedpref','external'])
    assert.match(lama,new RegExp(`<exclude domain="${domain}" path="\\." />`));
});

test('Tidak ada data dummy siswa di repository, dan logo sekolah pertama tidak ikut paket',()=>{
  assert.equal(existsSync(new URL('../design_reference/claude-dummy-data.js',import.meta.url)),false);
  assert.match(read('scripts/build-web.mjs'),/resolve\(projectRoot,'assets','logo-sekolah\.png'\)/);
  if(existsSync(new URL('../dist/index.html',import.meta.url)))
    assert.equal(existsSync(new URL('../dist/assets/logo-sekolah.png',import.meta.url)),false,'dist tanpa logo sekolah pertama');
});
