export function el(html){ const t=document.createElement('template');t.innerHTML=html.trim();return t.content.firstElementChild; }
export function qs(sel, root=document){ return root.querySelector(sel); }
export function qsa(sel, root=document){ return [...root.querySelectorAll(sel)]; }
export function escapeHtml(v=''){return String(v).replace(/[&<>'"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[c]));}
/* Notifikasi kaca (v1.5.42). Jenis menentukan ikon dan judul: success = hijau "Berhasil",
   warning = kuning "Perhatian", error = merah "Gagal"; jenis lain dianggap berhasil (sama seperti
   dulu). Warna kaca/tulisan ikut tema lewat variabel --t-notif-* (lihat warnaNotifikasi).
   Paling banyak MAKS_TOAST tampil bersamaan; yang tertua dilepas lebih dulu. Lama tampil sama
   seperti sebelumnya, berhenti selama disentuh mouse, dan bisa ditutup dengan tombol x. */
const JENIS_TOAST={
  success:['Berhasil','<path d="M5 12.5l4.5 4.5L19 7.5"/>'],
  warning:['Perhatian','<path d="M12 6v8"/><path d="M12 18.5v.01"/>'],
  error:['Gagal','<path d="M7 7l10 10M17 7L7 17"/>']
};
export const MAKS_TOAST=4;
export function lamaToast(message){return Math.min(10000,Math.max(3200,String(message).length*55));}
function lepasToast(node){
  if(!node.isConnected||node.dataset.keluar)return;
  node.dataset.keluar='1';clearTimeout(node._waktu);node.classList.add('toast-keluar');
  setTimeout(()=>node.remove(),220);
}
export function toast(message,type='success'){
  let host=document.querySelector('.toast-host');
  if(!host){host=document.createElement('div');host.className='toast-host';host.setAttribute('aria-live','polite');document.body.append(host)}
  const jenis=JENIS_TOAST[type]?type:'success';const [judul,ikon]=JENIS_TOAST[jenis];
  const node=el(`<div class="toast toast-${jenis}" role="${jenis==='error'?'alert':'status'}"><span class="toast-ikon" aria-hidden="true"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">${ikon}</svg></span><span class="toast-isi"><small>e-Rapor</small><b>${judul}</b><span class="toast-pesan">${escapeHtml(message)}</span></span><button type="button" class="toast-tutup" aria-label="Tutup notifikasi">&times;</button></div>`);
  host.append(node);
  const aktif=[...host.querySelectorAll('.toast:not(.toast-keluar)')];
  aktif.slice(0,Math.max(0,aktif.length-MAKS_TOAST)).forEach(lepasToast);
  const lama=lamaToast(message);let sisa=lama,mulai=Date.now();
  const jalan=()=>{mulai=Date.now();node._waktu=setTimeout(()=>lepasToast(node),sisa);};
  node.addEventListener('mouseenter',()=>{clearTimeout(node._waktu);sisa=Math.max(800,sisa-(Date.now()-mulai));});
  node.addEventListener('mouseleave',()=>{if(!node.dataset.keluar)jalan();});
  node.querySelector('.toast-tutup').onclick=()=>lepasToast(node);
  jalan();
}
/* Jendela (modal) dipasang pada <body>, bukan di dalam halaman, sehingga ia TIDAK ikut hilang
   ketika halaman berganti. Tanpa pembersihan ini jendela halaman lama tetap menutupi halaman
   baru dan layar tidak dapat diklik - paling sering terjadi di Android, karena tombol Kembali
   HP mengganti halaman tanpa menekan Batal. Setiap jendela ditutup lewat tombol Batal-nya
   bila ada, supaya konfirmasi yang sedang menunggu dijawab "tidak" dan tidak ada yang tersimpan
   diam-diam; jendela tanpa tombol Batal cukup dilepas. */
export function closeOpenDialogs(root=document){
  root.querySelectorAll('.modal-backdrop').forEach(overlay=>{
    const batal=overlay.querySelector('[data-cancel]');
    if(batal)batal.click();
    if(overlay.isConnected)overlay.remove();
  });
}
export function confirmDialog({title,message,confirmText='Lanjutkan',danger=false}){
  return new Promise(resolve=>{
    const overlay=el(`<div class="modal-backdrop"><div class="modal-card" role="dialog" aria-modal="true"><h3>${escapeHtml(title)}</h3><p>${escapeHtml(message)}</p><div class="modal-actions"><button class="btn btn-light" data-cancel>Batal</button><button class="btn ${danger?'btn-danger':'btn-primary'}" data-ok>${escapeHtml(confirmText)}</button></div></div></div>`);
    document.body.append(overlay);overlay.querySelector('[data-cancel]').onclick=()=>{overlay.remove();resolve(false)};overlay.querySelector('[data-ok]').onclick=()=>{overlay.remove();resolve(true)};
  });
}
