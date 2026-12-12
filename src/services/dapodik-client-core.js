
/* INTI klien Dapodik, dipakai bersama oleh aplikasi Windows (electron/dapodik-client.cjs)
   dan Android (src/services/dapodik-android.js). Tidak memakai modul Node.js sama sekali.

   Klien HTTP Dapodik.
   Dua penjagaan utama: (1) target dibatasi loopback atau alamat privat hasil resolusi DNS,
   sehingga URL yang salah ketik atau berniat jahat tidak dapat mengirim token ke internet;
   (2) seluruh kesalahan jaringan diubah menjadi pesan Indonesia yang aman, karena pesan asli
   dapat memuat URL beserta kredensial. */

/* Alat jaringan tanpa Node.js, supaya modul ini juga berjalan di Android (WebView). */
function isIPv4(host){const bagian=String(host).split('.');return bagian.length===4&&bagian.every(item=>/^\d{1,3}$/.test(item)&&Number(item)<=255);}
function isIPv6(host){const teks=String(host);return teks.includes(':')&&/^[0-9a-fA-F:.]+$/.test(teks)&&(teks.match(/::/g)||[]).length<=1;}
function isIP(host){return isIPv4(host)?4:isIPv6(host)?6:0;}
function randomUUID(){return globalThis.crypto.randomUUID();}
async function tanpaDns(){throw new Error('DNS tidak tersedia.');}

const MAX_BODY_BYTES=10*1024*1024;
const ENDPOINTS={
  school:'/WebService/getSekolah',
  teachers:'/WebService/getGtk',
  students:'/WebService/getPesertaDidik',
  classes:'/WebService/getRombonganBelajar',
  subjects:'/WebService/getMataPelajaran',
  lessons:'/WebService/getPembelajaran',
  matevList:'/WebService/getMatevNilai',
  scoreList:'/WebService/getNilai',
  registrations:'/WebService/postMatevRapor',
  scores:'/WebService/postNilai'
};

/* Format kirim di bawah ini direkam dari e-Rapor SD 2025.1 resmi (Kirim Matev / Kirim Nilai)
   terhadap Dapodik tiruan: setiap permintaan membawa ?npsn=&semester_id=, header Bearer, dan
   untuk POST satu baris JSON per permintaan dengan Content-Type form-urlencoded. */
const MATEV_LAST_SYNC='2024-01-01 00:00:00';
const NILAI_LAST_SYNC='2025-01-01 00:00:00';
const KET_KOGNITIF='Pada Aplikasi e-Rapor';
const FATAL_CODES=new Set(['AUTH','TIMEOUT','NETWORK']);

function str(value){return value==null?'':String(value).trim();}
function rowsOf(payload){
  if(Array.isArray(payload))return payload;
  const rows=payload&&(payload.rows||payload.data||payload.results);
  if(Array.isArray(rows))return rows;
  return rows&&typeof rows==='object'?[rows]:[];
}
function activeRow(row){return str(row&&row.soft_delete)!=='1';}
function dapodikTimestamp(date=new Date()){
  const p=(n,w=2)=>String(n).padStart(w,'0');
  return `${date.getFullYear()}-${p(date.getMonth()+1)}-${p(date.getDate())} ${p(date.getHours())}:${p(date.getMinutes())}:${p(date.getSeconds())}.${p(date.getMilliseconds(),3)}000`;
}
/* Dapodik menjawab 200 dengan {success,http_code,message}; penolakan ditandai di isi jawaban. */
function rejected(response){
  if(!response||typeof response!=='object'||Array.isArray(response))return false;
  if(response.success===false||str(response.status).toLowerCase()==='error')return true;
  const code=Number(response.http_code);
  return Number.isFinite(code)&&code>=300;
}
function codedError(message,reasonCode){const error=new Error(message);error.reasonCode=reasonCode;return error;}

function isPrivateAddress(address){
  const host=String(address==null?'':address).trim().replace(/^\[|\]$/g,'').replace(/%.*$/,'');
  if(!host)return false;
  if(isIPv6(host)){
    const lower=host.toLowerCase();
    if(lower==='::1')return true;
    if(lower.startsWith('fc')||lower.startsWith('fd'))return true;
    if(lower.startsWith('fe80'))return true;
    const mapped=lower.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    return mapped?isPrivateAddress(mapped[1]):false;
  }
  if(!isIPv4(host))return false;
  const parts=host.split('.').map(Number);
  if(parts.some(part=>!Number.isInteger(part)||part<0||part>255))return false;
  const [a,b]=parts;
  if(a===127)return true;
  if(a===10)return true;
  if(a===172&&b>=16&&b<=31)return true;
  if(a===192&&b===168)return true;
  if(a===169&&b===254)return true;
  return false;
}

