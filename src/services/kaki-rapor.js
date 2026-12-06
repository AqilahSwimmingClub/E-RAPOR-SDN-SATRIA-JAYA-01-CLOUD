/* GARIS KAKI RAPOR DI DASAR KERTAS (v1.4.49, area cetak Android v1.4.50).

   Permintaan pemilik: garis kaki "Kelas | Nama | NIS" tidak lagi menggantung di tengah kertas
   tepat di bawah tanda tangan, tetapi turun ke dasar halaman terakhir rapor tiap siswa. Isi,
   huruf miring, dan urutan bagian rapor tidak berubah; tanda tangan tetap di tempatnya.

   CSS tidak bisa menaruh sebuah elemen di dasar halaman TERAKHIR sebuah lembar yang panjangnya
   berubah-ubah (1, 2, atau 3 halaman). Karena itu, sesaat sebelum dialog cetak dibuka, tata
   letak cetak ditiru di layar:
   - aturan @media print dinyalakan dan aturan khusus layar dimatikan sementara, dengan lebar
     dan tinggi area cetak yang sebenarnya (dari @page Pengaturan Cetak);
   - setiap lembar rapor dialirkan ke kolom setinggi area cetak satu halaman. Kolom memakai mesin
     pemotong halaman yang sama dengan cetak, jadi break-inside:avoid dan pemisah halaman ikut
     dihormati;
   - sisa ruang di bawah garis kaki pada halaman terakhir diukur, lalu dipakai sebagai jarak
     tambahan di atas garis kaki - HANYA saat dicetak (lihat .document-foot.kaki-dasar di
     @media print app.css). Tampilan layar tidak berubah sama sekali.
   Semua yang ditiru dipulihkan seketika dalam langkah yang sama, sebelum layar sempat digambar.
   Bila apa pun gagal diukur, garis kaki dibiarkan di tempat lamanya. */

const PX_PER_MM=96/25.4;
/* Cadangan supaya garis kaki tidak pernah terdorong ke halaman baru bila printer memakai
   margin sedikit lebih besar dari @page. */
const CADANGAN_MM=6;
const KERTAS={A4:[210,297],F4:[215,330],LETTER:[215.9,279.4],LEGAL:[215.9,355.6],A5:[148,210]};
export const ID_GAYA_HALAMAN='erapor-print-page-size';

function mm(teks){
  const t=String(teks||'').trim().toLowerCase();
  const n=parseFloat(t);if(!Number.isFinite(n))return 0;
  if(t.endsWith('cm'))return n*10;
  if(t.endsWith('in'))return n*25.4;
  if(t.endsWith('px'))return n/PX_PER_MM;
  if(t.endsWith('pt'))return n*25.4/72;
  return n;
}

/* Membaca @page yang ditulis Halaman Cetak, mis. "@media print{@page{size:A4 portrait;margin:10mm 0}}".
   Tanpa gaya itu dipakai @page app.css: A4 potret, margin 10mm. */
export function ukuranHalamanCetak(teks){
  const ukuran=/size\s*:\s*([^;}]+)/i.exec(teks||'')?.[1]?.trim()||'A4 portrait';
  const marginTeks=/margin\s*:\s*([^;}]+)/i.exec(teks||'')?.[1]?.trim()||'10mm';
  const kata=ukuran.split(/\s+/);
  const nama=kata.find(k=>KERTAS[k.toUpperCase()]);
  let [lebar,tinggi]=nama?KERTAS[nama.toUpperCase()]:KERTAS.A4;
  if(kata.some(k=>/^landscape$/i.test(k)))[lebar,tinggi]=[tinggi,lebar];
  const m=marginTeks.split(/\s+/).map(mm);
  const [atas,kanan=atas,bawah=atas,kiri=kanan]=m;
  return {lebar,tinggi,atas,kanan,bawah,kiri,lebarIsi:lebar-kiri-kanan,tinggiIsi:tinggi-atas-bawah};
}

