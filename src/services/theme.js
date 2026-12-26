/* Tema tampilan per perangkat (v1.4.26). Lihat src/data/themes.js untuk aturan warnanya.

   PILIHAN TEMA TIDAK MASUK DATABASE RAPOR. Ia disimpan di localStorage perangkat ini
   (kunci kecil, beberapa puluh byte), dan gambar milik guru disimpan di IndexedDB terpisah -
   bukan di localStorage, karena di versi web database rapor sendiri tinggal di localStorage dan
   tidak boleh berebut ruang dengan foto. Menghapus, mengganti, atau gagal memuat tema tidak
   pernah menyentuh nilai, siswa, maupun deskripsi; paling buruk tampilan kembali ke Langit Biru. */
import { DAFTAR_TEMA, PASANGAN_KONTRAS, TEMA_BAWAAN, TEMA_SENDIRI, temaById } from '../data/themes.js';

export const KUNCI_TEMA='erapor:tema-tampilan';
/* Tanpa kedip saat dibuka (v1.4.77). KUNCI_AWAL = gambar & warna yang dipasang skrip kecil di
   <head> index.html sebagai latar halaman SELAMA aplikasi masih disiapkan, supaya layar tidak
   putih polos. KUNCI_CUPLIKAN = foto milik guru versi sangat kecil (+-2 KB) untuk keperluan itu
   dan untuk dipasang sementara sampai foto aslinya selesai dibaca dari IndexedDB. */
export const KUNCI_AWAL='erapor:tema-awal';
export const KUNCI_CUPLIKAN='erapor:tema-cuplikan';
export function bacaCuplikan(){try{const c=localStorage.getItem(KUNCI_CUPLIKAN);return /^data:image\/(jpeg|png|webp);base64,/.test(c||'')?c:null;}catch{return null;}}
export const KONTRAS_MINIMUM=4.5;
export const BATAS_KECERAHAN=60;
const DB_GAMBAR='erapor-tema';
const STORE_GAMBAR='gambar';
const SISI_GAMBAR_MAKS=1920;
/* Salinan gambar ASLI (sebelum dipotong) disimpan sedikit lebih besar, supaya guru dapat
   mengatur ulang potongan kapan saja tanpa memilih foto lagi dan tanpa gambar makin buram. */
const SISI_ASLI_MAKS=2560;
const KUNCI_ASLI=`${TEMA_SENDIRI}-asli`;
/* Gambar bergerak (v1.4.34): berkas aslinya (GIF / WEBP / PNG animasi, atau video MP4 / WEBM)
   disimpan apa adanya, karena kanvas hanya bisa menyimpan satu bingkai. */
const KUNCI_GERAK=`${TEMA_SENDIRI}-gerak`;
/* Gambar Dalam Aplikasi (v1.5.63): gambar kedua milik guru, dipakai di DALAM aplikasi, sedangkan
   gambar pertama tetap untuk halaman Masuk. Hanya di perangkat ini; opsional. */
const KUNCI_DALAM=`${TEMA_SENDIRI}-dalam`;
export const JENIS_GERAK=Object.freeze(['animasi','video']);
export const BATAS_GERAK_MB=15;
/* Gaya halaman Masuk saat tema aktif: papan kaca, bingkai dengan kertas bertepi sobek (v1.4.37),
   atau panel gambar di dalam kartu besar (v1.4.38). */
/* v1.4.98: "Panel Miring" - kartu terang, jendela gambar bertepi miring di kiri, salam besar &
   formulir di kanan (contoh gambar pemilik). */
/* v1.5.66: "Kartu Belah" (kartu kaca, jendela gambar kiri) dan tiga "Sorot Gambar" (gambar penuh
   di dalam kartu): sorot = hanya kendali Masuk di atas gambar, sorot-terang = papan putih,
   sorot-gelap = papan gelap. CSS: src/styles/masuk-belah-sorot.css. */
export const GAYA_MASUK=Object.freeze(['kaca','bingkai','panel','sapa','miring','belah','sorot','sorot-terang','sorot-gelap']);
/* Bentuk Tombol (v1.5.66): '' = bawaan, 'lembut' = Timbul Putih, 'tebal' = Timbul Ubin. Berlaku
   di tema apa pun (termasuk Langit Biru) lewat html[data-bentuk-tombol]; tidak berlaku pada gaya
   Retro. CSS: src/styles/bentuk-tombol.css. */
export const BENTUK_TOMBOL=Object.freeze(['lembut','tebal']);
export function pasangBentukTombol(bentuk,root=typeof document!=='undefined'?document.documentElement:null){
  if(!root)return;
  if(BENTUK_TOMBOL.includes(bentuk))root.dataset.bentukTombol=bentuk;else delete root.dataset.bentukTombol;
}
/* Gaya Dashboard (v1.4.60). Hanya mengatur SUSUNAN dan WARNA lewat CSS: tidak ada gambar
   tambahan, tidak ada animasi, tidak ada video - gambar/video bergerak tetap HANYA di halaman
   masuk. Disimpan per perangkat bersama preferensi tema.
   v1.4.61: berlaku juga pada tampilan bawaan Langit Biru (gambarnya = gambar halaman Masuk
   bawaan, sehingga dashboard dan halaman Masuk tetap senada), dan gaya baru "Panggung Kaca".
   v1.4.62: gaya "Lukisan Alam" - papan menu kiri menjadi panel melayang (tidak sampai bawah).
   v1.4.63: gaya "Pastel Ceria" - panel menu pastel melayang dengan sapaan, spanduk sapaan
   bergambar tema dengan tombol Lanjutkan, kartu pastel bergaya clay.
   Gaya lain tetap memakai papan menu bawaan setinggi layar.
   v1.5.59: gaya "Retro Pastel" dan "Retro Klasik" - aplikasi tampil sebagai jendela komputer klasik
   lengkap dengan menu Berkas/Edit/Lihat/Rapor/Alat/Bantuan, bilah alat, dan kotak Cari yang
   berfungsi (src/ui/menu-retro.js, src/styles/retro.css). Warnanya milik gaya sendiri.
   v1.5.63: gaya "Kaca Embun" - panel putih buram (kaca beku) di atas gambar tema
   (src/styles/kaca-embun.css). */
export const GAYA_DASHBOARD=Object.freeze(['standar','ringkas','sampul','sapa','panggung','lukis','ceria','fokus','angka','retro-pastel','retro-klasik','kaca-embun']);
export const FOLDER_GAYA_DASHBOARD=Object.freeze([
  Object.freeze({id:'klasik',nama:'Klasik',isi:Object.freeze(['standar','ringkas'])}),
  Object.freeze({id:'bergambar',nama:'Bergambar',isi:Object.freeze(['panggung','lukis','ceria','sampul','sapa'])}),
  Object.freeze({id:'kerja',nama:'Fokus Kerja',isi:Object.freeze(['fokus','angka'])}),
  Object.freeze({id:'retro',nama:'Retro',isi:Object.freeze(['retro-pastel','retro-klasik'])}),
  Object.freeze({id:'kaca',nama:'Kaca',isi:Object.freeze(['kaca-embun'])})
]);
export const NAMA_GAYA_DASHBOARD=Object.freeze({
  standar:'Standar',ringkas:'Ringkas',sampul:'Sampul Besar',sapa:'Sapaan',panggung:'Panggung Kaca',lukis:'Lukisan Alam',ceria:'Pastel Ceria',fokus:'Alur di Depan',angka:'Angka di Depan',
  'retro-pastel':'Retro Pastel','retro-klasik':'Retro Klasik','kaca-embun':'Kaca Embun'
});

/* Salam menurut jam setempat untuk gaya Kartu Sapaan (v1.4.55). */
export function salamWaktu(jam=new Date().getHours()){
  const j=Number(jam);
  if(j>=4&&j<11)return 'Selamat Pagi';
  if(j>=11&&j<15)return 'Selamat Siang';
  if(j>=15&&j<18)return 'Selamat Sore';
  return 'Selamat Malam';
}

