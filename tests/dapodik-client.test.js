import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require=createRequire(import.meta.url);
const { createDapodikClient, isPrivateAddress, validateDapodikUrl }=require('../electron/dapodik-client.cjs');

const config={baseUrl:'http://localhost:5774',npsn:'20218098',semesterId:'20262',token:'SECRET'};
const loopback=async()=>[{address:'127.0.0.1'}];
function jsonResponse(body,status=200){return new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json'}});}

test('Kebijakan alamat privat hanya menerima loopback dan RFC1918',()=>{
  for(const alamat of ['127.0.0.1','10.2.3.4','172.16.1.2','172.31.255.254','192.168.1.10','169.254.1.1','::1'])
    assert.equal(isPrivateAddress(alamat),true,`${alamat} privat`);
  for(const alamat of ['8.8.8.8','1.1.1.1','172.32.0.1','172.15.255.254','203.0.113.5','11.0.0.1',''])
    assert.equal(isPrivateAddress(alamat),false,`${alamat} publik`);
});

test('URL wajib HTTP/HTTPS dan mengarah ke jaringan privat',async()=>{
  const url=await validateDapodikUrl('http://localhost:5774/',loopback);
  assert.equal(url.protocol,'http:');
  assert.equal(url.pathname,'/');
  /* Sub-jalur dipertahankan agar instalasi Dapodik di belakang prefiks tetap terjangkau. */
  assert.equal((await validateDapodikUrl('http://localhost:5774/dapodik/',loopback)).pathname,'/dapodik/');
  await assert.rejects(()=>validateDapodikUrl('ftp://localhost:5774',loopback),/HTTP atau HTTPS/);
  await assert.rejects(()=>validateDapodikUrl('file:///etc/passwd',loopback),/HTTP atau HTTPS/);
  await assert.rejects(()=>validateDapodikUrl('http://dapodik.kemdikbud.go.id',async()=>[{address:'203.0.113.5'}]),/lokal atau jaringan privat/);
  /* Nama host yang sebagian jawabannya publik tetap ditolak, bukan diambil yang privat saja. */
  await assert.rejects(()=>validateDapodikUrl('http://campuran.test',async()=>[{address:'127.0.0.1'},{address:'8.8.8.8'}]),/lokal atau jaringan privat/);
  await assert.rejects(()=>validateDapodikUrl('http://kosong.test',async()=>[]),/lokal atau jaringan privat/);
  await assert.rejects(()=>validateDapodikUrl('bukan-url',loopback),/URL Dapodik/);
  assert.equal((await validateDapodikUrl('http://192.168.1.10:5774',async()=>[{address:'192.168.1.10'}])).hostname,'192.168.1.10');
});

test('Klien mengirim bearer token tetapi menyuntingnya dari pesan kesalahan',async()=>{
  const requests=[];
  const client=createDapodikClient({
    lookup:loopback,
    fetchImpl:async(url,options)=>{requests.push({url:String(url),options});return new Response('server failed',{status:500});},
    timeoutMs:1000
  });
  await assert.rejects(()=>client.test(config),error=>!error.message.includes('SECRET'));
  assert.equal(requests[0].options.headers.Authorization,'Bearer SECRET');
  assert.equal(requests[0].options.headers.Accept,'application/json');
});

test('Kesalahan jaringan dan HTTP menjadi pesan Indonesia yang aman',async()=>{
  const buat=fetchImpl=>createDapodikClient({lookup:loopback,fetchImpl,timeoutMs:1000});
  await assert.rejects(()=>buat(async()=>{throw new Error('connect ECONNREFUSED 127.0.0.1:5774 token=SECRET');}).test(config),
    error=>/Dapodik/.test(error.message)&&!/SECRET|ECONNREFUSED/.test(error.message));
  await assert.rejects(()=>buat(async()=>new Response('nope',{status:401})).test(config),/[Tt]oken/);
  await assert.rejects(()=>buat(async()=>new Response('nope',{status:404})).test(config),/tidak ditemukan/);
  await assert.rejects(()=>buat(async()=>new Response('bukan json',{status:200})).test(config),/tidak dapat dibaca|tidak didukung/);
});

test('Permintaan memakai batas waktu dan menolak badan respons yang terlalu besar',async()=>{
  const client=createDapodikClient({lookup:loopback,fetchImpl:async(url,options)=>{
    assert.ok(options.signal,'permintaan membawa sinyal batas waktu');
    return new Response(JSON.stringify({rows:[]}),{status:200,headers:{'Content-Type':'application/json','Content-Length':String(11*1024*1024)}});
  },timeoutMs:1000});
  await assert.rejects(()=>client.test(config),/terlalu besar/);
});

test('Profil endpoint memakai jalur WebService yang disepakati',async()=>{
  const dipanggil=[];
  const client=createDapodikClient({lookup:loopback,timeoutMs:1000,fetchImpl:async(url)=>{
    dipanggil.push(new URL(String(url)).pathname);
    return jsonResponse({rows:[{npsn:'20218098',nama:'SDN SATRIA JAYA 01',semester_id:'20262'}]});
  }});
  await client.pull(config);
  assert.deepEqual(dipanggil,['/WebService/getSekolah','/WebService/getGtk','/WebService/getPesertaDidik','/WebService/getRombonganBelajar','/WebService/getMataPelajaran','/WebService/getPembelajaran']);
});

test('Uji koneksi membaca identitas sekolah lebih dulu',async()=>{
  const dipanggil=[];
  const client=createDapodikClient({lookup:loopback,timeoutMs:1000,fetchImpl:async(url)=>{
    dipanggil.push(new URL(String(url)).pathname);
    return jsonResponse({rows:[{npsn:'20218098',nama:'SDN SATRIA JAYA 01',semester_id:'20262'}]});
  }});
  const hasil=await client.test(config);
  assert.deepEqual(dipanggil,['/WebService/getSekolah']);
  assert.equal(hasil.school.npsn,'20218098');
  assert.equal(hasil.matches,true);
  assert.equal('token' in hasil,false);
});

/* Dapodik tiruan dengan bentuk jawaban yang dipakai e-Rapor SD 2025.1 resmi. */
function fakeDapodik({matev=[],nilai=[],tolak=()=>false}={}){
  const log=[];
  /* v1.5.34: nilai baru dianggap berhasil bila terbaca kembali, jadi tiruan ini menyimpannya. */
  const tersimpan=nilai.map(row=>({...row}));
  const fetchImpl=async(url,options)=>{
    const u=new URL(String(url));
    const body=options.body?JSON.parse(options.body):null;
    log.push({path:u.pathname,method:options.method,query:Object.fromEntries(u.searchParams),type:options.headers['Content-Type'],body});
    const ok={success:true,http_code:200,message:'ok'};
    switch(u.pathname){
      case '/WebService/getSekolah':return jsonResponse({...ok,rows:[{sekolah_id:'sek-1',npsn:'20218098',semester_id:'20262'}]});
      case '/WebService/getRombonganBelajar':return jsonResponse({...ok,rows:[
        {rombongan_belajar_id:'rb-6a',nama:'6A',jenis_rombel:'1',
          anggota_rombel:[{anggota_rombel_id:'ar-1',peserta_didik_id:'pd-1'},{anggota_rombel_id:'ar-2',peserta_didik_id:'pd-2'}],
          pembelajaran:[{pembelajaran_id:'pb-mtk',mata_pelajaran_id:'mp-mtk',nama_mata_pelajaran:'Matematika'},{pembelajaran_id:'pb-ind',mata_pelajaran_id:'mp-ind',nama_mata_pelajaran:'Bahasa Indonesia'}]},
        {rombongan_belajar_id:'rb-eks',nama:'Pramuka',jenis_rombel:'51',anggota_rombel:[{anggota_rombel_id:'ar-x',peserta_didik_id:'pd-1'}],pembelajaran:[]}
      ]});
      case '/WebService/getMatevNilai':return jsonResponse({...ok,rows:matev});
      case '/WebService/getNilai':return jsonResponse({...ok,rows:tersimpan.filter(row=>row.id_evaluasi===u.searchParams.get('id_evaluasi'))});
      default:{
        if(tolak(u.pathname,body))return jsonResponse({success:false,http_code:422,message:'ditolak'});
        if(u.pathname==='/WebService/postNilai'){const i=tersimpan.findIndex(row=>row.nilai_id===body.nilai_id);if(i<0)tersimpan.push(body);else tersimpan[i]=body;}
        return jsonResponse(ok);
      }
    }
  };
  return {log,client:createDapodikClient({lookup:loopback,timeoutMs:1000,fetchImpl})};
}
const skor=[
  {queueId:'q-1',dapodikStudentId:'pd-1',dapodikSubjectId:'mp-mtk',finalScore:88},
  {queueId:'q-2',dapodikStudentId:'pd-2',dapodikSubjectId:'mp-mtk',finalScore:74.5},
  {queueId:'q-3',dapodikStudentId:'pd-1',dapodikSubjectId:'mp-ind',finalScore:90}
];

test('Kirim Nilai mengikuti format resmi e-Rapor: matev dulu, lalu satu baris nilai per permintaan',async()=>{
  const {log,client}=fakeDapodik();
  const hasil=await client.push(config,{scores:skor});
  assert.deepEqual(hasil.items.map(item=>item.status),['success','success','success']);
  assert.deepEqual(hasil.matev,{sent:2,existing:0,failed:0});
  for(const item of log)assert.deepEqual([item.query.npsn,item.query.semester_id],['20218098','20262'],'npsn dan semester_id ikut di alamat');
  assert.equal(log.find(item=>item.path==='/WebService/getMatevNilai').query.a_dari_template,'1');

  const matev=log.filter(item=>item.path==='/WebService/postMatevRapor');
  assert.equal(matev.length,2);
  assert.equal(matev[0].type,'application/x-www-form-urlencoded');
  assert.deepEqual(Object.keys(matev[0].body),['id_evaluasi','nm_mata_evaluasi','a_dari_template','no_urut','kkm_kognitif','kkm_psikomotorik','rombongan_belajar_id','mata_pelajaran_id','pembelajaran_id','create_date','last_update','soft_delete','last_sync','updater_id']);
  assert.equal(matev[0].body.nm_mata_evaluasi,'Matematika');
  assert.equal(matev[0].body.pembelajaran_id,'pb-mtk');
  assert.equal(matev[0].body.updater_id,'sek-1');
  assert.deepEqual(matev.map(item=>item.body.no_urut),['1','2']);

  const nilai=log.filter(item=>item.path==='/WebService/postNilai');
  assert.equal(nilai.length,3);
  assert.ok(nilai.every(item=>item.query.table==='rapor'&&item.type==='application/x-www-form-urlencoded'));
  assert.deepEqual(Object.keys(nilai[0].body),['nilai_id','id_evaluasi','anggota_rombel_id','nilai_kognitif_angka','nilai_kognitif_huruf','ket_kognitif','nilai_psim_angka','nilai_psim_huruf','ket_psim','a_beku','rapor_ke','create_date','last_update','soft_delete','last_sync','updater_id']);
  assert.equal(nilai[0].body.anggota_rombel_id,'ar-1','anggota rombel reguler, bukan ekskul');
  assert.equal(nilai[1].body.nilai_kognitif_angka,'74.50');
  assert.equal(nilai[0].body.id_evaluasi,matev[0].body.id_evaluasi);
  assert.match(nilai[0].body.create_date,/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}\.\d{6}$/);
});

