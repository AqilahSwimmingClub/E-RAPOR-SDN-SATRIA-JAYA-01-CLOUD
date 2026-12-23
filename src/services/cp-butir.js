import { cpElements } from '../data/curriculum-cp.js';
import { BUTIR_CP_STATUS, defaultCpButir, hasCpButir } from '../data/cp-butir-defaults.js';
import { phaseForClassId } from '../data/learning-objective-defaults.js';
import { loadDb, scopeKey, updateDb, satuTulis } from './storage.js';
import { requireActiveSubject } from './subjects.js';
import { listStudents } from './students.js';

/* BUTIR CP sebagai objek kompetensi.

   Rantainya sekarang pendek dan itu memang disengaja:

     CP RESMI -> ELEMEN -> BUTIR CP

   Tidak ada semester dan tidak ada jenis penilaian di dalamnya. Keduanya pernah menjadi
   properti butir dan keduanya DIBUANG:

   - SEMESTER. CP ditetapkan pemerintah per FASE, bukan per semester. Membaginya hanya membuat
     guru mengurus parameter yang tidak dituntut siapa pun, dan membuat butir yang sama harus
     digandakan bila dipakai di dua semester. Sekarang SELURUH butir aktif tersedia pada
     semester mana pun; semester sebuah PENILAIAN mengikuti semester aplikasi yang sedang aktif
     dan sudah terbawa oleh scopeKey.
   - JENIS PENILAIAN. Satu butir kompetensi yang sama wajar dinilai sebagai pengetahuan maupun
     keterampilan. Yang menentukan Teori atau Praktik adalah KEGIATAN PENILAIANNYA, bukan
     butirnya. Karena itu Teori/Praktik pindah ke Intrakurikuler, tempat penilaian benar-benar
     terjadi, dan tidak pernah lagi muncul di menu CP.

   Yang tersisa untuk guru pada menu CP hanyalah: Aktifkan, Nonaktifkan, Edit, dan Tambah.

   Tidak ada satu pun fungsi di berkas ini yang menghapus data akademik pengguna. Butir bawaan
   tidak dapat dihapus - hanya dinonaktifkan - supaya catatan yang pernah terikat padanya tetap
   dapat ditelusuri, dan field lama (`semester`, `jenis`) pada catatan penyesuaian guru dibiarkan
   tersimpan apa adanya: ia hanya tidak lagi dibaca. */

function clone(value){return JSON.parse(JSON.stringify(value));}
function clean(value,max){return String(value??'').trim().replace(/\s+/g,' ').slice(0,max);}
function newId(){return `cpb-manual-${Date.now().toString(36)}-${Math.random().toString(36).slice(2,8)}`;}

function assertTeacher(session){
  if(session?.role!=='teacher'||!session?.classId)
    throw new Error('Hanya Guru yang dapat mengelola Capaian Pembelajaran.');
}

/* Cakupan butir: tahun pelajaran + rombel + mata pelajaran. Semester sengaja TIDAK ikut. */
function butirScope(session,subjectId){
  const klass=session?.role==='admin'?'ALL':session?.classId;
  return `${session?.academicYear}|${klass}|${subjectId}`;
}
function butirKey(session,subjectId,id){return `${butirScope(session,subjectId)}|${id}`;}
function scoreKey(session,subjectId,butirId,studentId){
  return `${scopeKey(session)}|${subjectId}|${butirId}|${studentId}`;
}

function simpanan(db,session,subjectId){
  const awalan=`${butirScope(session,subjectId)}|`;
  return Object.entries(db.cpButir||{})
    .filter(([key])=>key.startsWith(awalan))
    .map(([,record])=>record);
}

function phaseOf(session){
  const phase=phaseForClassId(session?.classId);
  if(!phase)throw new Error('Fase tidak dapat ditentukan dari rombel aktif.');
  return phase;
}

/* --------------------------------------------------------------------------- Pembacaan */

/* Daftar butir CP satu mata pelajaran: bawaan yang sudah ditimpa penyesuaian guru, ditambah
   butir buatan guru. Butir bawaan yang belum pernah disentuh tampil apa adanya. */
/* Field lama pada catatan penyesuaian guru dibuang saat DIBACA, bukan dihapus dari storage.
   Butir yang dulu tersimpan dengan semester/jenis tetap utuh di basis data - ia hanya tidak
   lagi ikut ke dalam model. Guru yang membuka semester mana pun kini melihat butir yang sama. */
const FIELD_LAMA=['semester','jenis'];
function tanpaFieldLama(record){
  const salinan={...record};
  for(const kunci of FIELD_LAMA)delete salinan[kunci];
  return salinan;
}

export function listCpButir(session,subjectId,{activeOnly=false}={}){
  requireActiveSubject(session,subjectId);
  const phase=phaseOf(session);
  const tersimpan=new Map(simpanan(loadDb(),session,subjectId).map(record=>[record.id,record]));
  const bawaan=defaultCpButir(subjectId,phase).map(item=>{
    const timpa=tersimpan.get(item.id);
    tersimpan.delete(item.id);
    return timpa?{...item,...tanpaFieldLama(timpa),isDefault:true,editable:true,disesuaikan:true}
      :{...item,disesuaikan:false};
  });
  const manual=[...tersimpan.values()]
    .filter(record=>record.phase===phase)
    .map(record=>({...tanpaFieldLama(record),isDefault:false,editable:true,disesuaikan:true}));
  return [...bawaan,...manual]
    .filter(item=>!activeOnly||item.active!==false)
    .map(clone)
    .sort((a,b)=>(a.elementOrder||99)-(b.elementOrder||99)||(a.order||0)-(b.order||0)
      ||String(a.name).localeCompare(String(b.name),'id'));
}

