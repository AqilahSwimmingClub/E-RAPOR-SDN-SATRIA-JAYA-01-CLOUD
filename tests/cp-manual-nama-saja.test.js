/* CP MANUAL CUKUP DIISI NAMA BUTIR CP (v1.4.44).

   Permintaan pemilik: guru bingung mengisi Rumusan Pengetahuan dan Keterampilan. Kini cukup
   menulis Nama Butir CP, lalu tersimpan, dan deskripsi rapor/Intrakurikuler otomatis mengikuti
   butir itu. Rumusan sendiri tetap boleh diisi (opsional). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ACADEMIC_YEAR, SUBJECTS_DEFAULT } from '../src/data/constants.js';
import { createCpButir, listCpButir, rumusanDariNama, setCpButirActive, updateCpButir } from '../src/services/cp-butir.js';
import { composeIntracurricularButirDescription, composeReportButirDescription } from '../src/services/cp-descriptions.js';
import { getReportDescription } from '../src/services/descriptions.js';
import { saveAssessmentScores, saveAssessmentSettings } from '../src/services/assessment.js';
import { simpanOtomatisMapelDenganDeskripsi } from '../src/services/report-bulk.js';
import { createStudent } from '../src/services/students.js';
import { invalidateDbCache } from '../src/services/storage.js';
import { saveSubjectMapping } from './helpers/penugasan.js';

const CONTOH='Menentukan persamaan kata (sinonim)dan lawan kata (antonim) dari daftar kata sifat melalui Latihan.';
const INTI='menentukan persamaan kata (sinonim) dan lawan kata (antonim) dari daftar kata sifat';

function siapkan(){
  const isi=new Map();
  globalThis.localStorage={getItem:k=>isi.has(k)?isi.get(k):null,setItem:(k,v)=>isi.set(k,String(v)),removeItem:k=>isi.delete(k),clear:()=>isi.clear()};
  invalidateDbCache();
  const s={role:'teacher',classId:'5B',academicYear:ACADEMIC_YEAR,semester:`Ganjil ${ACADEMIC_YEAR}`};
  saveSubjectMapping(s,SUBJECTS_DEFAULT.map((x,i)=>({...x,active:['agama','bindo'].includes(x.id),order:i+1})));
  const murid=[['Andi Pratama',[95,92,96,94,98]],['Bunga Lestari',[55,60,58,62,50]]].map(([name,nilai],i)=>
    ({...createStudent(s,{classId:'5B',nis:`5${i}`,nisn:`000000000${i}`,name,gender:'L',religion:'Islam',photo:''}),nilai}));
  saveAssessmentSettings(s,'bindo',{formative:30,daily:20,practice:20,scopeSummative:15,semesterSummative:15,kktp:75});
  ['formative','daily','practice','scopeSummative','semesterSummative'].forEach((t,k)=>
    saveAssessmentScores(s,'bindo',t,Object.fromEntries(murid.map(m=>[m.id,m.nilai[k]]))));
  return {s,murid,elementId:listCpButir(s,'bindo')[0].elementId};
}

test('A. contoh pemilik: rumusan diturunkan dari nama, spasi dan huruf besar dirapikan',()=>{
  const r=rumusanDariNama(CONTOH);
  assert.equal(r.praktik,`${INTI} melalui latihan`);
  assert.equal(r.teori,`cara ${INTI}`);
  /* Butir pengetahuan tidak diberi keterampilan karangan; frasa benda tetap frasa benda. */
  assert.deepEqual(rumusanDariNama('Memahami bilangan cacah sampai 10.000'),{teori:'bilangan cacah sampai 10.000',praktik:null});
  assert.deepEqual(rumusanDariNama('Bilangan cacah sampai 1.000.'),{teori:'bilangan cacah sampai 1.000',praktik:null});
  assert.equal(rumusanDariNama('Melalui permainan mengenal huruf').praktik,null,'"melalui" bukan kata kerja');
  assert.equal(rumusanDariNama('Pancasila sebagai dasar negara').teori,'Pancasila sebagai dasar negara','nama diri tidak diubah');
  assert.deepEqual(rumusanDariNama('   '),{teori:null,praktik:null});
});