async function validateDapodikUrl(value,lookup=tanpaDns){
  let url;
  try{url=new URL(String(value==null?'':value));}
  catch{throw new Error('URL Dapodik tidak valid. Contoh: http://localhost:5774');}
  if(!['http:','https:'].includes(url.protocol))throw new Error('URL Dapodik harus HTTP atau HTTPS.');
  const host=url.hostname.replace(/^\[|\]$/g,'');
  let addresses;
  if(isIP(host))addresses=[{address:host}];
  else{
    try{addresses=await lookup(host,{all:true});}
    catch{throw new Error('Nama host Dapodik tidak dapat ditemukan pada jaringan ini.');}
  }
  const daftar=Array.isArray(addresses)?addresses:[addresses];
  /* Satu jawaban publik saja sudah cukup untuk menolak: nama host yang sama bisa
     me-resolve ke alamat berbeda pada permintaan berikutnya. */
  if(!daftar.length||daftar.some(item=>!isPrivateAddress(item&&item.address))){
    throw new Error('URL Dapodik harus mengarah ke komputer lokal atau jaringan privat.');
  }
  url.search='';url.hash='';
  return url;
}

/* Dapodik tidak harus satu laptop dengan aplikasi rapor: cukup satu jaringan (WiFi/LAN
   sekolah) dan alamatnya memakai IP laptop Dapodik. */
const DAPODIK_PORT=5774;
const PESAN_TAK_TERHUBUNG='Tidak dapat terhubung ke Dapodik. Pastikan aplikasi Dapodik menyala dan alamatnya benar. Bila Dapodik ada di laptop lain: kedua laptop harus satu jaringan WiFi/kabel, alamatnya memakai IP laptop Dapodik (contoh http://192.168.1.10:5774), dan port 5774 diizinkan oleh Firewall Windows di laptop Dapodik.';

/* Pencarian Dapodik di jaringan: setiap alamat pada jaringan lokal komputer ini (paling
   banyak /24 per kartu jaringan, hanya alamat privat) dicoba pada port 5774. Hanya membuka
   sambungan TCP sesaat; tidak ada token atau data yang dikirim. */
function localSubnets(interfaces){
  const hasil=new Set();
  for(const daftar of Object.values(interfaces||{}))for(const item of daftar||[]){
    const family=item&&(item.family===4?'IPv4':item.family);
    if(family!=='IPv4'||item.internal||!isPrivateAddress(item.address))continue;
    if(String(item.address).startsWith('169.254.'))continue;
    hasil.add(`${String(item.address).split('.').slice(0,3).join('.')}|${item.address}`);
  }
  return [...hasil].map(item=>{const [prefix,self]=item.split('|');return {prefix,self};});
}
function safeHttpError(status){
  if(status===401||status===403)return new Error('Token Dapodik ditolak. Perbarui token pada Pengaturan Web Service Dapodik.');
  if(status===404)return new Error('Endpoint Dapodik tidak ditemukan. Periksa alamat Web Service Dapodik.');
  if(status===408||status===504)return new Error('Dapodik tidak menjawab tepat waktu. Pastikan aplikasi Dapodik sedang berjalan.');
  return new Error(`Dapodik menolak permintaan (kode ${status}).`);
}

