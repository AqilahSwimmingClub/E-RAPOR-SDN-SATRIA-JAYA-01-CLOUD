/* PROTOKOL WEB SERVICE DAPODIK - SATU-SATUNYA, DIPAKAI WINDOWS DAN ANDROID (v1.5.8).

   Permintaan pemilik: hasil Windows dan Android harus sama. Karena itu seluruh aturan Dapodik
   (format resmi e-Rapor, Kirim Matev, Kirim Nilai, semester otomatis, Cari Dapodik di
   Jaringan) hanya ditulis di berkas ini:
     - Windows : electron/dapodik-client.cjs membaca berkas ini apa adanya;
     - Android : src/services/dapodik-android.js mengimpornya.
   Yang berbeda hanya "kabel" ke jaringan, yang disediakan masing-masing platform:
     kirimMentah(method, jalur, isi) -> {status,text} | {error}
       jalur = "/WebService/<nama>?npsn=..&semester_id=..[&...]"; alamat, pengaman alamat
       (jaringan privat / VPN yang sama), dan token Bearer diurus platform, bukan di sini.
       POST dikirim dengan Content-Type application/x-www-form-urlencoded berisi satu baris
       JSON, persis seperti e-Rapor resmi.
     alamatLokal() -> ["192.168.1.5", ...]   cobaPort(host, port, ms) -> true/false

   ATURAN BERKAS INI: tidak boleh ada import, dan ekspor hanya lewat satu baris
   "export { ... };" di akhir berkas (lihat muatProtokol pada electron/dapodik-client.cjs). */

const DAPODIK_ENDPOINTS=Object.freeze({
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
});

const BATAS_BYTE=10*1024*1024;
const DAPODIK_PORT=5774;
const PESAN_TAK_TERHUBUNG='Tidak dapat terhubung ke Dapodik. Pastikan aplikasi Dapodik menyala dan alamatnya benar. Bila Dapodik ada di komputer lain: keduanya harus satu jaringan WiFi/kabel (atau VPN sekolah yang sama), alamatnya memakai IP komputer Dapodik (contoh http://192.168.1.10:5774), dan port 5774 diizinkan oleh Firewall Windows di komputer Dapodik.';

/* Format kirim di bawah ini direkam dari e-Rapor SD 2025.1 resmi (Kirim Matev / Kirim Nilai)
   terhadap Dapodik tiruan: setiap permintaan membawa ?npsn=&semester_id=, header Bearer, dan
   untuk POST satu baris JSON per permintaan dengan Content-Type form-urlencoded. */
const MATEV_LAST_SYNC='2024-01-01 00:00:00';
const NILAI_LAST_SYNC='2025-01-01 00:00:00';
const KET_KOGNITIF='Pada Aplikasi e-Rapor';
const FATAL_CODES=new Set(['AUTH','TIMEOUT','NETWORK']);

function str(value){return value==null?'':String(value).trim();}
const digit=value=>String(value??'').replace(/\D/g,'');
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

/* Dapodik menolak akses dengan HTTP 200 berisi teks biasa "Access denied - You are not
   authorized to access this page", bukan 401/403. */
const PESAN_AKSES_DITOLAK='Token Dapodik ditolak. Di aplikasi Dapodik, buka Pengaturan, bagian Web Service Lokal: pastikan token sama persis, masih aktif, dan IP komputer e-Rapor sudah didaftarkan (localhost bila satu komputer).';
function teksAksesDitolak(teks){return /access denied|not authorized|unauthorized/i.test(String(teks).slice(0,500));}

/* Bentuk penolakan lain: HTTP 200, tetapi ISINYA jawaban HTTP mentah ("HTTP/1.0 403 Forbidden",
   header, baris kosong, lalu JSON {success:false,http_code,message}). Yang dipakai hanya JSON-nya. */
function lepasKepalaHttp(teks){
  const cocok=/^\s*HTTP\/\d(?:\.\d)? \d{3}[^\n]*\n(?:[^\r\n]+\r?\n)*\r?\n/.exec(teks);
  return cocok?teks.slice(cocok[0].length):teks;
}
/* Alasan dari Dapodik ditampilkan kepada Admin karena hanya Dapodik yang tahu sebabnya (token,
   nama aplikasi, atau IP). Token tidak pernah ikut tampil. */
