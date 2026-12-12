'use strict';

/* Klien Dapodik untuk proses utama Electron (aplikasi Windows).
   Seluruh logika (format resmi e-Rapor, pengaman alamat, pesan aman) ada di
   src/services/dapodik-client-core.js, dipakai bersama dengan aplikasi Android. Berkas ini
   hanya menambahkan alat yang khusus Node.js: DNS, daftar kartu jaringan, dan uji port TCP. */

const net=require('node:net');
const dns=require('node:dns').promises;
const os=require('node:os');
const path=require('node:path');
const fs=require('node:fs');

function muatInti(){
  /* Saat pengembangan intinya ada di ../src; pada aplikasi terpasang ada di ../dist/src. */
  for(const lokasi of [path.join(__dirname,'..','src','services','dapodik-client-core.js'),path.join(__dirname,'..','dist','src','services','dapodik-client-core.js')]){
    if(fs.existsSync(lokasi))return require(lokasi);
  }
  throw new Error('Modul inti Dapodik tidak ditemukan.');
}
const inti=muatInti();

function tcpOpen(host,port,timeoutMs){
  return new Promise(resolve=>{
    const socket=net.createConnection({host,port});
    const selesai=hasil=>{socket.removeAllListeners();socket.destroy();resolve(hasil);};
    socket.setTimeout(timeoutMs,()=>selesai(false));
    socket.once('connect',()=>selesai(true));
    socket.once('error',()=>selesai(false));
  });
}
const lookupDns=host=>dns.lookup(host,{all:true});

function createDapodikClient(options={}){
  const diisi=Object.fromEntries(Object.entries(options||{}).filter(([,value])=>value!==undefined));
  return inti.createDapodikClient({lookup:lookupDns,interfaces:()=>os.networkInterfaces(),probe:tcpOpen,...diisi});
}
function validateDapodikUrl(value,lookup=lookupDns){return inti.validateDapodikUrl(value,lookup);}

module.exports={
  createDapodikClient,validateDapodikUrl,
  isPrivateAddress:inti.isPrivateAddress,localSubnets:inti.localSubnets,
  DAPODIK_ENDPOINTS:inti.DAPODIK_ENDPOINTS,DAPODIK_PORT:inti.DAPODIK_PORT,PESAN_TAK_TERHUBUNG:inti.PESAN_TAK_TERHUBUNG
};
