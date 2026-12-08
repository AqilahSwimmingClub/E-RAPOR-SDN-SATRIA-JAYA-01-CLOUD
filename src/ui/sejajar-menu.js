/* Papan menu sejajar isi halaman (v1.4.67). Permintaan pemilik: pada gaya dashboard dengan papan
   menu melayang (Lukisan Alam, Pastel Ceria) tepi atas papan menu harus sejajar tepi atas kartu
   pertama, dan tepi bawahnya sejajar batas bawah area isi (tepat di atas tulisan kaki halaman),
   supaya tidak terlihat "pincang". Tinggi bilah atas dan kaki halaman berbeda per perangkat
   (status bar HP/tablet, ukuran huruf), jadi keduanya diukur langsung lalu disimpan sebagai
   variabel CSS --isi-atas dan --isi-bawah di <html>. Tata letaknya tetap diatur tema.css.
   v1.4.70: --tinggi-atas (tinggi bilah atas saja) dipakai sudut bulat bingkai papan yang menyatu.
   Hanya satu pengamat ukuran yang hidup; dipasang ulang setiap tata letak digambar. */
let pengamat=null;
export function hitungSejajarMenu(shell,root=globalThis.document?.documentElement){
  const atas=shell?.querySelector?.('.topbar');
  const isi=shell?.querySelector?.('.content');
  const kaki=shell?.querySelector?.('.footer');
  if(!atas||!isi||!kaki||!root)return null;
  const padAtas=parseFloat(globalThis.getComputedStyle?.(isi)?.paddingTop)||0;
  const nilai={atas:Math.round(atas.offsetHeight+padAtas),bawah:Math.round(kaki.offsetHeight)};
  if(!nilai.atas||!nilai.bawah)return null;
  root.style.setProperty('--isi-atas',`${nilai.atas}px`);
  root.style.setProperty('--isi-bawah',`${nilai.bawah}px`);
  root.style.setProperty('--tinggi-atas',`${Math.round(atas.offsetHeight)}px`);
  return nilai;
}
export function pasangSejajarMenu(shell){
  pengamat?.disconnect();pengamat=null;
  const ukur=()=>hitungSejajarMenu(shell);
  if(typeof globalThis.ResizeObserver==='function'){
    pengamat=new ResizeObserver(ukur);
    for(const pilih of ['.topbar','.footer']){const node=shell?.querySelector?.(pilih);if(node)pengamat.observe(node);}
  }else{
    globalThis.requestAnimationFrame?.(ukur);
    globalThis.addEventListener?.('resize',ukur,{passive:true});
  }
  return ukur;
}
