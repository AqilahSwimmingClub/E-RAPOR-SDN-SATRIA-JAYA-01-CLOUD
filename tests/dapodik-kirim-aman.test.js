/* v1.5.34: Kirim Nilai aman (nilai kosong, ganda, per kelas, agama). Memakai Dapodik TIRUAN dan database di memori; tidak menyentuh Dapodik asli. */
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
const storage=await muat('storage.js'),sync=await muat('dapodik-sync.js');
const {createDapodikClient}=createRequire(import.meta.url)(path.join(akar,'electron/dapodik-client.cjs'));

const SEM='Ganjil 2026/2027',AWAL=`2026/2027|${SEM}|`;
const sesi={role:'admin',username:'uji',academicYear:'2026/2027',semester:SEM};
function siapkan(nilai){
  isi.clear();storage.invalidateDbCache();
  storage.updateDb(db=>{
    for(const id of ['1','2'])db.students[`${AWAL}1A|${id}`]={id,nisn:`00${id}`,nis:id,name:`Siswa ${id}`,gender:'L',classId:'1A',academicYear:'2026/2027',semester:SEM,origin:'dapodik',dapodikId:`d${id}`,isActive:true};
    db.dapodikMappings={'subject|uji-mapel':{dapodikId:'500',candidates:['500']}};
    for(const [id,n] of Object.entries(nilai))db.reportScores[`${AWAL}1A|uji-mapel|${id}`]={studentId:id,subjectId:'uji-mapel',finalScore:n,updatedAt:'t1'};
    return db;});
}
const ubah=(id,n,t)=>storage.updateDb(db=>{Object.assign(db.reportScores[`${AWAL}1A|uji-mapel|${id}`],{finalScore:n,updatedAt:t});return db;});

/* Dapodik tiruan yang benar-benar menyimpan matev dan nilai. */
let D;
const baru=(x={})=>{D={matev:[],nilai:[],post:[],semester:'20261',telan:false,nilaiRusak:false,kosong404:false,...x};};
const rows=r=>JSON.stringify({results:r.length,rows:r});
const server=http.createServer((req,res)=>{
  let b='';req.on('data',c=>b+=c);req.on('end',()=>{
    const u=new URL(req.url,'http://x'),n=u.pathname.split('/').pop();
    const kosong=()=>JSON.stringify({success:false,http_code:404,message:'Data tidak ditemukan'});
    if(n==='getSekolah')return res.end(JSON.stringify({rows:{npsn:'12345678',sekolah_id:'s1'}}));
    if(n==='getRombonganBelajar')return res.end(rows([{rombongan_belajar_id:'r1',nama:'1A',jenis_rombel:'1',ptk_id:'g1',semester_id:D.semester,
      anggota_rombel:[{peserta_didik_id:'d1',anggota_rombel_id:'a1'},{peserta_didik_id:'d2',anggota_rombel_id:'a2'}],
      pembelajaran:[{pembelajaran_id:'p1',mata_pelajaran_id:'500',ptk_id:'g1',nama_mata_pelajaran:'Uji'}]}]));
    if(n==='getMataPelajaran')return res.end(rows([{mata_pelajaran_id:'500',nama:'Uji'}]));
    if(n==='getMatevNilai')return res.end(D.kosong404&&!D.matev.length?kosong():rows(D.matev));
    if(n==='getNilai'){if(D.nilaiRusak){res.statusCode=500;return res.end('x');}
      const r=D.nilai.filter(i=>i.id_evaluasi===u.searchParams.get('id_evaluasi'));return res.end(D.kosong404&&!r.length?kosong():rows(r));}
    if(n==='postMatevRapor'||n==='postNilai'){const row=JSON.parse(b);D.post.push(n);
      if(!D.telan){const t=n==='postNilai'?D.nilai:D.matev,k=n==='postNilai'?'nilai_id':'id_evaluasi';const i=t.findIndex(x=>x[k]===row[k]);if(i<0)t.push(row);else t[i]=row;}
      return res.end(JSON.stringify({success:true,http_code:200}));}
    res.statusCode=404;res.end('x');});});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const klien=createDapodikClient({});
const push=(scores,mode='nilai')=>klien.push({baseUrl:`http://127.0.0.1:${server.address().port}`,npsn:'12345678',semesterId:'',token:'benar'},{mode,semesterId:'20261',scores});
const kirim=async daftar=>{const h=await push(daftar);sync.recordDapodikPushResult(sesi,h);return h;};
const antre=()=>sync.buildDapodikScoreQueue(sesi);
const angka=()=>Object.fromEntries(D.nilai.map(r=>[r.anggota_rombel_id,Number(r.nilai_kognitif_angka)]));

