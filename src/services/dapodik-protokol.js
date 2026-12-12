/* PROTOKOL WEB SERVICE DAPODIK UNTUK ANDROID (v1.5.7).

   Padanan test/pull/push pada electron/dapodik-client.cjs. Bagian yang menyentuh jaringan dan
   token TIDAK ada di sini: `kirimMentah` disediakan jembatan native (DapodikInti.java), yang
   memeriksa alamat, menyisipkan token, lalu mengembalikan {status,text} atau {error}.
   Kesamaan perilaku dengan versi Windows dijaga tests/dapodik-android.test.js, yang menjalankan
   kedua klien terhadap jawaban Dapodik yang sama. */

export const DAPODIK_ENDPOINTS=Object.freeze({
  school:'/WebService/getSekolah',
  teachers:'/WebService/getGtk',
  students:'/WebService/getPesertaDidik',
  classes:'/WebService/getRombonganBelajar',
  subjects:'/WebService/getMataPelajaran',
  lessons:'/WebService/getPembelajaran',
  registrations:'/WebService/postMatevRapor',
  scores:'/WebService/postNilai'
});

const BATAS=10*1024*1024;

function galatHttp(status){
  if(status===401||status===403)return new Error('Token Dapodik ditolak. Perbarui token pada Pengaturan Web Service Dapodik.');
  if(status===404)return new Error('Endpoint Dapodik tidak ditemukan. Periksa alamat Web Service Dapodik.');
  if(status===408||status===504)return new Error('Dapodik tidak menjawab tepat waktu. Pastikan aplikasi Dapodik sedang berjalan.');
  return new Error(`Dapodik menolak permintaan (kode ${status}).`);
}

function alasan(error){
  const pesan=String(error?.message||'');
  if(/tidak menjawab tepat waktu/.test(pesan))return 'TIMEOUT';
  if(/[Tt]oken Dapodik ditolak/.test(pesan))return 'AUTH';
  if(/kode (\d+)/.test(pesan))return `HTTP_${pesan.match(/kode (\d+)/)[1]}`;
  if(/tidak ditemukan/.test(pesan))return 'HTTP_404';
  return 'NETWORK';
}

const digit=nilai=>String(nilai??'').replace(/\D/g,'');

export function createDapodikProtocol({kirimMentah}){
  async function request(config,endpoint,{method='GET',body=null}={}){
    const npsn=digit(config?.npsn);
    const jalur=method==='GET'&&npsn?`${endpoint}?npsn=${npsn}`:endpoint;
    const jawaban=await kirimMentah(method,jalur,body?JSON.stringify(body):'');
    if(jawaban?.error)throw new Error(String(jawaban.error));
    const status=Number(jawaban?.status);
    if(!(status>=200&&status<300))throw galatHttp(status);
    const teks=String(jawaban?.text??'');
    if(teks.length>BATAS)throw new Error('Respons Dapodik terlalu besar untuk diproses.');
    try{return JSON.parse(teks);}
    catch{throw new Error('Respons Dapodik tidak dapat dibaca sebagai JSON.');}
  }

  async function test(config){
    const school=await request(config,DAPODIK_ENDPOINTS.school);
    const isi=Array.isArray(school)?school:(school&&(school.rows||school.data||school.results))||[];
    const rows=Array.isArray(isi)?isi:(isi&&typeof isi==='object'?[isi]:[]);
    const first=rows[0]||{};
    const npsn=digit(first.npsn);
    const semesterId=String(first.semester_id??'').trim();
    const semesterAtur=String(config?.semesterId||'').trim();
    return {
      school:{npsn,name:String(first.nama??'').trim(),semesterId},
      semesterOtomatis:!semesterAtur,
      matches:npsn===digit(config?.npsn)&&(!semesterAtur||semesterId===semesterAtur)
    };
  }

  async function pull(config){
    const dataset={};
    for(const key of ['school','teachers','students','classes','subjects','lessons'])dataset[key]=await request(config,DAPODIK_ENDPOINTS[key]);
    return dataset;
  }

  async function push(config,payload){
    const registrations=payload?.registrations||[];
    const scores=payload?.scores||[];
    /* Semester otomatis: semester dikirim halaman (periode yang sedang dibuka), karena
       pengaturan sengaja dikosongkan. */
    const semesterId=String(payload?.semesterId||config?.semesterId||'').trim();
    const hasil={registrations:null,scores:null,items:[]};
    if(registrations.length){
      try{hasil.registrations=await request(config,DAPODIK_ENDPOINTS.registrations,{method:'POST',body:{npsn:config.npsn,semester_id:semesterId,rows:registrations}});}
      catch(error){return {...hasil,items:scores.map(row=>({queueId:row?.queueId,status:'failed',reasonCode:alasan(error)}))};}
    }
    if(!scores.length)return hasil;
    try{
      hasil.scores=await request(config,DAPODIK_ENDPOINTS.scores,{method:'POST',body:{npsn:config.npsn,semester_id:semesterId,table:'rapor',rows:scores}});
      const dilaporkan=new Map();
      const baris=hasil.scores?.rows||hasil.scores?.data||hasil.scores?.results||[];
      for(const row of Array.isArray(baris)?baris:[]){
        const id=String(row?.queueId||'');
        if(id)dilaporkan.set(id,String(row?.status||'').toLowerCase()==='failed'?'failed':'success');
      }
      hasil.items=scores.map(row=>{
        const id=row?.queueId;
        const status=dilaporkan.get(String(id||''))||'success';
        return status==='failed'?{queueId:id,status,reasonCode:'REJECTED'}:{queueId:id,status};
      });
      return hasil;
    }catch(error){
      const reasonCode=alasan(error);
      return {...hasil,items:scores.map(row=>({queueId:row?.queueId,status:'failed',reasonCode}))};
    }
  }

  return {test,pull,push};
}