test('B. cukup Nama Butir CP: langsung tersimpan tanpa error rumusan',()=>{
  const {s,elementId}=siapkan();
  const baru=createCpButir(s,'bindo',{elementId,name:CONTOH,teori:'',praktik:'',active:true});
  assert.equal(baru.rumusanOtomatis,true);
  assert.equal(baru.praktik,`${INTI} melalui latihan`);
  assert.ok(listCpButir(s,'bindo').some(b=>b.id===baru.id&&b.active!==false));
  assert.throws(()=>createCpButir(s,'bindo',{elementId,name:'  ',teori:'',praktik:''}),/Nama Butir CP wajib diisi/);
});

test('C. deskripsi rapor dan Intrakurikuler otomatis memuat butir itu dan terbaca wajar',()=>{
  const {s,murid,elementId}=siapkan();
  listCpButir(s,'bindo').forEach(b=>setCpButirActive(s,'bindo',b.id,false));
  createCpButir(s,'bindo',{elementId,name:CONTOH,teori:'',praktik:''});
  simpanOtomatisMapelDenganDeskripsi(s,'bindo');
  for(const m of murid){
    const teks=getReportDescription(s,'bindo',m.id).text;
    assert.ok(teks.includes(INTI),`${m.name}: ${teks}`);
    assert.equal(/melalui latihan melalui/.test(teks),false,teks);
    assert.equal(/\s{2}|\)\w/.test(teks),false,teks);
  }
  const b={...rumusanDariNama(CONTOH),isDefault:false};
  for(const predicate of ['Sangat Baik','Baik','Cukup','Perlu Bimbingan'])for(const jenis of ['teori','praktik']){
    const kalimat=composeIntracurricularButirDescription({studentName:'Budi',butir:[b],jenis,predicate});
    assert.ok(kalimat.startsWith('Ananda Budi ')&&kalimat.includes(INTI),kalimat);
    assert.equal(/(dalam|mengenai|terhadap) (memahami )?(menentukan|memahami memahami)/.test(kalimat)&&jenis==='teori',false,kalimat);
  }
  for(const finalScore of [95,82,70,50]){
    const kalimat=composeReportButirDescription({studentName:'Budi',butir:[b],finalScore});
    assert.ok(kalimat.includes(INTI),kalimat);
    assert.equal(/mengenai menentukan/.test(kalimat),false,kalimat);
  }
});

test('D. ganti nama: rumusan otomatis ikut berubah, rumusan tulisan guru tetap',()=>{
  const {s,elementId}=siapkan();
  const auto=createCpButir(s,'bindo',{elementId,name:CONTOH});
  const ubah=updateCpButir(s,'bindo',auto.id,{elementId,name:'Menulis kalimat efektif',teori:'',praktik:''});
  assert.equal(ubah.praktik,'menulis kalimat efektif');assert.equal(ubah.rumusanOtomatis,true);
  /* Pemanggil lama yang tidak mengirim teori/praktik pun ikut berubah. */
  const lagi=updateCpButir(s,'bindo',auto.id,{elementId,name:'Membaca puisi'});
  assert.equal(lagi.praktik,'membaca puisi');
  const guru=createCpButir(s,'bindo',{elementId,name:'Puisi',teori:'unsur puisi rakyat'});
  assert.equal(guru.rumusanOtomatis,false);
  const tetap=updateCpButir(s,'bindo',guru.id,{elementId,name:'Puisi rakyat'});
  assert.equal(tetap.teori,'unsur puisi rakyat');
});

test('E. form: rumusan dilipat sebagai opsional, ada contoh deskripsi langsung',()=>{
  const halaman=readFileSync(new URL('../src/pages/objectives.js',import.meta.url),'utf8');
  const form=halaman.slice(halaman.indexOf('function openManualForm'),halaman.indexOf('function drawLegacy'));
  assert.match(form,/<details class="cp-rumusan-sendiri"[^>]*><summary>Atur rumusan sendiri \(opsional\)<\/summary>[\s\S]*name="teori"[\s\S]*name="praktik"[\s\S]*<\/details>/);
  assert.match(form,/data-contoh/);
  assert.match(form,/rumusanDariNama\(nama\)/,'contoh memakai aturan yang sama dengan penyimpanan');
  assert.equal(form.includes('Isi minimal salah satu rumusan'),false);
});