function galatPenolakan(jawaban,token){
  let pesan=str(jawaban&&jawaban.message).replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').slice(0,200);
  if(str(token))pesan=pesan.split(str(token)).join('***');
  const kode=Number(jawaban&&jawaban.http_code);
  const alasan=pesan?` Pesan dari Dapodik: "${pesan}".`:'';
  if(kode===401||kode===403)return codedError(`Token Dapodik ditolak.${alasan} Di aplikasi Dapodik, buka Pengaturan, bagian Web Service Lokal, lalu cocokkan token dan IP aplikasi e-Rapor.`,'AUTH');
  /* 404 di dalam isi jawaban = datanya belum ada, berbeda dengan alamat yang tidak ditemukan. */
  return codedError(`Dapodik menolak permintaan (kode ${Number.isFinite(kode)?kode:0}).${alasan}`,kode===404?'DATA_KOSONG':Number.isFinite(kode)?`HTTP_${kode}`:'REJECTED');
}

function galatHttp(status){
  if(status===401||status===403)return new Error('Token Dapodik ditolak. Perbarui token pada Pengaturan Web Service Dapodik.');
  if(status===404)return new Error('Endpoint Dapodik tidak ditemukan. Periksa alamat Web Service Dapodik.');
  if(status===408||status===504)return new Error('Dapodik tidak menjawab tepat waktu. Pastikan aplikasi Dapodik sedang berjalan.');
  return new Error(`Dapodik menolak permintaan (kode ${status}).`);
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

/* ------------------------------------------------- Cari Dapodik di Jaringan (tanpa token) */

function ipv4Privat(alamat){
  const bagian=String(alamat||'').split('.');
  if(bagian.length!==4||!bagian.every(item=>/^\d{1,3}$/.test(item)&&Number(item)<=255))return false;
  const [a,b]=bagian.map(Number);
  return a===10||(a===172&&b>=16&&b<=31)||(a===192&&b===168);
}

/* Jaringan /24 dari setiap alamat privat milik perangkat ini. VPN (26.x, 100.64/10) sengaja
   tidak dipindai karena terlalu luas: alamat VPN Dapodik diketik sendiri. */
function localSubnets(alamatLokal){
  const hasil=new Map();
  for(const alamat of alamatLokal||[]){
    if(!ipv4Privat(alamat))continue;
    const prefix=String(alamat).split('.').slice(0,3).join('.');
    if(!hasil.has(prefix))hasil.set(prefix,String(alamat));
  }
  return [...hasil].map(([prefix,self])=>({prefix,self}));
}

/* ------------------------------------------------------------------------- Protokol */

function createDapodikProtocol({kirimMentah,alamatLokal=()=>[],cobaPort=null,acakId=()=>globalThis.crypto.randomUUID(),jedaUlangMs=2000}={}){
  if(typeof kirimMentah!=='function')throw new Error('Protokol Dapodik memerlukan kirimMentah.');

  /* v1.5.35: sambungan WiFi yang tersendat sesaat dicoba sekali lagi. Hanya untuk pembacaan
     (GET) saat Kirim Nilai; kiriman nilai punya pengaman sendiri supaya tidak ganda. */
  const jedaUlang=()=>new Promise(selesai=>setTimeout(selesai,jedaUlangMs));
  const tersendat=error=>['TIMEOUT','NETWORK'].includes(reasonCodeFrom(error));
  async function request(config,endpoint,opsi={}){
    try{return await requestSekali(config,endpoint,opsi);}
    catch(error){
      if(!(config&&config.ulangBaca)||(opsi.method||'GET')!=='GET'||!/tepat waktu|Tidak dapat terhubung/.test(String(error&&error.message)))throw error;
      await jedaUlang();
      return requestSekali(config,endpoint,opsi);
    }
  }

  async function requestSekali(config,endpoint,{method='GET',body=null,query=null}={}){
    /* Seperti e-Rapor resmi: NPSN dan semester selalu ikut sebagai parameter alamat. */
    const params={npsn:digit(config&&config.npsn),semester_id:digit(config&&config.semesterId),...(query||{})};
    const isi=Object.entries(params).filter(([,value])=>str(value)).map(([key,value])=>`${key}=${encodeURIComponent(str(value))}`).join('&');
    const jawaban=await kirimMentah(method,isi?`${endpoint}?${isi}`:endpoint,body?JSON.stringify(body):'');
    if(jawaban&&jawaban.error)throw new Error(String(jawaban.error));
    const status=Number(jawaban&&jawaban.status);
    if(!(status>=200&&status<300))throw galatHttp(status);
    const teks=lepasKepalaHttp(String((jawaban&&jawaban.text)??''));
    if(teks.length>BATAS_BYTE)throw new Error('Respons Dapodik terlalu besar untuk diproses.');
    let data;
    try{data=JSON.parse(teks);}
    catch{
      if(teksAksesDitolak(teks))throw codedError(PESAN_AKSES_DITOLAK,'AUTH');
      throw new Error('Respons Dapodik tidak dapat dibaca sebagai JSON.');
    }
    const kodeTolak=Number(data&&data.http_code);
    /* Penolakan satu baris kiriman (POST) tetap ditangani postRow; penolakan akses selalu fatal. */
    if(rejected(data)&&(method==='GET'||kodeTolak===401||kodeTolak===403))throw galatPenolakan(data,config&&config.token);
    return data;
  }

  async function test(config){
    /* getSekolah dapat mengirim satu record sebagai objek, bukan daftar. */
    const first=rowsOf(await request(config,DAPODIK_ENDPOINTS.school))[0]||{};
    const npsn=digit(first.npsn);
    const semesterId=str(first.semester_id);
    const semesterAtur=str(config&&config.semesterId);
    return {
      school:{npsn,name:str(first.nama),semesterId},
      /* Semester kosong pada pengaturan = otomatis ikut semester aktif Dapodik; kecocokan
         semester dengan periode e-Rapor diperiksa di halaman, bukan di sini. */
      semesterOtomatis:!semesterAtur,
      matches:npsn===digit(config&&config.npsn)&&(!semesterAtur||semesterId===semesterAtur)
    };
  }

  /* Semester otomatis: setiap permintaan tetap membawa semester_id seperti e-Rapor resmi.
     Urutannya: semester dari halaman (periode yang dibuka), semester pada pengaturan, lalu
     semester aktif yang dilaporkan Dapodik sendiri. */
  async function lengkapiSemester(config,semesterHalaman){
    const pilihan=digit(semesterHalaman)||digit(config&&config.semesterId);
    if(pilihan)return {...config,semesterId:pilihan};
    const sekolah=rowsOf(await request(config,DAPODIK_ENDPOINTS.school))[0]||{};
    return {...config,semesterId:digit(sekolah.semester_id)};
  }

  async function pull(config,opsi){
    /* Semester periode e-Rapor yang sedang dibuka ikut dikirim, sama seperti Kirim Nilai. */
    config=await lengkapiSemester(config,opsi&&opsi.semesterId);
    const dataset={};
    for(const key of ['school','teachers','students','classes','subjects','lessons']){
      /* Mapel dan pembelajaran pelengkap: bila Dapodik tidak menyediakannya, rombel tetap
         membawa pembelajaran di dalamnya dan kode mapel resmi sudah dikenal aplikasi. */
      if(key==='subjects'||key==='lessons'){
        try{dataset[key]=await request(config,DAPODIK_ENDPOINTS[key]);}
        /* Token sudah terbukti diterima oleh empat permintaan wajib sebelumnya, sehingga
           penolakan di sini berarti endpoint pelengkap ini memang tidak tersedia. */
        catch(error){if(/tepat waktu/.test(String(error&&error.message)))throw error;dataset[key]=null;}
        continue;
      }
      dataset[key]=await request(config,DAPODIK_ENDPOINTS[key]);
    }
    return dataset;
  }

  /* Daftar matev/nilai yang belum berisi apa pun boleh dijawab 404 oleh Dapodik. */
  async function daftar(config,endpoint,query){
    try{return rowsOf(await request(config,endpoint,{query}));}
    catch(error){if(error&&error.reasonCode==='DATA_KOSONG')return [];throw error;}
  }

  /* Referensi Dapodik yang dibutuhkan untuk menyusun baris resmi: ID sekolah (updater_id),
     anggota rombel tiap siswa, pembelajaran tiap rombel+mapel, dan matev yang sudah ada. */
  async function loadPushContext(config){
    const sekolah=rowsOf(await request(config,DAPODIK_ENDPOINTS.school))[0]||{};
    const sekolahId=str(sekolah.sekolah_id);
    if(!sekolahId)throw codedError('ID sekolah Dapodik tidak ditemukan.','SCHOOL_ID');
    const semuaRombel=rowsOf(await request(config,DAPODIK_ENDPOINTS.classes))
      .filter(row=>activeRow(row)&&str(row.rombongan_belajar_id)&&(row.jenis_rombel==null||str(row.jenis_rombel)==='1'));
    /* Nilai tidak boleh masuk ke rombel semester lain. Rombel tanpa semester_id tetap diterima. */
    const semester=digit(config.semesterId);
    const rombels=semuaRombel.filter(row=>!semester||!digit(row.semester_id)||digit(row.semester_id)===semester);
    if(semuaRombel.length&&!rombels.length)throw codedError('Rombel Dapodik berasal dari semester lain.','SEMESTER_MISMATCH');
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
      try{for(const row of rowsOf(await request(config,DAPODIK_ENDPOINTS.students)))addMember(row,str(row.rombongan_belajar_id));}catch{}
      try{for(const row of rowsOf(await request(config,DAPODIK_ENDPOINTS.lessons)))addLesson(row,str(row.rombongan_belajar_id));}catch{}
    }
    /* Nama matev memakai nama mapel referensi Dapodik bila tersedia. */
    const namaMapel=new Map();
    try{for(const row of rowsOf(await request(config,DAPODIK_ENDPOINTS.subjects)))if(str(row.mata_pelajaran_id))namaMapel.set(str(row.mata_pelajaran_id),str(row.nama));}catch{}
    /* Kunci matev resmi adalah rombel + mapel. pembelajaran_id TIDAK unik per mapel: di SD
       banyak mapel menumpang pada pembelajaran Guru Kelas (terlihat pada rekaman e-Rapor). */
    const matev=new Map(),urut=new Map();
    for(const row of await daftar(config,DAPODIK_ENDPOINTS.matevList,{a_dari_template:'1'})){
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
    const jawaban=await request(config,endpoint,{method:'POST',body:row,query});
    if(rejected(jawaban))throw codedError('Dapodik menolak baris ini.','REJECTED');
    return jawaban;
  }

  /* mode 'matev': hanya Kirim Matev (mata evaluasi per rombel+mapel), nilai tidak dikirim.
     mode lain: Kirim Nilai; matev yang belum ada di Dapodik dibuat lebih dulu. */
  async function push(config,payload,kemajuan){
    const scores=Array.isArray(payload&&payload.scores)?payload.scores:[];
    const hanyaMatev=payload&&payload.mode==='matev';
    const hasil={mode:hanyaMatev?'matev':'nilai',matev:{sent:0,existing:0,failed:0},items:[]};
    if(!scores.length)return hasil;
    const gagal=(row,reasonCode)=>({queueId:row&&row.queueId,status:'failed',reasonCode});
    let diproses=0;
    const lapor=()=>{diproses+=1;if(typeof kemajuan==='function')try{kemajuan(Math.min(diproses,scores.length),scores.length);}catch{}};
    config={...config,ulangBaca:true};

    let ctx;
    try{config=await lengkapiSemester(config,payload&&payload.semesterId);ctx=await loadPushContext(config);}
    catch(error){const kode=reasonCodeFrom(error);return {...hasil,items:hanyaMatev?[]:scores.map(row=>gagal(row,kode)),error:kode};}

    const groups=new Map();
    for(const row of scores){
      const member=ctx.members.get(str(row&&row.dapodikStudentId));
      if(!member){lapor();hasil.items.push(gagal(row,'STUDENT_NOT_IN_ROMBEL'));continue;}
      /* Satu mapel aplikasi bisa punya beberapa kode Dapodik (mis. PAI K13 dan Merdeka).
         Dipilih kode yang sudah dipakai rombel itu: matev lebih dulu, lalu pembelajaran. */
      const kandidat=[...new Set([...(Array.isArray(row.dapodikSubjectIds)?row.dapodikSubjectIds:[]),row.dapodikSubjectId].map(str).filter(Boolean))];
      const mapelId=kandidat.find(id=>ctx.matev.has(`${member.rombelId}|${id}`))||kandidat.find(id=>ctx.ownLesson(member.rombelId,id))||kandidat[0]||'';
      const lesson=ctx.resolveLesson(member.rombelId,mapelId);
      if(!lesson){lapor();hasil.items.push(gagal(row,'LESSON_NOT_FOUND'));continue;}
      const nilai=Number(row.finalScore);
      if(!Number.isFinite(nilai)||nilai<0||nilai>100){lapor();hasil.items.push(gagal(row,'INVALID_SCORE'));continue;}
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
        id_evaluasi:acakId(),nm_mata_evaluasi:group.nama,a_dari_template:'1',no_urut:String(noUrut),
        kkm_kognitif:'0.00',kkm_psikomotorik:'0.00',rombongan_belajar_id:group.rombelId,
        mata_pelajaran_id:group.mapelId,pembelajaran_id:group.pembelajaranId,
        create_date:sekarang,last_update:sekarang,soft_delete:'0',last_sync:MATEV_LAST_SYNC,updater_id:ctx.sekolahId
      };
      try{
        await postRow(config,DAPODIK_ENDPOINTS.registrations,baris);
        ctx.urut.set(group.rombelId,noUrut);
        group.idEvaluasi=baris.id_evaluasi;group.matevBaru=true;hasil.matev.sent+=1;
      }catch(error){
        const kode=reasonCodeFrom(error);
        group.error=kode==='REJECTED'?'MATEV_REJECTED':kode;hasil.matev.failed+=1;
        if(FATAL_CODES.has(kode))fatal=kode;
      }
    }
    if(hanyaMatev)return hasil;

    for(const group of groups.values()){
      if(!group.idEvaluasi){for(const item of group.rows)lapor(),hasil.items.push(gagal(item.row,group.error||'MATEV_REJECTED'));continue;}
      /* Nilai yang sudah ada diperbarui memakai nilai_id lamanya, bukan diduplikasi. */
      const bacaNilai=async()=>{
        const peta=new Map();
        for(const row of await daftar(config,DAPODIK_ENDPOINTS.scoreList,{table:'rapor',id_evaluasi:group.idEvaluasi})){
          if(activeRow(row)&&str(row.anggota_rombel_id)&&str(row.nilai_id))peta.set(str(row.anggota_rombel_id),row);
        }
        return peta;
      };
      let lama=new Map();
      /* Matev yang baru saja dibuat pasti belum punya nilai. Selain itu, tanpa daftar nilai lama
         pengiriman akan membuat nilai ganda, jadi lebih baik tidak dikirim. */
      if(!fatal&&!group.matevBaru){
        try{lama=await bacaNilai();}
        catch(error){
          const kode=reasonCodeFrom(error);
          if(FATAL_CODES.has(kode))fatal=kode;
          else{for(const item of group.rows)lapor(),hasil.items.push(gagal(item.row,'SCORE_LIST_FAILED'));continue;}
        }
      }
      const terkirim=[];
      const nilaiCocok=(row,item)=>Boolean(row)&&str(row.nilai_kognitif_angka)!==''&&Math.abs(Number(row.nilai_kognitif_angka)-item.nilai)<0.01;
      for(const item of group.rows){
        lapor();
        if(fatal){hasil.items.push(gagal(item.row,fatal));continue;}
        const sebelumnya=lama.get(item.member.anggotaRombelId);
        const sekarang=dapodikTimestamp();
        const baris={
          nilai_id:sebelumnya?str(sebelumnya.nilai_id):acakId(),id_evaluasi:group.idEvaluasi,
          anggota_rombel_id:item.member.anggotaRombelId,nilai_kognitif_angka:item.nilai.toFixed(2),
          nilai_kognitif_huruf:null,ket_kognitif:KET_KOGNITIF,nilai_psim_angka:null,nilai_psim_huruf:null,ket_psim:null,
          a_beku:'1',rapor_ke:'1',create_date:(sebelumnya&&str(sebelumnya.create_date))||sekarang,last_update:sekarang,
          soft_delete:'0',last_sync:NILAI_LAST_SYNC,updater_id:ctx.sekolahId
        };
        try{
          try{await postRow(config,DAPODIK_ENDPOINTS.scores,baris,{table:'rapor'});}
          catch(error){
            if(!tersendat(error))throw error;
            /* Jawabannya hilang, tetapi nilainya mungkin sudah tersimpan. Dibaca dahulu, dan
               hanya dikirim lagi bila memang belum ada, supaya tidak menjadi nilai ganda. */
            await jedaUlang();
            const ada=(await bacaNilai()).get(item.member.anggotaRombelId);
            if(!nilaiCocok(ada,item))await postRow(config,DAPODIK_ENDPOINTS.scores,ada?{...baris,nilai_id:str(ada.nilai_id)}:baris,{table:'rapor'});
          }
          terkirim.push(item);
        }catch(error){
          const kode=reasonCodeFrom(error);
          if(FATAL_CODES.has(kode))fatal=kode;
          hasil.items.push(gagal(item.row,kode));
        }
      }
      /* Berhasil hanya bila nilainya benar-benar terbaca kembali dari Dapodik. */
      if(terkirim.length){
        let kini=new Map();
        try{kini=await bacaNilai();}catch(error){const kode=reasonCodeFrom(error);if(FATAL_CODES.has(kode))fatal=kode;}
        for(const item of terkirim){
          const row=kini.get(item.member.anggotaRombelId);
          const cocok=nilaiCocok(row,item);
          /* rombelId dicatat supaya aplikasi tahu nilai ini berada di rombel Dapodik mana (v1.5.37). */
          hasil.items.push(cocok?{queueId:item.row.queueId,status:'success',rombelId:str(item.member.rombelId)}:gagal(item.row,'NOT_VERIFIED'));
        }
      }
    }
    return hasil;
  }

  /* Cari Dapodik di Jaringan: setiap alamat pada jaringan lokal perangkat ini (/24 per kartu
     jaringan, hanya alamat privat) dicoba pada port 5774. Hanya membuka sambungan sesaat;
     tidak ada token atau data yang dikirim. */
  async function discover({port=DAPODIK_PORT,probeTimeoutMs=600,concurrency=64}={}){
    if(typeof cobaPort!=='function')throw new Error('Pencarian Dapodik tidak tersedia di perangkat ini.');
    let alamat=[];
    try{alamat=await alamatLokal()||[];}catch{alamat=[];}
    const subnets=localSubnets(alamat);
    const kandidat=['127.0.0.1'];
    for(const {prefix} of subnets)for(let i=1;i<=254;i+=1)kandidat.push(`${prefix}.${i}`);
    const unik=[...new Set(kandidat)];
    const ditemukan=[];
    let posisi=0;
    async function pekerja(){
      while(posisi<unik.length){
        const host=unik[posisi++];
        let buka=false;
        try{buka=await cobaPort(host,port,probeTimeoutMs);}catch{buka=false;}
        if(buka===true)ditemukan.push(host);
      }
    }
    await Promise.all(Array.from({length:Math.min(concurrency,unik.length)},pekerja));
    const sendiri=new Set(subnets.map(item=>item.self));
    const urut=host=>host.split('.').reduce((n,part)=>n*256+Number(part),0);
    return {
      networks:subnets.map(item=>`${item.prefix}.0/24`),
      found:ditemukan.sort((a,b)=>urut(a)-urut(b)).map(host=>({address:host,url:`http://${host}:${port}`,thisComputer:host==='127.0.0.1'||sendiri.has(host)}))
    };
  }

  return {test,pull,push,discover,endpoints:{...DAPODIK_ENDPOINTS}};
}

export { createDapodikProtocol, localSubnets, reasonCodeFrom, galatHttp, DAPODIK_ENDPOINTS, DAPODIK_PORT, PESAN_TAK_TERHUBUNG, BATAS_BYTE };
