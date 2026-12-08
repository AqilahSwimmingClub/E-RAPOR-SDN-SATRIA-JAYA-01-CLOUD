/* Kilau teknologi saat tombol/menu diklik (v1.4.61). Satu pendengar untuk seluruh aplikasi:
   menambahkan kelas .tek-klik selama 0,6 detik pada tombol yang ditekan; tampilannya diatur
   tema.css. Tidak ada pewaktu yang berjalan terus, jadi tidak membebani HP. */
export const PEMILIH_TOMBOL_TEK='.btn,.tab,.role-btn,.nav-item,.nav-group-toggle,.alur-item,.folder-tema,.kartu-gaya-dashboard,.pilihan-tema,.login-submit,.login-ghost,.login-link,.password-toggle,.tombol-tema,.mobile-menu,.admin-class-status,.completion-subject,.switch,.handover-row,.objective-reference-item';
export const LAMA_KILAU_MS=600;
let terpasang=false;
export function pasangKilauTombol(doc=globalThis.document){
  if(terpasang||!doc?.addEventListener)return false;
  terpasang=true;
  doc.addEventListener('pointerdown',event=>{
    const tombol=event.target?.closest?.(PEMILIH_TOMBOL_TEK);
    if(!tombol||tombol.disabled)return;
    tombol.classList.remove('tek-klik');
    void tombol.offsetWidth; // mulai ulang animasi bila diklik beruntun
    tombol.classList.add('tek-klik');
    clearTimeout(tombol.__jamTek);
    tombol.__jamTek=setTimeout(()=>tombol.classList.remove('tek-klik'),LAMA_KILAU_MS);
  },{passive:true});
  return true;
}
