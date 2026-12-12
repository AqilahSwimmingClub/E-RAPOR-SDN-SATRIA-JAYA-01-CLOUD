import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import net from 'node:net';
import { readFileSync } from 'node:fs';
import { androidDapodikAvailable, createAndroidDapodikBridge } from '../src/services/dapodik-android.js';
import { normalizeDapodikDataset } from '../src/services/dapodik-adapter.js';

/* Tarik data dan Kirim Nilai Dapodik dari aplikasi Android. Bagian Android asli
   (NativeDapodikBridge.java) ditiru di sini dengan perilaku yang sama: token disimpan di
   bagian asli, halaman hanya mengirim penanda, dan hanya IP jaringan lokal yang dihubungi. */

const TOKEN_ASLI='token-rahasia-sekolah';
function tiruanAndroid(){
  const simpan={};
  const permintaan=[];
  const env={};
  const kirim=(id,hasil)=>setTimeout(()=>env.__nativeDapodikDone(id,JSON.stringify(hasil)),0);
  const privat=host=>/^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host);
  env.NativeDapodik={
    loadPublic:()=>JSON.stringify({baseUrl:simpan.baseUrl||'',npsn:simpan.npsn||'',semesterId:simpan.semesterId||'',updatedAt:'',tokenConfigured:Boolean(simpan.token)}),
    save:json=>{const i=JSON.parse(json);if(!i.baseUrl)return JSON.stringify({error:'Alamat Web Service Dapodik wajib diisi.'});if(i.token)simpan.token=i.token;else if(!simpan.token)return JSON.stringify({error:'Token Dapodik wajib diisi.'});Object.assign(simpan,{baseUrl:i.baseUrl,npsn:i.npsn,semesterId:i.semesterId});return env.NativeDapodik.loadPublic();},
    clear:()=>{for(const k of Object.keys(simpan))delete simpan[k];},
    localIPv4:()=>JSON.stringify(['127.0.0.5']),
    probe:(id,host,port,timeout)=>{const s=net.createConnection({host,port});const done=open=>{s.destroy();kirim(id,{open});};s.setTimeout(timeout,()=>done(false));s.once('connect',()=>done(true));s.once('error',()=>done(false));},
    request:(id,json)=>{
      const r=JSON.parse(json);permintaan.push(r);
      const url=new URL(r.url);
      if(!privat(url.hostname.replace('localhost','127.0.0.1')))return kirim(id,{failure:'private'});
      const headers={...r.headers};
      if(headers.Authorization){if(!headers.Authorization.includes('__TOKEN_DAPODIK_ANDROID__'))delete headers.Authorization;else headers.Authorization=headers.Authorization.replace('__TOKEN_DAPODIK_ANDROID__',simpan.token);}
      fetch(url,{method:r.method,headers,body:r.body??undefined}).then(async res=>kirim(id,{status:res.status,body:await res.text()})).catch(()=>kirim(id,{failure:'network'}));
    }
  };
  return {env,simpan,permintaan};
}

function dapodikTiruan(){
  const log=[];
  const ok={success:true,http_code:200,message:'ok'};
  const rows={
    '/WebService/getSekolah':[{sekolah_id:'sek-1',npsn:'20218098',nama:'SDN SATRIA JAYA 01',semester_id:'20252'}],
    '/WebService/getGtk':[{ptk_id:'ptk-1',nama:'Guru Satu',nip:'1985'}],
    '/WebService/getPesertaDidik':[{peserta_didik_id:'pd-1',nisn:'0012345678',nama:'Siswa Satu',jenis_kelamin:'P',tempat_lahir:'Bekasi',tanggal_lahir:'2016-01-02'}],
    '/WebService/getRombonganBelajar':[{rombongan_belajar_id:'rb-4c',nama:'Kelas 4C',jenis_rombel:'1',ptk_id:'ptk-1',anggota_rombel:[{anggota_rombel_id:'ar-1',peserta_didik_id:'pd-1'}],pembelajaran:[{pembelajaran_id:'pb-1',mata_pelajaran_id:'401000000',ptk_id:'ptk-1',nama_mata_pelajaran:'Matematika'}]}],
    '/WebService/getMataPelajaran':[{mata_pelajaran_id:'401000000',nama:'Matematika (Umum)'}]
  };
  const server=http.createServer((req,res)=>{
    let body='';req.on('data',c=>body+=c);req.on('end',()=>{
      const u=new URL(req.url,'http://x');
      log.push({path:u.pathname,auth:req.headers.authorization||'',type:req.headers['content-type']||'',body});
      if(req.headers.authorization!==`Bearer ${TOKEN_ASLI}`){res.statusCode=401;return res.end('{}');}
      res.setHeader('Content-Type','application/json');
      res.end(JSON.stringify({...ok,rows:rows[u.pathname]||[]}));
    });
  });
  return {server,log};
}

