/* v1.5.34: tarik data Dapodik tidak merusak data sekolah. Memakai Dapodik TIRUAN dan database di memori; tidak menyentuh Dapodik asli. */
import test from 'node:test';
import path from 'node:path';
import http from 'node:http';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';

const akar=path.resolve(import.meta.dirname,'..');
const isi=new Map();
globalThis.localStorage={getItem:k=>isi.has(k)?isi.get(k):null,setItem:(k,v)=>{isi.set(k,String(v));},removeItem:k=>{isi.delete(k);}};
const muat=nama=>import(pathToFileURL(path.join(akar,'src/services',nama)).href);
const storage=await muat('storage.js'),sync=await muat('dapodik-sync.js'),adapter=await muat('dapodik-adapter.js'),protokol=await muat('dapodik-protokol.js');
const require=createRequire(import.meta.url);
const {createDapodikClient}=require(path.join(akar,'electron/dapodik-client.cjs'));
const {createDapodikBridge}=require(path.join(akar,'electron/dapodik-bridge.cjs'));

const NPSN='12345678';
const sesi=jenis=>({role:'admin',username:'uji',academicYear:'2026/2027',semester:`${jenis} 2026/2027`});
const siswa=(id,nisn,kelas,x={})=>({id,nisn,nis:`nis-${id}`,name:`Siswa ${id}`,gender:'L',classId:kelas,academicYear:'2026/2027',semester:'Ganjil 2026/2027',origin:'dapodik',dapodikId:`d${id}`,isActive:true,...x});
function siapkan(daftar){
  isi.clear();storage.invalidateDbCache();
  storage.updateDb(db=>{for(const s of daftar)db.students[`${s.academicYear}|${s.semester}|${s.classId}|${s.id}`]=s;return db;});
}
const pd=(id,nisn,rombel,x={})=>({peserta_didik_id:`d${id}`,nama:`Siswa ${id}`,nisn,nipd:`nis-${id}`,jenis_kelamin:'L',rombongan_belajar_id:rombel,...x});
const R1={rombongan_belajar_id:'r1',nama:'1A',tingkat_pendidikan_id:1},R2={rombongan_belajar_id:'r2',nama:'1B',tingkat_pendidikan_id:1};
const mentah=(students,classes=[R1,R2],sekolah={})=>({school:{rows:{npsn:NPSN,nama:'SD Uji',...sekolah}},teachers:{rows:[]},students:{rows:students},classes:{rows:classes},subjects:null,lessons:null});
function pratinjau(s,data){
  return sync.buildDapodikPreview(s,adapter.normalizeDapodikDataset(data),{npsn:NPSN,semesterId:adapter.semesterDapodikDariSesi(s),otomatis:true});
}
const bawaan=p=>sync.selectableDapodikActions(p).filter(i=>i.action!=='conflict'&&i.defaultAccepted!==false).map(i=>i.id);
const terapkan=(s,p)=>sync.applyDapodikPreview(s,p,{acceptedActionIds:bawaan(p)});
const semua=()=>storage.loadDb().students;
const cari=(id,semester='Ganjil 2026/2027')=>Object.entries(semua()).filter(([k])=>k.startsWith(`2026/2027|${semester}|`)).map(([,v])=>v).find(v=>v.id===id);
const DUA=()=>[siswa('1','0011111111','1A'),siswa('2','0022222222','1B')];

