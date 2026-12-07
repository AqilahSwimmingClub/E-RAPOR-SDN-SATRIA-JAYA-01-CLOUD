import { loadDb, updateDb } from './storage.js';

/* FORMAT DESKRIPSI RAPOR (v1.4.54).

   Permintaan pemilik: sekolah boleh memilih bentuk kalimat Deskripsi Capaian Kompetensi.
   - SATU_KALIMAT (bawaan, sama persis dengan sebelum v1.4.54): satu kalimat dengan satu tingkat
     capaian dari Nilai Akhir, menyebut Butir CP aktif.
   - DUA_BAGIAN: kompetensi yang paling dikuasai, lalu kompetensi yang perlu bimbingan - bentuk
     yang lazim pada e-Rapor Kurikulum Merdeka. Hanya dipakai bila murid punya nilai per Butir CP;
     tanpa bukti itu (misalnya nilai hanya dari Import Nilai Rapor) kalimatnya tetap satu bagian,
     karena aplikasi tidak boleh mengarang kompetensi mana yang lemah.
   Pilihan berlaku untuk seluruh kelas pada database ini dan disimpan di `settings`. */
export const FORMAT_SATU_KALIMAT='SATU_KALIMAT';
export const FORMAT_DUA_BAGIAN='DUA_BAGIAN';
export const PILIHAN_FORMAT_DESKRIPSI=Object.freeze([
  Object.freeze({id:FORMAT_SATU_KALIMAT,label:'Satu kalimat (bawaan)'}),
  Object.freeze({id:FORMAT_DUA_BAGIAN,label:'Dua bagian: dikuasai + perlu bimbingan'}),
]);

export function getFormatDeskripsiRapor(db=null){
  let nilai;
  try{nilai=(db||loadDb())?.settings?.formatDeskripsiRapor;}catch{nilai=null;}
  return nilai===FORMAT_DUA_BAGIAN?FORMAT_DUA_BAGIAN:FORMAT_SATU_KALIMAT;
}

export function setFormatDeskripsiRapor(format){
  if(format!==FORMAT_SATU_KALIMAT&&format!==FORMAT_DUA_BAGIAN)throw new Error('Format deskripsi rapor tidak dikenal.');
  updateDb(db=>{db.settings=db.settings||{};db.settings.formatDeskripsiRapor=format;return db;});
  return format;
}