test('Matev dan nilai yang sudah ada di Dapodik dipakai ulang, tidak diduplikasi',async()=>{
  const {log,client}=fakeDapodik({
    matev:[{id_evaluasi:'ev-mtk',pembelajaran_id:'pb-mtk',rombongan_belajar_id:'rb-6a',mata_pelajaran_id:'mp-mtk',no_urut:'4'}],
    nilai:[{nilai_id:'n-lama',id_evaluasi:'ev-mtk',anggota_rombel_id:'ar-1',create_date:'2026-01-01 00:00:00.000000'}]
  });
  const hasil=await client.push(config,{scores:skor});
  assert.deepEqual(hasil.matev,{sent:1,existing:1,failed:0});
  const matev=log.filter(item=>item.path==='/WebService/postMatevRapor');
  assert.equal(matev[0].body.no_urut,'5','nomor urut melanjutkan matev yang ada');
  const nilai=log.filter(item=>item.path==='/WebService/postNilai');
  const lama=nilai.find(item=>item.body.anggota_rombel_id==='ar-1'&&item.body.id_evaluasi==='ev-mtk');
  assert.equal(lama.body.nilai_id,'n-lama');
  assert.equal(lama.body.create_date,'2026-01-01 00:00:00.000000');
});

test('Mode matev hanya mendaftarkan mata evaluasi tanpa mengirim nilai',async()=>{
  const {log,client}=fakeDapodik();
  const hasil=await client.push(config,{mode:'matev',scores:skor});
  assert.equal(hasil.mode,'matev');
  assert.deepEqual(hasil.items,[],'antrean nilai tidak ditandai apa pun');
  assert.equal(log.filter(item=>item.path==='/WebService/postMatevRapor').length,2);
  assert.equal(log.filter(item=>item.path==='/WebService/postNilai').length,0);
});