const uji=[];const tes=(n,f)=>uji.push([n,f]);
tes('A nilai terkirim lengkap dan tercatat berhasil',async()=>{baru();siapkan({1:88,2:90});await kirim(antre().items);assert.deepEqual(angka(),{a1:88,a2:90});assert.equal(D.matev.length,1);assert.equal(antre().summary.success,2);});
tes('B siswa tanpa nilai tidak dikirim sebagai 0',()=>{siapkan({1:88,2:null});const q=antre();assert.equal(q.items.length,1);assert.equal(q.blocked[0]?.reasonCode,'NO_SCORE');});
tes('B2 nilai 0 yang memang diisi tetap dikirim',()=>{siapkan({1:0});assert.equal(antre().items.length,1);});
tes('C revisi nilai memperbarui baris lama, tidak ganda',async()=>{baru();siapkan({1:80});await kirim(antre().items);ubah('1',95,'t2');await kirim(antre().items);assert.equal(D.nilai.length,1);assert.deepEqual(angka(),{a1:95});assert.equal(D.matev.length,1);});
tes('D daftar nilai lama gagal dibaca: tidak membuat nilai ganda',async()=>{baru();siapkan({1:80});await kirim(antre().items);ubah('1',95,'t2');D.nilaiRusak=true;const h=await kirim(antre().items);assert.equal(D.nilai.length,1);assert.equal(h.items[0].status,'failed');});
tes('E Dapodik menjawab sukses tetapi tidak menyimpan: dilaporkan gagal',async()=>{baru({telan:true});siapkan({1:80});const h=await kirim(antre().items);assert.equal(h.items[0].status,'failed');assert.equal(h.items[0].reasonCode,'NOT_VERIFIED');});
tes('F Coba Ulang tidak mengirim nilai lama yang sudah direvisi',async()=>{baru({telan:true});siapkan({1:80});const q=antre().items;sync.recordDapodikPushResult(sesi,{items:q.map(i=>({queueId:i.queueId,status:'failed',reasonCode:'TIMEOUT'}))});ubah('1',95,'t2');D.telan=false;await kirim(antre().items);await kirim(sync.retryableDapodikScores(sesi));assert.deepEqual(angka(),{a1:95});});
tes('G rombel Dapodik semester lain: tidak ada yang dikirim',async()=>{baru({semester:'20262'});siapkan({1:80});const h=await kirim(antre().items);assert.equal(D.post.length,0);assert.equal(h.items[0].reasonCode,'SEMESTER_MISMATCH');});
tes('H daftar kosong berupa jawaban 404 tetap bisa kirim pertama kali',async()=>{baru({kosong404:true});siapkan({1:80});const h=await kirim(antre().items);assert.equal(h.items[0].status,'success');assert.deepEqual(angka(),{a1:80});});
tes('I satu nilai saja: hanya satu nilai yang tertulis',async()=>{baru();siapkan({1:88,2:90});await kirim(antre().items.slice(0,1));assert.equal(D.nilai.length,1);assert.equal(antre().summary.ready,1);});

tes('J kirim per kelas hanya mengambil kelas itu',()=>{baru();siapkan({1:88,2:90});storage.updateDb(db=>{const k=`${AWAL}1A|2`,s=db.students[k];delete db.students[k];db.students[`${AWAL}1B|2`]={...s,classId:'1B'};return db;});
  const a=sync.buildDapodikScoreQueue(sesi,{classId:'1A'}),b=sync.buildDapodikScoreQueue(sesi,{classId:'1B'});
  assert.deepEqual([a.items.map(i=>i.dapodikStudentId),b.items.map(i=>i.dapodikStudentId),antre().items.length],[['d1'],['d2'],2]);
  sync.recordDapodikPushResult(sesi,{items:[...a.items,...b.items].map(i=>({queueId:i.queueId,status:'failed',reasonCode:'TIMEOUT'}))});
  assert.deepEqual(sync.retryableDapodikScores(sesi,{classId:'1B'}).map(i=>i.dapodikStudentId),['d2']);});

/* Kedua mapel agama diisi untuk setiap siswa, seperti yang terjadi pada kelas 5B. */
function siapkanAgama(agama){
  siapkan({});storage.updateDb(db=>{
    for(const [id,a] of Object.entries(agama)){db.students[`${AWAL}1A|${id}`].religion=a;
      for(const m of ['agama','agama_kristen','mtk'])db.reportScores[`${AWAL}1A|${m}|${id}`]={studentId:id,subjectId:m,finalScore:80,updatedAt:'t1'};}
    db.dapodikMappings=Object.fromEntries(['agama','agama_kristen','mtk'].map(m=>[`subject|${m}`,{dapodikId:m,candidates:[m]}]));return db;});
}
const mapel=q=>q.items.map(i=>`${i.dapodikStudentId}:${i.dapodikSubjectId}`).sort();
tes('K nilai agama hanya dikirim sesuai agama siswa',()=>{siapkanAgama({1:'Islam',2:'Kristen'});const q=antre();assert.deepEqual(mapel(q),['d1:agama','d1:mtk','d2:agama_kristen','d2:mtk']);assert.deepEqual(q.blocked.map(i=>i.reasonCode),['RELIGION_MISMATCH','RELIGION_MISMATCH']);});
tes('K2 agama kosong atau Katolik: nilai agama ditahan, mapel lain tetap dikirim',()=>{siapkanAgama({1:'',2:'Katolik'});const q=antre();assert.deepEqual(mapel(q),['d1:mtk','d2:mtk']);assert.equal(q.blocked.filter(i=>i.reasonCode==='RELIGION_EMPTY').length,2);assert.equal(q.blocked.filter(i=>i.reasonCode==='RELIGION_MISMATCH').length,2);});
tes('K3 nilai agama salah yang telanjur terkirim didaftar, juga setelah disimpan ulang',()=>{siapkanAgama({1:'Islam'});const k=`${AWAL}1A|agama_kristen|1`;sync.recordDapodikPushResult(sesi,{items:['agama','agama_kristen','mtk'].map(m=>({queueId:`${AWAL}1A|${m}|1|t1`,status:'success'}))});assert.deepEqual(antre().agamaTerkirim.map(i=>i.subjectId),['agama_kristen']);storage.updateDb(db=>{db.reportScores[k].updatedAt='t2';return db;});assert.equal(antre().agamaTerkirim.length,1);assert.equal(antre().items.length,0);});

for(const [nama,fn] of uji)test(nama,fn);
test.after(()=>{server.closeAllConnections();server.close();});