test('Aplikasi Android dikenali hanya bila bagian Android asli tersedia',()=>{
  assert.equal(androidDapodikAvailable({}),false);
  assert.equal(androidDapodikAvailable(tiruanAndroid().env),true);
  assert.equal(createAndroidDapodikBridge({env:{}}).platform().available,false);
  assert.equal(createAndroidDapodikBridge({env:tiruanAndroid().env}).platform().platform,'android');
});

test('Android: simpan, Tes Koneksi, Ambil Data, Kirim Nilai ke laptop Dapodik; token tidak pernah lewat halaman',async()=>{
  const {server,log}=dapodikTiruan();
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  try{
    const {env,permintaan}=tiruanAndroid();
    const bridge=createAndroidDapodikBridge({env,timeoutMs:3000});
    const disimpan=await bridge.saveConfig({baseUrl:`http://127.0.0.1:${server.address().port}`,npsn:'20218098',semesterId:'20252',token:TOKEN_ASLI});
    assert.equal(disimpan.tokenConfigured,true);
    assert.equal(JSON.stringify(await bridge.getConfig()).includes(TOKEN_ASLI),false,'token tidak dikembalikan ke halaman');

    const uji=await bridge.test();
    assert.equal(uji.matches,true);
    assert.equal(uji.school.name,'SDN SATRIA JAYA 01');

    const data=normalizeDapodikDataset(await bridge.pull());
    assert.equal(data.students[0].birthPlace,'Bekasi');
    assert.equal(data.classes[0].name,'Kelas 4C');

    const kirim=await bridge.push({mode:'nilai',scores:[{queueId:'q1',dapodikStudentId:'pd-1',dapodikSubjectId:'401000000',subjectName:'Matematika',finalScore:85}]});
    assert.deepEqual(kirim.items.map(item=>item.status),['success']);
    const nilai=log.find(item=>item.path==='/WebService/postNilai');
    assert.equal(nilai.type,'application/x-www-form-urlencoded','format kirim sama dengan e-Rapor resmi');
    assert.equal(JSON.parse(nilai.body).nilai_kognitif_angka,'85.00');

    assert.ok(log.every(item=>item.auth===`Bearer ${TOKEN_ASLI}`),'Dapodik menerima token asli');
    assert.ok(permintaan.every(item=>!JSON.stringify(item).includes(TOKEN_ASLI)),'halaman tidak pernah memegang token asli');
  }finally{server.close();}
});

test('Android menolak alamat internet dan nama domain, dan Cari Dapodik bekerja',async()=>{
  const {env}=tiruanAndroid();
  const bridge=createAndroidDapodikBridge({env,timeoutMs:1000});
  await bridge.saveConfig({baseUrl:'http://8.8.8.8:5774',npsn:'20218098',semesterId:'20252',token:TOKEN_ASLI});
  await assert.rejects(()=>bridge.test(),/jaringan privat/);
  await bridge.saveConfig({baseUrl:'http://dapodik.sekolah:5774',npsn:'20218098',semesterId:'20252'});
  await assert.rejects(()=>bridge.test(),/tidak dapat ditemukan/);

  const server=http.createServer((req,res)=>res.end('{}'));
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  try{
    const client=createAndroidDapodikBridge({env});
    const {createDapodikClient}=await import('../src/services/dapodik-client-core.js');
    assert.equal(typeof createDapodikClient,'function');
    const hasil=await client.discover();
    assert.deepEqual(hasil.networks,['127.0.0.0/24']);
    assert.ok(Array.isArray(hasil.found));
  }finally{server.close();}
});

test('Bagian Android asli: token di Keystore, hanya IP lokal, dan terdaftar di MainActivity',()=>{
  const java=readFileSync(new URL('../android/app/src/main/java/id/sch/sdn/satriajaya01/erapor/NativeDapodikBridge.java',import.meta.url),'utf8');
  const main=readFileSync(new URL('../android/app/src/main/java/id/sch/sdn/satriajaya01/erapor/MainActivity.java',import.meta.url),'utf8');
  const manifest=readFileSync(new URL('../android/app/src/main/AndroidManifest.xml',import.meta.url),'utf8');
  assert.match(java,/AndroidKeyStore/);
  assert.match(java,/if \(!isPrivateIPv4\(host\)\) return failure\("private"\)/);
  assert.match(java,/setInstanceFollowRedirects\(false\)/);
  assert.doesNotMatch(java,/@JavascriptInterface\s+public String (loadToken|getToken|decryptToken)/,'tidak ada jalan untuk membaca token dari halaman');
  assert.match(main,/new NativeDapodikBridge\(this, webView\), "NativeDapodik"/);
  assert.match(manifest,/networkSecurityConfig="@xml\/network_security_config"/);
});