test('Mapel tanpa pembelajaran sendiri menumpang pembelajaran Guru Kelas seperti e-Rapor resmi',async()=>{
  const log=[];
  const ok={success:true,http_code:200};
  const client=createDapodikClient({lookup:loopback,timeoutMs:1000,fetchImpl:async(url,options)=>{
    const u=new URL(String(url));
    log.push({path:u.pathname,body:options.body?JSON.parse(options.body):null});
    if(u.pathname==='/WebService/getSekolah')return jsonResponse({...ok,rows:[{sekolah_id:'sek-1'}]});
    if(u.pathname==='/WebService/getRombonganBelajar')return jsonResponse({...ok,rows:[{rombongan_belajar_id:'rb-6a',ptk_id:'ptk-wali',jenis_rombel:'1',
      anggota_rombel:[{anggota_rombel_id:'ar-1',peserta_didik_id:'pd-1'}],
      pembelajaran:[{pembelajaran_id:'pb-pjok',mata_pelajaran_id:'mp-pjok',ptk_id:'ptk-pjok',nama_mata_pelajaran:'PJOK'},{pembelajaran_id:'pb-kelas',mata_pelajaran_id:'mp-gurukelas',ptk_id:'ptk-wali',nama_mata_pelajaran:'Guru Kelas SD'}]}]});
    if(u.pathname==='/WebService/getMataPelajaran')return jsonResponse({...ok,rows:[{mata_pelajaran_id:'mp-mtk',nama:'Matematika (Umum)'}]});
    if(u.pathname==='/WebService/getNilai')return jsonResponse({...ok,rows:log.filter(item=>item.path==='/WebService/postNilai'&&item.body.id_evaluasi===u.searchParams.get('id_evaluasi')).map(item=>item.body)});
    return jsonResponse({...ok,rows:[]});
  }});
  const hasil=await client.push(config,{scores:[
    {queueId:'q-1',dapodikStudentId:'pd-1',dapodikSubjectId:'mp-mtk',subjectName:'Matematika',finalScore:80},
    {queueId:'q-2',dapodikStudentId:'pd-1',dapodikSubjectId:'mp-pjok',subjectName:'PJOK',finalScore:85}
  ]});
  assert.deepEqual(hasil.items.map(item=>item.status),['success','success']);
  const matev=log.filter(item=>item.path==='/WebService/postMatevRapor').map(item=>item.body);
  assert.deepEqual(matev.map(item=>[item.mata_pelajaran_id,item.pembelajaran_id,item.nm_mata_evaluasi]),
    [['mp-mtk','pb-kelas','Matematika (Umum)'],['mp-pjok','pb-pjok','PJOK']]);
});

