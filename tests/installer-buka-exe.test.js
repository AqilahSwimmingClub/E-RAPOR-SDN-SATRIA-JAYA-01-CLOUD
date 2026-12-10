/* v1.5.3 - laporan pemilik: tepat setelah memasang muncul "This file does not have an app
   associated with it" untuk ...\Start Menu\Programs\e-Rapor.lnk. Installer bawaan
   electron-builder membuka aplikasi lewat shortcut; pada Windows yang pengaturan .lnk-nya
   rusak itu gagal. Installer kini membuka .exe-nya langsung. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read=p=>readFileSync(new URL(`../${p}`,import.meta.url),'utf8');

test('installer memuat build/installer.nsh',()=>{
  assert.match(read('electron-builder.yml'),/\n  include: build\/installer\.nsh\n/);
});

test('aplikasi dibuka dari .exe, bukan dari shortcut .lnk',()=>{
  const nsh=read('build/installer.nsh');
  assert.match(nsh,/!macro customInstall\s+StrCpy \$launchLink "\$INSTDIR\\\$\{APP_EXECUTABLE_FILENAME\}"\s+!macroend/);
  assert.equal(/\.lnk"/.test(nsh.replace(/^;.*$/gm,'')),false,'tidak ada jalur .lnk');
});

test('shortcut Desktop dan Start Menu tetap dibuat, identitas installer tidak berubah',()=>{
  const y=read('electron-builder.yml');
  for(const baris of ['createDesktopShortcut: true','createStartMenuShortcut: true','runAfterFinish: true','oneClick: true','guid: 9a3f0d21-6c4b-5e88-9d17-2f6a1b7c4e30','appId: id.sch.sdn.satriajaya01.erapor'])
    assert.ok(y.includes(baris),baris);
});
