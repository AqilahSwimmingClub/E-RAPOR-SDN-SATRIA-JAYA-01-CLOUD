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

/* Browser: dataURL gambar -> {dataUrl, changed}. Gambar besar diperkecil (sisi terpanjang
   1000 px) supaya tetap muat di penyimpanan lokal; hasilnya selalu PNG agar transparansinya
   terjaga. Bila canvas tidak tersedia atau gagal, gambar asli dikembalikan tanpa diubah. */
export async function hapusLatarLogo(dataUrl,{maks=1000}={}){
  const asli={dataUrl,changed:false};
  try{
    if(typeof document==='undefined'||!String(dataUrl).startsWith('data:image/'))return asli;
    if(/^data:image\/svg/i.test(dataUrl))return asli;
    const gambar=await new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=reject;img.src=dataUrl;});
    const skala=Math.min(1,maks/Math.max(gambar.naturalWidth,gambar.naturalHeight));
    const width=Math.max(1,Math.round(gambar.naturalWidth*skala)),height=Math.max(1,Math.round(gambar.naturalHeight*skala));
    const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    ctx.drawImage(gambar,0,0,width,height);
    const piksel=ctx.getImageData(0,0,width,height);
    const hasil=hapusLatarPiksel(piksel.data,width,height);
    if(!hasil.changed)return {...asli,reason:hasil.reason};
    ctx.putImageData(piksel,0,0);
    return {dataUrl:canvas.toDataURL('image/png'),changed:true,removedRatio:hasil.removedRatio};
  }catch{return asli;}
}
