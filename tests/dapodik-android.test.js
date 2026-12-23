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
  /* v1.5.8 (format e-Rapor resmi): semester kosong diisi semester aktif dari getSekolah, lalu
     setiap permintaan membawa ?npsn=&semester_id=. */
  assert.equal(native.log[0].endpoint,'/WebService/getSekolah?npsn=20218098');
  assert.ok(native.log.slice(1).every(r=>r.method==='GET'&&r.endpoint.endsWith('?npsn=20218098&semester_id=20261')));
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
  const permintaan=[],headers=[];
  const client=createDapodikClient({lookup:async()=>[{address:'192.168.0.27'}],bacaAdaptor:()=>['192.168.0.12'],fetchImpl:async(url,opsi)=>{
    const u=new URL(String(url));
    permintaan.push({method:opsi.method,endpoint:u.pathname+u.search,body:opsi.body||''});
    if(opsi.method==='POST')headers.push(opsi.headers);
    const h=jawab(opsi.method,u.pathname+u.search,opsi.body||'');
    return new Response(h.text,{status:h.status});
  }});
  return {permintaan,headers,test:()=>client.test({...config,token:'RAHASIA'}),pull:()=>client.pull({...config,token:'RAHASIA'}),push:p=>client.push({...config,token:'RAHASIA'},p)};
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
  /* v1.5.8: semester ikut di alamat setiap permintaan, seperti e-Rapor resmi. */
  assert.ok(native.log.length>0&&native.log.every(r=>r.endpoint.includes('semester_id=20261')));
  const windows=klienWindows(()=>({status:200,text:'{}'}),{baseUrl:'http://192.168.0.27:5774',npsn:'20218098',semesterId:''});
  await windows.push({semesterId:'20261',scores:[{queueId:'q1'}]});
  assert.ok(windows.permintaan.length>0&&windows.permintaan.every(r=>r.endpoint.includes('semester_id=20261')));
  /* Semester yang diatur tetap kalah oleh semester halaman hanya bila halaman mengirimnya. */
  const tetap=nativePalsu({konfig:{semesterId:'20252'}});
  await createAndroidDapodikBridge({native:tetap,...segera}).push({scores:[{queueId:'q1'}]});
  assert.ok(tetap.log.every(r=>r.endpoint.includes('semester_id=20252')));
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

/* v1.5.8: permintaan pemilik "Windows dan Android harus sama". Kirim Matev + Kirim Nilai
   sungguhan dijalankan di kedua platform terhadap Dapodik tiruan yang sama; baris yang dikirim
   harus identik (hanya ID acak dan jam yang berbeda). */
function dapodikLengkap(){
  const DB={
    getSekolah:{rows:[{npsn:'20218098',nama:'SDN Satria Jaya 01',semester_id:'20261',sekolah_id:'SEK-1'}]},
    getRombonganBelajar:{rows:[{rombongan_belajar_id:'R1',nama:'1A',jenis_rombel:'1',ptk_id:'G1',
      anggota_rombel:[{peserta_didik_id:'PD1',anggota_rombel_id:'AR1'},{peserta_didik_id:'PD2',anggota_rombel_id:'AR2'}],
      pembelajaran:[{pembelajaran_id:'PB1',mata_pelajaran_id:'M-GK',ptk_id:'G1',nama_mata_pelajaran:'Guru Kelas'},{pembelajaran_id:'PB2',mata_pelajaran_id:'M-PAI',ptk_id:'G2',nama_mata_pelajaran:'PAI'}]}]},
    getMataPelajaran:{rows:[{mata_pelajaran_id:'M-MTK',nama:'Matematika'},{mata_pelajaran_id:'M-PAI',nama:'Pendidikan Agama Islam'}]},
    getMatevNilai:{rows:[{id_evaluasi:'EV-PAI',rombongan_belajar_id:'R1',mata_pelajaran_id:'M-PAI',no_urut:'1'}]},
    getNilai:{rows:[{id_evaluasi:'EV-PAI',anggota_rombel_id:'AR1',nilai_id:'N-LAMA',create_date:'2026-01-01 00:00:00.000000'}]},
    postMatevRapor:{success:true,http_code:200},postNilai:{success:true,http_code:200}
  };
  /* v1.5.34: nilai dibaca kembali sesudah dikirim, jadi tiruan ini menyimpan nilai per evaluasi. */
  return (m,e,b)=>{
    const nama=e.split('?')[0].split('/').pop();
    if(nama==='postNilai'){const row=JSON.parse(b);DB.getNilai.rows=[...DB.getNilai.rows.filter(r=>r.nilai_id!==row.nilai_id),row];}
    const id=new URLSearchParams(e.split('?')[1]||'').get('id_evaluasi');
    const isi=nama==='getNilai'?{rows:DB.getNilai.rows.filter(r=>r.id_evaluasi===id)}:DB[nama]??{rows:[]};
    return {status:200,text:JSON.stringify(isi)};
  };
}
const ACAK=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
function rapikan(r){
  const isi=JSON.parse(r.body);
  for(const k of ['id_evaluasi','nilai_id'])if(ACAK.test(isi[k]))isi[k]='<ACAK>';
  for(const k of ['create_date','last_update'])if(/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d\.\d{6}$/.test(isi[k])&&isi[k]!=='2026-01-01 00:00:00.000000')isi[k]='<JAM>';
  return {method:r.method,endpoint:r.endpoint.replace(/id_evaluasi=[0-9a-f-]{36}/,'id_evaluasi=<ACAK>'),isi};
}

