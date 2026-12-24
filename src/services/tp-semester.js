import { CLASSES } from '../data/constants.js';
import { capaianPembelajaran } from '../data/curriculum-cp.js';
import { kelasTpBawaan, tpBawaan } from '../data/tp-bawaan.js';
import { phaseForClassId } from '../data/learning-objective-defaults.js';
import { cariElemenTp, listTpSekolah, normalTpSemester, tambahTpSekolahMassal, tebakElemenTp, MAKS_NAMA_BUTIR } from './cp-butir.js';
import { cellText, createTemplateWorkbookBytes, isExcelFileName, readWorkbookRows } from './excel.js';
import { listReferenceSubjects } from './references.js';
import { parseCsv } from './students.js';
import { listActiveSubjects } from './subjects.js';

/* TP SEMESTER SEKOLAH: TEMPLATE DAN IMPORT (v1.4.46).

   Sekolah menurunkan CP menjadi Tujuan Pembelajaran per semester - misalnya daftar "TP
   Semester 1 Kelas 5" yang dibagikan ke guru. Satu berkas Excel memuat TP Semester 1 dan 2
   untuk seluruh kelas dan seluruh mata pelajaran:

       No | Kelas | Semester | Mata Pelajaran | Mapel ID | Tujuan Pembelajaran | Elemen CP (opsional)

   - ADMIN mengimpor berkas itu untuk seluruh rombel sekaligus. Kelas "5" berlaku untuk 5A-5D;
     kelas "5A" hanya untuk rombel 5A.
   - GURU boleh mengimpor berkas yang sama. Hanya baris kelasnya sendiri dan mapel yang
     ditugaskan kepadanya yang dipakai; baris lain dilewati, bukan dianggap salah.
   - Satu baris satu TP. Mapel boleh punya beberapa baris per semester.
   - Elemen CP boleh dikosongkan: aplikasi memilih elemen yang paling dekat dengan kalimatnya.
   - Import hanya MENAMBAH. TP yang sama tidak digandakan, dan TP yang sudah ada tidak dihapus. */

export const TP_HEADERS=['No','Kelas','Semester','Mata Pelajaran','Mapel ID','Tujuan Pembelajaran','Elemen CP (opsional)'];
const BARIS_KOSONG_PER_MAPEL=2;

function kepala(value){return String(value||'').replace(/^﻿/,'').trim().toLowerCase().replace(/[_.-]+/g,' ').replace(/\s+/g,' ');}
const KOLOM={no:'no',kelas:'kelas',tingkat:'kelas',rombel:'kelas',semester:'semester','mata pelajaran':'mapel',mapel:'mapel',
  'mapel id':'mapelId','tujuan pembelajaran':'tp',tp:'tp','tujuan pembelajaran (tp)':'tp',
  'elemen cp (opsional)':'elemen','elemen cp':'elemen',elemen:'elemen'};

function tingkatOf(classId){return Number.parseInt(String(classId||''),10)||null;}
function adalahAdmin(session){return session?.role==='admin';}

/* Mapel yang boleh diisi: Admin seluruh mapel referensi; Guru hanya mapel aktif yang ditugaskan. */
function mapelUntuk(session){
  if(adalahAdmin(session))return listReferenceSubjects().map(item=>({id:item.id,name:item.name}));
  try{return listActiveSubjects(session).map(item=>({id:item.id,name:item.name}));}catch{return [];}
}
function cpBerlaku(tingkat,subjectId){
  const cp=capaianPembelajaran(`${tingkat}A`,subjectId);
  return Boolean(cp&&cp.available!==false&&cp.elements?.length);
}

/* ----------------------------------------------------------------------------- Template */