/* ------------------------------------------------------------------ Hitungan warna (murni) */
export function parseWarna(teks){
  const s=String(teks||'').trim().toLowerCase();
  let m=s.match(/^#([0-9a-f]{3})$/);
  if(m)return {r:parseInt(m[1][0]+m[1][0],16),g:parseInt(m[1][1]+m[1][1],16),b:parseInt(m[1][2]+m[1][2],16),a:1};
  m=s.match(/^#([0-9a-f]{6})$/);
  if(m)return {r:parseInt(m[1].slice(0,2),16),g:parseInt(m[1].slice(2,4),16),b:parseInt(m[1].slice(4,6),16),a:1};
  m=s.match(/^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+)\s*)?\)$/);
  if(m)return {r:+m[1],g:+m[2],b:+m[3],a:m[4]===undefined?1:+m[4]};
  throw new Error(`Warna tidak dikenali: ${teks}`);
}
export function campur(atas,bawah){
  const a=atas.a;
  return {r:atas.r*a+bawah.r*(1-a),g:atas.g*a+bawah.g*(1-a),b:atas.b*a+bawah.b*(1-a),a:1};
}
function kanal(c){c/=255;return c<=0.03928?c/12.92:((c+0.055)/1.055)**2.4;}
export function luminansi({r,g,b}){return 0.2126*kanal(r)+0.7152*kanal(g)+0.0722*kanal(b);}
export function rasioKontras(x,y){
  const [l1,l2]=[luminansi(x),luminansi(y)].sort((p,q)=>q-p);
  return (l1+0.05)/(l2+0.05);
}
const HITAM={r:0,g:0,b:0,a:1},PUTIH={r:255,g:255,b:255,a:1};

/* Warna papan yang benar-benar terlihat. Papan tembus pandang di atas gambar diuji di atas hitam
   DAN putih: kedua ujung terburuk itu mengapit gambar apa pun. */
function latarTerlihat(warna,kunci,bawah){
  const papan=parseWarna(warna[kunci]);
  if(papan.a>=1||!bawah)return [campur(papan,PUTIH)];
  if(bawah==='latar')return [campur(papan,HITAM),campur(papan,PUTIH)];
  return latarTerlihat(warna,bawah,'latar').map(dasar=>campur(papan,dasar));
}

export function periksaKontrasTema(warna){
  return PASANGAN_KONTRAS.map(([teks,papan,bawah])=>{
    const depan=parseWarna(warna[teks]);
    const rasio=Math.min(...latarTerlihat(warna,papan,bawah).map(latar=>rasioKontras(depan,latar)));
    return {teks,papan,rasio:Math.round(rasio*100)/100,lulus:rasio>=KONTRAS_MINIMUM};
  });
}

function keHsl({r,g,b}){
  r/=255;g/=255;b/=255;
  const max=Math.max(r,g,b),min=Math.min(r,g,b),l=(max+min)/2;
  if(max===min)return {h:0,s:0,l};
  const d=max-min,s=l>0.5?d/(2-max-min):d/(max+min);
  const h=max===r?((g-b)/d+(g<b?6:0)):max===g?((b-r)/d+2):((r-g)/d+4);
  return {h:h*60,s,l};
}
function hsl(h,s,l,a=1){
  s=Math.min(1,Math.max(0,s));l=Math.min(1,Math.max(0,l));
  const k=n=>(n+h/30)%12,q=s*Math.min(l,1-l);
  const f=n=>Math.round(255*(l-q*Math.max(-1,Math.min(k(n)-3,Math.min(9-k(n),1)))));
  const [r,g,b]=[f(0),f(8),f(4)];
  return a>=1?`#${[r,g,b].map(x=>x.toString(16).padStart(2,'0')).join('')}`:`rgba(${r},${g},${b},${a})`;
}

/* Pengaman terakhir: teks yang belum mencapai 4,5 : 1 digelapkan (di atas papan terang) atau
   diterangkan (di atas papan gelap) sedikit demi sedikit sampai lulus. Tema bawaan sudah lulus
   tanpa penyesuaian; pengaman ini terutama menjaga warna yang diturunkan dari foto guru. */
export function amankanKontras(warnaAsal){
  const warna={...warnaAsal};
  for(let putaran=0;putaran<3;putaran++){
    let berubah=false;
    for(const [teks,papan,bawah] of PASANGAN_KONTRAS){
      for(let langkah=0;langkah<60;langkah++){
        const latar=latarTerlihat(warna,papan,bawah);
        const depan=parseWarna(warna[teks]);
        if(Math.min(...latar.map(x=>rasioKontras(depan,x)))>=KONTRAS_MINIMUM+0.05)break;
        const gelapkan=Math.max(...latar.map(luminansi))>0.18;
        const {h,s,l}=keHsl(depan);
        warna[teks]=hsl(h,s,gelapkan?l-0.025:l+0.025);
        berubah=true;
      }
    }
    if(!berubah)break;
  }
  return warna;
}

/* Warna tema Gambar Sendiri diturunkan dari rata-rata warna foto: tombol mengambil rona foto
   itu, papan tetap kaca terang yang pekat, dan teks dijamin lulus kontras. Foto yang hampir
   tanpa warna (hitam-putih, abu-abu) memakai biru batu yang netral. */
export function turunkanWarnaSendiri(rataRata){
  let {h,s}=keHsl(rataRata);
  if(s<0.12){h=210;s=0.32;}
  s=Math.min(0.72,Math.max(0.38,s));
  let lUtama=0.46;
  while(lUtama>0.12&&rasioKontras(PUTIH,parseWarna(hsl(h,s,lUtama)))<4.8)lUtama-=0.02;
  const utama=hsl(h,s,lUtama);
  return amankanKontras({
    papan:hsl(h,0.4,0.97,0.93),teksPapan:hsl(h,0.45,0.15),teksPapanRedup:hsl(h,0.3,0.32),
    papanHover:hsl(h,0.55,0.9,0.95),aktif:hsl(h,0.65,0.82),teksAktif:hsl(h,0.6,0.13),
    garis:hsl(h,0.4,0.45,0.3),
    kartu:hsl(h,0.4,0.985,0.94),kartu2:hsl(h,0.5,0.94,0.95),tinta:hsl(h,0.4,0.14),redup:hsl(h,0.25,0.34),
    isian:hsl(h,0.5,0.99),
    utama,utamaHover:hsl(h,s,Math.max(0.08,lUtama-0.07)),teksUtama:'#ffffff',
    aksen:hsl(h,s,Math.max(0.08,lUtama-0.04)),rona:hsl(h,s,lUtama,0.14),
  });
}

/* ------------------------------------------------------------------ Preferensi perangkat */
/* posisiX/posisiY (0-100) memilih bagian foto yang terlihat. Gambar selalu menutup layar
   penuh tanpa gepeng (cover), jadi foto potret di laptop atau foto mendatar di HP pasti
   terpotong; guru menggeser sendiri bagian yang ingin terlihat - misalnya wajah. */
const PREF_BAWAAN=Object.freeze({id:TEMA_BAWAAN,kecerahan:0,posisiX:50,posisiY:50,warnaSendiri:null,potongan:null,bergerak:null,gayaMasuk:'kaca',gayaDashboard:'standar',bentukTombol:''});
/* ------------------------------------------------------------------ Papan kaca halaman Masuk (v1.4.36)
   Papan identitas sekolah, papan pengembang, dan kotak Masuk dibuat tembus pandang (kaca buram).
   Seberapa tembus dihitung dari GAMBAR YANG TERPASANG: bagian tergelap dan terterang gambar
   (setelah lapisan kecerahan, diberi cadangan ke arah hitam/putih) dipakai sebagai latar
   terburuk, lalu dipilih papan paling tipis yang masih membuat SEMUA teksnya >= 4,5 : 1 di atas
   kedua latar itu. Gambar terang dengan teks gelap = papan sangat tipis; gambar yang belang
   terang-gelap = papan lebih pekat. Tidak pernah lebih pekat dari papan tema aslinya. */
const SASARAN_KACA=KONTRAS_MINIMUM+0.5;
function rgbaTeks({r,g,b},a){return `rgba(${Math.round(r)},${Math.round(g)},${Math.round(b)},${Math.round(a*100)/100})`;}
/* Warna tergelap & terterang dari piksel kecil (RGBA), sudah diberi lapisan kecerahan dan
   cadangan (0..1) ke arah hitam/putih. */
