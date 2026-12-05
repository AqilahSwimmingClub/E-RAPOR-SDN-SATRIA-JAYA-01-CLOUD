/* Seni dan Budaya dihapus permanen (v1.4.27). Permintaan pemilik: hapus mapel itu, tetapi
   JANGAN mengubah fungsi rapor lain yang sudah benar. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { ACADEMIC_YEAR, SUBJECTS_DEFAULT } from '../src/data/constants.js';
import { hapusMapelSeniDanBudaya, mapelSeniDanBudayaDipakai } from '../src/services/seed.js';
import { invalidateDbCache, loadDb, updateDb } from '../src/services/storage.js';

function useMemoryStorage(){
  const values=new Map();
  globalThis.localStorage={getItem:k=>values.has(k)?values.get(k):null,setItem:(k,v)=>values.set(k,String(v)),removeItem:k=>values.delete(k),clear:()=>values.clear()};
  invalidateDbCache();
}
/* Bentuk instalasi lama: 12 mapel, Seni dan Budaya aktif di urutan 8. */
const SENI={id:'seni',group:'A',groupLabel:'Kelompok Mata Pelajaran Wajib',name:'Seni dan Budaya',active:true,order:8};
function mapelLama(){
  const list=SUBJECTS_DEFAULT.map(item=>({...item}));
  list.splice(7,0,{...SENI});
  return list.map((item,index)=>({...item,order:index+1}));
}
const KUNCI=`${ACADEMIC_YEAR}|Ganjil|5B`;
function siapkanInstalasiLama(tambahan=db=>db){
  useMemoryStorage();
  updateDb(db=>{
    db.masterData.references.subjects=mapelLama();
    db.subjectMappings={[KUNCI]:mapelLama().map(item=>item.id==='koding'?{...item,active:false}:item),[`${ACADEMIC_YEAR}|Ganjil|1A`]:mapelLama()};
    return tambahan(db);
  });
}
const tanpaSeni=list=>list.filter(item=>item.id!=='seni').map(({order,...item})=>item);

test('A. instalasi baru tidak lagi mendapat Seni dan Budaya; Seni Rupa tetap ada',()=>{
  assert.equal(SUBJECTS_DEFAULT.some(item=>item.id==='seni'),false);
  assert.ok(SUBJECTS_DEFAULT.some(item=>item.id==='seni_rupa'&&item.name==='Seni Rupa'));
  assert.deepEqual(SUBJECTS_DEFAULT.map(item=>item.order),SUBJECTS_DEFAULT.map((_,i)=>i+1));
});

test('B. belum pernah dipakai: dihapus dari master dan semua Mapping, mapel lain tidak berubah',()=>{
  siapkanInstalasiLama();
  const sebelum=loadDb();
  assert.equal(hapusMapelSeniDanBudaya().status,'dihapus');
  const db=loadDb();
  assert.equal(db.masterData.references.subjects.some(item=>item.id==='seni'),false);
  for(const [kunci,list] of Object.entries(db.subjectMappings)){
    assert.equal(list.some(item=>item.id==='seni'),false,kunci);
    /* Nama, kelompok, status aktif, dan urutan relatif mapel lain sama persis. */
    assert.deepEqual(list.map(({order,...item})=>item),tanpaSeni(sebelum.subjectMappings[kunci]),kunci);
    /* Nomor urut rapat kembali 1..N supaya Transkrip/SKL tidak meloncat. */
    assert.deepEqual(list.map(item=>item.order),list.map((_,i)=>i+1),kunci);
  }
  assert.equal(db.subjectMappings[KUNCI].find(item=>item.id==='koding').active,false,'pilihan nonaktif guru dipertahankan');
  assert.equal(db.subjectMappings[KUNCI].find(item=>item.id==='seni_rupa').order,8,'Seni Rupa naik ke nomor 8');
});