export function tpTemplateRows(session){
  const tingkatList=adalahAdmin(session)?[1,2,3,4,5,6]:[tingkatOf(session.classId)].filter(Boolean);
  const mapel=mapelUntuk(session);
  const rows=[TP_HEADERS];
  let nomor=0;
  for(const tingkat of tingkatList)for(const semester of [1,2])for(const subject of mapel){
    if(!cpBerlaku(tingkat,subject.id))continue;
    /* Guru: TP yang sudah ada ikut tertulis, sehingga template juga menjadi salinan daftarnya. */
    const ada=adalahAdmin(session)?[]:listTpSekolah(session,subject.id,{tpSemester:semester}).filter(item=>item.active!==false);
    const kelas=adalahAdmin(session)?String(tingkat):session.classId;
    for(const tp of ada)rows.push([++nomor,kelas,semester,subject.name,subject.id,tp.name,tp.elementName||'']);
    for(let index=0;index<BARIS_KOSONG_PER_MAPEL;index+=1)rows.push([++nomor,kelas,semester,subject.name,subject.id,'','']);
  }
  return rows;
}

/* v1.5.43: Template TP dan TP Bawaan berformat rapi. Isi baris tetap dari tpTemplateRows /
   tpBawaanRows (baris pertamanya kepala TP_HEADERS). */
function lembarTp(session,rows,{nama,judul,keterangan}){
  const [kepalaTp,...isi]=rows;
  return createTemplateWorkbookBytes({nama,judul,keterangan,tinggiKepala:30,bekuKolom:4,lanskap:true,
    kolom:[
      {judul:kepalaTp[0],lebar:6,rata:'tengah'},{judul:kepalaTp[1],lebar:8,rata:'tengah',teks:true},
      {judul:kepalaTp[2],lebar:10,rata:'tengah',pilihan:['1','2']},{judul:kepalaTp[3],lebar:46},
      {judul:kepalaTp[4],lebar:12,tersembunyi:true},{judul:kepalaTp[5],lebar:84,isian:true,panjang:true},{judul:kepalaTp[6],lebar:32,panjang:true}
    ],
    baris:isi});
}
const labelTp=session=>adalahAdmin(session)?'KELAS 1-6':`KELAS ${session.classId}`;
export function tpTemplateWorkbook(session){
  return lembarTp(session,tpTemplateRows(session),{nama:'TP Semester',
    judul:`TEMPLATE TUJUAN PEMBELAJARAN (TP) SEMESTER - ${labelTp(session)}`,
    keterangan:'Tulis satu TP per baris pada kolom kuning. Semester: 1 (Ganjil) atau 2 (Genap). Elemen CP boleh dikosongkan. Baris yang kolom TP-nya kosong dilewati saat import.'});
}

export function tpTemplateFileName(session,waktu=new Date()){
  const dua=n=>String(n).padStart(2,'0');
  const cap=`${waktu.getFullYear()}${dua(waktu.getMonth()+1)}${dua(waktu.getDate())}-${dua(waktu.getHours())}${dua(waktu.getMinutes())}`;
  const sasaran=adalahAdmin(session)?'SEMUA-KELAS':`KELAS-${session.classId}`;
  return `TEMPLATE-TP-SEMESTER-${sasaran}-${String(session.academicYear||'').replace('/','-')}-${cap}.xlsx`;
}

/* ------------------------------------------------------------------------------- Import */