test('Dari beberapa kode mapel kandidat, dipakai kode yang sudah ada di rombel itu',async()=>{
  const {log,client}=fakeDapodik({matev:[{id_evaluasi:'ev-ind',rombongan_belajar_id:'rb-6a',mata_pelajaran_id:'mp-ind',pembelajaran_id:'pb-ind',no_urut:'1'}]});
  const hasil=await client.push(config,{scores:[
    {queueId:'q-1',dapodikStudentId:'pd-1',dapodikSubjectId:'mp-lain',dapodikSubjectIds:['mp-lain','mp-mtk'],finalScore:80},
    {queueId:'q-2',dapodikStudentId:'pd-1',dapodikSubjectId:'mp-x',dapodikSubjectIds:['mp-x','mp-ind'],finalScore:81}
  ]});
  assert.deepEqual(hasil.items.map(item=>item.status),['success','success']);
  const matev=log.filter(item=>item.path==='/WebService/postMatevRapor').map(item=>item.body.mata_pelajaran_id);
  assert.deepEqual(matev,['mp-mtk'],'mp-mtk punya pembelajaran sendiri; mp-ind memakai matev yang sudah ada');
  const nilai=log.filter(item=>item.path==='/WebService/postNilai').map(item=>item.body.id_evaluasi);
  assert.ok(nilai.includes('ev-ind'));
});

test('Siswa atau pembelajaran yang tidak ada di Dapodik ditandai gagal dengan kode jelas',async()=>{
  const {client}=fakeDapodik();
  const hasil=await client.push(config,{scores:[
    {queueId:'q-x',dapodikStudentId:'pd-tidak-ada',dapodikSubjectId:'mp-mtk',finalScore:80},
    {queueId:'q-y',dapodikStudentId:'pd-1',dapodikSubjectId:'mp-lokal',finalScore:80},
    {queueId:'q-z',dapodikStudentId:'pd-1',dapodikSubjectId:'mp-mtk',finalScore:180}
  ]});
  assert.deepEqual(hasil.items.map(item=>item.reasonCode),['STUDENT_NOT_IN_ROMBEL','LESSON_NOT_FOUND','INVALID_SCORE']);
});

