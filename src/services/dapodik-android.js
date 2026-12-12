import { createDapodikClient } from './dapodik-client-core.js';

/* JALUR DAPODIK UNTUK APLIKASI ANDROID.

   HP tidak bisa menghubungi Dapodik langsung dari halaman (Dapodik hanya HTTP biasa dan tidak
   mengizinkan halaman lain membaca jawabannya). Jadi permintaan diteruskan ke bagian Android
   asli (NativeDapodikBridge.java), yang:
     - menyimpan token Dapodik terenkripsi di Android Keystore dan tidak pernah mengembalikannya;
     - hanya mau menghubungi alamat IP jaringan lokal (laptop Dapodik di WiFi yang sama).
   Logika format e-Rapor (Ambil Data, Kirim Matev, Kirim Nilai) memakai inti yang sama persis
   dengan aplikasi Windows: src/services/dapodik-client-core.js. */

const TOKEN_PLACEHOLDER='__TOKEN_DAPODIK_ANDROID__';
let urutan=0;
const menunggu=new Map();

function pasangPenerima(env){
  if(env.__nativeDapodikDone)return;
  env.__nativeDapodikDone=(id,hasil)=>{
    const selesai=menunggu.get(id);
    if(!selesai)return;
    menunggu.delete(id);
    let isi=null;try{isi=JSON.parse(hasil);}catch{isi={failure:'network'};}
    selesai(isi);
  };
}
function panggil(env,metode,...args){
  pasangPenerima(env);
  return new Promise(resolve=>{
    const id=`d${Date.now().toString(36)}${(urutan++).toString(36)}`;
    menunggu.set(id,resolve);
    try{env.NativeDapodik[metode](id,...args);}
    catch{menunggu.delete(id);resolve({failure:'network'});}
  });
}

export function androidDapodikAvailable(env=globalThis){
  return Boolean(env?.NativeDapodik&&typeof env.NativeDapodik.request==='function');
}

/* Bentuk jawaban yang dimengerti inti klien (mirip fetch). */
function jawaban(status,teks){
  return {ok:status>=200&&status<300,status,headers:{get:()=>null},text:async()=>teks};
}

export function createAndroidDapodikBridge({env=globalThis,timeoutMs=15000}={}){
  const fetchImpl=async(url,options={})=>{
    const headers={...(options.headers||{})};
    if(headers.Authorization)headers.Authorization=`Bearer ${TOKEN_PLACEHOLDER}`;
    const hasil=await panggil(env,'request',JSON.stringify({url:String(url),method:options.method||'GET',headers,body:options.body??null,timeoutMs}));
    if(hasil?.failure==='timeout'){const error=new Error('timeout');error.name='TimeoutError';throw error;}
    if(hasil?.failure||!Number.isInteger(hasil?.status))throw new Error('network');
    return jawaban(hasil.status,String(hasil.body??''));
  };
  const probe=async(host,port,timeout)=>Boolean((await panggil(env,'probe',host,port,timeout))?.open);
  const interfaces=()=>{
    let daftar=[];try{daftar=JSON.parse(env.NativeDapodik.localIPv4()||'[]');}catch{daftar=[];}
    return {android:daftar.map(address=>({family:'IPv4',address,internal:false}))};
  };
  /* Android tidak memakai DNS: alamat Dapodik ditulis sebagai IP, atau localhost. */
  const lookup=async host=>{if(String(host).toLowerCase()==='localhost')return [{address:'127.0.0.1'}];throw new Error('Gunakan alamat IP laptop Dapodik.');};
  const client=createDapodikClient({fetchImpl,probe,interfaces,lookup,timeoutMs});

  function bacaJson(teks){
    let isi=null;try{isi=JSON.parse(teks);}catch{throw new Error('Penyimpanan Dapodik di HP ini tidak dapat dibaca.');}
    if(isi?.error)throw new Error(isi.error);
    return isi;
  }
  /* Konfigurasi dengan penanda token: token asli hanya dipasang oleh bagian Android. */
  function configUntukKlien(){
    const publik=bacaJson(env.NativeDapodik.loadPublic());
    if(!publik.baseUrl||!publik.tokenConfigured)throw new Error('Dapodik belum dikonfigurasi pada aplikasi Android ini.');
    return {...publik,token:TOKEN_PLACEHOLDER};
  }

  return {
    platform:()=>androidDapodikAvailable(env)?{available:true,platform:'android',reason:''}:{available:false,platform:'web',reason:''},
    getConfig:async()=>bacaJson(env.NativeDapodik.loadPublic()),
    saveConfig:async input=>bacaJson(env.NativeDapodik.save(JSON.stringify(input||{}))),
    clearConfig:async()=>{env.NativeDapodik.clear();return bacaJson(env.NativeDapodik.loadPublic());},
    test:async()=>client.test(configUntukKlien()),
    pull:async()=>client.pull(configUntukKlien()),
    push:async payload=>client.push(configUntukKlien(),payload||{}),
    discover:async()=>client.discover()
  };
}