export function rentangLatar(data,kecerahan=0,cadangan=0.15){
  let gelap=null,terang=null,lg=2,lt=-1;
  for(let i=0;i+3<data.length;i+=4){
    const c={r:data[i],g:data[i+1],b:data[i+2],a:1},l=luminansi(c);
    if(l<lg){lg=l;gelap=c;}if(l>lt){lt=l;terang=c;}
  }
  if(!gelap)return [HITAM,PUTIH];
  const k=Math.max(-BATAS_KECERAHAN,Math.min(BATAS_KECERAHAN,+kecerahan||0));
  const lapis=x=>k?campur({...(k<0?HITAM:PUTIH),a:Math.abs(k)/100},x):x;
  return [campur({...HITAM,a:cadangan},lapis(gelap)),campur({...PUTIH,a:cadangan},lapis(terang))];
}
/* Papan kaca setipis TARGET; teks yang belum terbaca di atasnya dipertegas sedikit demi sedikit
   (rona tetap sama, hanya lebih gelap di papan terang / lebih terang di papan gelap). Bila teks
   sudah tidak bisa dipertegas lagi, papan dipekatkan bertahap. */
export function kacaDanTeks(papan,teks,latar,{target=0.6,min=0.3}={}){
  const p=typeof papan==='string'?parseWarna(papan):papan;const maks=Math.max(min,p.a??1);
  for(let a=Math.max(min,Math.min(target,maks));;a=Math.min(maks,Math.round((a+0.03)*100)/100)){
    const jadi=latar.map(dasar=>campur({...p,a},dasar));
    const gelapkan=Math.max(...jadi.map(luminansi))>0.18;
    const hasil={};let semua=true;
    for(const [kunci,warna] of Object.entries(teks)){
      let w=warna;
      for(let langkah=0;langkah<45;langkah++){
        const d=parseWarna(w);
        if(jadi.every(x=>rasioKontras(d,x)>=SASARAN_KACA))break;
        const {h,s:sat,l}=keHsl(d);const lBaru=gelapkan?l-0.025:l+0.025;
        if(lBaru<0||lBaru>1){w=null;break;}
        w=hsl(h,sat,lBaru);
      }
      if(!w||!jadi.every(x=>rasioKontras(parseWarna(w),x)>=SASARAN_KACA)){semua=false;break;}
      hasil[kunci]=w;
    }
    if(semua)return {latar:rgbaTeks(p,a),alfa:a,teks:hasil,jadi};
    if(a>=maks)return {latar:rgbaTeks(p,maks),alfa:maks,teks:{...teks},jadi};
  }
}
export function kacaPapan(warna,latar){
  const k=kacaDanTeks(warna.papan,{teksPapan:warna.teksPapan,teksPapanRedup:warna.teksPapanRedup},latar,{target:0.55});
  return {latar:k.latar,teks:k.teks.teksPapan,teksRedup:k.teks.teksPapanRedup};
}
export function kacaKartu(warna,latar){
  const kartu=kacaDanTeks(warna.kartu,{tinta:warna.tinta,redup:warna.redup,aksen:warna.aksen},latar,{target:0.62});
  const teks=kartu.teks;
  /* Bagian dalam (kolom isian, pilihan peran, catatan, versi) berdiri di atas kartu kaca. */
  const dalam=kunci=>kacaDanTeks(warna[kunci],teks,kartu.jadi,{target:0.45,min:0.2});
  const isian=dalam('isian'),kartu2=dalam('kartu2');
  /* Teks dipakai di kartu DAN di bagian dalam: ambil versi yang paling tegas dari ketiganya. */
  const tegas=kunci=>[teks[kunci],isian.teks[kunci],kartu2.teks[kunci]].reduce((a,b)=>Math.abs(luminansi(parseWarna(b))-luminansi(kartu.jadi[0]))>Math.abs(luminansi(parseWarna(a))-luminansi(kartu.jadi[0]))?b:a);
  return {kartu:kartu.latar,kartu2:kartu2.latar,isian:isian.latar,tinta:tegas('tinta'),redup:tegas('redup'),aksen:tegas('aksen')};
}
/* Potongan piksel (RGBA) di dalam kotak sel [x0,y0,x1,y1) dari kanvas selebar w. */
export function pikselKotak(data,w,h,x0,y0,x1,y1){
  x0=Math.max(0,Math.floor(x0));y0=Math.max(0,Math.floor(y0));x1=Math.min(w,Math.ceil(x1));y1=Math.min(h,Math.ceil(y1));
  const hasil=[];
  for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){const i=(y*w+x)*4;hasil.push(data[i],data[i+1],data[i+2],255);}
  return hasil;
}

export function posisiAman(nilai){const n=Math.round(Number(nilai));return Number.isFinite(n)?Math.max(0,Math.min(100,n)):50;}
/* ------------------------------------------------------------------ Potongan gambar (murni)
   Potongan disimpan sebagai pecahan 0..1 dari lebar/tinggi gambar asli: {x,y,w,h}. */
export const POTONGAN_MIN=0.08;
export const POTONGAN_PENUH=Object.freeze({x:0,y:0,w:1,h:1});
const pecahan=(n,bawaan)=>{const v=Number(n);return Number.isFinite(v)?v:bawaan;};
export function potonganAman(p){
  const w=Math.min(1,Math.max(POTONGAN_MIN,pecahan(p?.w,1))),h=Math.min(1,Math.max(POTONGAN_MIN,pecahan(p?.h,1)));
  const x=Math.min(1-w,Math.max(0,pecahan(p?.x,0))),y=Math.min(1-h,Math.max(0,pecahan(p?.y,0)));
  const bulat=n=>Math.round(n*10000)/10000;
  return {x:bulat(x),y:bulat(y),w:bulat(w),h:bulat(h)};
}
/* Potongan terbesar dengan rasio layar tertentu (lebar/tinggi dalam piksel), berpusat di titik
   (cx,cy) pecahan, untuk gambar berukuran lebar x tinggi piksel. */
export function potonganRasio(rasio,lebar,tinggi,cx=0.5,cy=0.5){
  if(!(rasio>0)||!(lebar>0)||!(tinggi>0))return {...POTONGAN_PENUH};
  let w=1,h=(lebar/rasio)/tinggi;
  if(h>1){h=1;w=(tinggi*rasio)/lebar;}
  return potonganAman({x:cx-w/2,y:cy-h/2,w,h});
}
/* Gaya latar 'cover' untuk menampilkan potongan pada kotak W x H piksel (pratinjau layar). */
export function gayaPratinjauPotongan(potong,lebar,tinggi,W,H){
  const p=potonganAman(potong);const cw=p.w*lebar,ch=p.h*tinggi;
  const s=Math.max(W/cw,H/ch);const cx=(p.x+p.w/2)*lebar,cy=(p.y+p.h/2)*tinggi;
  const r=n=>Math.round(n*100)/100;
  return {ukuran:`${r(lebar*s)}px ${r(tinggi*s)}px`,posisi:`${r(W/2-cx*s)}px ${r(H/2-cy*s)}px`};
}

export function bacaPreferensiTema(){
  try{
    const data=JSON.parse(localStorage.getItem(KUNCI_TEMA)||'null');
    if(!data||!temaById(data.id))return {...PREF_BAWAAN};
    const kecerahan=Math.max(-BATAS_KECERAHAN,Math.min(BATAS_KECERAHAN,Math.round(+data.kecerahan||0)));
    return {id:data.id,kecerahan,posisiX:posisiAman(data.posisiX),posisiY:posisiAman(data.posisiY),
      warnaSendiri:data.warnaSendiri&&typeof data.warnaSendiri==='object'?data.warnaSendiri:null,
      potongan:data.potongan?potonganAman(data.potongan):null,
      bergerak:JENIS_GERAK.includes(data.bergerak)?data.bergerak:null,
      gayaMasuk:GAYA_MASUK.includes(data.gayaMasuk)?data.gayaMasuk:'kaca',
      gayaDashboard:GAYA_DASHBOARD.includes(data.gayaDashboard)?data.gayaDashboard:'standar',
      bentukTombol:BENTUK_TOMBOL.includes(data.bentukTombol)?data.bentukTombol:''};
  }catch{return {...PREF_BAWAAN};}
}
export function simpanPreferensiTema(pref){
  const sekarang=bacaPreferensiTema();
  const berikut={...sekarang,...pref};
  if(!temaById(berikut.id))berikut.id=TEMA_BAWAAN;
  try{localStorage.setItem(KUNCI_TEMA,JSON.stringify(berikut));}catch{}
  return berikut;
}