function createDapodikClient({fetchImpl=globalThis.fetch,lookup,timeoutMs=15000,interfaces=()=>({}),probe=null}={}){
  if(typeof fetchImpl!=='function')throw new Error('Klien Dapodik memerlukan implementasi fetch.');

  async function discover({port=DAPODIK_PORT,probeTimeoutMs=600,concurrency=64}={}){
    if(typeof probe!=='function')throw new Error('Pencarian Dapodik tidak tersedia di perangkat ini.');
    const subnets=localSubnets(interfaces());
    const kandidat=['127.0.0.1'];
    for(const {prefix} of subnets)for(let i=1;i<=254;i+=1)kandidat.push(`${prefix}.${i}`);
    const unik=[...new Set(kandidat)];
    const ditemukan=[];
    let posisi=0;
    async function pekerja(){
      while(posisi<unik.length){
        const host=unik[posisi++];
        if(await probe(host,port,probeTimeoutMs))ditemukan.push(host);
      }
    }
    await Promise.all(Array.from({length:Math.min(concurrency,unik.length)},pekerja));
    const sendiri=new Set(subnets.map(item=>item.self));
    const urut=host=>host.split('.').reduce((n,part)=>n*256+Number(part),0);
    return {
      networks:subnets.map(item=>`${item.prefix}.0/24`),
      found:ditemukan.sort((a,b)=>urut(a)-urut(b)).map(host=>({
        address:host,
        url:`http://${host}:${port}`,
        thisComputer:host==='127.0.0.1'||sendiri.has(host)
      }))
    };
  }

  async function request(config,endpoint,{method='GET',body=null,query=null,form=false}={}){
    const base=await validateDapodikUrl(config&&config.baseUrl,lookup);
    const basePath=base.pathname.replace(/\/+$/,'');
    const url=new URL(`${basePath}${endpoint}`,base.origin);
    /* Seperti e-Rapor resmi: NPSN dan semester selalu ikut sebagai parameter alamat. */
    const params={npsn:str(config&&config.npsn).replace(/\D/g,''),semester_id:str(config&&config.semesterId),...(query||{})};
    for(const [key,value] of Object.entries(params))if(str(value))url.searchParams.set(key,str(value));
    const headers={Accept:'application/json'};
    const token=String((config&&config.token)||'').trim();
    if(token)headers.Authorization=`Bearer ${token}`;
    if(body)headers['Content-Type']=form?'application/x-www-form-urlencoded':'application/json';
    let response;
    try{
      response=await fetchImpl(url,{method,headers,body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(timeoutMs),redirect:'error'});
    }catch(error){
      /* Pesan asli bisa memuat URL lengkap beserta header; tidak pernah diteruskan. */
      if(error&&(error.name==='TimeoutError'||error.name==='AbortError'))throw new Error('Dapodik tidak menjawab tepat waktu. Pastikan aplikasi Dapodik sedang berjalan.');
      throw new Error(PESAN_TAK_TERHUBUNG);
    }
    if(!response.ok)throw safeHttpError(response.status);
    const declared=Number(response.headers&&response.headers.get&&response.headers.get('Content-Length'));
    if(Number.isFinite(declared)&&declared>MAX_BODY_BYTES)throw new Error('Respons Dapodik terlalu besar untuk diproses.');
    let text;
    try{text=await response.text();}
    catch{throw new Error('Respons Dapodik tidak dapat dibaca.');}
    if(text.length>MAX_BODY_BYTES)throw new Error('Respons Dapodik terlalu besar untuk diproses.');
    try{return JSON.parse(text);}
    catch{throw new Error('Respons Dapodik tidak dapat dibaca sebagai JSON.');}
  }

  async function test(config){
    const school=await request(config,ENDPOINTS.school);
    /* getSekolah dapat mengirim satu record sebagai objek, bukan daftar. */
    const rows=rowsOf(school);
    const first=rows[0]||{};
    const npsn=String(first.npsn==null?'':first.npsn).replace(/\D/g,'');
    const semesterId=String(first.semester_id==null?'':first.semester_id).trim();
    const semesterPengaturan=String((config&&config.semesterId)||'').trim();
    return {
      school:{npsn,name:String(first.nama==null?'':first.nama).trim(),semesterId},
      /* Semester kosong pada pengaturan = otomatis ikut semester aktif Dapodik; kecocokan
         semester dengan periode e-Rapor diperiksa di halaman, bukan di sini. */
      semesterOtomatis:!semesterPengaturan,
      matches:npsn===String((config&&config.npsn)||'').replace(/\D/g,'')&&(!semesterPengaturan||semesterId===semesterPengaturan)
    };
  }

  /* Semester otomatis: seperti e-Rapor resmi, setiap permintaan tetap membawa semester_id,
     yaitu semester aktif yang dilaporkan Dapodik sendiri. */
  async function lengkapiSemester(config){
    if(str(config&&config.semesterId))return config;
    const sekolah=rowsOf(await request(config,ENDPOINTS.school))[0]||{};
    return {...config,semesterId:str(sekolah.semester_id)};
  }

  async function pull(config){
    config=await lengkapiSemester(config);
    const dataset={};
    for(const key of ['school','teachers','students','classes','subjects','lessons']){
      /* Mapel dan pembelajaran pelengkap: bila Dapodik tidak menyediakannya, rombel tetap
         membawa pembelajaran di dalamnya dan kode mapel resmi sudah dikenal aplikasi. */
      if(key==='subjects'||key==='lessons'){
        try{dataset[key]=await request(config,ENDPOINTS[key]);}catch(error){if(/[Tt]oken|tepat waktu/.test(String(error&&error.message)))throw error;dataset[key]=null;}
        continue;
      }
      dataset[key]=await request(config,ENDPOINTS[key]);
    }
    return dataset;
  }

  function reasonCodeFrom(error){
    if(error&&error.reasonCode)return error.reasonCode;
    const message=String((error&&error.message)||'');
    if(/tidak menjawab tepat waktu/.test(message))return 'TIMEOUT';
    if(/[Tt]oken Dapodik ditolak/.test(message))return 'AUTH';
    if(/kode (\d+)/.test(message))return `HTTP_${message.match(/kode (\d+)/)[1]}`;
    if(/tidak ditemukan/.test(message))return 'HTTP_404';
    return 'NETWORK';
  }

  /* Referensi Dapodik yang dibutuhkan untuk menyusun baris resmi: ID sekolah (updater_id),
     anggota rombel tiap siswa, pembelajaran tiap rombel+mapel, dan matev yang sudah ada. */
  async function loadPushContext(config){
    const sekolah=rowsOf(await request(config,ENDPOINTS.school))[0]||{};
    const sekolahId=str(sekolah.sekolah_id);
    if(!sekolahId)throw codedError('ID sekolah Dapodik tidak ditemukan.','SCHOOL_ID');
    const rombels=rowsOf(await request(config,ENDPOINTS.classes))
      .filter(row=>activeRow(row)&&str(row.rombongan_belajar_id)&&(row.jenis_rombel==null||str(row.jenis_rombel)==='1'));
    const rombelIds=new Set(rombels.map(row=>str(row.rombongan_belajar_id)));
    const waliKelas=new Map(rombels.map(row=>[str(row.rombongan_belajar_id),str(row.ptk_id)]));
    const members=new Map(),lessons=new Map(),perRombel=new Map();
    const addMember=(row,rombelId)=>{
      const pd=str(row&&row.peserta_didik_id),ar=str(row&&row.anggota_rombel_id);
      if(pd&&ar&&activeRow(row)&&rombelIds.has(rombelId)&&!members.has(pd))members.set(pd,{anggotaRombelId:ar,rombelId});
    };
    const addLesson=(row,rombelId)=>{
      const id=str(row&&row.pembelajaran_id),mapel=str(row&&row.mata_pelajaran_id);
      const key=`${rombelId}|${mapel}`;
      if(id&&mapel&&activeRow(row)&&rombelIds.has(rombelId)&&!lessons.has(key)){
        const lesson={pembelajaranId:id,mapelId:mapel,ptkId:str(row.ptk_id),nama:str(row.nama_mata_pelajaran||row.nama)};
        lessons.set(key,lesson);
        if(!perRombel.has(rombelId))perRombel.set(rombelId,[]);
        perRombel.get(rombelId).push(lesson);
      }
    };
    let lengkap=true;
    for(const rombel of rombels){
      const id=str(rombel.rombongan_belajar_id);
      if(!Array.isArray(rombel.anggota_rombel)||!Array.isArray(rombel.pembelajaran))lengkap=false;
      for(const row of rombel.anggota_rombel||[])addMember(row,id);
      for(const row of rombel.pembelajaran||[])addLesson(row,id);
    }
    /* Bila rombel tidak memuat anggota/pembelajaran, lengkapi dari daftar terpisah. */
    if(!lengkap){
      try{for(const row of rowsOf(await request(config,ENDPOINTS.students)))addMember(row,str(row.rombongan_belajar_id));}catch{}
      try{for(const row of rowsOf(await request(config,ENDPOINTS.lessons)))addLesson(row,str(row.rombongan_belajar_id));}catch{}
    }
    /* Nama matev memakai nama mapel referensi Dapodik bila tersedia. */
    const namaMapel=new Map();
    try{for(const row of rowsOf(await request(config,ENDPOINTS.subjects)))if(str(row.mata_pelajaran_id))namaMapel.set(str(row.mata_pelajaran_id),str(row.nama));}catch{}
    /* Kunci matev resmi adalah rombel + mapel. pembelajaran_id TIDAK unik per mapel: di SD
       banyak mapel menumpang pada pembelajaran Guru Kelas (terlihat pada rekaman e-Rapor). */
    const matev=new Map(),urut=new Map();
    for(const row of rowsOf(await request(config,ENDPOINTS.matevList,{query:{a_dari_template:'1'}}))){
      if(!activeRow(row)||!str(row.id_evaluasi))continue;
      const rombelId=str(row.rombongan_belajar_id);
      matev.set(`${rombelId}|${str(row.mata_pelajaran_id)}`,row);
      urut.set(rombelId,Math.max(urut.get(rombelId)||0,Number(row.no_urut)||0));
    }
    /* Pembelajaran untuk satu mapel: miliknya sendiri, atau pembelajaran Guru Kelas (PTK wali
       kelas rombel itu) seperti yang dilakukan e-Rapor resmi. */
    function resolveLesson(rombelId,mapelId){
      const sendiri=lessons.get(`${rombelId}|${mapelId}`);
      if(sendiri)return sendiri;
      const daftar=perRombel.get(rombelId)||[];
      const wali=waliKelas.get(rombelId);
      return (wali&&daftar.find(item=>item.ptkId===wali))||daftar.find(item=>/guru\s*kelas/i.test(item.nama))||null;
    }
    const ownLesson=(rombelId,mapelId)=>lessons.has(`${rombelId}|${mapelId}`);
    return {sekolahId,members,resolveLesson,ownLesson,namaMapel,matev,urut};
  }

  async function postRow(config,endpoint,row,query){
    const jawaban=await request(config,endpoint,{method:'POST',body:row,query,form:true});
    if(rejected(jawaban))throw codedError('Dapodik menolak baris ini.','REJECTED');
    return jawaban;
  }

  /* mode 'matev': hanya Kirim Matev (mata evaluasi per rombel+mapel), nilai tidak dikirim.
     mode lain: Kirim Nilai; matev yang belum ada di Dapodik dibuat lebih dulu. */
  async function push(config,payload){
    const scores=Array.isArray(payload&&payload.scores)?payload.scores:[];
    const hanyaMatev=payload&&payload.mode==='matev';
    const hasil={mode:hanyaMatev?'matev':'nilai',matev:{sent:0,existing:0,failed:0},items:[]};
    if(!scores.length)return hasil;
    const gagal=(row,reasonCode)=>({queueId:row&&row.queueId,status:'failed',reasonCode});

    let ctx;
    try{config=await lengkapiSemester(config);ctx=await loadPushContext(config);}
    catch(error){const kode=reasonCodeFrom(error);return {...hasil,items:hanyaMatev?[]:scores.map(row=>gagal(row,kode)),error:kode};}

    const groups=new Map();
    for(const row of scores){
      const member=ctx.members.get(str(row&&row.dapodikStudentId));
      if(!member){hasil.items.push(gagal(row,'STUDENT_NOT_IN_ROMBEL'));continue;}
      /* Satu mapel aplikasi bisa punya beberapa kode Dapodik (mis. PAI K13 dan Merdeka).
         Dipilih kode yang sudah dipakai rombel itu: matev lebih dulu, lalu pembelajaran. */
      const kandidat=[...new Set([...(Array.isArray(row.dapodikSubjectIds)?row.dapodikSubjectIds:[]),row.dapodikSubjectId].map(str).filter(Boolean))];
      const mapelId=kandidat.find(id=>ctx.matev.has(`${member.rombelId}|${id}`))||kandidat.find(id=>ctx.ownLesson(member.rombelId,id))||kandidat[0]||'';
      const lesson=ctx.resolveLesson(member.rombelId,mapelId);
      if(!lesson){hasil.items.push(gagal(row,'LESSON_NOT_FOUND'));continue;}
      const nilai=Number(row.finalScore);
      if(!Number.isFinite(nilai)||nilai<0||nilai>100){hasil.items.push(gagal(row,'INVALID_SCORE'));continue;}
      const key=`${member.rombelId}|${mapelId}`;
      if(!groups.has(key)){
        const nama=ctx.namaMapel.get(mapelId)||str(row.subjectName).slice(0,150)||(lesson.mapelId===mapelId&&lesson.nama)||mapelId;
        groups.set(key,{rombelId:member.rombelId,mapelId,nama,pembelajaranId:lesson.pembelajaranId,rows:[]});
      }
      groups.get(key).rows.push({row,member,nilai});
    }

    let fatal='';
    for(const group of groups.values()){
      const ada=ctx.matev.get(`${group.rombelId}|${group.mapelId}`);
      if(ada){group.idEvaluasi=str(ada.id_evaluasi);hasil.matev.existing+=1;continue;}
      if(fatal){group.error=fatal;hasil.matev.failed+=1;continue;}
      const noUrut=(ctx.urut.get(group.rombelId)||0)+1;
      const sekarang=dapodikTimestamp();
      const baris={
        id_evaluasi:randomUUID(),nm_mata_evaluasi:group.nama,a_dari_template:'1',no_urut:String(noUrut),
        kkm_kognitif:'0.00',kkm_psikomotorik:'0.00',rombongan_belajar_id:group.rombelId,
        mata_pelajaran_id:group.mapelId,pembelajaran_id:group.pembelajaranId,
        create_date:sekarang,last_update:sekarang,soft_delete:'0',last_sync:MATEV_LAST_SYNC,updater_id:ctx.sekolahId
      };
      try{
        await postRow(config,ENDPOINTS.registrations,baris);
        ctx.urut.set(group.rombelId,noUrut);
        group.idEvaluasi=baris.id_evaluasi;hasil.matev.sent+=1;
      }catch(error){
        const kode=reasonCodeFrom(error);
        group.error=kode==='REJECTED'?'MATEV_REJECTED':kode;hasil.matev.failed+=1;
        if(FATAL_CODES.has(kode))fatal=kode;
      }
    }
    if(hanyaMatev)return hasil;

    for(const group of groups.values()){
      if(!group.idEvaluasi){for(const item of group.rows)hasil.items.push(gagal(item.row,group.error||'MATEV_REJECTED'));continue;}
      /* Nilai yang sudah ada diperbarui memakai nilai_id lamanya, bukan diduplikasi. */
      const lama=new Map();
      if(!fatal){
        try{
          for(const row of rowsOf(await request(config,ENDPOINTS.scoreList,{query:{table:'rapor',id_evaluasi:group.idEvaluasi}}))){
            if(str(row.anggota_rombel_id)&&str(row.nilai_id))lama.set(str(row.anggota_rombel_id),row);
          }
        }catch(error){const kode=reasonCodeFrom(error);if(FATAL_CODES.has(kode))fatal=kode;}
      }
      for(const item of group.rows){
        if(fatal){hasil.items.push(gagal(item.row,fatal));continue;}
        const sebelumnya=lama.get(item.member.anggotaRombelId);
        const sekarang=dapodikTimestamp();
        const baris={
          nilai_id:sebelumnya?str(sebelumnya.nilai_id):randomUUID(),id_evaluasi:group.idEvaluasi,
          anggota_rombel_id:item.member.anggotaRombelId,nilai_kognitif_angka:item.nilai.toFixed(2),
          nilai_kognitif_huruf:null,ket_kognitif:KET_KOGNITIF,nilai_psim_angka:null,nilai_psim_huruf:null,ket_psim:null,
          a_beku:'1',rapor_ke:'1',create_date:(sebelumnya&&str(sebelumnya.create_date))||sekarang,last_update:sekarang,
          soft_delete:'0',last_sync:NILAI_LAST_SYNC,updater_id:ctx.sekolahId
        };
        try{
          await postRow(config,ENDPOINTS.scores,baris,{table:'rapor'});
          hasil.items.push({queueId:item.row.queueId,status:'success'});
        }catch(error){
          const kode=reasonCodeFrom(error);
          if(FATAL_CODES.has(kode))fatal=kode;
          hasil.items.push(gagal(item.row,kode));
        }
      }
    }
    return hasil;
  }

  return {test,pull,push,discover,endpoints:{...ENDPOINTS}};
}

export {createDapodikClient,isPrivateAddress,validateDapodikUrl,localSubnets,ENDPOINTS as DAPODIK_ENDPOINTS,DAPODIK_PORT,PESAN_TAK_TERHUBUNG};