const uji=[];const tes=(nama,fn)=>uji.push([nama,fn]);
tes('1 NIS dibaca dari kolom nipd',()=>{siapkan(DUA());const p=pratinjau(sesi('Ganjil'),mentah([pd('1','0011111111','r1',{nipd:'BARU'}),pd('2','0022222222','r2')]));terapkan(sesi('Ganjil'),p);assert.equal(cari('1').nis,'BARU');assert.equal(cari('2').nis,'nis-2');});
tes('1b NIS/NISN/JK kosong tidak menghapus isian lokal',()=>{siapkan(DUA());const p=pratinjau(sesi('Ganjil'),mentah([pd('1','','r1',{nipd:'',jenis_kelamin:'',tempat_lahir:'Bekasi'}),pd('2','0022222222','r2')]));terapkan(sesi('Ganjil'),p);const s=cari('1');assert.deepEqual([s.nis,s.nisn,s.gender,s.birthPlace],['nis-1','0011111111','L','Bekasi']);});
tes('2 rombel tak dikenal tidak menonaktifkan siswa',()=>{siapkan(DUA());const p=pratinjau(sesi('Ganjil'),mentah([pd('1','0011111111','r1'),pd('2','0022222222','r9')],[R1,{rombongan_belajar_id:'r9',nama:'Kelas 1 Melati',tingkat_pendidikan_id:1}]));assert.equal(p.counts.conflict,1);assert.equal(p.counts.archive,0);terapkan(sesi('Ganjil'),p);assert.equal(cari('2').isActive,true);});
tes('2b NISN ganda lokal tidak ikut dinonaktifkan',()=>{siapkan([siswa('1','0011111111','1A',{dapodikId:''}),siswa('2','0011111111','1B',{dapodikId:''})]);const p=pratinjau(sesi('Ganjil'),mentah([pd('9','0011111111','r1')]));assert.equal(p.counts.conflict,1);assert.equal(p.counts.archive,0);});
tes('3 daftar siswa kosong tidak menonaktifkan siapa pun',()=>{siapkan(DUA());const p=pratinjau(sesi('Ganjil'),mentah([]));assert.equal(p.counts.archive,0);assert.ok(p.peringatan.some(t=>/satu pun siswa/.test(t)));});
tes('3b siswa yang memang hilang tetap diusulkan nonaktif',()=>{siapkan(DUA());const p=pratinjau(sesi('Ganjil'),mentah([pd('1','0011111111','r1')]));assert.equal(p.counts.archive,1);terapkan(sesi('Ganjil'),p);assert.equal(cari('2').isActive,false);});
tes('5 semester dibaca dari rombel dan ditolak bila berbeda',()=>{siapkan(DUA());assert.throws(()=>pratinjau(sesi('Ganjil'),mentah([pd('1','0011111111','r1')],[{...R1,semester_id:'20262'}])),/Semester Dapodik berbeda/);});
tes('5b semester sama diterima, tanpa semester diberi peringatan',()=>{siapkan(DUA());const a=pratinjau(sesi('Ganjil'),mentah([pd('1','0011111111','r1')],[{...R1,semester_id:'20261'}]));assert.equal(a.peringatan.length,0);const b=pratinjau(sesi('Ganjil'),mentah([pd('1','0011111111','r1')]));assert.ok(b.peringatan.some(t=>/tidak menyebutkan semester/.test(t)));});
tes('6 pratinjau Genap tidak menulis ke database',()=>{siapkan(DUA());const sebelum=JSON.stringify(semua());const p=pratinjau(sesi('Genap'),mentah([pd('1','0011111111','r1'),pd('2','0022222222','r2')]));assert.equal(p.counts.create,0);assert.equal(JSON.stringify(semua()),sebelum);});
tes('7 siswa terhapus di Dapodik tidak dibuat, yang lama dinonaktifkan',()=>{siapkan(DUA());const p=pratinjau(sesi('Ganjil'),mentah([pd('1','0011111111','r1'),pd('2','0022222222','r2',{soft_delete:'1'}),pd('3','0033333333','r2',{soft_delete:'1'})]));assert.equal(p.counts.create,0);assert.equal(p.counts.archive,1);});
tes('8 Terapkan di Genap berhasil dan Ganjil tidak berubah',()=>{siapkan(DUA());const ganjil=JSON.stringify([cari('1'),cari('2')]);const p=pratinjau(sesi('Genap'),mentah([pd('1','0011111111','r2',{nama:'Nama Baru'}),pd('2','0022222222','r2')]));terapkan(sesi('Genap'),p);assert.equal(JSON.stringify([cari('1'),cari('2')]),ganjil);const g=cari('1','Genap 2026/2027');/* v1.5.37: rombel Dapodik yang berbeda tidak memindahkan siswa yang sudah ada. */assert.deepEqual([g.name,g.classId,g.semester],['Nama Baru','1A','Genap 2026/2027']);});
tes('siswa baru ditambahkan, siswa manual tidak disentuh',()=>{siapkan([siswa('m','0099999999','1A',{origin:'manual-admin',dapodikId:''})]);const p=pratinjau(sesi('Ganjil'),mentah([pd('1','0011111111','r1')]));terapkan(sesi('Ganjil'),p);assert.equal(cari('m').isActive,true);assert.equal(Object.values(semua()).find(s=>s.dapodikId==='d1').nis,'nis-1');});