/* Lapisan peredup/penerang di atas gambar. Hanya gambarnya yang berubah; papan dan teks tidak. */
export function lapisanKecerahan(kecerahan){
  const k=Math.max(-BATAS_KECERAHAN,Math.min(BATAS_KECERAHAN,+kecerahan||0));
  const warna=k<0?`rgba(0,0,0,${(-k/100).toFixed(2)})`:`rgba(255,255,255,${(k/100).toFixed(2)})`;
  return `linear-gradient(${warna},${warna})`;
}

/* Set warna yang dipakai untuk pilihan tertentu. null = tampilan bawaan. */
export function warnaUntuk(pref){
  if(pref.id===TEMA_SENDIRI)return pref.warnaSendiri?amankanKontras(pref.warnaSendiri):null;
  return temaById(pref.id)?.warna||null;
}

/* Warna turunan untuk gaya dashboard (v1.4.64). Dulu dicampur di CSS dengan color-mix(), yang
   baru dikenal WebView/Chrome 111+. HP Android lama (aplikasi mendukung Android 7) mengabaikannya
   sehingga semua tema tampil dengan warna cadangan yang sama - tidak sinkron dengan tema.
   Sekarang campurannya dihitung di sini dan dipasang sebagai variabel CSS biasa, jadi hasilnya
   sama di semua perangkat. */
const KREM_PANEL={r:248,g:246,b:240,a:1},KREM={r:255,g:252,b:246,a:1},KREM_HANGAT={r:255,g:246,b:238,a:1},
  PUTIH_C={r:255,g:255,b:255,a:1},HITAM_C={r:0,g:0,b:0,a:1},ABU_ALAM={r:96,g:100,b:92,a:1};
const teksRgb=({r,g,b})=>`rgb(${Math.round(r)},${Math.round(g)},${Math.round(b)})`;
const tripel=({r,g,b})=>`${Math.round(r)},${Math.round(g)},${Math.round(b)}`;
const aduk=(atas,bawah,porsi)=>campur({...atas,a:porsi},bawah);
export const VARIABEL_TURUNAN=Object.freeze(['--t-utama-rgb','--t-aktif-rgb','--t-aksen-rgb','--t-tinta-rgb','--t-campur-rgb',
  '--t-panggung','--t-lukis-panel','--t-ceria-panel','--t-ceria-hangat','--t-ceria-spanduk','--t-ceria-kutip',
  '--t-ceria-kartu1','--t-ceria-kartu2','--t-ceria-kartu3','--t-ceria-kartu4',
  '--t-ceria-ikon1','--t-ceria-ikon2','--t-ceria-ikon3','--t-ceria-ikon4']);
export function warnaTurunan(warna){
  try{
    const [utama,aktif,aksen,tinta]=['utama','aktif','aksen','tinta'].map(k=>{const w=parseWarna(warna[k]);return {...w,a:1};});
    const lukis=aduk(tinta,ABU_ALAM,0.55);
    const campuran=aduk(utama,aktif,0.5);
    return {
      '--t-utama-rgb':tripel(utama),'--t-aktif-rgb':tripel(aktif),'--t-aksen-rgb':tripel(aksen),'--t-tinta-rgb':tripel(tinta),
      '--t-campur-rgb':tripel(campuran),
      '--t-panggung':teksRgb(aduk(tinta,HITAM_C,0.78)),
      '--t-lukis-panel':`rgba(${tripel(lukis)},.92)`,
      '--t-ceria-panel':teksRgb(aduk(utama,KREM_PANEL,0.18)),
      '--t-ceria-hangat':teksRgb(aduk(aktif,KREM_HANGAT,0.34)),
      '--t-ceria-spanduk':teksRgb(aduk(utama,KREM,0.12)),
      '--t-ceria-kutip':teksRgb(aduk(utama,KREM,0.2)),
      /* Empat kartu angka: semuanya dari warna tema (utama, aktif, campuran keduanya, tinta). */
      '--t-ceria-kartu1':teksRgb(aduk(utama,KREM,0.17)),'--t-ceria-kartu2':teksRgb(aduk(aktif,KREM,0.3)),
      '--t-ceria-kartu3':teksRgb(aduk(campuran,KREM,0.22)),'--t-ceria-kartu4':teksRgb(aduk(tinta,KREM,0.1)),
      '--t-ceria-ikon1':teksRgb(aduk(utama,PUTIH_C,0.45)),'--t-ceria-ikon2':teksRgb(aduk(aktif,PUTIH_C,0.6)),
      '--t-ceria-ikon3':teksRgb(aduk(campuran,PUTIH_C,0.45)),'--t-ceria-ikon4':teksRgb(aduk(tinta,PUTIH_C,0.25))
    };
  }catch{return {};}
}

/* Notifikasi kaca (v1.5.42). Warna kaca, tulisan, dan label ikut tema: tema terang memakai warna
   kartu, tema gelap memakai warna papan. Kepekatan kaca dicari sekecil mungkin yang tetap lulus
   kontras di atas latar HITAM maupun PUTIH (dua ujung terburuk gambar apa pun): judul >= 7,
   pesan >= 4.5, label >= 3. Bila tidak ada yang lulus, kaca dibuat hampir pekat dan tulisan
   memakai hitam/putih. Warna ikon hijau/kuning/merah TIDAK ikut tema supaya artinya tetap. */
export const VARIABEL_NOTIFIKASI=Object.freeze(['--t-notif-kaca','--t-notif-tinta','--t-notif-redup','--t-notif-aksen','--t-notif-garis','--t-notif-kilau']);
export function warnaNotifikasi(warna,gelap=false){
  try{
    const dasar={...parseWarna(gelap?warna.papan:warna.kartu),a:1};
    const gelapKaca=luminansi(dasar)<0.18;
    let tinta=parseWarna(gelap?warna.teksPapan:warna.tinta),redup=parseWarna(gelap?warna.teksPapanRedup:warna.redup),aksen=parseWarna(gelap?warna.aktif:warna.aksen);
    const lulus=a=>[HITAM,PUTIH].every(bawah=>{const kaca=campur({...dasar,a},bawah);
      return rasioKontras(tinta,kaca)>=7&&rasioKontras(redup,kaca)>=4.5&&rasioKontras(aksen,kaca)>=3;});
    let alfa=null;
    for(let a=0.78;a<=0.961;a+=0.02){if(lulus(a)){alfa=Math.round(a*100)/100;break;}}
    if(alfa===null){
      alfa=0.96;
      tinta=redup=aksen=gelapKaca?PUTIH:HITAM;
    }
    return {
      '--t-notif-kaca':rgbaTeks(dasar,alfa),'--t-notif-tinta':teksRgb(tinta),'--t-notif-redup':teksRgb(redup),
      '--t-notif-aksen':teksRgb(aksen),'--t-notif-garis':gelapKaca?'rgba(255,255,255,.16)':'rgba(255,255,255,.85)',
      '--t-notif-kilau':gelapKaca?'rgba(255,255,255,.14)':'rgba(255,255,255,.8)'
    };
  }catch{return {};}
}

const kebab=kunci=>kunci.replace(/[A-Z]/g,huruf=>`-${huruf.toLowerCase()}`);
export const VARIABEL_TEMA=Object.freeze(Object.keys(DAFTAR_TEMA.find(tema=>tema.warna).warna).map(kunci=>`--t-${kebab(kunci)}`));

let urlGambarSendiri=null;
let urlGambarDalam=null;

/* Memasang tema pada <html>. Tanpa tema (Langit Biru, atau Gambar Sendiri yang gambarnya belum
   ada) seluruh variabel dicabut dan aplikasi tampil persis seperti sebelum v1.4.26. */
