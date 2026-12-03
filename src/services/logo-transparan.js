/* PENGHAPUS LATAR LOGO OTOMATIS.

   Banyak logo sekolah/daerah yang diunduh dari internet berformat PNG tetapi TIDAK benar-benar
   transparan: latarnya putih padat, atau berpola kotak-kotak abu-putih yang ikut tergambar
   sebagai bagian gambar. Logo seperti itu tampil dengan kotak latar di cover rapor dan dokumen
   lain, dan guru tidak punya alat untuk memperbaikinya.

   Cara kerjanya sengaja hati-hati:
   1. Gambar yang SUDAH transparan di tepinya tidak disentuh.
   2. Latar hanya dikenali bila tepi gambar didominasi satu atau dua warna (polos atau
      kotak-kotak). Foto atau logo yang memenuhi bidang gambar dibiarkan apa adanya.
   3. Yang dihapus hanya piksel berwarna latar yang TERSAMBUNG dengan tepi gambar (flood fill),
      sehingga bagian putih di DALAM logo - tulisan, bintang, perisai - tetap utuh.
   4. Bila hasilnya hampir seluruh gambar ikut terhapus, proses dibatalkan.

   hapusLatarPiksel bekerja pada array RGBA murni sehingga dapat diuji tanpa browser;
   hapusLatarLogo membungkusnya dengan canvas di browser. */

const TOLERANSI=42;

function jarak(data,i,warna){
  const dr=data[i]-warna[0],dg=data[i+1]-warna[1],db=data[i+2]-warna[2];
  return Math.sqrt(dr*dr+dg*dg+db*db);
}

function indeksTepi(width,height){
  const hasil=[];
  for(let x=0;x<width;x++){hasil.push(x);if(height>1)hasil.push((height-1)*width+x);}
  for(let y=1;y<height-1;y++){hasil.push(y*width);if(width>1)hasil.push(y*width+width-1);}
  return hasil;
}

/* Warna latar = kelompok warna yang menguasai tepi gambar. */
function paletLatar(data,tepi){
  const kelompok=new Map();
  for(const p of tepi){
    const i=p*4;
    const kunci=`${data[i]>>4}|${data[i+1]>>4}|${data[i+2]>>4}`;
    const isi=kelompok.get(kunci)||{n:0,r:0,g:0,b:0};
    isi.n+=1;isi.r+=data[i];isi.g+=data[i+1];isi.b+=data[i+2];
    kelompok.set(kunci,isi);
  }
  const urut=[...kelompok.values()].sort((a,b)=>b.n-a.n);
  const palet=[];let tercakup=0;
  for(const item of urut.slice(0,3)){
    if(item.n/tepi.length<0.12)break;
    palet.push([item.r/item.n,item.g/item.n,item.b/item.n]);
    tercakup+=item.n;
  }
  /* Kelompok warna yang berdekatan (misalnya hasil kompresi) dihitung bersama. */
  if(palet.length){
    tercakup=tepi.filter(p=>palet.some(w=>jarak(data,p*4,w)<=TOLERANSI)).length;
  }
  return tercakup/tepi.length>=0.8?palet:null;
}

export function hapusLatarPiksel(data,width,height){
  const total=width*height;
  if(!total||data.length<total*4)return {changed:false,reason:'gambar kosong'};
  const tepi=indeksTepi(width,height);
  const tepiTransparan=tepi.filter(p=>data[p*4+3]<200).length;
  if(tepiTransparan/tepi.length>0.1)return {changed:false,reason:'sudah transparan'};
  const palet=paletLatar(data,tepi);
  if(!palet)return {changed:false,reason:'latar tidak seragam'};
  const cocok=p=>{const i=p*4;return data[i+3]>0&&palet.some(w=>jarak(data,i,w)<=TOLERANSI);};
  const latar=new Uint8Array(total);
  const antrean=new Int32Array(total);let kepala=0,ekor=0;
  for(const p of tepi)if(!latar[p]&&cocok(p)){latar[p]=1;antrean[ekor++]=p;}
  while(kepala<ekor){
    const p=antrean[kepala++];const x=p%width,y=(p-x)/width;
    const tetangga=[x>0?p-1:-1,x<width-1?p+1:-1,y>0?p-width:-1,y<height-1?p+width:-1];
    for(const q of tetangga)if(q>=0&&!latar[q]&&cocok(q)){latar[q]=1;antrean[ekor++]=q;}
  }
  const terhapus=ekor;
  if(terhapus/total>0.97)return {changed:false,reason:'hampir seluruh gambar adalah latar'};
  if(terhapus/total<0.02)return {changed:false,reason:'latar terlalu sedikit'};
  for(let p=0;p<total;p++)if(latar[p])data[p*4+3]=0;
  /* Tepi halus: piksel logo yang bersebelahan dengan latar dan warnanya masih mendekati latar
     dibuat setengah transparan, supaya tidak tersisa garis putih di pinggir logo. */
  for(let p=0;p<total;p++){
    if(latar[p])continue;
    const x=p%width,y=(p-x)/width;
    const dekatLatar=(x>0&&latar[p-1])||(x<width-1&&latar[p+1])||(y>0&&latar[p-width])||(y<height-1&&latar[p+width]);
    if(!dekatLatar)continue;
    const d=Math.min(...palet.map(w=>jarak(data,p*4,w)));
    if(d<TOLERANSI*2.5)data[p*4+3]=Math.round(data[p*4+3]*Math.max(0.15,(d-TOLERANSI)/(TOLERANSI*1.5)));
  }
  return {changed:true,removedRatio:terhapus/total};
}

