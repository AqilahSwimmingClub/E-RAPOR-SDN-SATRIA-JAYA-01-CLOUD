/* Tombol lihat password + daftar syarat + tanda cocok (v1.4.76).

   Dipakai di halaman Buat Password Admin Pertama supaya pembeli tidak salah mengetik password
   pertamanya. Murni tampilan: nilai input dan cara penyimpanannya tidak diubah sama sekali.
   Syarat di sini SAMA dengan validatePasswordPolicy() di services/auth.js. */
const MATA='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
const MATA_TUTUP='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3l18 18"/><path d="M10.6 5.1A10.8 10.8 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4.1M6.6 6.6C3.8 8.4 2 12 2 12s3.5 7 10 7a10.6 10.6 0 0 0 5.4-1.4"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>';

export const SYARAT_SANDI=Object.freeze([
  {kunci:'panjang',teks:'Minimal 8 karakter',uji:v=>v.length>=8},
  {kunci:'besar',teks:'Huruf besar (A-Z)',uji:v=>/[A-Z]/.test(v)},
  {kunci:'kecil',teks:'Huruf kecil (a-z)',uji:v=>/[a-z]/.test(v)},
  {kunci:'angka',teks:'Angka (0-9)',uji:v=>/\d/.test(v)},
]);
export function periksaSandi(nilai){const v=String(nilai||'');return Object.fromEntries(SYARAT_SANDI.map(s=>[s.kunci,s.uji(v)]));}
export function statusCocok(sandi,ulang){if(!ulang)return '';return ulang===sandi?'sama':'beda';}

/* Membungkus input password dengan tombol mata. Aman dipanggil berkali-kali. */
export function pasangLihatSandi(input){
  if(!input||input.closest('.sandi-wrap'))return null;
  const doc=input.ownerDocument;
  const wrap=doc.createElement('div');wrap.className='sandi-wrap';
  input.before(wrap);wrap.append(input);
  const tombol=doc.createElement('button');
  tombol.type='button';tombol.className='sandi-mata';tombol.innerHTML=MATA;
  tombol.setAttribute('aria-label','Tampilkan password');tombol.setAttribute('aria-pressed','false');
  tombol.onclick=()=>{
    const tampil=input.type==='password';
    input.type=tampil?'text':'password';
    tombol.innerHTML=tampil?MATA_TUTUP:MATA;
    tombol.setAttribute('aria-label',tampil?'Sembunyikan password':'Tampilkan password');
    tombol.setAttribute('aria-pressed',String(tampil));
  };
  wrap.append(tombol);
  return tombol;
}

/* Daftar syarat di bawah kolom password dan tanda cocok di bawah kolom ulangi. */
export function pasangPanduanSandi(sandi,ulang){
  if(!sandi||!ulang)return;
  const doc=sandi.ownerDocument;
  const daftar=doc.createElement('ul');daftar.className='sandi-syarat';daftar.setAttribute('aria-live','polite');
  daftar.innerHTML=SYARAT_SANDI.map(s=>`<li data-syarat="${s.kunci}">${s.teks}</li>`).join('');
  (sandi.closest('.field')||sandi.parentElement).append(daftar);
  const cocok=doc.createElement('div');cocok.className='sandi-cocok';cocok.setAttribute('aria-live','polite');
  (ulang.closest('.field')||ulang.parentElement).append(cocok);
  const segarkan=()=>{
    const hasil=periksaSandi(sandi.value);
    daftar.querySelectorAll('li').forEach(li=>li.classList.toggle('ok',Boolean(hasil[li.dataset.syarat])));
    const s=statusCocok(sandi.value,ulang.value);
    cocok.className=`sandi-cocok${s?` ${s}`:''}`;
    cocok.textContent=s==='sama'?'✓ Password sudah sama':s==='beda'?'✗ Belum sama dengan password di atas':'';
  };
  sandi.addEventListener('input',segarkan);ulang.addEventListener('input',segarkan);
  segarkan();
}
