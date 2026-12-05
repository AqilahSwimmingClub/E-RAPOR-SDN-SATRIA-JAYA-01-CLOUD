/* Tata letak cetak Leger: SATU LEMBAR A4 landscape untuk berapa pun jumlah siswa (v1.4.29).

   Sebelumnya tabel Leger dicetak dengan ukuran huruf dan padding tetap, nama panjang terlipat
   dua baris, sehingga kelas berisi lebih dari ~30 siswa tumpah ke lembar kedua. Sekarang
   ukuran tabel dihitung lebih dulu dari ukuran kertas, margin yang dipakai, jumlah siswa,
   nama mapel, dan nama siswa terpanjang:
   - lebar kolom memakai persentase tetap (table-layout:fixed), jadi selalu pas selebar kertas;
   - tinggi setiap baris = sisa tinggi kertas dibagi jumlah baris, dibatasi agar tidak raksasa
     untuk kelas kecil;
   - ukuran huruf mengikuti tinggi baris, nama siswa dan NISN dikecilkan seperlunya supaya
     tetap SATU baris dan tidak pernah terpotong.
   Hasilnya hanya variabel CSS; tampilan layar tidak berubah. */

const MM_PER_PT=25.4/72;
export const KERTAS_A4_LANDSCAPE=Object.freeze({lebar:297,tinggi:210});
/* Lebar kolom tetap (persen lebar tabel). Sisanya dibagi rata untuk kolom mapel. */
export const LEBAR_KOLOM_LEGER=Object.freeze({no:2.6,nama:17,nisn:7.2,nis:5.6,total:4.4,rata:4.8,rank:3.4,absen:3.0});
const JUDUL_MM=16;          // judul + SEKOLAH + Kelas (ukuran hurufnya tetap di CSS cetak)
const KEPALA1_MM=5;         // baris kepala pertama (MATA PELAJARAN / Ketidakhadiran)
const CADANGAN_MM=8;        // cadangan untuk garis tabel & perbedaan mesin cetak
const BARIS_MAKS_MM=6.5;
const HURUF_MAKS_PT=8.5;
const HURUF_MIN_PT=4;
const GARIS_MM=0.3;

function angkaMm(teks){const angka=Number.parseFloat(String(teks??'').replace(/mm$/,''));return Number.isFinite(angka)&&angka>=0?angka:0;}

/* "8mm" | "20mm 15mm" | "20mm 15mm 20mm 15mm" -> {top,right,bottom,left} dalam mm. */
export function uraikanMargin(aturan='8mm'){
  const bagian=String(aturan||'').trim().split(/\s+/).filter(Boolean).map(angkaMm);
  const [t=8,r=t,b=t,l=r]=bagian.length?bagian:[8];
  return {top:t,right:r,bottom:b,left:l};
}

const lebarHuruf=(teks,pt,tebal=false)=>String(teks||'').length*(tebal?0.68:0.58)*pt*MM_PER_PT;

/* Jumlah baris yang dibutuhkan kepala mapel bila dibungkus per kata pada lebar tertentu. */
function barisKepala(nama,pt,lebarMm){
  const kata=String(nama||'').split(/\s+/).filter(Boolean);let baris=1,isi=0;
  for(const k of kata){
    const w=lebarHuruf(k,pt,true),spasi=isi?lebarHuruf(' ',pt,true):0;
    if(isi&&isi+spasi+w>lebarMm){baris+=1;isi=w;}else isi+=spasi+w;
    if(w>lebarMm)baris+=Math.ceil(w/lebarMm)-1;
  }
  return baris;
}

export function tataLetakCetakLeger({jumlahSiswa=0,namaMapel=[],namaSiswa=[],nomorInduk=[],margin='8mm'}={}){
  const m=typeof margin==='string'?uraikanMargin(margin):{...uraikanMargin(),...margin};
  const lebar=Math.max(120,KERTAS_A4_LANDSCAPE.lebar-m.left-m.right);
  const tinggi=Math.max(90,KERTAS_A4_LANDSCAPE.tinggi-m.top-m.bottom);
  const k=LEBAR_KOLOM_LEGER;const jumlahMapel=Math.max(1,namaMapel.length);
  const tetap=k.no+k.nama+k.nisn+k.nis+k.total+k.rata+k.rank+k.absen*3;
  const mapelPersen=(100-tetap)/jumlahMapel;
  const lebarMapelMm=lebar*mapelPersen/100-1.2;

  /* Kepala mapel: huruf terbesar yang membuat nama mapel terpanjang muat dalam 15mm. */
  let hurufKepala=7;
  const tinggiKepala=pt=>Math.max(...namaMapel.map(nama=>barisKepala(nama,pt,lebarMapelMm)),1)*pt*1.15*MM_PER_PT;
  while(hurufKepala>HURUF_MIN_PT&&tinggiKepala(hurufKepala)>14)hurufKepala-=0.25;
  const kepala2=Math.max(6,tinggiKepala(hurufKepala)+1.6);

  const jumlahBaris=Math.max(1,jumlahSiswa)+3; // + Nilai Tertinggi, Terendah, Rata-rata Mapel
  const sisa=tinggi-JUDUL_MM-KEPALA1_MM-kepala2-CADANGAN_MM;
  const baris=Math.max(1.6,Math.min(BARIS_MAKS_MM,sisa/jumlahBaris));
  const huruf=Math.max(HURUF_MIN_PT,Math.min(HURUF_MAKS_PT,baris/MM_PER_PT/1.3));

  const terpanjang=daftar=>daftar.reduce((a,b)=>String(b||'').length>String(a||'').length?b:a,'');
  const muat=(teks,lebarKolomMm,tebal)=>{const w=lebarHuruf(teks,1,tebal);return w?Math.min(huruf,Math.max(HURUF_MIN_PT-1,lebarKolomMm/w)):huruf;};
  const hurufNama=muat(terpanjang(namaSiswa),lebar*k.nama/100-1.6,false);
  const hurufNomor=muat(terpanjang(nomorInduk),lebar*Math.min(k.nisn,k.nis*1.25)/100-1.2,false);

  const bulat=(n,d=2)=>Math.round(n*10**d)/10**d;
  const hasil={
    margin:m,lebar:bulat(lebar),tinggi:bulat(tinggi),
    kolom:{...k,mapel:bulat(mapelPersen,3)},
    baris:bulat(baris),huruf:bulat(huruf),hurufNama:bulat(hurufNama),hurufNomor:bulat(hurufNomor),
    hurufKepala:bulat(hurufKepala),kepala1:KEPALA1_MM,kepala2:bulat(kepala2),
    perkiraanTinggi:bulat(JUDUL_MM+KEPALA1_MM+kepala2+jumlahBaris*baris),
  };
  hasil.gaya=[
    `--lg-baris:${bulat(baris-GARIS_MM)}mm`,`--lg-huruf:${hasil.huruf}pt`,`--lg-huruf-nama:${hasil.hurufNama}pt`,
    `--lg-huruf-nomor:${hasil.hurufNomor}pt`,`--lg-huruf-kepala:${hasil.hurufKepala}pt`,
    `--lg-kepala1:${KEPALA1_MM-GARIS_MM}mm`,`--lg-kepala2:${bulat(kepala2-GARIS_MM)}mm`,
  ].join(';');
  return hasil;
}