/* Apakah sebuah media query berlaku SAAT DICETAK pada area cetak lebarPx x tinggiPx. */
export function berlakuSaatCetak(mediaText,lebarPx,tinggiPx,cocokPerangkat=q=>globalThis.matchMedia?.(q)?.matches??false){
  return String(mediaText||'').split(',').some(bagian=>{
    let t=bagian.trim().toLowerCase();
    if(!t)return false;
    let negasi=false;
    if(t.startsWith('not ')){negasi=true;t=t.slice(4).trim();}
    t=t.replace(/^only\s+/,'');
    const hasil=t.split(/\s+and\s+/).every(syarat=>{
      const s=syarat.trim().replace(/\s+/g,'');
      if(s==='print'||s==='all')return true;
      if(s==='screen'||s==='speech')return false;
      const ukur=/^\((max|min)-(width|height):([\d.]+)px\)$/.exec(s);
      if(ukur){const nilai=ukur[2]==='width'?lebarPx:tinggiPx;return ukur[1]==='max'?nilai<=Number(ukur[3]):nilai>=Number(ukur[3]);}
      const arah=/^\(orientation:(portrait|landscape)\)$/.exec(s);
      if(arah)return (arah[1]==='portrait')===(tinggiPx>=lebarPx);
      return cocokPerangkat(syarat.trim());
    });
    return negasi?!hasil:hasil;
  });
}

/* Menyalakan aturan cetak dan mematikan aturan layar; mengembalikan fungsi pemulih. */
function tiruMediaCetak(dokumen,lebarPx,tinggiPx){
  const pulih=[];
  const ganti=(media,jadi)=>{const asal=media.mediaText;if(asal!==jadi){media.mediaText=jadi;pulih.push([media,asal]);}};
  const jelajah=daftar=>{
    for(const aturan of daftar){
      if(aturan.media&&typeof aturan.media.mediaText==='string'&&aturan.cssRules)
        ganti(aturan.media,berlakuSaatCetak(aturan.media.mediaText,lebarPx,tinggiPx)?'all':'not all');
      if(aturan.cssRules)jelajah(aturan.cssRules);
    }
  };
  for(const sheet of dokumen.styleSheets){
    let daftar;try{daftar=sheet.cssRules;}catch{continue;}
    if(sheet.media?.mediaText)ganti(sheet.media,berlakuSaatCetak(sheet.media.mediaText,lebarPx,tinggiPx)?'all':'not all');
    jelajah(daftar);
  }
  return ()=>{for(const [media,asal] of pulih.reverse())media.mediaText=asal;};
}

/* Menurunkan garis kaki setiap lembar rapor ke dasar halaman terakhirnya. Mengembalikan jumlah
   lembar yang garis kakinya diturunkan. */
export function aturKakiRapor(dokumen=globalThis.document,{halaman:halamanDiberikan=null,cadanganMm=CADANGAN_MM}={}){
  if(!dokumen?.querySelectorAll)return 0;
  const lembar=[...dokumen.querySelectorAll('.report-a4')].filter(el=>el.querySelector(':scope > .document-foot'));
  for(const el of lembar){const kaki=el.querySelector(':scope > .document-foot');kaki.classList.remove('kaki-dasar');kaki.style.removeProperty('--kaki-rapor');}
  if(!lembar.length)return 0;
  const halaman=halamanDiberikan||ukuranHalamanCetak(dokumen.getElementById(ID_GAYA_HALAMAN)?.textContent||'');
  const lebarPx=halaman.lebarIsi*PX_PER_MM,tinggiPx=halaman.tinggiIsi*PX_PER_MM;
  if(!(lebarPx>100&&tinggiPx>100))return 0;
  const jendela=dokumen.defaultView||globalThis;
  const gulir=[jendela.scrollX||0,jendela.scrollY||0];
  const gayaAsal=lembar.map(el=>el.getAttribute('style'));
  let pulihMedia=()=>{};
  let hasil=[];
  try{
    pulihMedia=tiruMediaCetak(dokumen,lebarPx,tinggiPx);
    for(const el of lembar){
      const s=el.style;
      for(const [nama,nilai] of [['display','block'],['width',`${Math.min(lebarPx,794)}px`],['max-width','none'],['min-height','0'],
        ['height',`${tinggiPx}px`],['margin','0'],['column-count','1'],['column-gap','0'],['column-fill','auto'],['overflow','visible']])
        s.setProperty(nama,nilai,'important');
    }
    hasil=lembar.map(el=>{
      const kaki=el.querySelector(':scope > .document-foot');
      const sebelum=kaki.previousElementSibling;
      if(!sebelum)return null;
      const kotak=el.getBoundingClientRect(),gaya=jendela.getComputedStyle(el);
      const kiri=parseFloat(gaya.paddingLeft)||0,atas=parseFloat(gaya.paddingTop)||0;
      const lebarKolom=el.clientWidth-kiri-(parseFloat(gaya.paddingRight)||0);
      if(!(lebarKolom>0))return null;
      const k=kaki.getBoundingClientRect(),b=sebelum.getBoundingClientRect();
      const kolom=x=>Math.floor((x-kotak.left-kiri+1)/lebarKolom);
      /* Garis kaki sudah terdorong ke halaman lain dari tanda tangan: jangan diutak-atik. */
      if(kolom(k.left)!==kolom(b.left))return null;
      const sisa=tinggiPx-(k.bottom-kotak.top-atas);
      const margin=parseFloat(jendela.getComputedStyle(kaki).marginTop)||0;
      return {kaki,sisa,margin};
    });
  }catch{hasil=[];}
  finally{
    lembar.forEach((el,i)=>{if(gayaAsal[i]===null)el.removeAttribute('style');else el.setAttribute('style',gayaAsal[i]);});
    pulihMedia();
    try{jendela.scrollTo?.(gulir[0],gulir[1]);}catch{/* tidak penting */}
  }
  const cadangan=cadanganMm*PX_PER_MM;
  let diturunkan=0;
  for(const item of hasil){
    if(!item||!(item.sisa>cadangan))continue;
    item.kaki.style.setProperty('--kaki-rapor',`${Math.floor(item.margin+item.sisa-cadangan)}px`);
    item.kaki.classList.add('kaki-dasar');
    diturunkan+=1;
  }
  return diturunkan;
}

