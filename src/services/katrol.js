/* KATROL NILAI RAPOR (v1.4.94) - permintaan pemilik.

   Katrol hanya mengubah NILAI YANG TAMPIL DI RAPOR DAN LEGER untuk satu mata pelajaran. Nilai
   harian, formatif, praktik, sumatif, dan nilai murni hasil Bobot Penilaian tidak pernah
   diubah: nilai murni tetap disimpan berdampingan (`scoreBeforeKatrol`) dan guru dapat kembali
   ke nilai murni kapan pun dengan memilih "Tidak dikatrol".

   Empat cara, sesuai gambar yang dilampirkan pemilik:

     minmax  Atur terendah & tertinggi - nilai terendah di kelas menjadi `min`, tertinggi menjadi
             `max`, yang lain naik seimbang (garis lurus di antara keduanya).
     points  Tambah poin - semua siswa ditambah `points`, paling tinggi 100.
     kktp    Naikkan ke KKTP - yang belum tuntas dinaikkan pas KKTP, yang sudah tuntas tetap.
     sqrt    Rumus akar - akar nilai x 10. Contoh: 49 jadi 70, 81 jadi 90.

   ATURAN BERSAMA: katrol TIDAK PERNAH MENURUNKAN nilai, dan hasilnya selalu bilangan bulat
   0-100. Bawaannya "none" (tidak dikatrol), jadi data sekolah yang sudah ada tidak berubah
   sampai guru sendiri memilih cara katrol. */

export const KATROL_METHODS=Object.freeze([
  Object.freeze({id:'none',label:'Tidak dikatrol',keterangan:'Nilai rapor sama dengan nilai murni.'}),
  Object.freeze({id:'minmax',label:'Atur terendah & tertinggi',keterangan:'Paling adil. Contoh: 50 jadi 75, 90 jadi 95, yang lain naik seimbang.'}),
  Object.freeze({id:'points',label:'Tambah poin',keterangan:'Semua siswa dapat tambahan sama, misal +5.'}),
  Object.freeze({id:'kktp',label:'Naikkan ke KKTP',keterangan:'Yang belum tuntas dinaikkan pas KKTP. Yang sudah tuntas tetap.'}),
  Object.freeze({id:'sqrt',label:'Rumus akar',keterangan:'Akar nilai x 10. Contoh: 49 jadi 70, 81 jadi 90.'}),
]);
export const KATROL_DEFAULT=Object.freeze({method:'none',min:75,max:95,points:5});

function angka(value,label,min=0,max=100){
  const number=Number(value);
  if(value===''||value===null||value===undefined||!Number.isFinite(number)||number<min||number>max)
    throw new Error(`${label} harus berupa angka ${min} sampai ${max}.`);
  return number;
}

/* Bentuk tersimpan yang selalu lengkap. Catatan lama tanpa katrol dibaca sebagai "none". */
export function bacaKatrol(value){
  const method=KATROL_METHODS.some(item=>item.id===value?.method)?value.method:'none';
  const pilih=(nilai,bawaan)=>{const n=Number(nilai);return Number.isFinite(n)?n:bawaan;};
  return {method,min:pilih(value?.min,KATROL_DEFAULT.min),max:pilih(value?.max,KATROL_DEFAULT.max),
    points:pilih(value?.points,KATROL_DEFAULT.points)};
}

/* Validasi masukan guru sebelum disimpan. */
export function normalizeKatrol(input){
  const method=String(input?.method||'none');
  if(!KATROL_METHODS.some(item=>item.id===method))throw new Error('Cara katrol tidak valid.');
  const hasil=bacaKatrol({method});
  if(method==='minmax'){
    hasil.min=angka(input?.min,'Nilai terendah');
    hasil.max=angka(input?.max,'Nilai tertinggi');
    if(hasil.min>hasil.max)throw new Error('Nilai terendah tidak boleh lebih besar dari nilai tertinggi.');
  }else{
    if(input?.min!==undefined&&input?.min!=='')hasil.min=angka(input.min,'Nilai terendah');
    if(input?.max!==undefined&&input?.max!=='')hasil.max=angka(input.max,'Nilai tertinggi');
  }
  if(method==='points')hasil.points=angka(input?.points,'Tambahan poin',1,100);
  else if(input?.points!==undefined&&input?.points!=='')hasil.points=angka(input.points,'Tambahan poin',0,100);
  return hasil;
}

/* Nilai rapor setelah katrol untuk satu nilai murni (sudah dibulatkan).

   `kelas` = {terendah, tertinggi}: nilai murni terendah dan tertinggi di rombel pada mapel
   ini, hanya dipakai cara minmax. */
export function terapkanKatrol(nilai,katrol,{kktp=75,kelas=null}={}){
  if(nilai===null||nilai===undefined||!Number.isFinite(Number(nilai)))return nilai??null;
  const murni=Number(nilai);
  const cara=bacaKatrol(katrol);
  let hasil=murni;
  if(cara.method==='points')hasil=murni+cara.points;
  else if(cara.method==='kktp')hasil=Math.max(murni,Number(kktp));
  else if(cara.method==='sqrt')hasil=Math.sqrt(Math.max(0,murni))*10;
  else if(cara.method==='minmax'){
    const rendah=Number(kelas?.terendah),tinggi=Number(kelas?.tertinggi);
    if(Number.isFinite(rendah)&&Number.isFinite(tinggi)&&tinggi>rendah)
      hasil=cara.min+(murni-rendah)*(cara.max-cara.min)/(tinggi-rendah);
    else hasil=cara.min;
  }
  return Math.min(100,Math.max(murni,Math.round(hasil)));
}

export function labelKatrol(method){return KATROL_METHODS.find(item=>item.id===method)?.label||'Tidak dikatrol';}