export function getCpButir(session,subjectId,butirId){
  return listCpButir(session,subjectId).find(item=>item.id===String(butirId))||null;
}

/* Butir yang tersedia untuk penilaian dan deskripsi pada semester BERJALAN.

   Butir CP tidak dimiliki satu semester, jadi butir yang sama boleh dipakai pada Ganjil maupun
   Genap. Yang memisahkan hasilnya adalah kunci penyimpanan penilaiannya (scopeKey).

   TP SEMESTER SEKOLAH (v1.4.46). Sekolah menurunkan CP menjadi Tujuan Pembelajaran per
   semester. TP itu disimpan sebagai butir buatan guru dengan `tpSemester` 1 atau 2. Aturannya:
   - Bila semester berjalan SUDAH punya TP sekolah yang aktif, HANYA TP itulah yang dinilai dan
     menjadi dasar deskripsi rapor. Butir CP bawaan tidak perlu dinonaktifkan satu per satu.
   - Bila belum, yang dipakai tetap seluruh Butir CP aktif seperti sebelumnya.
   - TP milik semester lain tidak pernah ikut.
   Sekolah yang tidak pernah mengisi TP semester tidak mengalami perubahan apa pun. */
export function listCpButirForSemester(session,subjectId){
  const aktif=listCpButir(session,subjectId,{activeOnly:true});
  const semester=semesterNumberOf(session);
  const tpSemesterIni=aktif.filter(item=>item.tpSemester===semester);
  if(tpSemesterIni.length)return tpSemesterIni.sort((a,b)=>(a.urutanTp??a.order??0)-(b.urutanTp??b.order??0));
  return aktif.filter(item=>!item.tpSemester);
}

/* Nilai `tpSemester` yang sah: 1, 2, atau null (berlaku di kedua semester). */
export function normalTpSemester(value){
  const teks=String(value??'').trim().toLowerCase();
  if(!teks||teks==='0'||teks==='semua'||/^(semester )?1 (dan|&) 2$/.test(teks))return null;
  if(/^(semester\s*)?(1|i|ganjil)$/.test(teks)||teks===String(1))return 1;
  if(/^(semester\s*)?(2|ii|genap)$/.test(teks))return 2;
  return undefined;
}

/* Nomor semester dari sesi aplikasi. Ganjil -> 1, Genap -> 2. Inilah satu-satunya penentu
   semester sebuah penilaian; guru tidak pernah memilihnya pada CP. */
export function semesterNumberOf(session){
  return /genap/i.test(String(session?.semester||''))?2:1;
}

export function cpButirAvailable(session,subjectId){
  try{return hasCpButir(subjectId,phaseOf(session))||listCpButir(session,subjectId).length>0;}
  catch{return false;}
}

/* --------------------------------------------------------------------------- Penulisan */

/* ------------------------------------------------ RUMUSAN OTOMATIS DARI NAMA BUTIR (v1.4.44)

   Guru cukup menulis Nama Butir CP, misalnya
     "Menentukan persamaan kata (sinonim) dan lawan kata (antonim) dari daftar kata sifat
      melalui latihan."
   Dua rumusan yang dibutuhkan penyusun deskripsi diturunkan dari kalimat itu sendiri - tidak
   ada kompetensi yang dikarang, hanya bentuk frasanya yang disesuaikan:

     keterampilan (dibaca sesudah "mampu")      "menentukan persamaan kata ... melalui latihan"
     pengetahuan  (dibaca sesudah "memahami")   "cara menentukan persamaan kata ..."

   Nama yang dibuka kata kerja pemahaman ("Memahami/Mengenal/Mengetahui X") memakai X sebagai
   rumusan pengetahuannya saja. Nama berupa frasa benda ("Bilangan cacah sampai 10.000") hanya
   menjadi rumusan pengetahuan; keterampilan tidak dikarang. */
