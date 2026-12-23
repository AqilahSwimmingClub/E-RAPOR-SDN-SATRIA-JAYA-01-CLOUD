'use strict';

const net=require('node:net');
const dns=require('node:dns').promises;
const os=require('node:os');
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');

/* Klien Dapodik untuk proses utama Electron (aplikasi Windows).

   v1.5.8: aturan Dapodik (format resmi e-Rapor, Kirim Matev, Kirim Nilai, semester otomatis,
   Cari Dapodik di Jaringan) TIDAK ditulis di sini, melainkan di src/services/dapodik-protokol.js
   yang juga dipakai aplikasi Android, sehingga hasil Windows dan Android selalu sama.
   Berkas ini hanya "kabel" khusus Windows:
     (1) pengaman alamat: target dibatasi loopback/jaringan privat, atau VPN sekolah yang
         komputer ini sendiri ikuti (v1.5.6), supaya token tidak pernah terkirim ke internet;
     (2) token Bearer disisipkan di sini dan tidak pernah dikembalikan ke halaman;
     (3) seluruh kesalahan jaringan diubah menjadi pesan Indonesia yang aman, karena pesan asli
         dapat memuat URL beserta kredensial. */

/* Berkas protokol bersama dibaca sebagai teks lalu dijalankan, bukan dimuat sebagai modul,
   supaya tidak bergantung pada dukungan modul ES di dalam paket asar aplikasi terpasang.
   Berkas itu sengaja tanpa import dan hanya punya satu baris "export { ... };" di akhir. */
function muatProtokol(){
  const lokasi=[path.join(__dirname,'..','src','services','dapodik-protokol.js'),path.join(__dirname,'..','dist','src','services','dapodik-protokol.js')];
  for(const berkas of lokasi){
    if(!fs.existsSync(berkas))continue;
    const teks=fs.readFileSync(berkas,'utf8');
    const ekspor=teks.match(/^export\s*\{([^}]*)\};?\s*$/m);
    if(!ekspor||/^\s*import\s/m.test(teks))throw new Error('Berkas protokol Dapodik tidak sesuai aturan.');
    const nama=ekspor[1].split(',').map(item=>item.trim()).filter(Boolean);
    return new Function(`${teks.replace(ekspor[0],'')}\nreturn {${nama.join(',')}};`)();
  }
  throw new Error('Berkas protokol Dapodik tidak ditemukan.');
}
const protokol=muatProtokol();
const ENDPOINTS=protokol.DAPODIK_ENDPOINTS;