export function pasangTema(pref=bacaPreferensiTema(),{gambarSendiri=urlGambarSendiri}={}){
  if(typeof document==='undefined')return;
  const root=document.documentElement;
  const tema=temaById(pref.id);
  const warna=warnaUntuk(pref);
  const gambar=pref.id===TEMA_SENDIRI?(gambarSendiri||bacaCuplikan()):tema?.gambar;
  pasangBentukTombol(pref.bentukTombol,root);
  if(!tema||!warna||!gambar){
    try{localStorage.removeItem(KUNCI_AWAL);}catch{}
    delete root.dataset.tema;delete root.dataset.temaGelap;delete root.dataset.gayaMasuk;
    delete root.dataset.gambarDalam;
    [...VARIABEL_TEMA,...VARIABEL_TURUNAN,...VARIABEL_NOTIFIKASI,'--t-gambar','--t-gambar-dalam','--t-lapis','--t-posisi'].forEach(nama=>root.style.removeProperty(nama));
    /* Tampilan bawaan pun boleh memakai gaya dashboard (v1.4.61). Standar = persis seperti dulu. */
    if(GAYA_DASHBOARD.includes(pref.gayaDashboard)&&pref.gayaDashboard!=='standar')root.dataset.gayaDashboard=pref.gayaDashboard;
    else delete root.dataset.gayaDashboard;
    return;
  }
  root.dataset.tema=tema.id;
  root.dataset.gayaMasuk=GAYA_MASUK.includes(pref.gayaMasuk)?pref.gayaMasuk:'kaca';
  root.dataset.gayaDashboard=GAYA_DASHBOARD.includes(pref.gayaDashboard)?pref.gayaDashboard:'standar';
  if(tema.gelap)root.dataset.temaGelap='1';else delete root.dataset.temaGelap;
  for(const [kunci,nilai] of Object.entries(warna))root.style.setProperty(`--t-${kebab(kunci)}`,nilai);
  for(const [nama,nilai] of Object.entries(warnaTurunan(warna)))root.style.setProperty(nama,nilai);
  for(const [nama,nilai] of Object.entries(warnaNotifikasi(warna,tema.gelap===true)))root.style.setProperty(nama,nilai);
  /* Alamat gambar dijadikan alamat penuh. url() relatif di dalam variabel CSS dibaca relatif
     terhadap berkas CSS yang memakainya (src/styles/), bukan terhadap halaman, sehingga
     'assets/tema/x.svg' akan dicari di src/styles/assets/ dan gambar tidak pernah tampil. */
  const alamat=/^data:/.test(gambar)?gambar:new URL(gambar,document.baseURI).href;
  root.style.setProperty('--t-gambar',`url("${String(alamat).replace(/"/g,'%22')}")`);
  /* Gambar kedua (dalam aplikasi) hanya untuk tema Gambar Sendiri; CSS memakainya bila
     html[data-di-aplikasi] (src/styles/kaca-embun.css). Halaman Masuk tetap gambar pertama. */
  if(pref.id===TEMA_SENDIRI&&urlGambarDalam){
    root.style.setProperty('--t-gambar-dalam',`url("${String(urlGambarDalam).replace(/"/g,'%22')}")`);
    root.dataset.gambarDalam='';
  }else{root.style.removeProperty('--t-gambar-dalam');delete root.dataset.gambarDalam;}
  root.style.setProperty('--t-lapis',lapisanKecerahan(pref.kecerahan));
  /* Posisi hanya berlaku untuk foto guru; ilustrasi bawaan selalu di tengah. */
  root.style.setProperty('--t-posisi',pref.id===TEMA_SENDIRI?`${posisiAman(pref.posisiX)}% ${posisiAman(pref.posisiY)}%`:'50% 50%');
  const awal=pref.id===TEMA_SENDIRI?bacaCuplikan():alamat;
  try{if(awal)localStorage.setItem(KUNCI_AWAL,JSON.stringify({g:awal,w:warna.utama||''}));else localStorage.removeItem(KUNCI_AWAL);}catch{}
}

/* Dipanggil sekali saat aplikasi dibuka. Tema bawaan dipasang seketika; gambar milik guru
   dimuat dari IndexedDB lalu dipasang begitu siap. Kegagalan apa pun berakhir di Langit Biru. */
let janjiTemaAwal=null;
/* Anti-kedip (v1.4.43): index.html menahan #app tak terlihat (kelas tema-memuat) bila tema
   tersimpan bukan Langit Biru. Tirai dibuka setelah tema DAN gambarnya siap, atau paling lambat
   BATAS_TIRAI_MS, apa pun yang terjadi - aplikasi tidak pernah tertahan tersembunyi. */
export const BATAS_TIRAI_MS=1500;
export function bukaTiraiTema(){
  if(typeof document==='undefined')return;
  const root=document.documentElement;
  const tertahan=root.classList.contains('tema-memuat');
  root.classList.remove('tema-memuat');
  /* Isi aplikasi muncul memudar di atas latar awal, lalu latar awal dilepas. */
  if(tertahan)root.classList.add('tema-muncul');
  const lepas=()=>{root.classList.remove('tema-muncul');root.style.removeProperty('background');};
  if(typeof setTimeout==='function')setTimeout(lepas,tertahan?450:0);else lepas();
}
function tungguGambar(alamat,batas=BATAS_TIRAI_MS){
  return new Promise(selesai=>{
    if(!alamat||typeof Image==='undefined'){selesai(false);return;}
    const img=new Image();
    const jam=setTimeout(()=>selesai(false),batas);
    img.onload=()=>{clearTimeout(jam);selesai(true);};
    img.onerror=()=>{clearTimeout(jam);selesai(false);};
    try{img.src=/^data:/.test(alamat)?alamat:new URL(alamat,document.baseURI).href;}
    catch{clearTimeout(jam);selesai(false);}
  });
}
export function muatTemaAwal(){
  const pengaman=typeof setTimeout==='function'?setTimeout(bukaTiraiTema,BATAS_TIRAI_MS):null;
  janjiTemaAwal=muatTemaAwalSekarang().finally(()=>{
    if(pengaman!==null)clearTimeout(pengaman);
    bukaTiraiTema();
  });
  return janjiTemaAwal;
}
async function muatTemaAwalSekarang(){
  const pref=bacaPreferensiTema();
  pasangTema(pref);
  if(pref.id!==TEMA_SENDIRI){
    await tungguGambar(temaById(pref.id)?.gambar);
    return;
  }
  try{
    const blob=await bacaGambarSendiri();
    if(!blob)return;
    await gantiUrlSendiri(blob);
    try{const dalam=await bacaGambarDalam();urlGambarDalam=dalam?await keDataUrl(dalam):null;}catch{urlGambarDalam=null;}
    pasangTema(pref);
    await tungguGambar(urlGambarSendiri);
    if(!bacaCuplikan())await simpanCuplikan(blob);
  }catch(error){console.warn('Gambar tema tidak dapat dimuat:',error?.message||error);}
}

/* Gambar dipasang sebagai data URL, bukan blob URL: blob URL sengaja tidak dipakai di luar
   file-io.js karena tidak andal di WebView Android dan Electron. */
function keDataUrl(blob){
  return new Promise((resolve,reject)=>{
    const baca=new FileReader();
    baca.onload=()=>resolve(String(baca.result||''));
    baca.onerror=()=>reject(baca.error||new Error('Gambar tidak dapat dibaca.'));
    baca.readAsDataURL(blob);
  });
}
/* Cuplikan kecil foto guru. Gagal = tidak apa-apa: aplikasi hanya kembali ke cara lama. */
async function simpanCuplikan(blob){
  try{
    if(typeof localStorage==='undefined')return;
    if(!blob||typeof document==='undefined')return;
    const bmp=await bacaBitmap(blob);
    const w=80,h=Math.max(1,Math.round(80*bmp.height/bmp.width));
    const k=document.createElement('canvas');k.width=w;k.height=h;
    k.getContext('2d').drawImage(bmp,0,0,w,h);bmp.close?.();
    const data=k.toDataURL('image/jpeg',0.7);
    if(data.length<12000)localStorage.setItem(KUNCI_CUPLIKAN,data);
  }catch{}
}
async function gantiUrlSendiri(blob){
  urlGambarSendiri=blob?await keDataUrl(blob):null;
  return urlGambarSendiri;
}
export function urlGambarSendiriSaatIni(){return urlGambarSendiri;}