test('C. sudah berisi nilai: data TIDAK dihapus, mapel dinonaktifkan sehingga hilang dari rapor',()=>{
  siapkanInstalasiLama(db=>{
    db.assessmentScores[`${KUNCI}|seni|formative|`]={scores:{s1:[88]}};
    db.reportScores[`${KUNCI}|seni|s1`]={score:88,subjectId:'seni'};
    return db;
  });
  const nilaiSebelum=JSON.stringify([loadDb().assessmentScores,loadDb().reportScores]);
  assert.equal(hapusMapelSeniDanBudaya().status,'dinonaktifkan');
  const db=loadDb();
  assert.equal(JSON.stringify([db.assessmentScores,db.reportScores]),nilaiSebelum,'nilai utuh');
  /* Master Admin selalu dibentuk dari SUBJECTS_DEFAULT, jadi Seni dan Budaya otomatis hilang
     dari sana. Di Mapping rombel ia tetap tersimpan dalam keadaan nonaktif bersama nilainya. */
  assert.equal(db.masterData.references.subjects.some(item=>item.id==='seni'),false);
  for(const list of Object.values(db.subjectMappings)){
    const seni=list.find(item=>item.id==='seni');
    assert.ok(seni,'catatan mapel tetap ada bersama nilainya');
    assert.equal(seni.active,false);
    assert.deepEqual(list.filter(item=>item.id!=='seni'),mapelLama().filter(item=>item.id!=='seni').map(item=>list===db.subjectMappings[KUNCI]&&item.id==='koding'?{...item,active:false}:item),'mapel lain tidak tersentuh');
  }
});

test('D. hanya berjalan sekali: mapel yang diaktifkan lagi oleh Admin tidak dimatikan ulang',()=>{
  siapkanInstalasiLama(db=>{db.reportScores[`${KUNCI}|seni|s1`]={score:90};return db;});
  hapusMapelSeniDanBudaya();
  updateDb(db=>{db.subjectMappings[KUNCI]=db.subjectMappings[KUNCI].map(item=>item.id==='seni'?{...item,active:true}:item);return db;});
  assert.equal(hapusMapelSeniDanBudaya().status,'sudah');
  assert.equal(loadDb().subjectMappings[KUNCI].find(item=>item.id==='seni').active,true);
});

test('E. pemakaian dideteksi dengan tepat: Seni Rupa dan pengaturan bobot tidak terhitung',()=>{
  const dasar={settings:{},masterData:{},subjectMappings:{},assessmentSettings:{[`${KUNCI}|seni`]:{kktp:75}}};
  assert.equal(mapelSeniDanBudayaDipakai(dasar),false,'bobot/KKTP massal bukan data siswa');
  assert.equal(mapelSeniDanBudayaDipakai({...dasar,reportScores:{[`${KUNCI}|seni_rupa|s1`]:{score:80}}}),false,'seni_rupa bukan seni');
  assert.equal(mapelSeniDanBudayaDipakai({...dasar,reportScores:{[`${KUNCI}|seni|s1`]:{score:80}}}),true);
  assert.equal(mapelSeniDanBudayaDipakai({...dasar,cpButir:{x:{subjectId:'seni',text:'CP manual'}}}),true,'CP manual guru dihitung');
  assert.equal(mapelSeniDanBudayaDipakai({...dasar,transcriptScores:{[`6A|123|seni`]:{score:85}}}),true);
});

test('F. instalasi yang tidak punya Seni dan Budaya tidak diubah apa pun selain penanda',()=>{
  useMemoryStorage();
  updateDb(db=>{db.masterData.references.subjects=SUBJECTS_DEFAULT.map(item=>({...item}));db.subjectMappings={[KUNCI]:SUBJECTS_DEFAULT.map(item=>({...item}))};return db;});
  const sebelum=loadDb();
  assert.equal(hapusMapelSeniDanBudaya().status,'tidak-ada');
  const db=loadDb();
  assert.deepEqual(db.subjectMappings,sebelum.subjectMappings);
  assert.deepEqual(db.masterData.references.subjects,sebelum.masterData.references.subjects);
});

test('G. dijalankan saat aplikasi dibuka, sesudah migration dan pengaman mapel bawaan',async()=>{
  const {readFileSync}=await import('node:fs');
  const app=readFileSync(new URL('../src/app.js',import.meta.url),'utf8');
  const migrasi=app.indexOf('runAppMigrations();}'),bawaan=app.indexOf('ensureDefaultSubjects();}'),hapus=app.indexOf('hapusMapelSeniDanBudaya();}');
  assert.ok(migrasi>0&&bawaan>migrasi&&hapus>bawaan);
});