/* Bridge Windows lengkap terhadap Dapodik tiruan. */
const jalur=[];
const DATA={getSekolah:{rows:{npsn:NPSN,nama:'SD Uji'}},getGtk:{rows:[]},getPesertaDidik:{rows:[pd('1','0011111111','r1')]},getRombonganBelajar:{rows:[{...R1,semester_id:'20261'}]}};
const server=http.createServer((req,res)=>{jalur.push(req.url);const nama=req.url.match(/WebService\/(\w+)/)?.[1];
  if(req.headers.authorization==='Bearer tak-terdaftar'){res.end('HTTP/1.0 403 Forbidden\r\nCache-Control: no-cache\r\nDate:          Wed, 23 Dec 2026 06:12:45 GMT\r\n\r\n{"success":false,"http_code":403,"status_code":"Forbidden","message":"Aplikasi tak-terdaftar tidak terdaftar pada Web Service Dapodik"}');return;}
  if(req.headers.authorization==='Bearer berkepala'&&DATA[nama]){res.end('HTTP/1.0 200 OK\r\nCache-Control: no-cache\r\n\r\n'+JSON.stringify(DATA[nama]));return;}
  if(req.headers.authorization!=='Bearer benar'||!DATA[nama]){res.end('Access denied - You are not authorized to access this page. #1');return;}
  res.end(JSON.stringify(DATA[nama]));});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const jembatan=token=>createDapodikBridge({bridgeToken:'x',client:createDapodikClient({}),configStore:{loadWithToken:()=>({baseUrl:`http://127.0.0.1:${server.address().port}`,npsn:NPSN,semesterId:'',token})}});
const panggil=(token,aksi,body={})=>jembatan(token)({method:'POST',url:`/__erapor/dapodik/${aksi}`,headers:{host:'127.0.0.1','content-type':'application/json','x-erapor-bridge-token':'x'},body:JSON.stringify(body)});
tes('4 token salah memberi pesan yang jelas',async()=>{const h=await panggil('salah','test');assert.match(JSON.parse(h.body).error,/Token Dapodik ditolak/);});
tes('4c balasan 403 mentah menampilkan alasan Dapodik tanpa token',async()=>{for(const aksi of ['test','pull']){const h=await panggil('tak-terdaftar',aksi);const e=JSON.parse(h.body).error;assert.match(e,/Token Dapodik ditolak\. Pesan dari Dapodik: "Aplikasi \*\*\* tidak terdaftar/);assert.ok(!e.includes('tak-terdaftar'));}});
tes('4d data sah dengan kepala HTTP mentah tetap terbaca',async()=>{const h=await panggil('berkepala','test');assert.equal(JSON.parse(h.body).school.npsn,NPSN);});
tes('4b tarik lengkap lewat bridge, semester ikut terkirim',async()=>{jalur.length=0;const h=await panggil('benar','pull',{semesterId:'20261'});assert.equal(h.status,200);assert.ok(jalur.length>=4&&jalur.every(u=>/semester_id=20261/.test(u)),jalur.join(' '));const d=adapter.normalizeDapodikDataset(JSON.parse(h.body));assert.equal(d.school.semesterId,'20261');assert.equal(d.students[0].nis,'nis-1');});

for(const [nama,fn] of uji)test(nama,fn);
test.after(()=>{server.closeAllConnections();server.close();});
