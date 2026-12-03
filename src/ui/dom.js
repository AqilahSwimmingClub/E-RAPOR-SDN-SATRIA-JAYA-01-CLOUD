export function el(html){ const t=document.createElement('template');t.innerHTML=html.trim();return t.content.firstElementChild; }
export function qs(sel, root=document){ return root.querySelector(sel); }
export function qsa(sel, root=document){ return [...root.querySelectorAll(sel)]; }
export function escapeHtml(v=''){return String(v).replace(/[&<>'"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[c]));}
export function toast(message,type='success'){
  let host=document.querySelector('.toast-host');if(!host){host=document.createElement('div');host.className='toast-host';document.body.append(host)}
  const node=el(`<div class="toast toast-${type}">${escapeHtml(message)}</div>`);host.append(node);setTimeout(()=>node.remove(),Math.min(10000,Math.max(3200,String(message).length*55)));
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