function csvCell(value){const text=String(value??'');return /[",;\r\n]/.test(text)?`"${text.replace(/"/g,'""')}"`:text;}

/* Berkas Excel diubah ke teks CSV sehingga Preview dapat dibaca ulang persis saat Simpan. */
export function tpImportText(file){
  if(isExcelFileName(file?.name)){
    const rows=readWorkbookRows(file.arrayBuffer||file.bytes);
    return rows.map(row=>row.map(value=>csvCell(cellText(value))).join(',')).join('\r\n');
  }
  return String(file?.text??'');
}

const ROMAWI={i:1,ii:2,iii:3,iv:4,v:5,vi:6};
/* "5", "5A", "Kelas 5", "kelas V", "V" */
function bacaKelas(teks){
  const isi=String(teks||'').trim().toLowerCase().replace(/^kelas\s*/,'').replace(/\s+/g,'');
  const angka=isi.match(/^([1-6])([a-d])?$/);
  if(angka)return {tingkat:Number(angka[1]),rombel:angka[2]?`${angka[1]}${angka[2].toUpperCase()}`:null};
  const romawi=isi.match(/^(vi|iv|v|iii|ii|i)([a-d])?$/);
  if(romawi){const t=ROMAWI[romawi[1]];return {tingkat:t,rombel:romawi[2]?`${t}${romawi[2].toUpperCase()}`:null};}
  return null;
}

function normal(teks){return String(teks||'').toLowerCase().normalize('NFKD').replace(/[^a-z0-9\s]/g,' ').replace(/\s+/g,' ').trim();}
const ALIAS={
  agama:['pai','pai bp','pendidikan agama islam','agama islam'],
  agama_kristen:['pak','pak bp','pendidikan agama kristen','agama kristen'],
  pancasila:['pancasila','pendidikan pancasila','ppkn','pkn'],
  bindo:['bahasa indonesia','b indonesia','bindo','b indo'],
  mtk:['matematika','mtk','mat'],
  ipas:['ipas','ilmu pengetahuan alam dan sosial'],
  pjok:['pjok','penjas','penjaskes','pendidikan jasmani'],
  seni_rupa:['seni rupa','senirupa','sbdp'],
  bing:['bahasa inggris','b inggris','bing','english'],
  sunda:['bahasa sunda','b sunda','sunda'],
  koding:['koding','koding dan kecerdasan artifisial','koding dan ka','kka'],
};
function cariMapel(mapel,raw){
  const id=String(raw.mapelId||'').trim();
  if(id){const tepat=mapel.find(item=>item.id===id);if(tepat)return tepat;}
  const nama=normal(raw.mapel);
  if(!nama)return null;
  return mapel.find(item=>normal(item.name)===nama)
    ||mapel.find(item=>(ALIAS[item.id]||[]).includes(nama))
    ||mapel.find(item=>normal(item.name).includes(nama)&&nama.length>=4)
    ||null;
}

/* Rombel sasaran satu baris. Admin: rombel tertentu atau seluruh rombel tingkat itu. Guru:
   hanya rombelnya sendiri. */
function sasaranRombel(session,kelas){
  if(adalahAdmin(session))return kelas.rombel?[kelas.rombel]:CLASSES.filter(classId=>tingkatOf(classId)===kelas.tingkat);
  if(tingkatOf(session.classId)!==kelas.tingkat)return [];
  if(kelas.rombel&&kelas.rombel!==session.classId)return [];
  return [session.classId];
}

export function previewTpImport(session,text){
  if(session?.role!=='admin'&&session?.role!=='teacher')throw new Error('Hanya Admin atau Guru yang dapat mengimpor TP Semester.');
  const csvRows=parseCsv(String(text??''));
  if(!csvRows.length)throw new Error('File kosong.');
  /* v1.5.43: template berformat punya baris judul dan keterangan di atas kepala tabel; kepala
     dicari di 10 baris pertama. Berkas lama (kepala di baris 1) tetap terbaca. */
  const cocokKepala=cells=>{const p=cells.map(value=>KOLOM[kepala(value)]||null);return p.includes('kelas')&&p.includes('semester')&&p.includes('tp');};
  const indeksKepala=Math.max(0,csvRows.slice(0,10).findIndex(cocokKepala));
  const peta=csvRows[indeksKepala].map(value=>KOLOM[kepala(value)]||null);
  for(const [wajib,label] of [['kelas','Kelas'],['semester','Semester'],['tp','Tujuan Pembelajaran']])
    if(!peta.includes(wajib))throw new Error(`Kolom wajib ${label} tidak ditemukan. Gunakan tombol Download Template TP.`);
  if(!peta.includes('mapel')&&!peta.includes('mapelId'))throw new Error('Kolom Mata Pelajaran tidak ditemukan. Gunakan tombol Download Template TP.');
  const mapel=mapelUntuk(session);
  const semuaMapel=listReferenceSubjects();
  const sudahDiFile=new Set();
  const rows=[];
  csvRows.slice(indeksKepala+1).forEach((cells,index)=>{
    const raw={};peta.forEach((field,kolom)=>{if(field)raw[field]=String(cells[kolom]??'').trim();});
    const tp=String(raw.tp||'').replace(/\s+/g,' ').trim();
    if(!tp)return;
    const baris={rowNumber:indeksKepala+index+2,kelas:raw.kelas,semester:raw.semester,mapel:raw.mapel||raw.mapelId,tp,
      subjectId:null,subjectName:'',elementName:'',classIds:[],status:'baru',pesan:''};
    rows.push(baris);
    const tandai=(status,pesan)=>{baris.status=status;baris.pesan=pesan;};
    const kelas=bacaKelas(raw.kelas);
    if(!kelas){tandai('salah','Kelas harus 1 sampai 6, boleh dengan huruf rombel (misalnya 5 atau 5A).');return;}
    const semester=normalTpSemester(raw.semester);
    if(semester!==1&&semester!==2){tandai('salah','Semester harus 1 atau 2 (boleh ditulis Ganjil/Genap).');return;}
    baris.semester=semester;
    if(tp.length>MAKS_NAMA_BUTIR){tandai('salah',`Kalimat TP terlalu panjang (maksimal ${MAKS_NAMA_BUTIR} karakter).`);return;}
    const subject=cariMapel(mapel,raw);
    if(!subject){
      const dikenal=cariMapel(semuaMapel.map(item=>({id:item.id,name:item.name})),raw);
      if(dikenal&&!adalahAdmin(session)){tandai('dilewati',`${dikenal.name} tidak aktif atau tidak ditugaskan di kelas Anda.`);return;}
      tandai('salah',`Mata pelajaran "${raw.mapel||raw.mapelId}" tidak dikenali.`);return;
    }
    baris.subjectId=subject.id;baris.subjectName=subject.name;
    if(!cpBerlaku(kelas.tingkat,subject.id)){tandai('salah',`${subject.name} tidak memiliki CP di Kelas ${kelas.tingkat}.`);return;}
    const classIds=sasaranRombel(session,kelas);
    if(!classIds.length){tandai('dilewati',`Bukan kelas Anda (${session.classId}).`);return;}
    const phase=phaseForClassId(classIds[0]);
    let elemen=null;
    if(raw.elemen){
      elemen=cariElemenTp(subject.id,phase,raw.elemen);
      if(!elemen){tandai('salah',`Elemen CP "${raw.elemen}" tidak ada pada ${subject.name} Fase ${phase}.`);return;}
    }else elemen=tebakElemenTp(subject.id,phase,tp);
    baris.elementName=elemen?.name||'';baris.elementId=elemen?.id||null;
    baris.classIds=classIds;
    const kunci=`${classIds.join('+')}|${subject.id}|${semester}|${tp.toLowerCase().replace(/[\s.;:,]+$/,'')}`;
    if(sudahDiFile.has(kunci)){tandai('dilewati','Sama dengan baris lain di berkas ini.');return;}
    sudahDiFile.add(kunci);
    const lama=classIds.every(classId=>listTpSekolah(session,subject.id,{classId,tpSemester:semester})
      .some(item=>item.active!==false&&item.name.toLowerCase().replace(/[\s.;:,]+$/,'')===tp.toLowerCase().replace(/[\s.;:,]+$/,'')));
    if(lama)tandai('ada','Sudah ada; tidak ditambahkan lagi.');
  });
  const hitung=status=>rows.filter(row=>row.status===status).length;
  const ringkas={baru:hitung('baru'),ada:hitung('ada'),dilewati:hitung('dilewati'),salah:hitung('salah')};
  return {sourceText:String(text),rows,...ringkas,
    rombel:[...new Set(rows.filter(row=>row.status==='baru').flatMap(row=>row.classIds))].sort(),
    canCommit:ringkas.baru>0&&ringkas.salah===0};
}

export function commitTpImport(session,preview){
  if(!preview||typeof preview.sourceText!=='string')throw new Error('Preview import tidak valid.');
  const cek=previewTpImport(session,preview.sourceText);
  if(cek.salah)throw new Error('Masih ada baris yang salah. Perbaiki berkasnya lalu impor ulang.');
  if(!cek.baru)throw new Error('Tidak ada TP baru di berkas ini.');
  const entri=cek.rows.filter(row=>row.status==='baru').flatMap(row=>row.classIds.map(classId=>({
    classId,subjectId:row.subjectId,tpSemester:row.semester,name:row.tp,elementId:row.elementId})));
  return {...tambahTpSekolahMassal(session,entri),baris:cek.baru,rombel:cek.rombel};
}

/* Ringkasan jumlah TP sekolah per rombel dan semester, untuk halaman Admin. */
export function ringkasanTpSekolah(session){
  const mapel=listReferenceSubjects();
  return CLASSES.map(classId=>{
    const hitung=semester=>mapel.reduce((total,subject)=>{
      try{return total+listTpSekolah(session,subject.id,{classId,tpSemester:semester}).filter(item=>item.active!==false).length;}
      catch{return total;}
    },0);
    return {classId,semester1:hitung(1),semester2:hitung(2)};
  });
}

/* ------------------------------------------------------------------- TP Bawaan (v1.4.47) */

/* PAKAI TP BAWAAN: mengisi TP Semester dari TP bawaan turunan CP (data/tp-bawaan.js).
   - Guru: seluruh mapel aktif kelasnya. Admin: seluruh rombel 1A-6D dan seluruh mapel.
   - Hanya semester yang BELUM berisi TP sekolah aktif yang diisi. TP yang sudah diketik atau
     diimpor sekolah tidak pernah ditimpa, diubah, atau dinonaktifkan.
   - Hasilnya TP sekolah biasa: dapat diedit lewat Isi TP Semester. Nilai yang sudah ada tidak
     berubah. */
export function rencanaTpBawaan(session){
  if(session?.role!=='admin'&&session?.role!=='teacher')throw new Error('Hanya Admin atau Guru yang dapat memakai TP Bawaan.');
  const rombel=adalahAdmin(session)?[...CLASSES]:[session.classId];
  const mapel=mapelUntuk(session);
  const entri=[];
  let kotakDiisi=0,kotakDilewati=0;
  for(const classId of rombel){
    const tingkat=tingkatOf(classId);
    for(const subject of mapel){
      if(!cpBerlaku(tingkat,subject.id))continue;
      for(const semester of [1,2]){
        const bawaan=tpBawaan(subject.id,tingkat,semester);
        if(!bawaan.length)continue;
        const ada=listTpSekolah(session,subject.id,{classId,tpSemester:semester}).some(item=>item.active!==false);
        if(ada){kotakDilewati+=1;continue;}
        kotakDiisi+=1;
        for(const tp of bawaan)entri.push({classId,subjectId:subject.id,tpSemester:semester,name:tp.name,elementId:tp.elementId});
      }
    }
  }
  return {entri,kotakDiisi,kotakDilewati,rombel};
}

export function pakaiTpBawaan(session){
  const rencana=rencanaTpBawaan(session);
  const hasil=tambahTpSekolahMassal(session,rencana.entri);
  return {...hasil,kotakDiisi:rencana.kotakDiisi,kotakDilewati:rencana.kotakDilewati};
}

/* Berkas Excel berisi seluruh TP bawaan, berformat sama dengan Template TP sehingga sekolah
   dapat menyuntingnya di Excel lalu mengimpornya kembali lewat Import TP. */
export function tpBawaanRows(session){
  const tingkatList=adalahAdmin(session)?[1,2,3,4,5,6]:[tingkatOf(session.classId)].filter(Boolean);
  const mapel=mapelUntuk(session);
  const rows=[TP_HEADERS];
  let nomor=0;
  for(const tingkat of tingkatList)for(const semester of [1,2])for(const subject of mapel){
    if(!cpBerlaku(tingkat,subject.id)||!kelasTpBawaan(subject.id).includes(tingkat))continue;
    const kelas=adalahAdmin(session)?String(tingkat):session.classId;
    for(const tp of tpBawaan(subject.id,tingkat,semester))rows.push([++nomor,kelas,semester,subject.name,subject.id,tp.name,tp.elementName]);
  }
  return rows;
}

export function tpBawaanWorkbook(session){
  return lembarTp(session,tpBawaanRows(session),{nama:'TP Bawaan',
    judul:`TP BAWAAN SESUAI CP - ${labelTp(session)}`,
    keterangan:'Daftar TP bawaan aplikasi. Boleh disunting di kolom kuning, lalu diimpor kembali lewat Import TP. Semester: 1 (Ganjil) atau 2 (Genap).'});
}

export function tpBawaanFileName(session,waktu=new Date()){
  return tpTemplateFileName(session,waktu).replace('TEMPLATE-TP-SEMESTER','TP-BAWAAN');
}
