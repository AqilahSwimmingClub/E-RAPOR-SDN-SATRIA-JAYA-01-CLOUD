/* GARIS KAKI RAPOR SEBAGAI FOOTER HALAMAN (v1.4.53).

   Permintaan pemilik: garis kaki "Kelas | Nama | NIS" berada di dasar kertas, "seperti footer di
   Word". Versi 1.4.49-1.4.52 mencoba menurunkannya ke dasar halaman terakhir dengan MENGHITUNG
   tata letak cetak di layar, tetapi hasil hitungan di tablet tidak pernah persis sama dengan hasil
   cetak: garis kaki meloncat sendirian, atau tanda tangan ikut terdorong ke halaman baru.

   Sekarang garis kaki dicetak di AREA MARGIN BAWAH halaman (@page margin box), persis seperti
   footer Word: selalu tepat di dasar kertas, di setiap halaman rapor siswa itu, dan tidak
   menempati tempat isi sehingga tidak bisa menggeser tanda tangan atau isi apa pun. Tidak ada lagi
   yang diukur. Setiap lembar rapor diberi halaman bernama sendiri (page: erapor-kaki-N) supaya
   footer tiap siswa memuat nama siswa itu.

   Mesin cetak yang belum mengenal margin box (Chrome/WebView di bawah 131, Firefox, Safari) atau
   margin bawah yang terlalu sempit: garis kaki tetap di tempat lamanya, langsung di bawah tanda
   tangan, seperti sebelum v1.4.49. */

const PX_PER_MM=96/25.4;
const KERTAS={A4:[210,297],F4:[215,330],LETTER:[215.9,279.4],LEGAL:[215.9,355.6],A5:[148,210]};
export const ID_GAYA_HALAMAN='erapor-print-page-size';
export const ID_GAYA_KAKI='erapor-kaki-halaman';
export const KELAS_KAKI_HALAMAN='kaki-halaman';
/* Margin box baru tersedia sejak Chromium 131. */
export const CHROME_MIN_KOTAK_MARGIN=131;
/* Margin bawah tersempit yang masih muat untuk garis dan teks footer. */
export const MARGIN_BAWAH_MIN_MM=8;
/* Sama dengan padding kiri-kanan .report-a4 saat dicetak (app.css), supaya garis sejajar isi. */
const INSET_MM=13;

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

export function dukungKotakMargin(ua=globalThis.navigator?.userAgent||''){
  if(/firefox|fxios/i.test(ua))return false;
  const versi=Number(/\b(?:Chrome|Chromium|HeadlessChrome)\/(\d+)/.exec(ua)?.[1]);
  return Number.isFinite(versi)&&versi>=CHROME_MIN_KOTAK_MARGIN;
}

function teksCss(teks){return `"${String(teks).replace(/[\\"]/g,'\\$&').replace(/[\r\n]+/g,' ')}"`;}

/* CSS footer halaman untuk daftar teks garis kaki (satu per lembar rapor). */
export function cssKakiHalaman(daftarTeks,halaman){
  const lebar=Math.max(20,halaman.lebarIsi-2*INSET_MM);
  /* Garis diletakkan sekitar 12mm dari tepi bawah kertas, seperti footer Word. */
  const turun=Math.max(1,halaman.bawah-12);
  const aturan=daftarTeks.map((teks,i)=>`@page erapor-kaki-${i}{@bottom-left{content:${teksCss(teks)};width:${lebar.toFixed(1)}mm;margin-left:${INSET_MM}mm;vertical-align:top;margin-top:${turun.toFixed(1)}mm;text-align:left;border-top:1px solid #333;padding-top:2mm;font-family:"Times New Roman",Times,serif;font-size:9.5px;font-style:italic;letter-spacing:.02em;color:#171412}}`).join('');
  const nama=daftarTeks.map((_,i)=>`.${KELAS_KAKI_HALAMAN} .report-a4[data-kaki-halaman="${i}"]{page:erapor-kaki-${i}}`).join('');
  return `@media print{${aturan}${nama}.${KELAS_KAKI_HALAMAN} .report-a4>.document-foot{display:none!important}}`;
}

/* Memasang footer halaman pada setiap lembar rapor. Mengembalikan jumlah lembar yang dipasangi.
   Aman dipanggil berulang: pemasangan lama selalu dibersihkan dulu. */
export function pasangKakiHalaman(dokumen=globalThis.document,{ua}={}){
  if(!dokumen?.querySelectorAll)return 0;
  dokumen.getElementById?.(ID_GAYA_KAKI)?.remove();
  dokumen.documentElement?.classList.remove(KELAS_KAKI_HALAMAN);
  dokumen.querySelectorAll('[data-kaki-halaman]').forEach(el=>el.removeAttribute('data-kaki-halaman'));
  const lembar=[...dokumen.querySelectorAll('.report-a4')].filter(el=>el.querySelector(':scope > .document-foot'));
  if(!lembar.length||!dukungKotakMargin(ua??globalThis.navigator?.userAgent??''))return 0;
  const halaman=ukuranHalamanCetak(dokumen.getElementById(ID_GAYA_HALAMAN)?.textContent||'');
  if(!(halaman.bawah>=MARGIN_BAWAH_MIN_MM))return 0;
  const daftar=lembar.map((el,i)=>{el.setAttribute('data-kaki-halaman',String(i));return el.querySelector(':scope > .document-foot').textContent.trim();});
  const gaya=dokumen.createElement('style');
  gaya.id=ID_GAYA_KAKI;
  gaya.textContent=cssKakiHalaman(daftar,halaman);
  (dokumen.head||dokumen.documentElement).appendChild(gaya);
  dokumen.documentElement.classList.add(KELAS_KAKI_HALAMAN);
  return lembar.length;
}

/* Ctrl+P / menu Cetak browser juga mendapat footer halaman. */
let terpasang=false;
export function pasangKakiRaporSaatCetak(){
  if(terpasang||typeof globalThis.addEventListener!=='function')return;
  terpasang=true;
  globalThis.addEventListener('beforeprint',()=>{try{pasangKakiHalaman();}catch{/* garis kaki tetap di bawah tanda tangan */}});
}
