import { SUBJECTS_DEFAULT } from '../data/constants.js';
import { normalizeMappingGroups } from './mapping.js';
import { loadDb, updateDb } from './storage.js';

/* Aplikasi ini dipakai banyak sekolah, sehingga TIDAK ADA data siswa contoh yang ikut
   didistribusikan maupun dimasukkan otomatis. Instalasi baru dimulai dengan nol siswa
   sampai Admin menginput atau mengimpor datanya sendiri. Siswa yang sudah tersimpan pada
   instalasi lama tidak pernah disentuh oleh perubahan ini.

   Penanda seed lama dibiarkan apa adanya di settings pengguna lama: membacanya tidak
   diperlukan lagi, dan menghapusnya tidak memberi manfaat apa pun. */

/* Mapel bawaan baru, misalnya Seni Rupa, disisipkan ke master dan ke setiap Mapping rombel
   yang sudah tersimpan. Bersifat menambah saja: nama, urutan, kelompok, dan status aktif
   yang sudah diatur guru tidak pernah diubah. Berjalan setiap startup sebagai pengaman bila
   migration schema terlewat pada sebuah perangkat.

   Mapel baru masuk dalam keadaan nonaktif supaya Leger dan kelengkapan rapor rombel yang
   sedang berjalan tidak berubah. Guru mengaktifkannya lewat Mapping saat siap. */
export function ensureDefaultSubjects(){
  const db=loadDb();
  const missingIn=list=>{
    const known=new Set((Array.isArray(list)?list:[]).map(item=>item?.id).filter(Boolean));
    return SUBJECTS_DEFAULT.filter(subject=>!known.has(subject.id));
  };
  const mappingsToFix=Object.entries(db.subjectMappings||{})
    .filter(([,mapping])=>Array.isArray(mapping)&&missingIn(mapping).length);
  if(!mappingsToFix.length)return {repairedMappings:0,addedSubjects:[]};

  const added=new Set();
  updateDb(next=>{
    mappingsToFix.forEach(([key])=>{
      const mapping=next.subjectMappings[key];
      if(!Array.isArray(mapping))return;
      const tambahan=missingIn(mapping);
      tambahan.forEach(subject=>added.add(subject.id));
      next.subjectMappings[key]=normalizeMappingGroups([...mapping,...tambahan.map(subject=>({...subject,active:false}))]);
    });
    return next;
  });
  return {repairedMappings:mappingsToFix.length,addedSubjects:[...added]};
}


/* SENI DAN BUDAYA DIHAPUS (v1.4.27). Permintaan pemilik: mapel 'seni' dihapus permanen tanpa
   mengubah fungsi rapor lain. Mapel ini hanya label payung tanpa naskah CP resmi - deskripsi
   rapornya selalu kosong - dan Seni Rupa sudah menjadi mapel seninya.

   Instalasi baru tidak lagi mendapatkannya (SUBJECTS_DEFAULT). Untuk instalasi lama:
   - BELUM PERNAH DIPAKAI (tidak ada nilai, nilai rapor, deskripsi, butir CP, atau catatan
     lain milik mapel itu): mapel dihapus dari master dan dari Mapping setiap rombel.
   - SUDAH PERNAH DIPAKAI: datanya TIDAK dihapus (tetap ada di database dan backup). Mapel
     dinonaktifkan di Mapping rombel sehingga tidak muncul lagi di rapor, leger, dan transkrip.
   Master mapel Admin selalu dibentuk dari SUBJECTS_DEFAULT, jadi di sana ia hilang sendiri.
   Hanya mapel 'seni' yang disentuh. Seni Rupa ('seni_rupa') dan mapel lain tidak berubah.
   Berjalan satu kali per database (ditandai di settings), sehingga pilihan Admin sesudahnya
   tidak pernah ditimpa. */
export const ID_SENI_DAN_BUDAYA='seni';
const PENANDA_SENI='mapelSeniDanBudayaDihapus';
/* Koleksi pengaturan, bukan data siswa: bobot/KKTP yang tersimpan massal untuk semua mapel
   tidak dianggap pemakaian. */
const BUKAN_DATA_SISWA=new Set(['settings','masterData','subjectMappings','assessmentSettings','userAccounts','security','migrationHistory','backupHistory','appSchemaVersion','schemaVersion','appVersion','createdAt','updatedAt']);
const KUNCI_SENI=/(^|\|)seni(\||$)/;

export function mapelSeniDanBudayaDipakai(db){
  const periksa=(nilai,kedalaman=0)=>{
    if(!nilai||typeof nilai!=='object'||kedalaman>8)return false;
    if(!Array.isArray(nilai)&&(nilai.subjectId===ID_SENI_DAN_BUDAYA||nilai.mapelId===ID_SENI_DAN_BUDAYA))return true;
    for(const [kunci,isi] of Object.entries(nilai)){
      if(!Array.isArray(nilai)&&KUNCI_SENI.test(kunci))return true;
      if(periksa(isi,kedalaman+1))return true;
    }
    return false;
  };
  return Object.entries(db||{}).some(([kunci,isi])=>!BUKAN_DATA_SISWA.has(kunci)&&periksa(isi));
}

export function hapusMapelSeniDanBudaya(){
  const db=loadDb();
  if(db.settings?.[PENANDA_SENI])return {status:'sudah'};
  const adaDiMaster=(db.masterData?.references?.subjects||[]).some(item=>item?.id===ID_SENI_DAN_BUDAYA);
  const adaDiMapping=Object.values(db.subjectMappings||{}).some(list=>Array.isArray(list)&&list.some(item=>item?.id===ID_SENI_DAN_BUDAYA));
  const dipakai=(adaDiMaster||adaDiMapping)&&mapelSeniDanBudayaDipakai(db);
  const status=!adaDiMaster&&!adaDiMapping?'tidak-ada':dipakai?'dinonaktifkan':'dihapus';
  updateDb(next=>{
    const ubah=list=>{
      if(!Array.isArray(list))return list;
      if(!list.some(item=>item?.id===ID_SENI_DAN_BUDAYA))return list;
      return dipakai
        ?list.map(item=>item?.id===ID_SENI_DAN_BUDAYA?{...item,active:false}:item)
        /* Nomor urut dirapatkan lagi menjadi 1..N dengan urutan yang sama: Transkrip/SKL
           mengambil nomor dari subject.order, jadi celah bekas nomor Seni dan Budaya tidak
           boleh tertinggal. */
        :normalizeMappingGroups(list.filter(item=>item?.id!==ID_SENI_DAN_BUDAYA));
    };
    if(next.masterData?.references)next.masterData.references.subjects=ubah(next.masterData.references.subjects);
    for(const kunci of Object.keys(next.subjectMappings||{}))next.subjectMappings[kunci]=ubah(next.subjectMappings[kunci]);
    next.settings={...(next.settings||{}),[PENANDA_SENI]:{status,at:new Date().toISOString()}};
    return next;
  });
  return {status};
}