test('Klien tidak pernah menulis token ke berkas atau localStorage',async()=>{
  const source=await import('node:fs').then(fs=>fs.readFileSync(new URL('../electron/dapodik-client.cjs',import.meta.url),'utf8'));
  assert.doesNotMatch(source,/localStorage|writeFileSync|appendFileSync/);
  assert.doesNotMatch(source,/console\.(log|error|warn)/,'token tidak boleh sampai ke log aplikasi');
});

test('Push mengembalikan status per item walau sebagian atau seluruhnya gagal',async()=>{
  /* Dapodik menolak satu baris nilai: hanya baris itu yang gagal. */
  const sebagian=fakeDapodik({tolak:(path,body)=>path==='/WebService/postNilai'&&body.anggota_rombel_id==='ar-2'});
  const hasil=await sebagian.client.push(config,{scores:skor});
  const status=Object.fromEntries(hasil.items.map(item=>[item.queueId,item.reasonCode||item.status]));
  assert.deepEqual(status,{'q-1':'success','q-2':'REJECTED','q-3':'success'});

  /* Matev ditolak: nilai pada matev itu tidak dikirim dan ditandai gagal. */
  const matevDitolak=fakeDapodik({tolak:(path,body)=>path==='/WebService/postMatevRapor'&&body.mata_pelajaran_id==='mp-mtk'});
  const hasilMatev=await matevDitolak.client.push(config,{scores:skor});
  assert.equal(matevDitolak.log.filter(item=>item.path==='/WebService/postNilai').length,1);
  assert.deepEqual(hasilMatev.items.filter(item=>item.status==='failed').map(item=>item.reasonCode),['MATEV_REJECTED','MATEV_REJECTED']);

  const gagalTotal=createDapodikClient({lookup:loopback,timeoutMs:1000,fetchImpl:async()=>new Response('nope',{status:500})});
  const semuaGagal=await gagalTotal.push(config,{scores:skor});
  assert.deepEqual(semuaGagal.items.map(item=>item.status),['failed','failed','failed']);
  assert.equal(semuaGagal.items[0].reasonCode,'HTTP_500');

  /* Token ditolak: berhenti setelah permintaan pertama, tidak mengulang ratusan kali. */
  let panggilan=0;
  const tokenSalah=createDapodikClient({lookup:loopback,timeoutMs:1000,fetchImpl:async()=>{panggilan+=1;return new Response('nope',{status:401});}});
  const hasilAuth=await tokenSalah.push(config,{scores:skor});
  assert.equal(panggilan,1);
  assert.deepEqual(hasilAuth.items.map(item=>item.reasonCode),['AUTH','AUTH','AUTH']);
});

test('v1.5.0: setiap permintaan baca membawa ?npsn= dan getSekolah berbentuk objek tetap terbaca',async()=>{
  const urls=[];
  const client=createDapodikClient({lookup:loopback,timeoutMs:1000,fetchImpl:async url=>{
    urls.push(String(url));
    return jsonResponse({results:1,rows:{npsn:'20218098',nama:'SDN CONTOH',semester_id:'20261'}});
  }});
  const otomatis=await client.test({...config,semesterId:''});
  assert.equal(otomatis.school.npsn,'20218098');
  assert.equal(otomatis.school.semesterId,'20261');
  assert.equal(otomatis.semesterOtomatis,true);
  assert.equal(otomatis.matches,true,'semester kosong = otomatis, cukup NPSN yang cocok');
  assert.match(urls[0],/\/WebService\/getSekolah\?npsn=20218098$/);
  const manual=await client.test(config);
  assert.equal(manual.matches,false,'semester yang diketik manual tetap dicocokkan ketat');
  await client.pull(config);
  /* Format e-Rapor resmi: NPSN dan semester_id ikut di setiap permintaan. */
  assert.ok(urls.slice(2).every(url=>/\?npsn=20218098&semester_id=\d{5}$/.test(url)),'semua endpoint tarik data membawa NPSN dan semester');
  assert.ok(urls.every(url=>!/SECRET/.test(url)),'token tidak pernah masuk URL');
});
