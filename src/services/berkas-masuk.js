/* BERKAS YANG DIBUKA DENGAN e-RAPOR (v1.5.24).

   Di Android, berkas Excel/CSV dari WhatsApp atau pengelola berkas dapat dibuka lewat
   "Buka dengan" / "Bagikan" -> e-Rapor. MainActivity membaca berkas itu persis lalu
   menyimpannya sampai halaman mengambilnya lewat NativeFileIO.ambilBerkasMasuk() (sekali ambil,
   lalu kosong). Modul ini mengubahnya menjadi bentuk yang sama dengan hasil pickFile(), sehingga
   Import Nilai Rapor memeriksanya persis seperti berkas yang diunggah lewat tombol Upload. */

let antrean=null;

function dariBase64(teks){
  const biner=atob(String(teks||''));
  const bytes=new Uint8Array(biner.length);
  for(let i=0;i<biner.length;i+=1)bytes[i]=biner.charCodeAt(i);
  return bytes;
}

/* Mengambil berkas baru dari native (bila ada) ke antrean. Mengembalikan true bila ada berkas. */
export function periksaBerkasMasuk(native=globalThis.NativeFileIO){
  if(antrean)return true;
  if(typeof native?.ambilBerkasMasuk!=='function')return false;
  let mentah='';
  try{mentah=String(native.ambilBerkasMasuk()||'');}catch{return false;}
  if(!mentah)return false;
  try{
    const data=JSON.parse(mentah);
    const bytes=dariBase64(data.base64);
    if(!bytes.length)return false;
    const arrayBuffer=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);
    const lastModified=Number(data.lastModified)>0?Number(data.lastModified):null;
    antrean={name:String(data.name||'berkas.xlsx'),type:'',lastModified,bytes,arrayBuffer,text:new TextDecoder().decode(bytes),dariLuar:true};
    return true;
  }catch{return false;}
}

export function adaBerkasMasuk(){return Boolean(antrean);}

/* Mengambil berkas dari antrean (sekali); setelah itu antrean kosong. */
export function ambilBerkasMasuk(){const berkas=antrean;antrean=null;return berkas;}

/* Memantau berkas yang datang saat aplikasi sudah terbuka (onNewIntent) maupun saat dibuka. */
export function pantauBerkasMasuk(onDatang,{native=globalThis.NativeFileIO,jedaMs=1000}={}){
  if(typeof native?.ambilBerkasMasuk!=='function')return ()=>{};
  const cek=()=>{if(!antrean&&periksaBerkasMasuk(native))onDatang();};
  const timer=setInterval(cek,jedaMs);
  const saatTerlihat=()=>{if(document.visibilityState==='visible')cek();};
  globalThis.document?.addEventListener?.('visibilitychange',saatTerlihat);
  cek();
  return ()=>{clearInterval(timer);globalThis.document?.removeEventListener?.('visibilitychange',saatTerlihat);};
}

/* SIDIK BERKAS (v1.5.24): ukuran dan kode pendek isi berkas yang benar-benar diterima aplikasi.
   Dua berkas dengan nama sama tetapi isi berbeda (template kosong vs. berkas yang sudah diisi
   teman) pasti menunjukkan kode yang berbeda, sehingga guru dapat memastikan berkas mana yang
   sedang diperiksa. Kode memakai FNV-1a 32-bit; bukan pengaman, hanya penanda. */
export function sidikBerkas(file){
  let bytes=file?.bytes;
  if(!(bytes instanceof Uint8Array)&&file?.arrayBuffer instanceof ArrayBuffer)bytes=new Uint8Array(file.arrayBuffer);
  if(!(bytes instanceof Uint8Array)&&typeof file?.text==='string')bytes=new TextEncoder().encode(file.text);
  if(!(bytes instanceof Uint8Array))return '';
  let hash=0x811c9dc5;
  for(let i=0;i<bytes.length;i+=1){hash^=bytes[i];hash=Math.imul(hash,0x01000193)>>>0;}
  const ukuran=bytes.length<1024?`${bytes.length} B`:`${(bytes.length/1024).toLocaleString('id-ID',{maximumFractionDigits:1})} KB`;
  return `${ukuran} · kode ${hash.toString(16).toUpperCase().padStart(8,'0')}`;
}