/* RUANG KOSONG DI TEPI LOGO.

   Logo bawaan aplikasi ditampilkan dengan ruang kosong kanvasnya DIPANGKAS, sehingga logo
   mengisi kotaknya. Logo unggahan dulu ditampilkan utuh beserta ruang kosongnya, sehingga
   logo Tut Wuri yang filenya bermargin lebar tampak jauh lebih kecil daripada logo di
   sebelahnya. Fungsi ini menemukan kotak isi logo: piksel yang tidak transparan, atau - pada
   gambar tanpa transparansi - piksel yang berbeda dari warna latar seragam di tepinya.
   Mengembalikan null bila tidak ada ruang kosong berarti yang perlu dipangkas. */
export function batasIsiLogo(data,width,height){
  const total=width*height;
  if(!total)return null;
  const tepi=indeksTepi(width,height);
  const transparan=tepi.filter(p=>data[p*4+3]<200).length/tepi.length>0.5;
  const palet=transparan?null:paletLatar(data,tepi);
  if(!transparan&&!palet)return null;
  const isi=p=>transparan?data[p*4+3]>24:(data[p*4+3]>24&&palet.every(w=>jarak(data,p*4,w)>TOLERANSI));
  let x0=width,y0=height,x1=-1,y1=-1;
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    if(!isi(y*width+x))continue;
    if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;
  }
  if(x1<0)return null;
  const lebar=x1-x0+1,tinggi=y1-y0+1;
  /* Terlalu kecil berarti yang tersisa hanyalah bintik; jangan memangkas. */
  if(lebar*tinggi<total*0.01)return null;
  /* Hanya dipangkas bila ruang kosongnya memang berarti (lebih dari 4% sisi). */
  if(lebar>=width*0.96&&tinggi>=height*0.96)return null;
  const jeda=Math.round(Math.max(lebar,tinggi)*0.015);
  const ax=Math.max(0,x0-jeda),ay=Math.max(0,y0-jeda);
  return {x:ax,y:ay,width:Math.min(width,x1+jeda+1)-ax,height:Math.min(height,y1+jeda+1)-ay};
}

/* ---------------------------------------------------------------- Browser (canvas) */

/* UKURAN GAMBAR DIJAGA KECIL. Di Android seluruh database aplikasi tinggal di penyimpanan
   browser yang batasnya sekitar 5 MB. Logo PNG berukuran besar (lebih dari 1 MB per logo)
   pernah membuat penyimpanan penuh sehingga logo gagal disimpan. Logo dicetak di cover dengan
   lebar sekitar 5 cm, jadi 480 piksel sudah tajam; foto siswa/guru tampil lebih kecil lagi. */
export const MAKS_LOGO=480;
export const MAKS_FOTO=400;

function muatGambar(dataUrl){
  return new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=reject;img.src=dataUrl;});
}
function kanvasDari(gambar,maks){
  const skala=Math.min(1,maks/Math.max(gambar.naturalWidth||1,gambar.naturalHeight||1));
  const width=Math.max(1,Math.round(gambar.naturalWidth*skala)),height=Math.max(1,Math.round(gambar.naturalHeight*skala));
  const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  ctx.imageSmoothingQuality='high';
  ctx.drawImage(gambar,0,0,width,height);
  return {canvas,ctx,width,height,diperkecil:skala<1};
}
function adaTransparansi(data){for(let i=3;i<data.length;i+=4)if(data[i]<250)return true;return false;}
const terkecil=(...daftar)=>daftar.filter(Boolean).sort((a,b)=>a.length-b.length)[0];
/* WebP menjaga transparansi dan biasanya jauh lebih kecil dari PNG. Peramban yang tidak dapat
   membuatnya mengembalikan PNG; hasil seperti itu diabaikan. */
function webp(canvas){
  try{const hasil=canvas.toDataURL('image/webp',0.92);return hasil.startsWith('data:image/webp')?hasil:null;}
  catch{return null;}
}

/* SATU JALUR PENGOLAHAN LOGO: (hapus latar) -> pangkas ruang kosong -> perkecil -> simpan
   dalam format TERHEMAT yang tetap menjaga transparansi. Pemrosesan memakai resolusi cukup
   tinggi supaya pemangkasan tidak mengorbankan ketajaman; hasil akhirnya maks. MAKS_LOGO. */
