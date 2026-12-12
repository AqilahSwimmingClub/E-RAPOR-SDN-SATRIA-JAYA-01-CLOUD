import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createRequire } from 'node:module';
const require=createRequire(import.meta.url);
const { createDapodikClient, localSubnets, validateDapodikUrl } = require('../electron/dapodik-client.cjs');
const { createDapodikBridge } = require('../electron/dapodik-bridge.cjs');

/* Aplikasi rapor tidak harus dipasang di laptop Dapodik: cukup satu jaringan. */

test('Alamat Dapodik di laptop lain pada jaringan sekolah diterima, alamat internet ditolak',async()=>{
  for(const url of ['http://192.168.1.10:5774','http://10.0.0.5:5774','http://172.16.3.4:5774','http://localhost:5774'])
    assert.ok(await validateDapodikUrl(url,async()=>[{address:'127.0.0.1'}]),url);
  await assert.rejects(()=>validateDapodikUrl('http://8.8.8.8:5774'),/jaringan privat/);
});

test('Jaringan yang dipindai hanya jaringan lokal privat milik komputer ini',()=>{
  const subnets=localSubnets({
    wifi:[{family:'IPv4',address:'192.168.1.23',internal:false},{family:'IPv6',address:'fe80::1',internal:false}],
    lo:[{family:'IPv4',address:'127.0.0.1',internal:true}],
    publik:[{family:'IPv4',address:'36.80.1.2',internal:false}],
    apipa:[{family:4,address:'169.254.10.10',internal:false}]
  });
  assert.deepEqual(subnets,[{prefix:'192.168.1',self:'192.168.1.23'}]);
});

test('Cari Dapodik menemukan laptop Dapodik di jaringan tanpa mengirim token',async()=>{
  const dicoba=[];
  const client=createDapodikClient({
    fetchImpl:async()=>{throw new Error('tidak boleh ada permintaan HTTP');},
    interfaces:()=>({wifi:[{family:'IPv4',address:'192.168.1.23',internal:false}]}),
    probe:async(host,port)=>{dicoba.push(host);assert.equal(port,5774);return host==='192.168.1.10';}
  });
  const hasil=await client.discover();
  assert.equal(dicoba.length,255,'localhost + 254 alamat');
  assert.deepEqual(hasil.networks,['192.168.1.0/24']);
  assert.deepEqual(hasil.found,[{address:'192.168.1.10',url:'http://192.168.1.10:5774',thisComputer:false}]);
});

test('Cari Dapodik sungguhan menemukan layanan yang menyala di komputer ini',async()=>{
  const server=http.createServer((req,res)=>res.end('{}'));
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  try{
    const port=server.address().port;
    const client=createDapodikClient({interfaces:()=>({})});
    const hasil=await client.discover({port,probeTimeoutMs:500});
    assert.deepEqual(hasil.found.map(item=>[item.url,item.thisComputer]),[[`http://127.0.0.1:${port}`,true]]);
  }finally{server.close();}
});

test('Laptop Dapodik tak terjangkau: pesan menjelaskan jaringan, IP, dan firewall',async()=>{
  const client=createDapodikClient({fetchImpl:async()=>{throw new TypeError('fetch failed http://192.168.1.10:5774 Bearer RAHASIA');}});
  await assert.rejects(()=>client.test({baseUrl:'http://192.168.1.10:5774',npsn:'20218098',semesterId:'20252',token:'RAHASIA'}),
    error=>/satu jaringan/.test(error.message)&&/5774/.test(error.message)&&/Firewall/.test(error.message)&&!/RAHASIA/.test(error.message));
});

test('Bridge meneruskan pesan jaringan yang aman dan melayani Cari Dapodik',async()=>{
  const TOKEN='t'.repeat(32);
  const store={loadPublic:()=>({}),loadWithToken:()=>({baseUrl:'http://192.168.1.10:5774',token:'RAHASIA'}),save:x=>x,clear(){}};
  const client={
    test:()=>Promise.reject(new Error('Tidak dapat terhubung ke Dapodik. Pastikan aplikasi Dapodik menyala dan alamatnya benar.')),
    pull:()=>Promise.resolve({}),push:()=>Promise.resolve({}),
    discover:()=>Promise.resolve({networks:['192.168.1.0/24'],found:[{address:'192.168.1.10',url:'http://192.168.1.10:5774',thisComputer:false}]})
  };
  const bridge=createDapodikBridge({bridgeToken:TOKEN,configStore:store,client});
  const minta=(action)=>bridge({method:'POST',url:`/__erapor/dapodik/${action}`,headers:{host:'127.0.0.1:5321','x-erapor-bridge-token':TOKEN,'content-type':'application/json'},body:'{}'});
  const uji=await minta('test');
  assert.match(JSON.parse(uji.body).error,/Tidak dapat terhubung ke Dapodik/);
  assert.doesNotMatch(uji.body,/RAHASIA/);
  const cari=await minta('discover');
  assert.equal(cari.status,200);
  assert.equal(JSON.parse(cari.body).found[0].url,'http://192.168.1.10:5774');
});
