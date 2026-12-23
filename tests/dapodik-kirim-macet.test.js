/* v1.5.35: satu kiriman yang macet tidak boleh menggagalkan semua nilai sesudahnya, tidak boleh
   membuat nilai ganda, dan halaman melaporkan kemajuan. Memakai Dapodik TIRUAN di memori. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createDapodikProtocol} from '../src/services/dapodik-protokol.js';
import {createAndroidDapodikBridge} from '../src/services/dapodik-android.js';

const MACET={error:'Dapodik tidak menjawab tepat waktu. Pastikan aplikasi Dapodik sedang berjalan.'};
const JUMLAH=6;

/* ganggu(nama, urutanKe) -> '' | 'hilang' (tidak sampai) | 'tersimpan' (sampai, jawabannya hilang) */
function dapodikTiruan(ganggu=()=>''){
  const D={nilai:[],matev:[{id_evaluasi:'e1',rombongan_belajar_id:'r1',mata_pelajaran_id:'500'}],hitung:{}};
  const jawab=rows=>({status:200,text:JSON.stringify({results:rows.length,rows})});
  D.kirimMentah=async(method,jalur,isi)=>{
    const nama=jalur.split('?')[0].split('/').pop();
    D.hitung[nama]=(D.hitung[nama]||0)+1;
    const gangguan=ganggu(nama,D.hitung[nama]);
    if(gangguan==='hilang')return MACET;
    if(nama==='postNilai'){
      /* Terburuk: Dapodik selalu menambah baris baru, tidak pernah memperbarui yang lama. */
      D.nilai.push(JSON.parse(isi));
      return gangguan==='tersimpan'?MACET:{status:200,text:'{"success":true,"http_code":200}'};
    }
    if(nama==='getSekolah')return jawab([{npsn:'1',sekolah_id:'s1',semester_id:'20261'}]);
    if(nama==='getRombonganBelajar')return jawab([{rombongan_belajar_id:'r1',jenis_rombel:'1',ptk_id:'g',semester_id:'20261',
      anggota_rombel:Array.from({length:JUMLAH},(_,i)=>({peserta_didik_id:`d${i}`,anggota_rombel_id:`a${i}`})),
      pembelajaran:[{pembelajaran_id:'p1',mata_pelajaran_id:'500',ptk_id:'g'}]}]);
    if(nama==='getMatevNilai')return jawab(D.matev);
    if(nama==='getNilai')return jawab(D.nilai);
    return jawab([]);
  };
  return D;
}
const nilai=Array.from({length:JUMLAH},(_,i)=>({queueId:`q${i}`,dapodikStudentId:`d${i}`,dapodikSubjectId:'500',finalScore:80+i}));
const config={npsn:'1',semesterId:'20261'};
const kirim=(D,kemajuan)=>createDapodikProtocol({kirimMentah:D.kirimMentah,jedaUlangMs:0}).push(config,{scores:nilai},kemajuan);
const berhasil=h=>h.items.filter(i=>i.status==='success').length;
const ganda=D=>D.nilai.length-new Set(D.nilai.map(r=>r.anggota_rombel_id)).size;

test('satu kiriman hilang di jalan: dicoba lagi dan semua nilai tetap terkirim',async()=>{
  const D=dapodikTiruan((n,ke)=>n==='postNilai'&&ke===3?'hilang':'');
  assert.equal(berhasil(await kirim(D)),JUMLAH);assert.equal(ganda(D),0);
});
test('nilai tersimpan tetapi jawabannya hilang: tidak dikirim dua kali',async()=>{
  const D=dapodikTiruan((n,ke)=>n==='postNilai'&&ke===3?'tersimpan':'');
  assert.equal(berhasil(await kirim(D)),JUMLAH);assert.equal(ganda(D),0);assert.equal(D.nilai.length,JUMLAH);
});
test('pembacaan data atau daftar nilai yang macet sekali dicoba lagi',async()=>{
  for(const nama of ['getSekolah','getRombonganBelajar','getMatevNilai','getNilai']){
    const D=dapodikTiruan((n,ke)=>n===nama&&ke===1?'hilang':'');
    assert.equal(berhasil(await kirim(D)),JUMLAH,nama);assert.equal(ganda(D),0,nama);
  }
});
test('Dapodik benar-benar mati: berhenti cepat, tidak mencoba semua nilai',async()=>{
  const D=dapodikTiruan((n,ke)=>(n==='postNilai'&&ke>=3)||(n==='getNilai'&&ke>=2)?'hilang':'');
  const h=await kirim(D);
  assert.equal(h.items.length,JUMLAH);assert.equal(berhasil(h),0);
  assert.ok(D.hitung.postNilai<=4,`postNilai ${D.hitung.postNilai}`);
});
test('kemajuan dilaporkan sampai selesai, juga lewat jembatan Android',async()=>{
  const lapor=[];await kirim(dapodikTiruan(),(selesai,total)=>lapor.push([selesai,total]));
  assert.deepEqual(lapor.at(-1),[JUMLAH,JUMLAH]);assert.ok(lapor.length>=JUMLAH);
  const D=dapodikTiruan(),kotak=new Map(),hp=[];
  const native={loadPublic:()=>JSON.stringify(config),kirim:(id,m,e,b)=>{D.kirimMentah(m,e,b).then(x=>kotak.set(id,JSON.stringify(x)));},ambil:id=>kotak.get(id)??'MENUNGGU'};
  await createAndroidDapodikBridge({native,tidur:()=>new Promise(r=>setImmediate(r))}).push({scores:nilai},(a,b)=>hp.push([a,b]));
  assert.deepEqual(hp.at(-1),[JUMLAH,JUMLAH]);
});
test('halaman mengunci pengiriman supaya tidak berjalan dua sekaligus',()=>{
  const p=fs.readFileSync(new URL('../src/pages/dapodik.js',import.meta.url),'utf8');
  assert.match(p,/^let pengiriman=null;/m);
  assert.equal(p.split('if(!mulaiKirim(').length-1,2);
  assert.equal(p.split('}finally{selesaiKirim();}').length-1,2);
  assert.match(p,/data-sedang-kirim/);
});