/* AREA CETAK ANDROID (v1.4.50).
   Di tablet pemilik, printer Android menambah margin atas-bawahnya sendiri (sekitar 20mm),
   sehingga garis kaki yang dihitung dengan @page saja terdorong sendirian ke halaman berikutnya.
   Dialog cetak Android kini mengirim ukuran kertas dan margin minimum printer yang dipilih
   (MainActivity.AdaptorCetakRapor). Belum pasti apakah WebView menjumlahkan margin printer
   dengan margin @page atau hanya memakai salah satunya, jadi keduanya DIJUMLAHKAN: paling buruk
   garis kaki sedikit lebih tinggi dari dasar, tetapi tidak pernah meloncat ke halaman baru. */
export function halamanAndroid(printer,teksHalaman=''){
  const css=ukuranHalamanCetak(teksHalaman);
  const angka=v=>Math.max(0,Number(v)||0);
  const lebar=angka(printer?.lebar)||css.lebar,tinggi=angka(printer?.tinggi)||css.tinggi;
  const atas=angka(printer?.atas)+css.atas,bawah=angka(printer?.bawah)+css.bawah;
  const kiri=angka(printer?.kiri)+css.kiri,kanan=angka(printer?.kanan)+css.kanan;
  return {lebar,tinggi,atas,kanan,bawah,kiri,lebarIsi:lebar-kiri-kanan,tinggiIsi:tinggi-atas-bawah};
}
/* Sebelum dialog Android terbuka margin printer belum diketahui: dianggap 12,7mm atas-bawah
   (margin printer terbesar yang lazim) sampai dialog mengirim ukuran sebenarnya. */
export const PRINTER_ANDROID_AWAL=Object.freeze({atas:12.7,bawah:12.7,kiri:0,kanan:0});
export function aturKakiRaporAndroid(printer=PRINTER_ANDROID_AWAL,dokumen=globalThis.document){
  const teks=dokumen?.getElementById?.(ID_GAYA_HALAMAN)?.textContent||'';
  return aturKakiRapor(dokumen,{halaman:halamanAndroid(printer,teks),cadanganMm:4});
}

/* Ctrl+P / menu Cetak browser juga melewati penghitungan ini. */
let terpasang=false;
export function pasangKakiRaporSaatCetak(){
  if(terpasang||typeof globalThis.addEventListener!=='function')return;
  terpasang=true;
  /* Dipanggil dialog cetak Android setiap kali printer atau kertas diganti. */
  globalThis.eRaporAturKakiRapor=printer=>aturKakiRaporAndroid(printer);
  globalThis.addEventListener('beforeprint',()=>{try{aturKakiRapor();}catch{/* biarkan posisi lama */}});
}
