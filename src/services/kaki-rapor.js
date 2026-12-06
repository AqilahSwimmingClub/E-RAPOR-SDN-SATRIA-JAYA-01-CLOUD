/* GARIS KAKI RAPOR DI DASAR KERTAS (v1.4.49, area cetak Android v1.4.50, ketepatan v1.4.51).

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
/* Jarak bawaan garis kaki di bawah tanda tangan saat dicetak (.report-a4 .document-foot). */
const JARAK_BAWAAN_PX=20;
let terakhirDihitung=0;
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
export function tiruMediaCetak(dokumen,lebarPx,tinggiPx){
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
/* JUDUL TABEL YANG DIULANG (v1.4.51).
   Saat dicetak, judul tabel mapel (thead, display:table-header-group) diulang di atas setiap
   halaman lanjutan. Kolom yang dipakai untuk meniru halaman TIDAK mengulangnya, sehingga rapor
   yang tabelnya terpotong terhitung kurang setinggi satu judul per potongan - cukup untuk
   membuat garis kaki meloncat ke halaman baru. Di sini, setiap baris yang memulai halaman baru
   diberi salinan baris judul tepat di atasnya (dipaksa mulai di halaman itu), satu per satu dari
   atas karena setiap salinan menggeser baris sesudahnya. Salinan dihapus lagi setelah diukur. */
const KELAS_JUDUL_TIRUAN='kaki-judul-tiruan';
function tiruJudulTabelBerulang(el,jendela){
  const kotak=el.getBoundingClientRect(),gaya=jendela.getComputedStyle(el);
  const kiri=parseFloat(gaya.paddingLeft)||0;
  const lebarKolom=el.clientWidth-kiri-(parseFloat(gaya.paddingRight)||0);
  if(!(lebarKolom>0))return;
  const kolom=node=>Math.floor((node.getBoundingClientRect().left-kotak.left-kiri+1)/lebarKolom);
  for(const tabel of el.querySelectorAll('table')){
    const judul=tabel.tHead?.rows?.[0];
    if(!judul||jendela.getComputedStyle(tabel.tHead).display!=='table-header-group')continue;
    for(const tbody of tabel.tBodies){
      for(let batas=0;batas<200;batas+=1){
        const baris=[...tbody.rows];
        let sebelumnya=kolom(judul),sisip=null;
        for(const tr of baris){
          const k=kolom(tr);
          if(tr.classList.contains(KELAS_JUDUL_TIRUAN)){sebelumnya=k;continue;}
          if(k>sebelumnya){sisip=tr;break;}
          sebelumnya=k;
        }
        if(!sisip)break;
        const salinan=judul.cloneNode(true);
        salinan.classList.add(KELAS_JUDUL_TIRUAN);
        salinan.removeAttribute('id');
        salinan.style.setProperty('break-before','column','important');
        tbody.insertBefore(salinan,sisip);
      }
    }
  }
}
export function hapusJudulTiruan(lembar){for(const el of lembar)el.querySelectorAll(`.${KELAS_JUDUL_TIRUAN}`).forEach(tr=>tr.remove());}

/* Mengukur posisi garis kaki setiap lembar bila area cetak setinggi tinggiPx. */
export function ukurLembar(lembar,jendela,lebarPx,tinggiPx){
  for(const el of lembar){
    const s=el.style;
    for(const [nama,nilai] of [['display','block'],['width',`${Math.min(lebarPx,794)}px`],['max-width','none'],['min-height','0'],
      ['height',`${tinggiPx}px`],['margin','0'],['column-count','1'],['column-gap','0'],['column-fill','auto'],['overflow','visible']])
      s.setProperty(nama,nilai,'important');
  }
  /* Diukur dengan tata letak yang SAMA seperti setelah kelas kaki-dasar dipasang (v1.4.51):
     break-before:auto dan tanpa jarak. Dengan aturan bawaan break-before:avoid, garis kaki yang
     tidak muat menyeret tanda tangan ke halaman berikutnya sehingga tampak ada ruang lega; begitu
     kelas dipasang, tanda tangan kembali naik dan garis kaki tertinggal sendirian. */
  for(const el of lembar){
    const kaki=el.querySelector(':scope > .document-foot');
    kaki?.style.setProperty('break-before','auto','important');
    kaki?.style.setProperty('margin-top','0px','important');
  }
  for(const el of lembar)tiruJudulTabelBerulang(el,jendela);
  return lembar.map(el=>{
    const kaki=el.querySelector(':scope > .document-foot');
    const sebelum=kaki.previousElementSibling;
    if(!sebelum)return null;
    const kotak=el.getBoundingClientRect(),gaya=jendela.getComputedStyle(el);
    const kiri=parseFloat(gaya.paddingLeft)||0,atas=parseFloat(gaya.paddingTop)||0;
    const lebarKolom=el.clientWidth-kiri-(parseFloat(gaya.paddingRight)||0);
    if(!(lebarKolom>0))return null;
    const k=kaki.getBoundingClientRect(),b=sebelum.getBoundingClientRect();
    const kolom=x=>Math.floor((x-kotak.left-kiri+1)/lebarKolom);
    return {kaki,halamanKaki:kolom(k.left),halamanTtd:kolom(b.left),ttdBawah:b.bottom-kotak.top-atas,tinggiKaki:k.height};
  });
}

/* Menurunkan garis kaki setiap lembar rapor ke dasar halaman terakhirnya. Mengembalikan jumlah
   lembar yang garis kakinya diturunkan.

   tinggiTerpanjangMm (v1.4.51): bila tinggi area cetak sebenarnya tidak diketahui pasti (Android),
   halaman diberikan dengan tinggi TERPENDEK yang mungkin dan tinggiTerpanjangMm dengan tinggi
   TERPANJANG. Garis kaki hanya diturunkan bila pada kedua tinggi itu tanda tangan dan garis kaki
   berada di halaman yang sama. Rapor "perbatasan" - yang pada area lebih panjang ternyata muat
   satu halaman lebih sedikit - dibiarkan seperti semula, karena jarak yang dihitung untuk halaman
   tambahan akan mendorong garis kaki sendirian ke halaman baru. Itulah yang terjadi di tablet
   pemilik pada v1.4.49-1.4.50: hanya siswa tertentu, selalu siswa yang sama. */
export function aturKakiRapor(dokumen=globalThis.document,{halaman:halamanDiberikan=null,cadanganMm=CADANGAN_MM,tinggiTerpanjangMm=null}={}){
  if(!dokumen?.querySelectorAll)return 0;
  terakhirDihitung=Date.now();
  const lembar=[...dokumen.querySelectorAll('.report-a4')].filter(el=>el.querySelector(':scope > .document-foot'));
  for(const el of lembar){const kaki=el.querySelector(':scope > .document-foot');kaki.classList.remove('kaki-dasar');kaki.style.removeProperty('--kaki-rapor');}
  if(!lembar.length)return 0;
  const halaman=halamanDiberikan||ukuranHalamanCetak(dokumen.getElementById(ID_GAYA_HALAMAN)?.textContent||'');
  const lebarPx=halaman.lebarIsi*PX_PER_MM,tinggiPx=halaman.tinggiIsi*PX_PER_MM;
  const tinggiPanjangPx=tinggiTerpanjangMm>halaman.tinggiIsi?tinggiTerpanjangMm*PX_PER_MM:null;
  if(!(lebarPx>100&&tinggiPx>100))return 0;
  const jendela=dokumen.defaultView||globalThis;
  const gulir=[jendela.scrollX||0,jendela.scrollY||0];
  const gayaAsal=lembar.map(el=>el.getAttribute('style'));
  let pulihMedia=()=>{};
  let pendek=[],panjang=null;
  try{
    pulihMedia=tiruMediaCetak(dokumen,lebarPx,tinggiPx);
    pendek=ukurLembar(lembar,jendela,lebarPx,tinggiPx);
    hapusJudulTiruan(lembar);
    if(tinggiPanjangPx)panjang=ukurLembar(lembar,jendela,lebarPx,tinggiPanjangPx);
  }catch{pendek=[];}
  finally{
    hapusJudulTiruan(lembar);
    for(const el of lembar){const kaki=el.querySelector(':scope > .document-foot');kaki.style.removeProperty('break-before');kaki.style.removeProperty('margin-top');if(!kaki.getAttribute('style'))kaki.removeAttribute('style');}
    lembar.forEach((el,i)=>{if(gayaAsal[i]===null)el.removeAttribute('style');else el.setAttribute('style',gayaAsal[i]);});
    pulihMedia();
    try{jendela.scrollTo?.(gulir[0],gulir[1]);}catch{/* tidak penting */}
  }
  const cadangan=cadanganMm*PX_PER_MM;
  let diturunkan=0;
  /* Garis kaki diletakkan tepat di dasar halaman TANDA TANGAN: jaraknya = sisa ruang di bawah
     tanda tangan dikurangi tinggi garis kaki. Bila ruangnya sempit, jaraknya ikut mengecil (boleh
     lebih rapat dari 20px bawaan) sehingga garis kaki tetap di halaman yang sama dengan tanda
     tangan dan tidak jatuh sendirian ke halaman baru. Bila sama sekali tidak muat, dibiarkan. */
  pendek.forEach((item,i)=>{
    if(!item)return;
    let jarak=tinggiPx-cadangan-item.ttdBawah-item.tinggiKaki;
    if(panjang){
      const lain=panjang[i];
      /* Rapor perbatasan: tanda tangan berpindah halaman di antara kedua tinggi. Garis kaki tidak
         diturunkan, hanya dirapatkan ke tanda tangan seperlunya (tidak pernah lebih jauh dari jarak
         bawaan) supaya tetap muat di halaman tanda tangan pada tinggi mana pun. */
      if(!lain||lain.halamanTtd!==item.halamanTtd){
        const jarakLain=lain?tinggiPanjangPx-cadangan-lain.ttdBawah-lain.tinggiKaki:jarak;
        /* Bila pada salah satu tinggi garis kaki sudah tidak muat di bawah tanda tangan, kelas tidak
           dipasang: aturan bawaan break-before:avoid membawa tanda tangan ikut ke halaman berikutnya
           bersama garis kaki, sehingga garis kaki tidak pernah sendirian. */
        jarak=Math.min(JARAK_BAWAAN_PX,jarak,jarakLain);
      }
    }
    if(!(jarak>=0))return;
    item.kaki.style.setProperty('--kaki-rapor',`${Math.floor(jarak)}px`);
    item.kaki.classList.add('kaki-dasar');
    diturunkan+=1;
  });
  return diturunkan;
}

/* AREA CETAK ANDROID (v1.4.50, rentang v1.4.51).
   Dialog cetak Android mengirim ukuran kertas dan margin minimum printer yang dipilih
   (MainActivity.AdaptorCetakRapor). Tinggi area cetak yang sebenarnya tetap belum pasti: WebView
   bisa memakai margin printer saja, atau menambahkan margin @page, dan sebagian printer memakai
   margin yang lebih besar dari yang dilaporkan. Karena itu dipakai RENTANG:
   - terpanjang: kertas dikurangi margin printer saja;
   - terpendek : dikurangi juga margin @page dan cadangan 20mm.
   Garis kaki diletakkan di dasar area terpendek, dan hanya bila kedua ujung rentang sepakat
   tentang halaman terakhirnya. Paling buruk garis kaki agak di atas dasar kertas, tetapi tidak
   pernah meloncat ke halaman baru. */
export const CADANGAN_ANDROID_MM=20;
export function halamanAndroid(printer,teksHalaman=''){
  const css=ukuranHalamanCetak(teksHalaman);
  const angka=v=>Math.max(0,Number(v)||0);
  const lebar=angka(printer?.lebar)||css.lebar,tinggi=angka(printer?.tinggi)||css.tinggi;
  const pAtas=angka(printer?.atas),pBawah=angka(printer?.bawah);
  const kiri=angka(printer?.kiri)+css.kiri,kanan=angka(printer?.kanan)+css.kanan;
  const tinggiTerpanjang=tinggi-pAtas-pBawah;
  const atas=pAtas+css.atas,bawah=pBawah+css.bawah+CADANGAN_ANDROID_MM;
  return {lebar,tinggi,atas,kanan,bawah,kiri,lebarIsi:lebar-kiri-kanan,tinggiIsi:tinggi-atas-bawah,tinggiTerpanjang};
}
export function aturKakiRaporAndroid(printer={},dokumen=globalThis.document){
  const teks=dokumen?.getElementById?.(ID_GAYA_HALAMAN)?.textContent||'';
  const halaman=halamanAndroid(printer,teks);
  return aturKakiRapor(dokumen,{halaman,cadanganMm:3,tinggiTerpanjangMm:halaman.tinggiTerpanjang});
}

/* Ctrl+P / menu Cetak browser juga melewati penghitungan ini. */
let terpasang=false;
const JEDA_HITUNG_ULANG_MS=15000;
export function pasangKakiRaporSaatCetak(){
  if(terpasang||typeof globalThis.addEventListener!=='function')return;
  terpasang=true;
  /* Dipanggil dialog cetak Android setiap kali printer atau kertas diganti. */
  globalThis.eRaporAturKakiRapor=printer=>aturKakiRaporAndroid(printer);
  /* HANYA untuk Ctrl+P / menu Cetak browser yang tidak melewati tombol Cetak aplikasi (v1.4.51).
     Dialog cetak (tombol Cetak, Android, Windows) juga memicu beforeprint SESUDAH hitungannya
     sendiri selesai, dan saat itu halaman bisa sudah berada dalam mode cetak sehingga hitungan
     ulang keliru. Di v1.4.49-1.4.50 inilah yang menimpa hitungan Android di tablet pemilik. */
  globalThis.addEventListener('beforeprint',()=>{
    if(globalThis.NativePrint)return;
    if(Date.now()-terakhirDihitung<JEDA_HITUNG_ULANG_MS)return;
    try{aturKakiRapor();}catch{/* biarkan posisi lama */}
  });
}