const RESOLUSI_OLAH=1400;
async function olahLogo(dataUrl,{hapusLatar}){
  const asli={dataUrl,changed:false,dipangkas:false};
  if(typeof document==='undefined'||!String(dataUrl).startsWith('data:image/'))return asli;
  if(/^data:image\/svg/i.test(dataUrl))return asli;
  const gambar=await muatGambar(dataUrl);
  const kerja=kanvasDari(gambar,RESOLUSI_OLAH);
  const piksel=kerja.ctx.getImageData(0,0,kerja.width,kerja.height);
  const hasil=hapusLatar?hapusLatarPiksel(piksel.data,kerja.width,kerja.height):{changed:false};
  if(hasil.changed)kerja.ctx.putImageData(piksel,0,0);
  const batas=batasIsiLogo(piksel.data,kerja.width,kerja.height)
    ||{x:0,y:0,width:kerja.width,height:kerja.height};
  const dipangkas=batas.width<kerja.width||batas.height<kerja.height;
  const skala=Math.min(1,MAKS_LOGO/Math.max(batas.width,batas.height));
  const width=Math.max(1,Math.round(batas.width*skala)),height=Math.max(1,Math.round(batas.height*skala));
  const akhir=document.createElement('canvas');akhir.width=width;akhir.height=height;
  const ctx=akhir.getContext('2d',{willReadFrequently:true});ctx.imageSmoothingQuality='high';
  ctx.drawImage(kerja.canvas,batas.x,batas.y,batas.width,batas.height,0,0,width,height);
  const transparan=hasil.changed||adaTransparansi(ctx.getImageData(0,0,width,height).data);
  /* JPG hanya untuk logo tanpa transparansi sama sekali. */
  const ringkas=terkecil(akhir.toDataURL('image/png'),transparan?null:akhir.toDataURL('image/jpeg',0.92),webp(akhir));
  const diperkecil=gambar.naturalWidth>MAKS_LOGO||gambar.naturalHeight>MAKS_LOGO;
  /* Gambar asli dipertahankan bila tidak ada yang perlu diubah sama sekali. */
  /* Tanpa perubahan apa pun, gambar asli SELALU dipertahankan: mengode ulang gambar yang sudah
     WebP/JPG setiap kali aplikasi dibuka hanya menurunkan mutunya sedikit demi sedikit. */
  if(!hasil.changed&&!dipangkas&&!diperkecil)return {...asli,reason:hasil.reason};
  return {dataUrl:ringkas,changed:Boolean(hasil.changed),dipangkas,removedRatio:hasil.removedRatio,reason:hasil.reason};
}

/* Saat logo diunggah: hapus latar palsu, pangkas ruang kosong, perkecil. */
export async function hapusLatarLogo(dataUrl){
  try{return await olahLogo(dataUrl,{hapusLatar:true});}
  catch{return {dataUrl,changed:false,dipangkas:false};}
}

/* Logo yang SUDAH tersimpan: hanya dipangkas ruang kosongnya dan diperkecil bila besar. Latar
   tidak dihapus di sini, karena Admin mungkin sengaja memilih "Pakai gambar asli". */
export async function rapikanLogo(dataUrl){
  const teks=String(dataUrl||'');
  if(!teks)return teks;
  try{return (await olahLogo(teks,{hapusLatar:false})).dataUrl;}
  catch{return teks;}
}
/* Nama lama tetap tersedia untuk pemanggil yang sudah ada. */
export const ringkasLogoBesar=rapikanLogo;

/* Foto siswa/guru/admin: diperkecil dan disimpan sebagai JPG. */
export async function ringkasFoto(dataUrl,{maks=MAKS_FOTO,kualitas=0.85}={}){
  const teks=String(dataUrl||'');
  try{
    if(typeof document==='undefined'||!teks.startsWith('data:image/')||/^data:image\/svg/i.test(teks))return teks;
    const {canvas,ctx,width,height}=kanvasDari(await muatGambar(teks),maks);
    /* Foto ber-latar transparan diberi latar putih agar tidak menjadi hitam di JPG. */
    ctx.globalCompositeOperation='destination-over';ctx.fillStyle='#ffffff';ctx.fillRect(0,0,width,height);
    const jpg=canvas.toDataURL('image/jpeg',kualitas);
    return jpg.length<teks.length?jpg:teks;
  }catch{return teks;}
}

/* Dijalankan sekali setiap aplikasi dibuka: logo yang tersimpan sebelum v1.4.13 dipangkas
   ruang kosongnya (dan diperkecil bila besar) supaya tampil seimbang di halaman masuk dan
   cover rapor tanpa Admin perlu mengunggah ulang. Logo yang sudah rapi tidak diubah. */
export async function rapikanLogoTersimpan(){
  const { loadDb, updateDb } = await import('./storage.js');
  const sekolah=loadDb().masterData?.school||{};
  const baru={};
  for(const kunci of ['ministryLogo','regionLogo','schoolLogo']){
    const lama=sekolah[kunci];
    if(!lama)continue;
    const hasil=await rapikanLogo(lama);
    if(hasil&&hasil!==lama)baru[kunci]=hasil;
  }
  if(!Object.keys(baru).length)return false;
  updateDb(db=>{
    for(const [kunci,nilai] of Object.entries(baru))
      if(db.masterData?.school?.[kunci]===sekolah[kunci])db.masterData.school[kunci]=nilai;
    return db;
  });
  return true;
}
