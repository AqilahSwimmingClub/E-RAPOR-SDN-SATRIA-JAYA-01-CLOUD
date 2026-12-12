/* v1.5.7: DapodikInti.java (inti Dapodik untuk Android) dikompilasi dan dijalankan dengan JDK
   biasa terhadap server Dapodik tiruan. Dilewati bila javac tidak tersedia. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root=fileURLToPath(new URL('..',import.meta.url));
const adaJava=spawnSync('javac',['-version']).status===0;

test('DapodikInti.java: token tersandi, alamat dibatasi, token disisipkan native',{skip:adaJava?false:'javac tidak tersedia'},()=>{
  const keluar=mkdtempSync(join(tmpdir(),'dapodik-java-'));
  execFileSync('javac',['-nowarn','-d',keluar,join(root,'android/app/src/main/java/id/sch/sdn/satriajaya01/erapor/DapodikInti.java'),join(root,'tests/java/UjiDapodikInti.java')],{stdio:'pipe'});
  const hasil=spawnSync('java',['-cp',keluar,'UjiDapodikInti'],{encoding:'utf8',env:{...process.env,JAVA_TOOL_OPTIONS:'',_JAVA_OPTIONS:''}});
  assert.equal(hasil.status,0,hasil.stdout+hasil.stderr);
  const lulus=hasil.stdout.split('\n').filter(baris=>baris.startsWith('LULUS ')).length;
  assert.ok(lulus>=19,`jumlah pemeriksaan lulus: ${lulus}\n${hasil.stdout}`);
});

test('MainActivity memasang NativeDapodik dengan Android Keystore; manifest memakai network security config',()=>{
  const java=readFileSync(join(root,'android/app/src/main/java/id/sch/sdn/satriajaya01/erapor/MainActivity.java'),'utf8');
  assert.match(java,/addJavascriptInterface\(new NativeDapodikBridge\(new DapodikInti\(new File\(getFilesDir\(\), "dapodik"\), new PenyandiKeystore\(\), MainActivity::alamatIpv4Lokal\)\), "NativeDapodik"\)/);
  assert.match(java,/KeyStore\.getInstance\("AndroidKeyStore"\)/);
  assert.match(java,/AES\/GCM\/NoPadding/);
  assert.doesNotMatch(java.slice(java.indexOf('class NativeDapodikBridge')),/bacaToken|token\s*\)\s*;\s*\}\s*$/m,'jembatan tidak punya jalur mengembalikan token');
  assert.match(readFileSync(join(root,'android/app/src/main/AndroidManifest.xml'),'utf8'),/android:networkSecurityConfig="@xml\/network_security_config"/);
  assert.match(readFileSync(join(root,'android/app/src/main/res/xml/network_security_config.xml'),'utf8'),/cleartextTrafficPermitted="true"/);
});
