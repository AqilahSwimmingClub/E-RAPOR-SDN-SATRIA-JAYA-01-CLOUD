/* v1.5.7: Dapodik di aplikasi Android. Jembatan JS di atas NativeDapodik (palsu di sini),
   kesamaan perilaku dengan klien Windows, dan perbaikan semester otomatis saat kirim nilai. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createAndroidDapodikBridge } from '../src/services/dapodik-android.js';

const require=createRequire(import.meta.url);
const { createDapodikClient }=require('../electron/dapodik-client.cjs');

const SEKOLAH={rows:[{npsn:'20218098',nama:'SDN Satria Jaya 01',semester_id:'20261'}]};
const DATA={getSekolah:SEKOLAH,getGtk:{rows:[{ptk_id:'g1'}]},getPesertaDidik:{rows:[{peserta_didik_id:'s1'}]},getRombonganBelajar:{rows:[]},getMataPelajaran:{rows:[]},getPembelajaran:{rows:[]},postMatevRapor:{ok:true},postNilai:{rows:[{queueId:'q2',status:'failed'}]}};

/* Native palsu: meniru DapodikInti + NativeDapodikBridge (kirim/ambil, token tak pernah keluar). */
function nativePalsu({jawab=(m,e,b)=>({status:200,text:JSON.stringify(DATA[e.split('?')[0].split('/').pop()]??{})}),putaranTunggu=2,konfig={}}={}){
  const tersimpan={baseUrl:'http://192.168.0.27:5774',npsn:'20218098',semesterId:'',token:'RAHASIA',...konfig};
  const antre=new Map();
  const log=[];
  return {log,tersimpan,
    loadPublic:()=>JSON.stringify({baseUrl:tersimpan.baseUrl,npsn:tersimpan.npsn,semesterId:tersimpan.semesterId,tokenConfigured:Boolean(tersimpan.token)}),
    save:(baseUrl,npsn,semesterId,token)=>{Object.assign(tersimpan,{baseUrl,npsn,semesterId});if(token)tersimpan.token=token;return JSON.stringify({baseUrl,npsn,semesterId,tokenConfigured:true});},
    clear:()=>{tersimpan.token='';return JSON.stringify({tokenConfigured:false});},
    kirim:(id,method,endpoint,body)=>{log.push({method,endpoint,body});antre.set(id,{sisa:putaranTunggu,hasil:JSON.stringify(jawab(method,endpoint,body))});},
    ambil:id=>{const a=antre.get(id);if(!a)return '{"error":"Permintaan tidak dikenal."}';if(a.sisa-->0)return 'MENUNGGU';antre.delete(id);return a.hasil;}
  };
}
const segera={tidur:async()=>{}};

test('A. Android: konfigurasi publik tanpa token; token hanya diserahkan saat simpan',async()=>{
  const native=nativePalsu();
  const jembatan=createAndroidDapodikBridge({native,...segera});
  assert.deepEqual(jembatan.platform(),{available:true,platform:'android',reason:''});
  const publik=await jembatan.getConfig();
  assert.equal(publik.tokenConfigured,true);
  assert.ok(!JSON.stringify(publik).includes('RAHASIA'));
  await jembatan.saveConfig({baseUrl:'http://26.227.137.128:5774',npsn:'20218098',semesterId:'',token:''});
  assert.equal(native.tersimpan.token,'RAHASIA','token kosong mempertahankan token lama');
  assert.equal((await jembatan.clearConfig()).tokenConfigured,false);
});

test('B. Android: tarik data menunggu jawaban native lewat ambil() lalu mengirim NPSN',async()=>{
  const native=nativePalsu();
  const data=await createAndroidDapodikBridge({native,...segera}).pull();
  assert.deepEqual(Object.keys(data),['school','teachers','students','classes','subjects','lessons']);
  assert.deepEqual(data.teachers,DATA.getGtk);
  assert.ok(native.log.every(r=>r.method==='GET'&&r.endpoint.endsWith('?npsn=20218098')));
  assert.ok(native.log.every(r=>!JSON.stringify(r).includes('RAHASIA')),'token tidak pernah lewat JS');
});

test('C. Android: pesan galat native (alamat/VPN) diteruskan apa adanya; batas waktu berhenti',async()=>{
  const pesan='Alamat ini milik jaringan Radmin VPN. Sambungkan perangkat ini ke Radmin VPN sekolah lebih dahulu.';
  const jembatan=createAndroidDapodikBridge({native:nativePalsu({jawab:()=>({error:pesan})}),...segera});
  await assert.rejects(()=>jembatan.test(),err=>err.message===pesan);
  const macet=createAndroidDapodikBridge({native:{...nativePalsu(),ambil:()=>'MENUNGGU'},jedaMs:10,batasMs:50,...segera});
  await assert.rejects(()=>macet.pull(),/tidak menjawab tepat waktu/);
  const rusak=createAndroidDapodikBridge({native:{...nativePalsu(),ambil:()=>'bukan json'},...segera});
  await assert.rejects(()=>rusak.pull(),/tidak dapat dibaca/);
});