/* ------------------------------------------------------------------ Gambar milik guru */
function bukaDbGambar(){
  return new Promise((resolve,reject)=>{
    if(typeof indexedDB==='undefined'){reject(new Error('Perangkat ini tidak mendukung penyimpanan gambar.'));return;}
    const req=indexedDB.open(DB_GAMBAR,1);
    req.onupgradeneeded=()=>req.result.createObjectStore(STORE_GAMBAR);
    req.onsuccess=()=>resolve(req.result);
    req.onerror=()=>reject(req.error||new Error('Penyimpanan gambar tidak dapat dibuka.'));
  });
}
async function transaksi(mode,kerja){
  const db=await bukaDbGambar();
  try{
    return await new Promise((resolve,reject)=>{
      const tx=db.transaction(STORE_GAMBAR,mode);
      const req=kerja(tx.objectStore(STORE_GAMBAR));
      tx.oncomplete=()=>resolve(req?.result);
      tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||new Error('Dibatalkan.'));
    });
  }finally{db.close();}
}
export async function bacaGambarSendiri(){return (await transaksi('readonly',store=>store.get(TEMA_SENDIRI)))||null;}
export async function hapusGambarSendiri(){
  await transaksi('readwrite',store=>{store.delete(KUNCI_ASLI);store.delete(KUNCI_GERAK);store.delete(KUNCI_DALAM);return store.delete(TEMA_SENDIRI);});
  await gantiUrlSendiri(null);
  urlGambarDalam=null;
  try{localStorage.removeItem(KUNCI_CUPLIKAN);}catch{}
}

/* Gambar Dalam Aplikasi (v1.5.63): disimpan utuh (diperkecil ke 1920px), tanpa potongan. */
export async function bacaGambarDalam(){return (await transaksi('readonly',store=>store.get(KUNCI_DALAM)))||null;}
export function urlGambarDalamSaatIni(){return urlGambarDalam;}
export async function simpanGambarDalam(file){
  const asli=await siapkanGambarAsli(file);
  const {blob}=await siapkanGambarSendiri(asli);
  await transaksi('readwrite',store=>store.put(blob,KUNCI_DALAM));
  urlGambarDalam=await keDataUrl(blob);
  return urlGambarDalam;
}
export async function hapusGambarDalam(){
  await transaksi('readwrite',store=>store.delete(KUNCI_DALAM));
  urlGambarDalam=null;
}

/* Foto dari galeri diperkecil (sisi terpanjang 1920px, JPEG) supaya ringan di HP lama, lalu
   rata-rata warnanya dihitung untuk menurunkan warna tombol dan papan. */