test('G. Kirim Matev dan Kirim Nilai: baris Android dan Windows identik dengan format resmi',async()=>{
  const nilai=[
    {queueId:'q1',dapodikStudentId:'PD1',dapodikSubjectIds:['M-MTK'],subjectName:'Matematika',finalScore:88},
    {queueId:'q2',dapodikStudentId:'PD2',dapodikSubjectIds:['M-MTK'],subjectName:'Matematika',finalScore:79.5},
    {queueId:'q3',dapodikStudentId:'PD1',dapodikSubjectIds:['M-PAI-K13','M-PAI'],subjectName:'PAI',finalScore:90},
    {queueId:'q4',dapodikStudentId:'PD-LAIN',dapodikSubjectIds:['M-MTK'],finalScore:70}
  ];
  const config={baseUrl:'http://192.168.0.27:5774',npsn:'20218098',semesterId:''};
  for(const mode of ['nilai','matev']){
    const native=nativePalsu({jawab:dapodikLengkap()});
    const windows=klienWindows(dapodikLengkap(),config);
    const hasilA=await createAndroidDapodikBridge({native,...segera}).push({mode,semesterId:'20261',scores:nilai});
    const hasilW=await windows.push({mode,semesterId:'20261',scores:nilai});
    assert.deepEqual(hasilA,hasilW,`hasil ${mode}`);
    const samarkan=e=>e.replace(/id_evaluasi=[0-9a-f-]{36}/,'id_evaluasi=<ACAK>');
    assert.deepEqual(native.log.map(r=>samarkan(r.endpoint)),windows.permintaan.map(r=>samarkan(r.endpoint)),'urutan permintaan sama');
    const postA=native.log.filter(r=>r.method==='POST').map(rapikan);
    const postW=windows.permintaan.filter(r=>r.method==='POST').map(rapikan);
    assert.deepEqual(postA,postW,`baris kirim ${mode}`);
    /* Matematika belum punya matev -> dibuat, menumpang pembelajaran Guru Kelas (PB1). */
    const matev=postA.filter(r=>r.endpoint.startsWith('/WebService/postMatevRapor'));
    assert.equal(matev.length,1);
    assert.equal(matev[0].endpoint,'/WebService/postMatevRapor?npsn=20218098&semester_id=20261');
    assert.equal(matev[0].isi.pembelajaran_id,'PB1');
    assert.equal(matev[0].isi.nm_mata_evaluasi,'Matematika');
    assert.equal(matev[0].isi.no_urut,'2');
    assert.equal(matev[0].isi.updater_id,'SEK-1');
    if(mode==='matev'){
      assert.equal(postA.length,1,'Kirim Matev tidak mengirim nilai');
      assert.deepEqual(hasilA.matev,{sent:1,existing:1,failed:0});
      continue;
    }
    const kirimNilai=postA.filter(r=>r.endpoint.startsWith('/WebService/postNilai'));
    assert.ok(kirimNilai.every(r=>r.endpoint.startsWith('/WebService/postNilai?npsn=20218098&semester_id=20261&table=rapor')));
    assert.deepEqual(kirimNilai.map(r=>[r.isi.anggota_rombel_id,r.isi.nilai_kognitif_angka]),[['AR1','88.00'],['AR2','79.50'],['AR1','90.00']]);
    /* Nilai PAI lama diperbarui memakai nilai_id lamanya; kode PAI dipilih yang sudah punya matev. */
    const pai=kirimNilai.find(r=>r.isi.id_evaluasi==='EV-PAI');
    assert.equal(pai.isi.nilai_id,'N-LAMA');
    assert.deepEqual(hasilA.items.map(i=>[i.queueId,i.status,i.reasonCode]),[['q4','failed','STUDENT_NOT_IN_ROMBEL'],['q1','success',undefined],['q2','success',undefined],['q3','success',undefined]]);
    /* Content-Type sama dengan e-Rapor resmi (Android memasangnya di DapodikInti.java). */
    assert.ok(windows.headers.every(h=>h['Content-Type']==='application/x-www-form-urlencoded'));
  }
});

test('H. Cari Dapodik di Jaringan: Android dan Windows memindai alamat yang sama',async()=>{
  const coba=[];
  const native={...nativePalsu(),alamatLokal:()=>JSON.stringify(['192.168.0.12']),
    cobaPort:(id,host,port)=>{coba.push(host);native.jawabPort.set(id,String(host==='192.168.0.27'&&port===5774));},
    jawabPort:new Map(),ambilPort:id=>native.jawabPort.get(id)??'MENUNGGU'};
  const android=await createAndroidDapodikBridge({native,...segera}).discover();
  const windows=await createDapodikClient({bacaAdaptor:()=>['192.168.0.12'],probe:async(host,port)=>host==='192.168.0.27'&&port===5774}).discover();
  assert.deepEqual(android,windows);
  assert.deepEqual(android.found.map(f=>f.url),['http://192.168.0.27:5774']);
  assert.equal(coba.length,255);
});