function isPrivateAddress(address){
  const host=String(address==null?'':address).trim().replace(/^\[|\]$/g,'').replace(/%.*$/,'');
  if(!host)return false;
  if(net.isIPv6(host)){
    const lower=host.toLowerCase();
    if(lower==='::1')return true;
    if(lower.startsWith('fc')||lower.startsWith('fd'))return true;
    if(lower.startsWith('fe80'))return true;
    const mapped=lower.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    return mapped?isPrivateAddress(mapped[1]):false;
  }
  if(!net.isIPv4(host))return false;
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

/* JARINGAN VPN SEKOLAH (v1.5.6, permintaan pemilik).

   Sebagian sekolah menyambungkan komputer Dapodik lewat VPN, misalnya Radmin VPN yang memberi
   alamat 26.x.x.x. Rentang itu secara resmi alamat internet umum, sehingga tidak lolos
   isPrivateAddress. Agar token tidak pernah terkirim ke server sembarangan di internet,
   alamat VPN HANYA diterima bila komputer ini sendiri sedang tersambung ke VPN yang sama,
   dibuktikan dengan adaptor jaringan lokal yang beralamat dalam rentang yang sama.
     - Radmin VPN : 26.0.0.0/8
     - Tailscale  : 100.64.0.0/10 */
const JARINGAN_VPN=[
  {nama:'Radmin VPN',cocok:([a])=>a===26},
  {nama:'Tailscale',cocok:([a,b])=>a===100&&b>=64&&b<=127},
];

function oktet(address){
  const host=String(address==null?'':address).trim();
  if(!net.isIPv4(host))return null;
  return host.split('.').map(Number);
}

function jaringanVpn(address){
  const bagian=oktet(address);
  return bagian?JARINGAN_VPN.find(item=>item.cocok(bagian))||null:null;
}

function alamatAdaptorLokal(){
  const hasil=[];
  for(const daftar of Object.values(os.networkInterfaces()||{}))
    for(const item of daftar||[])if(item&&(item.family==='IPv4'||item.family===4))hasil.push(item.address);
  return hasil;
}

function alamatDiizinkan(address,adaptorLokal){
  if(isPrivateAddress(address))return true;
  const vpn=jaringanVpn(address);
  return !!vpn&&adaptorLokal.some(lokal=>jaringanVpn(lokal)===vpn);
}

async function validateDapodikUrl(value,lookup=(host)=>dns.lookup(host,{all:true}),bacaAdaptor=alamatAdaptorLokal){
  let url;
  try{url=new URL(String(value==null?'':value));}
  catch{throw new Error('URL Dapodik tidak valid. Contoh: http://localhost:5774');}
  if(!['http:','https:'].includes(url.protocol))throw new Error('URL Dapodik harus HTTP atau HTTPS.');
  const host=url.hostname.replace(/^\[|\]$/g,'');
  let addresses;
  if(net.isIP(host))addresses=[{address:host}];
  else{
    try{addresses=await lookup(host,{all:true});}
    catch{throw new Error('Nama host Dapodik tidak dapat ditemukan pada jaringan ini.');}
  }
  const daftar=Array.isArray(addresses)?addresses:[addresses];
  /* Satu jawaban publik saja sudah cukup untuk menolak: nama host yang sama bisa
     me-resolve ke alamat berbeda pada permintaan berikutnya. */
  let adaptorLokal=[];
  try{adaptorLokal=bacaAdaptor()||[];}catch{adaptorLokal=[];}
  if(!daftar.length||daftar.some(item=>!alamatDiizinkan(item&&item.address,adaptorLokal))){
    const vpn=daftar.map(item=>jaringanVpn(item&&item.address)).find(Boolean);
    if(vpn)throw new Error(`Alamat ini milik jaringan ${vpn.nama}. Sambungkan komputer ini ke ${vpn.nama} sekolah terlebih dahulu, lalu coba lagi.`);
    throw new Error('URL Dapodik harus mengarah ke komputer lokal atau jaringan privat.');
  }
  url.search='';url.hash='';
  return url;
}

/* Uji port untuk Cari Dapodik di Jaringan: hanya membuka sambungan TCP sesaat ke alamat
   privat. Tidak ada token atau data yang dikirim. */
function tcpOpen(host,port,timeoutMs){
  if(!isPrivateAddress(host))return Promise.resolve(false);
  return new Promise(resolve=>{
    const socket=net.createConnection({host,port});
    const selesai=hasil=>{socket.removeAllListeners();socket.destroy();resolve(hasil);};
    socket.setTimeout(timeoutMs,()=>selesai(false));
    socket.once('connect',()=>selesai(true));
    socket.once('error',()=>selesai(false));
  });
}

function createDapodikClient({fetchImpl=globalThis.fetch,lookup,bacaAdaptor,timeoutMs=15000,probe=tcpOpen}={}){
  if(typeof fetchImpl!=='function')throw new Error('Klien Dapodik memerlukan implementasi fetch.');
  const adaptor=bacaAdaptor||alamatAdaptorLokal;

  /* Satu permintaan ke Dapodik. Jawaban {status,text} atau {error} dengan pesan aman. */
  function buatKabel(config){
    return async(method,jalur,isi)=>{
      let base;
      try{base=await validateDapodikUrl(config&&config.baseUrl,lookup,adaptor);}
      catch(error){return {error:error.message};}
      const basePath=base.pathname.replace(/\/+$/,'');
      const url=new URL(`${basePath}${jalur}`,base.origin);
      const headers={Accept:'application/json'};
      const token=String((config&&config.token)||'').trim();
      if(token)headers.Authorization=`Bearer ${token}`;
      /* Seperti e-Rapor resmi: satu baris JSON dengan Content-Type form-urlencoded. */
      if(method==='POST')headers['Content-Type']='application/x-www-form-urlencoded';
      let response;
      try{
        response=await fetchImpl(url,{method,headers,body:method==='POST'?(isi||'{}'):undefined,signal:AbortSignal.timeout(timeoutMs),redirect:'error'});
      }catch(error){
        /* Pesan asli bisa memuat URL lengkap beserta header; tidak pernah diteruskan. */
        if(error&&(error.name==='TimeoutError'||error.name==='AbortError'))return {error:'Dapodik tidak menjawab tepat waktu. Pastikan aplikasi Dapodik sedang berjalan.'};
        return {error:protokol.PESAN_TAK_TERHUBUNG};
      }
      if(!response.ok)return {status:response.status,text:''};
      const declared=Number(response.headers&&response.headers.get&&response.headers.get('Content-Length'));
      if(Number.isFinite(declared)&&declared>protokol.BATAS_BYTE)return {error:'Respons Dapodik terlalu besar untuk diproses.'};
      try{return {status:response.status,text:await response.text()};}
      catch{return {error:'Respons Dapodik tidak dapat dibaca.'};}
    };
  }

  const protokolUntuk=config=>protokol.createDapodikProtocol({
    kirimMentah:buatKabel(config),
    alamatLokal:()=>adaptor(),
    cobaPort:probe,
    acakId:()=>crypto.randomUUID()
  });

  return {
    test:config=>protokolUntuk(config).test(config),
    pull:(config,opsi)=>protokolUntuk(config).pull(config,opsi),
    push:(config,payload)=>protokolUntuk(config).push(config,payload),
    discover:options=>protokolUntuk({}).discover(options),
    endpoints:{...ENDPOINTS}
  };
}

module.exports={createDapodikClient,isPrivateAddress,validateDapodikUrl,jaringanVpn,DAPODIK_ENDPOINTS:ENDPOINTS};