function keJpeg(kanvas,mutu=0.85){
  return new Promise((resolve,reject)=>kanvas.toBlob(hasil=>hasil?resolve(hasil):reject(new Error('Gambar tidak dapat diproses.')),'image/jpeg',mutu));
}
function cekBerkasGambar(file){
  if(!file||!/^image\//.test(file.type||''))throw new Error('Pilih berkas gambar (JPG, PNG, atau WEBP).');
}
/* Salinan asli yang diperkecil seperlunya (sisi terpanjang 2560px). */
export async function siapkanGambarAsli(file){
  cekBerkasGambar(file);
  const bitmap=await bacaBitmap(file);
  const skala=Math.min(1,SISI_ASLI_MAKS/Math.max(bitmap.width,bitmap.height));
  const kanvas=document.createElement('canvas');
  kanvas.width=Math.max(1,Math.round(bitmap.width*skala));kanvas.height=Math.max(1,Math.round(bitmap.height*skala));
  kanvas.getContext('2d').drawImage(bitmap,0,0,kanvas.width,kanvas.height);bitmap.close?.();
  return keJpeg(kanvas,0.9);
}
export async function siapkanGambarSendiri(file,{potong=null}={}){
  cekBerkasGambar(file);
  const bitmap=await bacaBitmap(file);
  const p=potonganAman(potong||POTONGAN_PENUH);
  const sx=p.x*bitmap.width,sy=p.y*bitmap.height,sw=Math.max(1,p.w*bitmap.width),sh=Math.max(1,p.h*bitmap.height);
  const skala=Math.min(1,SISI_GAMBAR_MAKS/Math.max(sw,sh));
  const w=Math.max(1,Math.round(sw*skala)),h=Math.max(1,Math.round(sh*skala));
  const kanvas=document.createElement('canvas');kanvas.width=w;kanvas.height=h;
  const ctx=kanvas.getContext('2d');ctx.drawImage(bitmap,sx,sy,sw,sh,0,0,w,h);
  bitmap.close?.();
  const kecil=document.createElement('canvas');kecil.width=24;kecil.height=24;
  const kctx=kecil.getContext('2d');kctx.drawImage(kanvas,0,0,24,24);
  const px=kctx.getImageData(0,0,24,24).data;
  let r=0,g=0,b=0,n=0;
  for(let i=0;i<px.length;i+=4){r+=px[i];g+=px[i+1];b+=px[i+2];n++;}
  const blob=await keJpeg(kanvas);
  return {blob,rataRata:{r:r/n,g:g/n,b:b/n,a:1},potret:h>w};
}
async function bacaBitmap(file){
  if(typeof createImageBitmap==='function'){
    try{return await createImageBitmap(file);}catch{}
  }
  const url=await keDataUrl(file);
  return new Promise((resolve,reject)=>{
    const img=new Image();
    img.onload=()=>resolve(img);
    img.onerror=()=>reject(new Error('Gambar tidak dapat dibuka.'));
    img.src=url;
  });
}
/* Memasang gambar milik guru. Tanpa potongan (cara lama) seluruh gambar dipakai. Dengan
   potongan, bagian yang dipilih guru di jendela Atur Potongan menjadi latar dan titik
   tengahnya tepat di tengah layar. Salinan asli ikut disimpan untuk potong ulang. */
export async function simpanGambarSendiri(file,{potong=null}={}){
  const asli=await siapkanGambarAsli(file);
  const {blob,rataRata,potret}=await siapkanGambarSendiri(asli,{potong});
  await transaksi('readwrite',store=>{store.put(asli,KUNCI_ASLI);return store.put(blob,TEMA_SENDIRI);});
  await gantiUrlSendiri(blob);
  await simpanCuplikan(blob);
  /* Foto potret tanpa potongan: wajah biasanya sedikit di atas tengah, jadi titik awalnya 40%. */
  return {warnaSendiri:turunkanWarnaSendiri(rataRata),posisiX:50,posisiY:potong?50:(potret?40:50),potongan:potong?potonganAman(potong):null};
}
/* Sumber untuk potong ulang: salinan asli; gambar dari versi lama (belum punya salinan asli)
   memakai gambar yang sedang terpasang. */
export async function bacaGambarAsliSendiri(){
  return (await transaksi('readonly',store=>store.get(KUNCI_ASLI)))||await bacaGambarSendiri();
}
export async function potongUlangGambarSendiri(potong){
  const asli=await bacaGambarAsliSendiri();
  if(!asli)throw new Error('Belum ada gambar sendiri. Pilih gambar dari galeri dulu.');
  const {blob,rataRata}=await siapkanGambarSendiri(asli,{potong});
  await transaksi('readwrite',store=>{store.put(asli,KUNCI_ASLI);return store.put(blob,TEMA_SENDIRI);});
  await gantiUrlSendiri(blob);
  await simpanCuplikan(blob);
  return {warnaSendiri:turunkanWarnaSendiri(rataRata),posisiX:50,posisiY:50,potongan:potonganAman(potong)};
}

/* ------------------------------------------------------------------ Gambar bergerak (v1.4.34)
   Bergerak HANYA di halaman Masuk. Di dalam aplikasi latar tetap memakai bingkai diam yang sudah
   dipotong (tidak berubah sama sekali dari tema foto biasa), jadi pekerjaan menilai dan
   mencetak tidak terganggu dan tidak menguras baterai. */
const teksByte=(b,i,n)=>String.fromCharCode(...b.subarray(i,i+n));
/* 'animasi' | 'video' | null dari isi berkas (bukan dari nama berkas). */
export function jenisGambarGerak(bytes,type=''){
  if(/^video\/(mp4|webm)$/i.test(type))return 'video';
  const b=bytes instanceof Uint8Array?bytes:new Uint8Array(bytes||[]);
  if(b.length<16)return null;
  if(teksByte(b,0,3)==='GIF'){
    let bingkai=0;
    for(let i=0;i<b.length-2;i++)if(b[i]===0x21&&b[i+1]===0xF9&&b[i+2]===0x04&&++bingkai>1)return 'animasi';
    return null;
  }
  if(teksByte(b,0,4)==='RIFF'&&teksByte(b,8,4)==='WEBP')return teksByte(b,12,4)==='VP8X'&&(b[20]&0x02)?'animasi':null;
  if(b[0]===0x89&&teksByte(b,1,3)==='PNG'){
    for(let i=8;i+8<=b.length;){
      const panjang=((b[i]<<24)|(b[i+1]<<16)|(b[i+2]<<8)|b[i+3])>>>0,jenis=teksByte(b,i+4,4);
      if(jenis==='acTL')return 'animasi';
      if(jenis==='IDAT'||jenis==='IEND')return null;
      i+=12+panjang;
    }
  }
  return null;
}
export async function periksaGambarGerak(file){
  if(!file)return null;
  if(/^video\//i.test(file.type||''))return /^video\/(mp4|webm)$/i.test(file.type)?'video':null;
  if(!/^image\/(gif|webp|png|apng)$/i.test(file.type||''))return null;
  const buffer=await (file.arrayBuffer?file.arrayBuffer():new Response(file).arrayBuffer());
  return jenisGambarGerak(new Uint8Array(buffer),file.type);
}
/* Bingkai diam dari video (untuk jendela potong & latar di dalam aplikasi). */
export async function bingkaiVideo(file){
  const url=await keDataUrl(file);
  const video=document.createElement('video');
  video.muted=true;video.playsInline=true;video.preload='auto';
  const tunggu=(nama,ms=20000)=>new Promise((resolve,reject)=>{
    const t=setTimeout(()=>reject(new Error('Video terlalu lama dibuka.')),ms);
    video.addEventListener(nama,()=>{clearTimeout(t);resolve();},{once:true});
    video.addEventListener('error',()=>{clearTimeout(t);reject(new Error('Video tidak dapat dibuka di perangkat ini. Gunakan MP4 (H.264) atau WEBM.'));},{once:true});
  });
  const dimuat=tunggu('loadeddata');video.src=url;await dimuat;
  if(!video.videoWidth||!video.videoHeight)throw new Error('Video tidak memiliki gambar.');
  const sesudah=tunggu('seeked');video.currentTime=Math.min(0.1,(video.duration||1)/2);await sesudah;
  const skala=Math.min(1,SISI_ASLI_MAKS/Math.max(video.videoWidth,video.videoHeight));
  const kanvas=document.createElement('canvas');
  kanvas.width=Math.max(1,Math.round(video.videoWidth*skala));kanvas.height=Math.max(1,Math.round(video.videoHeight*skala));
  kanvas.getContext('2d').drawImage(video,0,0,kanvas.width,kanvas.height);
  video.removeAttribute('src');video.load();
  return keJpeg(kanvas,0.9);
}
/* Pita hitam (letterbox) di tepi gambar/video, misalnya rekaman layar HP: video lanskap di
   dalam bingkai potret. Mengembalikan potongan awal tanpa pita itu, atau null bila tidak ada.
   data = RGBA ImageData.data berukuran w x h (kecil, cukup untuk mendeteksi). */
export function batasIsiGambar(data,w,h,ambang=28){
  if(!data||!(w>0)||!(h>0))return null;
  const gelap=i=>Math.max(data[i],data[i+1],data[i+2])<ambang;
  const barisHitam=y=>{let n=0;for(let x=0;x<w;x++)if(gelap((y*w+x)*4))n++;return n>=w*0.98;};
  const kolomHitam=(x,y0,y1)=>{let n=0;for(let y=y0;y<y1;y++)if(gelap((y*w+x)*4))n++;return n>=(y1-y0)*0.98;};
  let atas=0,bawah=h,kiri=0,kanan=w;
  while(atas<h&&barisHitam(atas))atas++;
  while(bawah>atas&&barisHitam(bawah-1))bawah--;
  while(kiri<w&&kolomHitam(kiri,atas,bawah))kiri++;
  while(kanan>kiri&&kolomHitam(kanan-1,atas,bawah))kanan--;
  const pw=(kanan-kiri)/w,ph=(bawah-atas)/h;
  /* Tidak ada pita, pita terlalu tipis (<3%), atau gambarnya memang hampir hitam semua. */
  if(pw*ph<0.15||(pw>0.97&&ph>0.97))return null;
  /* Sedikit masuk ke dalam supaya tepi pita yang samar tidak ikut terlihat. */
  const sisip=0.004;
  return potonganAman({x:kiri/w+(kiri?sisip:0),y:atas/h+(atas?sisip:0),w:pw-(kiri?sisip:0)-(kanan<w?sisip:0),h:ph-(atas?sisip:0)-(bawah<h?sisip:0)});
}
export async function deteksiPitaHitam(file){
  const bitmap=await bacaBitmap(file);
  const lebar=bitmap.width||bitmap.naturalWidth,tinggi=bitmap.height||bitmap.naturalHeight;
  const skala=Math.min(1,160/Math.max(lebar,tinggi));
  const w=Math.max(1,Math.round(lebar*skala)),h=Math.max(1,Math.round(tinggi*skala));
  const kanvas=document.createElement('canvas');kanvas.width=w;kanvas.height=h;
  const ctx=kanvas.getContext('2d');ctx.drawImage(bitmap,0,0,w,h);bitmap.close?.();
  return batasIsiGambar(ctx.getImageData(0,0,w,h).data,w,h);
}
export async function simpanGerakSendiri(file){
  if(!file){await transaksi('readwrite',store=>store.delete(KUNCI_GERAK));return null;}
  if(file.size>BATAS_GERAK_MB*1024*1024)throw new Error(`Berkas bergerak terlalu besar (maksimal ${BATAS_GERAK_MB} MB).`);
  await transaksi('readwrite',store=>store.put(file,KUNCI_GERAK));
  return file;
}
export async function bacaGerakSendiri(){return (await transaksi('readonly',store=>store.get(KUNCI_GERAK)))||null;}

/* Kotak (px) tempat gambar bergerak dipasang di layar W x H: sama persis dengan latar diam
   (potongan + geser kiri-kanan/atas-bawah, 'cover'), jadi bingkai yang terlihat tidak meloncat
   saat gambar mulai bergerak. */
export function kotakLatarGerak(potong,lebar,tinggi,W,H,posisiX=50,posisiY=50,{utuh=false}={}){
  const p=potonganAman(potong||POTONGAN_PENUH);const cw=p.w*lebar,ch=p.h*tinggi;
  /* utuh (gaya Panel Gambar): bagian yang dipilih guru tampil seluruhnya di tengah kotak (contain);
     selebihnya dipangkas dengan "potong", supaya pita hitam yang sudah dibuang tidak muncul lagi. */
  const s=utuh?Math.min(W/cw,H/ch):Math.max(W/cw,H/ch);
  const px=utuh?50:posisiAman(posisiX),py=utuh?50:posisiAman(posisiY);
  const kiri=(W-cw*s)*px/100-p.x*lebar*s,atas=(H-ch*s)*py/100-p.y*tinggi*s;
  const r=n=>Math.round(n*100)/100+0;
  const k={kiri:r(kiri),atas:r(atas),lebar:r(lebar*s),tinggi:r(tinggi*s)};
  if(utuh)k.potong=`inset(${r(p.y*tinggi*s)}px ${r((1-p.x-p.w)*lebar*s)}px ${r((1-p.y-p.h)*tinggi*s)}px ${r(p.x*lebar*s)}px)`;
  return k;
}

/* Dipanggil oleh halaman Masuk. Tidak melakukan apa-apa bila tema bukan Gambar Sendiri, gambar
   tidak bergerak, perangkat meminta "kurangi animasi", atau berkas gagal dibuka: halaman Masuk
   tetap memakai latar diam yang sudah terpasang di belakangnya. */
export async function pasangLatarGerak(panggung){
  if(!panggung||typeof document==='undefined')return null;
  const pref=bacaPreferensiTema();
  if(pref.id!==TEMA_SENDIRI||!pref.bergerak)return null;
  if(typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches)return null;
  /* Saat aplikasi baru dibuka, bingkai diam milik guru mungkin belum selesai dimuat. */
  await janjiTemaAwal?.catch(()=>{});
  let blob=null;
  try{blob=await bacaGerakSendiri();}catch{return null;}
  if(!blob)return null;
  const url=await keDataUrl(blob).catch(()=>null);
  if(!url||!panggung.isConnected||document.documentElement.dataset.tema!==TEMA_SENDIRI)return null;
  panggung.querySelectorAll('.latar-gerak').forEach(e=>e.remove());
  /* Gaya Panel Gambar: video diputar di dalam jendela gambar kartu, tampil utuh.
     Gaya Kartu Sapaan: video mengisi jendela gambar di kartu (dipangkas seperti latar). */
  const utuh=pref.gayaMasuk==='panel';
  const diKartu=utuh||pref.gayaMasuk==='sapa'||pref.gayaMasuk==='miring';
  const tempat=diKartu&&panggung.querySelector('.login-layout')||panggung;
  const wadah=document.createElement('div');
  wadah.className='latar-gerak';wadah.setAttribute('aria-hidden','true');wadah.dataset.jenis=pref.bergerak;
  const video=pref.bergerak==='video';
  const media=document.createElement(video?'video':'img');
  if(video){
    /* Selalu tanpa suara, walau videonya bermusik: dibisukan dan volume 0. */
    Object.assign(media,{muted:true,defaultMuted:true,volume:0,loop:true,autoplay:true,playsInline:true,disableRemotePlayback:true});
    media.setAttribute('muted','');media.setAttribute('playsinline','');media.setAttribute('disablepictureinpicture','');
    media.addEventListener('volumechange',()=>{if(!media.muted||media.volume)Object.assign(media,{muted:true,volume:0});});
  }
  else{media.alt='';media.decoding='async';}
  const ukuran=()=>video?[media.videoWidth,media.videoHeight]:[media.naturalWidth,media.naturalHeight];
  const atur=()=>{
    const [nw,nh]=ukuran(),W=wadah.clientWidth,H=wadah.clientHeight;
    if(!nw||!nh||!W||!H)return;
    const k=kotakLatarGerak(pref.potongan,nw,nh,W,H,pref.posisiX,pref.posisiY,{utuh});
    Object.assign(media.style,{left:`${k.kiri}px`,top:`${k.atas}px`,width:`${k.lebar}px`,height:`${k.tinggi}px`,clipPath:k.potong||''});
    wadah.classList.add('siap');
  };
  media.addEventListener(video?'loadedmetadata':'load',atur);
  media.addEventListener('error',()=>wadah.remove());
  wadah.append(media);
  tempat.prepend(wadah);
  const pengamat=typeof ResizeObserver==='function'?new ResizeObserver(atur):null;
  pengamat?.observe(wadah);
  media.src=url;
  if(video){
    const putar=()=>media.play?.().catch(()=>{});
    putar();
    /* Bila WebView menolak putar otomatis, sentuhan pertama di halaman memutarnya. */
    panggung.addEventListener('pointerdown',putar,{once:true});
  }
  return wadah;
}

/* Papan kaca halaman Masuk (v1.4.36). Latar di layar digambar ulang kecil-kecil (1 sel = 12px,
   seukuran blur kaca), lalu untuk SETIAP papan diambil bagian gambar yang tepat di belakangnya.
   Diukur ulang bila ukuran layar berubah (HP diputar, jendela diubah). Tanpa tema, tanpa gambar,
   atau bila gambar tak bisa dibaca: tidak ada yang diubah, papan tetap pekat seperti sebelumnya. */
const SEL_KACA=12;
export async function pasangKacaMasuk(panggung){
  if(!panggung||typeof document==='undefined'||typeof Image!=='function')return false;
  await janjiTemaAwal?.catch(()=>{});
  const pref=bacaPreferensiTema();const warna=warnaUntuk(pref);
  const tema=temaById(pref.id);const gambar=pref.id===TEMA_SENDIRI?urlGambarSendiri:tema?.gambar;
  if(!warna||!gambar||!panggung.isConnected||!document.documentElement.dataset.tema)return false;
  /* Gaya Bingkai & Panel: formulir di kertas pekat, nama sekolah tanpa papan (v1.4.42). */
  if(pref.gayaMasuk!=='kaca')return false;
  const alamat=/^data:/.test(gambar)?gambar:new URL(gambar,document.baseURI).href;
  const img=new Image();
  const dimuat=await new Promise(selesai=>{img.onload=()=>selesai(true);img.onerror=()=>selesai(false);img.src=alamat;});
  if(!dimuat||!panggung.isConnected)return false;
  const cadangan=pref.id===TEMA_SENDIRI&&pref.bergerak?0.45:0.2;
  const posX=pref.id===TEMA_SENDIRI?pref.posisiX:50,posY=pref.id===TEMA_SENDIRI?pref.posisiY:50;
  const ukur=()=>{
    if(!panggung.isConnected)return;
    const W=innerWidth,H=innerHeight;const w=Math.max(1,Math.ceil(W/SEL_KACA)),h=Math.max(1,Math.ceil(H/SEL_KACA));
    const nw=img.naturalWidth||img.width,nh=img.naturalHeight||img.height;if(!nw||!nh)return;
    let data;
    try{
      const kanvas=document.createElement('canvas');kanvas.width=w;kanvas.height=h;
      const ctx=kanvas.getContext('2d',{willReadFrequently:true});
      /* SVG tanpa ukuran asli dibaca 300x150 oleh sebagian browser: cukup untuk rata-rata kasar. */
      const k=kotakLatarGerak(null,nw,nh,W,H,posX,posY);
      ctx.drawImage(img,k.kiri/SEL_KACA,k.atas/SEL_KACA,k.lebar/SEL_KACA,k.tinggi/SEL_KACA);
      data=ctx.getImageData(0,0,w,h).data;
    }catch{return;}
    const latarDi=el=>{const r=el.getBoundingClientRect();return rentangLatar(pikselKotak(data,w,h,r.left/SEL_KACA,r.top/SEL_KACA,r.right/SEL_KACA,r.bottom/SEL_KACA),pref.kecerahan,cadangan);};
    panggung.querySelectorAll('.login-brand,.login-credit').forEach(el=>{const k=kacaPapan(warna,latarDi(el));
      el.style.setProperty('--kaca',k.latar);el.style.setProperty('--kaca-teks',k.teks);el.style.setProperty('--kaca-teks-redup',k.teksRedup);});
    const kotak=panggung.querySelector('.login-shell');
    if(kotak){const k=kacaKartu(warna,latarDi(kotak));
      for(const [nama,nilai] of [['--kaca',k.kartu],['--kaca2',k.kartu2],['--kaca-isian',k.isian],['--kaca-tinta',k.tinta],['--kaca-redup',k.redup],['--kaca-aksen',k.aksen]])kotak.style.setProperty(nama,nilai);}
    panggung.dataset.kaca='1';
  };

  ukur();
  if(typeof ResizeObserver==='function'){
    let jeda=0;const pengamat=new ResizeObserver(()=>{clearTimeout(jeda);jeda=setTimeout(ukur,120);});
    /* Layar berubah, atau kotak Masuk memanjang (pilih Guru, pesan galat muncul). */
    pengamat.observe(panggung);panggung.querySelectorAll('.login-shell,.login-brand,.login-credit').forEach(el=>pengamat.observe(el));
  }
  /* Kotak Masuk ikut bergeser saat kolom berubah (mis. pesan galat muncul). */
  panggung.addEventListener('transitionend',ukur);
  return true;
}

export { DAFTAR_TEMA, TEMA_BAWAAN, TEMA_SENDIRI };