const KERJA_PAHAM=new Set(['memahami','mengetahui','mengenal','mengenali','menguasai','mengerti']);
const BUKAN_KERJA_AWAL=new Set(['melalui','mengenai','menurut','meskipun','melainkan','menuju','beberapa','berbagai','bersama','berdasarkan','bermacam']);
/* Nama diri yang lazim membuka butir CP dan tidak boleh diturunkan huruf besarnya. */
const NAMA_DIRI=/^(Pancasila|Indonesia|Nusantara|Bhinneka|Allah|Tuhan|Nabi|Rasul|Rasulullah|Al-Qur'?an|Alquran|Quran|Surah|Surat|Asmaul|Yesus|Kristus|Alkitab|Injil|Buddha|Sang|Weda|Hyang|Jawa|Sunda|Bali|Sumatra|Sumatera|Kalimantan|Sulawesi|Papua|Jakarta|Bandung|Bekasi|Inggris|Arab|Garuda|Proklamasi|Sumpah|Undang-Undang|UUD|NKRI|Bahasa)$/;
function rapikanFrasa(teks){
  let isi=String(teks??'').replace(/\s+/g,' ').trim();
  isi=isi.replace(/\)(?=[A-Za-z0-9])/g,') ').replace(/(?<=[A-Za-z0-9])\(/g,' (')
    .replace(/\s+([,.;:])/g,'$1').replace(/[\s.;:,]+$/,'');
  /* Kata umum yang sering tertulis berhuruf besar di tengah kalimat ("melalui Latihan"). Hanya
     kata-kata ini yang diturunkan; nama diri (Pancasila, Indonesia, Surah ...) tidak disentuh. */
  isi=isi.replace(/(?<=\s)(Latihan|Diskusi|Pengamatan|Permainan|Percobaan|Praktik|Praktek|Kegiatan|Tanya Jawab|Kerja Kelompok|Gambar|Teks|Cerita|Lagu|Media)\b/g,kata=>kata.toLowerCase());
  /* Huruf besar di awal kalimat diturunkan, kecuali singkatan/nama (huruf kedua juga besar). */
  const kataPertama=isi.split(/[\s,;:]/)[0].replace(/[^A-Za-z'-]/g,'');
  if(/^[A-Z][a-z]/.test(isi)&&!NAMA_DIRI.test(kataPertama))isi=isi[0].toLowerCase()+isi.slice(1);
  return isi;
}
function kataKerjaAwal(kata){
  const k=String(kata||'').toLowerCase().replace(/[^a-z]/g,'');
  if(!k||BUKAN_KERJA_AWAL.has(k))return false;
  return /^(me|be)[a-z]{4,}$/.test(k);
}
export function rumusanDariNama(nama){
  const frasa=rapikanFrasa(nama);
  if(!frasa)return {teori:null,praktik:null};
  /* Cara belajarnya ("... melalui latihan") milik kalimat keterampilan. Rumusan pengetahuan
     berhenti sebelum itu, supaya rapor tidak berbunyi "melalui latihan melalui pendampingan". */
  const tanpaCara=teks=>{
    const potong=teks.replace(/\s+(melalui|dengan cara|lewat)\s+.+$/i,'');
    return potong.split(' ').length>=3?potong:teks;
  };
  const [awal,...sisa]=frasa.split(' ');
  const kataAwal=awal.toLowerCase();
  /* Kata kerja pemahaman: butirnya memang butir pengetahuan; keterampilan tidak dikarang. */
  if(KERJA_PAHAM.has(kataAwal)&&sisa.length)return {teori:tanpaCara(sisa.join(' ')).slice(0,MAKS_RUMUSAN_BUTIR),praktik:null};
  if(kataKerjaAwal(kataAwal))return {teori:`cara ${tanpaCara(frasa)}`.slice(0,MAKS_RUMUSAN_BUTIR),praktik:frasa.slice(0,MAKS_RUMUSAN_BUTIR)};
  return {teori:tanpaCara(frasa).slice(0,MAKS_RUMUSAN_BUTIR),praktik:null};
}

/* Kalimat TP sekolah sering lebih panjang dari label butir bawaan.
   v1.5.32 - permintaan pemilik: panjang CP/TP manual tidak dibatasi ketat (dulu 300). Batas 1000
   hanya penjaga terhadap tempelan teks yang tidak sengaja, bukan batas penulisan TP. */
export const MAKS_NAMA_BUTIR=1000;
export const MAKS_RUMUSAN_BUTIR=1000;

function validate(session,subjectId,input,{existing=null}={}){
  const phase=phaseOf(session);
  const elemen=cpElements(subjectId,phase);
  const name=clean(input?.name??existing?.name,MAKS_NAMA_BUTIR);
  if(!name)throw new Error('Nama Butir CP wajib diisi.');
  const elementId=clean(input?.elementId??existing?.elementId,160);
  const element=elemen.find(item=>item.id===elementId);
  if(!element)throw new Error('Pilih Elemen CP yang berlaku pada mata pelajaran dan fase ini.');
  /* Rumusan yang dulu dibuat otomatis dibaca sebagai kosong, supaya ikut berubah bila nama
     butirnya diganti. Rumusan tulisan guru sendiri tetap dipakai apa adanya. */
  const lamaOtomatis=existing?.rumusanOtomatis===true;
  const ambil=kunci=>input&&kunci in input?input[kunci]:(lamaOtomatis?'':existing?.[kunci]);
  let teori=clean(ambil('teori')??'',MAKS_RUMUSAN_BUTIR)||null;
  let praktik=clean(ambil('praktik')??'',MAKS_RUMUSAN_BUTIR)||null;
  /* Rumusan tidak diisi: diturunkan dari Nama Butir CP. Guru TIDAK diminta memilih jenis
     penilaian maupun semester di sini - keduanya bukan milik CP. */
  let rumusanOtomatis=false;
  if(!teori&&!praktik){
    ({teori,praktik}=rumusanDariNama(name));
    rumusanOtomatis=true;
  }
  if(!teori&&!praktik)throw new Error('Nama Butir CP wajib diisi.');
  /* Semester TP sekolah hanya milik butir buatan guru. Butir bawaan selalu berlaku di kedua
     semester; nilai lama yang tidak dikirim pemanggil tetap dipertahankan. */
  let tpSemester=input&&'tpSemester' in input?normalTpSemester(input.tpSemester):(existing?.tpSemester??null);
  if(tpSemester===undefined)throw new Error('Semester TP harus 1, 2, atau kosong.');
  if(existing?.isDefault===true)tpSemester=null;
  return {
    name,elementId,elementName:element.name,elementOrder:element.order,
    teori,praktik,rumusanOtomatis,tpSemester,
    active:input?.active===undefined?(existing?.active!==false):input.active!==false,
  };
}

/* Menyimpan penyesuaian atas butir bawaan, atau memperbarui butir buatan guru. Butir bawaan
   TIDAK PERNAH diubah di dataset; yang tersimpan adalah salinan penyesuaiannya. */
export function updateCpButir(session,subjectId,butirId,input){
  assertTeacher(session);
  requireActiveSubject(session,subjectId);
  const existing=getCpButir(session,subjectId,butirId);
  if(!existing)throw new Error('Butir CP tidak ditemukan pada mata pelajaran ini.');
  const nilai=validate(session,subjectId,input,{existing});
  let saved;
  updateDb(db=>{
    const now=new Date().toISOString();
    saved={...existing,...nilai,id:existing.id,code:existing.code,subjectId,phase:existing.phase,
      order:existing.order,status:existing.status||BUTIR_CP_STATUS,
      isDefault:existing.isDefault===true,
      createdAt:existing.createdAt||now,updatedAt:now};
    db.cpButir[butirKey(session,subjectId,existing.id)]=saved;
    return db;
  });
  return clone(saved);
}

/* Butir CP tambahan buatan guru. Dipakai penilaian dengan mekanisme yang sama persis dengan
   butir bawaan - tidak ada jalur kedua. */
export function createCpButir(session,subjectId,input){
  assertTeacher(session);
  requireActiveSubject(session,subjectId);
  const phase=phaseOf(session);
  const nilai=validate(session,subjectId,input);
  let saved;
  updateDb(db=>{
    const sudah=simpanan(db,session,subjectId);
    const nomor=sudah.filter(item=>item.isDefault===false).length+1;
    const now=new Date().toISOString();
    const id=newId();
    saved={...nilai,id,code:`CP ${nilai.elementName} M${nomor}`,subjectId,phase,
      order:900+nomor,status:BUTIR_CP_STATUS,isDefault:false,editable:true,
      classId:session.classId,academicYear:session.academicYear,
      createdAt:now,updatedAt:now};
    db.cpButir[butirKey(session,subjectId,id)]=saved;
    return db;
  });
  return clone(saved);
}

/* ===================================================== TP SEMESTER SEKOLAH (v1.4.46)

   Tujuan Pembelajaran yang disusun sekolah per semester. Disimpan sebagai butir buatan guru
   bertanda `tpSemester`, sehingga penilaian, Intrakurikuler, dan deskripsi rapor memakainya
   lewat jalur yang sama persis dengan Butir CP - tidak ada jalur kedua.

   TIDAK ADA YANG DIHAPUS. TP yang hilang dari daftar sekolah hanya dinonaktifkan, sehingga
   nilai yang pernah terikat padanya tetap dapat ditelusuri. */

function kunciTeks(teks){
  return String(teks??'').toLowerCase().replace(/\s+/g,' ').replace(/[\s.;:,]+$/,'').trim();
}
const KATA_UMUM=new Set(['yang','dengan','dalam','dari','untuk','serta','secara','melalui','pada','atau','dan','sebagai','tentang','terhadap','berbagai','beberapa','sesuai','sehari','hari','kehidupan','murid','mampu','memahami','mengenal','mengenali','menjelaskan','menunjukkan','sederhana','lingkungan','sekitar','cara','benar','baik']);
function akarKata(kata){
  let k=kata.replace(/^(meng|meny|mem|men|me|peng|peny|pem|pen|pe|ber|ter|di|ke)(?=[a-z]{4,})/,'');
  k=k.replace(/(kan|nya|an)$/,'');
  return k.slice(0,6);
}
function tokenBermakna(teks){
  return new Set(String(teks||'').toLowerCase().normalize('NFKD').replace(/[^a-z\s]/g,' ').split(/\s+/)
    .filter(kata=>kata.length>=4&&!KATA_UMUM.has(kata)).map(akarKata));
}

/* Elemen CP yang paling dekat dengan kalimat TP, dibaca dari nama elemen dan rumusan Butir CP
   bawaannya. Tidak ada yang cocok: elemen pertama. Elemen hanya pengelompokan; deskripsi rapor
   tidak menyebutnya. */
export function tebakElemenTp(subjectId,phase,teks){
  const elemen=cpElements(subjectId,phase);
  if(!elemen.length)return null;
  const kata=tokenBermakna(teks);
  const bawaan=defaultCpButir(subjectId,phase);
  let terbaik=elemen[0],skorTerbaik=0;
  for(const item of elemen){
    const bahan=[item.name,...bawaan.filter(butir=>butir.elementId===item.id)
      .flatMap(butir=>[butir.name,butir.teori,butir.praktik])].join(' ');
    const milik=tokenBermakna(bahan);
    let skor=0;for(const k of kata)if(milik.has(k))skor+=1;
    if(skor>skorTerbaik){terbaik=item;skorTerbaik=skor;}
  }
  return terbaik;
}

/* Elemen dari teks yang diketik sekolah ("Menulis", "bilangan", "Elemen CP Bilangan"). */
export function cariElemenTp(subjectId,phase,teks){
  const cari=kunciTeks(teks).replace(/^elemen( cp)?\s*/,'');
  if(!cari)return null;
  const elemen=cpElements(subjectId,phase);
  return elemen.find(item=>kunciTeks(item.name)===cari)
    ||elemen.find(item=>kunciTeks(item.name).startsWith(cari)||cari.startsWith(kunciTeks(item.name)))
    ||null;
}

/* Konteks penulisan satu rombel. Admin menulis untuk rombel mana pun; Guru hanya rombelnya. */
function konteksRombel(session,classId){
  return {role:'teacher',classId:String(classId),academicYear:session.academicYear,semester:session.semester};
}

/* TP sekolah satu mata pelajaran pada satu rombel, termasuk yang nonaktif. */
export function listTpSekolah(session,subjectId,{classId=session?.classId,tpSemester=null}={}){
  const konteks=konteksRombel(session,classId);
  const phase=phaseForClassId(classId);
  return simpanan(loadDb(),konteks,subjectId)
    .filter(item=>item.isDefault===false&&(item.tpSemester===1||item.tpSemester===2)&&item.phase===phase)
    .filter(item=>tpSemester===null||item.tpSemester===tpSemester)
    .sort((a,b)=>(a.tpSemester-b.tpSemester)||(a.urutanTp??a.order??0)-(b.urutanTp??b.order??0))
    .map(record=>clone(tanpaFieldLama(record)));
}

/* MENAMBAH TP SEKOLAH UNTUK BANYAK ROMBEL SEKALIGUS (Import TP Semester).

   entri: [{classId, subjectId, tpSemester, name, elementId?}]
   - Kalimat yang sama (huruf besar/kecil dan titik akhir diabaikan) pada rombel, mapel, dan
     semester yang sama TIDAK digandakan; bila TP itu nonaktif, ia diaktifkan kembali.
   - Seluruh entri divalidasi lebih dulu. Satu entri tidak sah membatalkan semuanya, sehingga
     tidak ada import setengah jadi. */
export function tambahTpSekolahMassal(session,entri){
  if(session?.role!=='admin'&&session?.role!=='teacher')throw new Error('Hanya Admin atau Guru yang dapat mengisi TP Semester.');
  const siap=(Array.isArray(entri)?entri:[]).map((item,index)=>{
    const classId=String(item.classId||'');
    if(session.role==='teacher'&&classId!==session.classId)throw new Error(`Baris ${index+1}: Guru hanya dapat mengisi TP rombel ${session.classId}.`);
    const konteks=konteksRombel(session,classId);
    const phase=phaseOf(konteks);
    const tpSemester=normalTpSemester(item.tpSemester);
    if(tpSemester!==1&&tpSemester!==2)throw new Error(`Baris ${index+1}: Semester TP harus 1 atau 2.`);
    const elementId=item.elementId||tebakElemenTp(item.subjectId,phase,item.name)?.id;
    const nilai=validate(konteks,item.subjectId,{name:item.name,elementId,teori:'',praktik:'',tpSemester,active:true});
    return {konteks,phase,subjectId:item.subjectId,nilai};
  });
  const hasil={ditambah:0,diaktifkan:0,sudahAda:0};
  if(!siap.length)return hasil;
  updateDb(db=>{
    db.cpButir=db.cpButir||{};
    const now=new Date().toISOString();
    for(const {konteks,phase,subjectId,nilai} of siap){
      const sudah=simpanan(db,konteks,subjectId);
      const sama=sudah.find(record=>record.isDefault===false&&record.phase===phase
        &&record.tpSemester===nilai.tpSemester&&kunciTeks(record.name)===kunciTeks(nilai.name));
      if(sama){
        if(sama.active===false){
          db.cpButir[butirKey(konteks,subjectId,sama.id)]={...sama,active:true,updatedAt:now};
          hasil.diaktifkan+=1;
        }else hasil.sudahAda+=1;
        continue;
      }
      const nomor=sudah.filter(record=>record.isDefault===false).length+1;
      /* Nomor TP dihitung dari TP AKTIF fase dan semester yang sama, supaya penomoran mulai dari 1. */
      const urutanTp=sudah.filter(record=>record.isDefault===false&&record.phase===phase&&record.tpSemester===nilai.tpSemester&&record.active!==false).length+1;
      const id=newId();
      db.cpButir[butirKey(konteks,subjectId,id)]={...nilai,id,code:`TP S${nilai.tpSemester}-${urutanTp}`,
        subjectId,phase,order:900+nomor,urutanTp,status:BUTIR_CP_STATUS,isDefault:false,editable:true,
        sumber:'tp_sekolah',classId:konteks.classId,academicYear:konteks.academicYear,createdAt:now,updatedAt:now};
      hasil.ditambah+=1;
    }
    return db;
  });
  return hasil;
}

/* MENGATUR DAFTAR TP SATU MAPEL PADA SATU SEMESTER (Isi TP Semester).

   `baris` adalah daftar TP yang diketik guru, satu kalimat per baris, dan menjadi daftar TP
   AKTIF semester itu:
   - kalimat yang sudah ada dipertahankan (id dan nilainya tidak berubah);
   - TP lama yang kalimatnya diganti pada urutan yang sama diperbarui di tempat, sehingga
     membetulkan salah ketik tidak memutus nilai yang sudah tersimpan;
   - TP yang dihapus dari daftar dinonaktifkan, tidak dihapus;
   - kalimat baru ditambahkan. */
/* Kemiripan dua kalimat TP (koefisien Dice atas kata). 1 = sama, 0 = tidak ada kata yang sama. */
const AMBANG_MIRIP=0.6;
function kataKalimat(teks){
  return String(teks||'').toLowerCase().normalize('NFKD').replace(/[^a-z0-9\s]/g,' ').split(/\s+/).filter(kata=>kata.length>=2);
}
export function kemiripanKalimat(a,b){
  const x=kataKalimat(a),y=kataKalimat(b);
  if(!x.length||!y.length)return 0;
  const sisa=[...y];let sama=0;
  for(const kata of x){const i=sisa.indexOf(kata);if(i>=0){sama+=1;sisa.splice(i,1);}}
  return 2*sama/(x.length+y.length);
}
export function aturTpSemester(session,subjectId,tpSemester,baris){
  assertTeacher(session);
  requireActiveSubject(session,subjectId);
  const semester=normalTpSemester(tpSemester);
  if(semester!==1&&semester!==2)throw new Error('Semester TP harus 1 atau 2.');
  const phase=phaseOf(session);
  const daftarBaru=[];
  for(const teks of (Array.isArray(baris)?baris:String(baris??'').split(/\r?\n/))){
    const kalimat=clean(String(teks).replace(/^\s*(\d+[.)]|[-•*])\s*/,''),MAKS_NAMA_BUTIR);
    if(kalimat&&!daftarBaru.some(item=>kunciTeks(item)===kunciTeks(kalimat)))daftarBaru.push(kalimat);
  }
  const lama=listTpSekolah(session,subjectId,{tpSemester:semester});
  const aktifLama=lama.filter(item=>item.active!==false);
  const tetap=new Set(),dipakai=new Set();
  const rencana=[];
  /* 1. Kalimat yang sama persis (aktif maupun nonaktif) dipertahankan. */
  daftarBaru.forEach((kalimat,index)=>{
    const cocok=lama.find(item=>!tetap.has(item.id)&&kunciTeks(item.name)===kunciTeks(kalimat));
    if(cocok){tetap.add(cocok.id);dipakai.add(index);rencana.push({jenis:cocok.active===false?'aktifkan':'tetap',butir:cocok,kalimat,urutan:index+1});}
  });
  /* 2. Sisa TP aktif lama yang kalimatnya MIRIP dengan sisa kalimat baru dianggap dibetulkan
     (salah ketik, tambahan kata): diperbarui di tempat sehingga nilainya tetap. Kalimat yang
     berbeda isi TIDAK dipasangkan, walaupun posisinya sama - nilai TP lama tidak boleh pindah
     ke TP lain (temuan audit v1.4.48: dulu dipasangkan menurut urutan saja). */
  const sisaLama=aktifLama.filter(item=>!tetap.has(item.id));
  const sisaBaru=daftarBaru.map((kalimat,index)=>({kalimat,index})).filter(item=>!dipakai.has(item.index));
  const pasangan=new Map();
  const calon=[];
  for(const baru of sisaBaru)for(const butir of sisaLama){
    const skor=kemiripanKalimat(baru.kalimat,butir.name);
    if(skor>=AMBANG_MIRIP)calon.push({baru,butir,skor});
  }
  const jarak=item=>Math.abs(item.baru.index-((item.butir.urutanTp??1)-1));
  calon.sort((a,b)=>b.skor-a.skor||jarak(a)-jarak(b));
  const lamaTerpakai=new Set();
  for(const {baru,butir} of calon){
    if(pasangan.has(baru.index)||lamaTerpakai.has(butir.id))continue;
    pasangan.set(baru.index,butir);lamaTerpakai.add(butir.id);
  }
  sisaBaru.forEach(({kalimat,index})=>{
    const butir=pasangan.get(index);
    if(butir){tetap.add(butir.id);rencana.push({jenis:'ubah',butir,kalimat,urutan:index+1});}
    else rencana.push({jenis:'baru',kalimat,urutan:index+1});
  });
  /* 3. TP aktif lama yang tidak lagi tercantum dinonaktifkan. */
  const dinonaktifkan=sisaLama.filter(item=>!lamaTerpakai.has(item.id));
  const hasil={ditambah:0,diubah:0,diaktifkan:0,dinonaktifkan:dinonaktifkan.length,tetap:0};
  /* Validasi seluruhnya lebih dulu, baru menulis sekali. */
  const siap=rencana.map(item=>{
    const elementId=item.jenis==='ubah'||item.jenis==='baru'
      ?tebakElemenTp(subjectId,phase,item.kalimat)?.id:item.butir.elementId;
    const nilai=validate(session,subjectId,{name:item.kalimat,elementId,teori:'',praktik:'',tpSemester:semester,active:true},
      item.butir?{existing:item.butir}:{});
    return {...item,nilai};
  });
  updateDb(db=>{
    const now=new Date().toISOString();
    const sudah=simpanan(db,session,subjectId);
    let nomor=sudah.filter(record=>record.isDefault===false).length;
    for(const item of siap){
      if(item.butir){
        const kunci=butirKey(session,subjectId,item.butir.id);
        const asli=db.cpButir[kunci]||item.butir;
        const ubahNama=item.jenis==='ubah';
        db.cpButir[kunci]={...asli,...(ubahNama?item.nilai:{}),active:true,urutanTp:item.urutan,
          code:`TP S${semester}-${item.urutan}`,updatedAt:now};
        if(item.jenis==='ubah')hasil.diubah+=1;
        else if(item.jenis==='aktifkan')hasil.diaktifkan+=1;
        else hasil.tetap+=1;
      }else{
        nomor+=1;
        const id=newId();
        db.cpButir[butirKey(session,subjectId,id)]={...item.nilai,id,code:`TP S${semester}-${item.urutan}`,
          subjectId,phase,order:900+nomor,urutanTp:item.urutan,status:BUTIR_CP_STATUS,isDefault:false,editable:true,
          sumber:'tp_sekolah',classId:session.classId,academicYear:session.academicYear,createdAt:now,updatedAt:now};
        hasil.ditambah+=1;
      }
    }
    for(const butir of dinonaktifkan){
      const kunci=butirKey(session,subjectId,butir.id);
      if(db.cpButir[kunci])db.cpButir[kunci]={...db.cpButir[kunci],active:false,updatedAt:now};
    }
    return db;
  });
  return hasil;
}

/* Hanya butir buatan guru yang dapat dihapus. Butir bawaan cukup dinonaktifkan supaya nilai
   yang pernah terikat padanya tidak kehilangan induknya. Nilai murid TIDAK ikut dihapus. */
export function deleteCpButir(session,subjectId,butirId){
  assertTeacher(session);
  requireActiveSubject(session,subjectId);
  const existing=getCpButir(session,subjectId,butirId);
  if(!existing)throw new Error('Butir CP tidak ditemukan pada mata pelajaran ini.');
  if(existing.isDefault)
    throw new Error('Butir CP bawaan tidak dapat dihapus. Nonaktifkan bila tidak dipakai pada semester ini.');
  updateDb(db=>{delete db.cpButir[butirKey(session,subjectId,existing.id)];return db;});
  return true;
}

export function setCpButirActive(session,subjectId,butirId,active){
  const existing=getCpButir(session,subjectId,butirId);
  if(!existing)throw new Error('Butir CP tidak ditemukan pada mata pelajaran ini.');
  return updateCpButir(session,subjectId,butirId,{...existing,active:Boolean(active)});
}

/* NONAKTIFKAN SELURUH BUTIR CP SATU MATA PELAJARAN.

   CAKUPANNYA SATU MATA PELAJARAN, dan itu ditegakkan oleh bentuk kuncinya sendiri, bukan oleh
   kehati-hatian pemanggil: `butirKey` memuat subjectId, jadi tidak ada jalan bagi fungsi ini
   menyentuh baris milik mata pelajaran lain. Menonaktifkan seluruh Butir CP IPAS tidak dapat
   mengubah satu butir pun pada Matematika.

   NONAKTIF BUKAN HAPUS. Yang berubah hanya field `active`. Rumusan butirnya tetap ada, catatan
   Intrakurikuler yang pernah menunjuknya tetap ada, deskripsi rapor yang sudah tersimpan tetap
   ada, dan nilai apa pun tidak tersentuh. Butir yang dinonaktifkan berhenti DITAWARKAN, bukan
   berhenti ADA - itulah sebabnya butir bawaan memang tidak boleh dihapus sama sekali.

   Tidak ada pasangan "aktifkan semua" di berkas ini. Mengaktifkan kembali dilakukan satu per
   satu lewat setCpButirActive, sesuai perancangan alurnya. */
/* Banyak simpanan, satu kali tulis (satuTulis, v1.4.48). */
export function deactivateAllCpButir(...args){return satuTulis(()=>deactivateAllCpButirLangsung(...args));}
function deactivateAllCpButirLangsung(session,subjectId){
  assertTeacher(session);
  requireActiveSubject(session,subjectId);
  const daftar=listCpButir(session,subjectId).filter(item=>item.active!==false);
  let dinonaktifkan=0;
  for(const butir of daftar){
    updateCpButir(session,subjectId,butir.id,{...butir,active:false});
    dinonaktifkan+=1;
  }
  return {subjectId,dinonaktifkan,tersisaAktif:listCpButir(session,subjectId,{activeOnly:true}).length};
}


/* ------------------------------------------------------------------------ Nilai per butir */

function angka(value){
  if(value===''||value===null||value===undefined)return null;
  const nilai=Number(value);
  if(!Number.isFinite(nilai))throw new Error('Nilai Butir CP harus berupa angka 0-100.');
  if(nilai<0||nilai>100)throw new Error('Nilai Butir CP harus berada pada rentang 0-100.');
  return Math.round(nilai*100)/100;
}

/* CATATAN NILAI PER BUTIR - WARISAN, BUKAN JALUR AKTIF.

   Bagian ini melayani catatan yang SUDAH TERSIMPAN dari versi sebelumnya. Ia sengaja tidak
   dihapus: menghapusnya akan membuat angka yang pernah diisi guru tidak dapat dibaca lagi.

   Yang berubah: menu CP tidak lagi menyediakan input angka per butir, dan tidak ada satu pun
   penyusun deskripsi yang membacanya. Intrakurikuler memakai PREDIKAT, dan Rapor memakai NILAI
   AKHIR mata pelajaran dari lima komponen penilaian yang sudah berjalan. Tidak ada angka baru
   yang lahir dari CP.

   Karena butir tidak lagi punya jenis penilaian, kedua kolom - pengetahuan dan keterampilan -
   selalu tersedia dan nilai butir adalah rata-rata sisi yang terisi. */
export function gabungNilaiButir({teori=null,praktik=null}={}){
  const dipakai=[teori,praktik].filter(nilai=>nilai!==null&&nilai!==undefined).map(Number);
  if(!dipakai.length)return null;
  return Math.round((dipakai.reduce((total,item)=>total+item,0)/dipakai.length)*100)/100;
}

export function getCpButirScore(session,subjectId,butirId,studentId){
  const record=loadDb().cpButirScores?.[scoreKey(session,subjectId,butirId,studentId)];
  return record?clone(record):null;
}

/* Lembar nilai satu butir untuk seluruh murid rombel. Dipertahankan agar catatan lama tetap
   terbaca; kedua kolom selalu tersedia karena butir tidak lagi mengunci jenis penilaian. */
export function getCpButirScoreSheet(session,subjectId,butirId){
  requireActiveSubject(session,subjectId);
  const butir=getCpButir(session,subjectId,butirId);
  if(!butir)throw new Error('Butir CP tidak ditemukan pada mata pelajaran ini.');
  const db=loadDb();
  const rows=listStudents(session,{classId:session.classId}).map(student=>{
    const record=db.cpButirScores?.[scoreKey(session,subjectId,butirId,student.id)]||null;
    const teori=record?.teori??null;
    const praktik=record?.praktik??null;
    return {studentId:student.id,name:student.name,nis:student.nis,teori,praktik,
      nilai:gabungNilaiButir({teori,praktik})};
  });
  return {butir,kolomTeori:true,kolomPraktik:true,rows};
}

/* Menyimpan nilai satu butir untuk beberapa murid sekaligus. Dipertahankan untuk pemanggil dan
   catatan lama; menu CP tidak lagi memanggilnya. */
export function saveCpButirScores(session,subjectId,butirId,values={}){
  assertTeacher(session);
  requireActiveSubject(session,subjectId);
  const butir=getCpButir(session,subjectId,butirId);
  if(!butir)throw new Error('Butir CP tidak ditemukan pada mata pelajaran ini.');
  if(butir.active===false)throw new Error('Butir CP ini sedang nonaktif dan tidak dapat dinilai.');
  const murid=new Map(listStudents(session,{classId:session.classId}).map(item=>[item.id,item]));
  const masukan=Object.entries(values||{});
  for(const [studentId] of masukan)
    if(!murid.has(studentId))throw new Error('Terdapat siswa di luar rombel aktif pada input nilai Butir CP.');
  let tersimpan=0;
  updateDb(db=>{
    const now=new Date().toISOString();
    for(const [studentId,isi] of masukan){
      const teori=angka(isi?.teori);
      const praktik=angka(isi?.praktik);
      const key=scoreKey(session,subjectId,butirId,studentId);
      if(teori===null&&praktik===null){delete db.cpButirScores[key];continue;}
      const lama=db.cpButirScores[key]||null;
      db.cpButirScores[key]={studentId,subjectId,butirId,classId:session.classId,
        semester:session.semester,academicYear:session.academicYear,
        teori,praktik,
        nilai:gabungNilaiButir({teori,praktik}),
        createdAt:lama?.createdAt||now,updatedAt:now};
      tersimpan+=1;
    }
    return db;
  });
  return {butirId:butir.id,tersimpan};
}

/* Capaian seluruh butir satu murid pada mata pelajaran dan semester berjalan. Inilah bahan
   deskripsi Intrakurikuler dan deskripsi rapor: butir + jenis + nilai. */
export function studentCpButirAchievements(session,subjectId,studentId,{onlyScored=true}={}){
  requireActiveSubject(session,subjectId);
  const db=loadDb();
  return listCpButirForSemester(session,subjectId).map(butir=>{
    const record=db.cpButirScores?.[scoreKey(session,subjectId,butir.id,studentId)]||null;
    return {
      butirId:butir.id,code:butir.code,name:butir.name,
      elementName:butir.elementName,
      teoriTeks:butir.teori,praktikTeks:butir.praktik,
      teori:record?.teori??null,praktik:record?.praktik??null,
      nilai:record?record.nilai:null,
    };
  }).filter(item=>!onlyScored||item.nilai!==null);
}

/* Rata-rata capaian butir satu murid. Dipakai untuk menyatakan tingkat capaian pada deskripsi
   ketika Nilai Akhir rapor belum tersedia. */
export function cpButirAverage(session,subjectId,studentId){
  const capaian=studentCpButirAchievements(session,subjectId,studentId);
  if(!capaian.length)return null;
  const total=capaian.reduce((jumlah,item)=>jumlah+item.nilai,0);
  return Math.round((total/capaian.length)*100)/100;
}
