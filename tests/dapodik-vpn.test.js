/* v1.5.6 - permintaan pemilik: Dapodik sekolah dapat dijangkau lewat IP lokal 192.168.0.27
   atau IP virtual Radmin VPN 26.227.137.128. Alamat VPN hanya diterima bila komputer ini
   sendiri tersambung ke VPN yang sama, supaya token tidak terkirim ke server internet. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require=createRequire(import.meta.url);
const { validateDapodikUrl, jaringanVpn, createDapodikClient }=require('../electron/dapodik-client.cjs');

const tanpaLookup=async()=>{throw new Error('IP langsung tidak perlu DNS');};
const adaptorRadmin=()=>['127.0.0.1','192.168.0.12','26.10.20.30'];
const adaptorBiasa=()=>['127.0.0.1','192.168.0.12'];

test('A. IP lokal sekolah 192.168.0.27 diterima tanpa VPN',async()=>{
  assert.equal((await validateDapodikUrl('http://192.168.0.27:5774',tanpaLookup,adaptorBiasa)).host,'192.168.0.27:5774');
});

test('B. IP Radmin VPN diterima bila komputer ini tersambung Radmin VPN',async()=>{
  const url=await validateDapodikUrl('http://26.227.137.128:5774',tanpaLookup,adaptorRadmin);
  assert.equal(url.hostname,'26.227.137.128');
});

test('C. IP Radmin VPN ditolak dengan pesan jelas bila komputer ini tidak tersambung',async()=>{
  await assert.rejects(()=>validateDapodikUrl('http://26.227.137.128:5774',tanpaLookup,adaptorBiasa),/jaringan Radmin VPN\. Sambungkan komputer ini ke Radmin VPN sekolah/);
  await assert.rejects(()=>validateDapodikUrl('http://26.227.137.128:5774',tanpaLookup,()=>{throw new Error('x');}),/Radmin VPN/);
});

test('D. Tailscale juga harus satu jaringan; VPN berbeda tidak saling membuka',async()=>{
  assert.equal((await validateDapodikUrl('http://100.101.5.6:5774',tanpaLookup,()=>['100.70.1.2'])).hostname,'100.101.5.6');
  await assert.rejects(()=>validateDapodikUrl('http://100.101.5.6:5774',tanpaLookup,adaptorRadmin),/Tailscale/);
  await assert.rejects(()=>validateDapodikUrl('http://26.1.2.3:5774',tanpaLookup,()=>['100.70.1.2']),/Radmin VPN/);
});

test('E. alamat internet lain tetap ditolak walau komputer ini memakai VPN',async()=>{
  for(const alamat of ['8.8.8.8','203.0.113.5','25.1.2.3','100.128.0.1','27.0.0.1'])
    await assert.rejects(()=>validateDapodikUrl(`http://${alamat}:5774`,tanpaLookup,()=>['26.1.1.1','100.70.1.2']),/lokal atau jaringan privat/,alamat);
  await assert.rejects(()=>validateDapodikUrl('http://jahat.test',async()=>[{address:'26.5.5.5'},{address:'8.8.8.8'}],adaptorRadmin),/./);
  assert.equal(jaringanVpn('192.168.0.27'),null);
});

test('F. klien memakai pembaca adaptor yang sama untuk setiap permintaan',async()=>{
  const permintaan=[];
  const client=createDapodikClient({bacaAdaptor:adaptorRadmin,fetchImpl:async url=>{permintaan.push(String(url));return new Response(JSON.stringify({rows:{npsn:'20218098',nama:'SD',semester_id:'20261'}}),{status:200,headers:{'Content-Type':'application/json'}});}});
  await client.test({baseUrl:'http://26.227.137.128:5774',npsn:'20218098',semesterId:'',token:'RAHASIA'});
  assert.ok(permintaan[0].startsWith('http://26.227.137.128:5774/WebService/getSekolah'));
});

test('G. layar dan panduan menyebut tiga jenis alamat',()=>{
  const halaman=readFileSync(new URL('../src/pages/dapodik.js',import.meta.url),'utf8');
  assert.match(halaman,/data-petunjuk-alamat/);
  for(const teks of ['http://localhost:5774','http://192.168.x.x:5774','http://26.x.x.x:5774'])assert.ok(halaman.includes(teks),teks);
  assert.match(readFileSync(new URL('../docs/operator/dapodik-windows.md',import.meta.url),'utf8'),/Radmin VPN/);
});