/* Klien Windows dan Android dijalankan terhadap jawaban Dapodik yang sama. */
function klienWindows(jawab,config){
  const permintaan=[];
  const client=createDapodikClient({lookup:async()=>[{address:'192.168.0.27'}],bacaAdaptor:()=>['192.168.0.12'],fetchImpl:async(url,opsi)=>{
    const u=new URL(String(url));
    permintaan.push({method:opsi.method,endpoint:u.pathname+u.search,body:opsi.body||''});
    const h=jawab(opsi.method,u.pathname+u.search,opsi.body||'');
    return new Response(h.text,{status:h.status});
  }});
  return {permintaan,test:()=>client.test({...config,token:'RAHASIA'}),pull:()=>client.pull({...config,token:'RAHASIA'}),push:p=>client.push({...config,token:'RAHASIA'},p)};
}

test('D. Android dan Windows berperilaku sama: uji koneksi, tarik, kirim, dan galat HTTP',async()=>{
  for(const semesterId of ['','20261']){
    const config={baseUrl:'http://192.168.0.27:5774',npsn:'20218098',semesterId};
    const native=nativePalsu({konfig:{semesterId}});
    const android=createAndroidDapodikBridge({native,...segera});
    const windows=klienWindows((m,e,b)=>({status:200,text:JSON.stringify(DATA[e.split('?')[0].split('/').pop()]??{})}),config);
    assert.deepEqual(await android.test(),await windows.test());
    assert.deepEqual(await android.pull(),await windows.pull());
    const payload={semesterId:'20261',registrations:[{x:1}],scores:[{queueId:'q1'},{queueId:'q2'}]};
    assert.deepEqual(await android.push(payload),await windows.push(payload));
    const kirimAndroid=native.log.filter(r=>r.method==='POST');
    const kirimWindows=windows.permintaan.filter(r=>r.method==='POST');
    assert.deepEqual(kirimAndroid,kirimWindows);
  }
  for(const status of [401,404,500]){
    const config={baseUrl:'http://192.168.0.27:5774',npsn:'20218098',semesterId:''};
    const a=await createAndroidDapodikBridge({native:nativePalsu({jawab:()=>({status,text:''})}),...segera}).test().catch(e=>e.message);
    const w=await klienWindows(()=>({status,text:''}),config).test().catch(e=>e.message);
    assert.equal(a,w,`pesan kode ${status}`);
    const pa=await createAndroidDapodikBridge({native:nativePalsu({jawab:()=>({status,text:''})}),...segera}).push({scores:[{queueId:'q'}]});
    const pw=await klienWindows(()=>({status,text:''}),config).push({scores:[{queueId:'q'}]});
    assert.deepEqual(pa,pw);
  }
});

test('E. Semester otomatis: kirim nilai memakai semester dari halaman, bukan semester_id kosong',async()=>{
  const native=nativePalsu({konfig:{semesterId:''}});
  await createAndroidDapodikBridge({native,...segera}).push({semesterId:'20261',scores:[{queueId:'q1'}]});
  assert.equal(JSON.parse(native.log[0].body).semester_id,'20261');
  const windows=klienWindows(()=>({status:200,text:'{}'}),{baseUrl:'http://192.168.0.27:5774',npsn:'20218098',semesterId:''});
  await windows.push({semesterId:'20261',scores:[{queueId:'q1'}]});
  assert.equal(JSON.parse(windows.permintaan[0].body).semester_id,'20261');
  /* Semester yang diatur tetap kalah oleh semester halaman hanya bila halaman mengirimnya. */
  const tetap=nativePalsu({konfig:{semesterId:'20252'}});
  await createAndroidDapodikBridge({native:tetap,...segera}).push({scores:[{queueId:'q1'}]});
  assert.equal(JSON.parse(tetap.log[0].body).semester_id,'20252');
});

test('F. Jembatan bawaan memilih Android bila NativeDapodik ada',async()=>{
  const lama=globalThis.NativeDapodik;
  globalThis.NativeDapodik=nativePalsu();
  try{
    const {dapodikPlatform,getDapodikPublicConfig}=await import(`../src/services/dapodik-bridge.js?android=${Date.now()}`);
    assert.equal(dapodikPlatform().platform,'android');
    assert.equal((await getDapodikPublicConfig()).tokenConfigured,true);
  }finally{if(lama===undefined)delete globalThis.NativeDapodik;else globalThis.NativeDapodik=lama;}
});
