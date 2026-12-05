/* Jendela "Atur Potongan Gambar" (v1.4.32). Muncul SEBELUM gambar sendiri dipasang sebagai
   tema, dan bisa dibuka lagi kapan saja lewat tombol "Atur Potongan".

   - Kotak potong digeser dengan jari atau tetikus; keempat sudutnya ditarik untuk memperbesar
     atau memperkecil. Panah keyboard juga menggeser kotak (Shift = lebih cepat).
   - Pilihan bentuk: Bebas, Laptop/PC (16:9), Tablet (4:3), HP (9:16).
   - Tiga pratinjau kecil menunjukkan hasil yang benar-benar akan terlihat di HP, tablet, dan
     laptop/PC. Latar tema selalu memenuhi layar (tidak pernah gepeng), jadi pada layar yang
     bentuknya berbeda dari potongan, sisi potongan itu ikut terpangkas - pratinjau
     memperlihatkannya sebelum gambar dipasang.
   Memakai Pointer Events (HP, tablet, laptop, PC) dan tidak memakai blob URL. */
import { el } from './dom.js';
import { icon } from './icons.js';
import { POTONGAN_MIN, POTONGAN_PENUH, gayaPratinjauPotongan, potonganAman, potonganRasio } from '../services/theme.js';

export const RASIO_POTONGAN=Object.freeze([
  {id:'bebas',label:'Bebas',rasio:null},
  {id:'laptop',label:'Laptop / PC',rasio:16/9},
  {id:'tablet',label:'Tablet',rasio:4/3},
  {id:'hp',label:'HP',rasio:9/16},
]);
const PRATINJAU=Object.freeze([
  {id:'hp',label:'HP',w:46,h:92},
  {id:'tablet',label:'Tablet',w:96,h:72},
  {id:'laptop',label:'Laptop / PC',w:128,h:72},
]);

function bacaDataUrl(blob){
  return new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(String(r.result||''));r.onerror=()=>reject(r.error||new Error('Gambar tidak dapat dibaca.'));r.readAsDataURL(blob);});
}
function muatGambar(url){
  return new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=()=>reject(new Error('Gambar tidak dapat dibuka.'));img.src=url;});
}

/* Hitungan geser & tarik sudut (murni, diuji). Semua dalam pecahan 0..1 gambar.
   rasioPecahan = (lebar/tinggi potongan dalam pecahan) bila bentuk dikunci, null bila bebas. */
export function geserPotongan(p,dx,dy){return potonganAman({...p,x:p.x+dx,y:p.y+dy});}
export function tarikSudut(p,sudut,px,py,rasioPecahan=null){
  const kanan=sudut.includes('e'),bawah=sudut.includes('s');
  const ax=kanan?p.x:p.x+p.w,ay=bawah?p.y:p.y+p.h;          // sudut lawan tetap diam
  const batasX=kanan?1-ax:ax,batasY=bawah?1-ay:ay;
  let w=Math.min(batasX,Math.max(POTONGAN_MIN,kanan?px-ax:ax-px));
  let h=Math.min(batasY,Math.max(POTONGAN_MIN,bawah?py-ay:ay-py));
  if(rasioPecahan){
    h=w/rasioPecahan;
    if(h>batasY){h=batasY;w=h*rasioPecahan;}
    if(h<POTONGAN_MIN){h=POTONGAN_MIN;w=h*rasioPecahan;}
    if(w<POTONGAN_MIN){w=POTONGAN_MIN;h=w/rasioPecahan;}
  }
  return potonganAman({x:kanan?ax:ax-w,y:bawah?ay:ay-h,w,h});
}

export async function bukaPemotongGambar({sumber,potongan=null,judul='Atur Potongan Gambar'}){
  const url=await bacaDataUrl(sumber);const img=await muatGambar(url);
  const NW=img.naturalWidth||img.width,NH=img.naturalHeight||img.height;
  let p=potonganAman(potongan||POTONGAN_PENUH);let rasioId='bebas';

  return new Promise(resolve=>{
    document.querySelector('[data-pemotong-gambar]')?.remove();
    const overlay=el(`<div class="modal-backdrop" data-pemotong-gambar><div class="modal-card pemotong-gambar" role="dialog" aria-modal="true" aria-labelledby="judul-potong">
      <div class="modal-head"><div><h3 id="judul-potong">${judul}</h3><p>Geser kotak untuk memilih bagian gambar. Tarik sudut kotak untuk memperbesar atau memperkecil.</p></div>
        <button class="btn btn-light btn-icon" type="button" data-batal-potong aria-label="Tutup">${icon('x',17)}</button></div>
      <div class="pilihan-rasio" role="group" aria-label="Bentuk potongan">${RASIO_POTONGAN.map(r=>`<button type="button" class="tab" data-rasio="${r.id}" aria-pressed="false">${r.label}</button>`).join('')}</div>
      <div class="panggung-potong" data-panggung>
        <img alt="" draggable="false" data-gambar-potong/>
        <div class="bingkai-potong" data-bingkai tabindex="0" role="slider" aria-label="Kotak potongan, geser dengan panah">
          <i class="garis-pertiga" aria-hidden="true"></i>
          ${['nw','ne','sw','se'].map(s=>`<span class="pegangan-potong pegangan-${s}" data-sudut="${s}" aria-hidden="true"></span>`).join('')}
        </div>
      </div>
      <div class="pratinjau-potong" aria-label="Pratinjau hasil">${PRATINJAU.map(v=>`<figure><div class="layar-pratinjau layar-${v.id}" style="width:${v.w}px;height:${v.h}px" data-pratinjau="${v.id}"></div><figcaption>${v.label}</figcaption></figure>`).join('')}</div>
      <div class="modal-actions"><button class="btn btn-light" type="button" data-potong-penuh>Pakai Seluruh Gambar</button><button class="btn btn-light" type="button" data-batal-potong>Batal</button><button class="btn btn-primary" type="button" data-pasang-potong>${icon('check',16)} Pasang Gambar</button></div>
    </div></div>`);
    document.body.append(overlay);
    const panggung=overlay.querySelector('[data-panggung]'),bingkai=overlay.querySelector('[data-bingkai]'),gambar=overlay.querySelector('[data-gambar-potong]');
    gambar.src=url;
    const pratinjau=[...overlay.querySelectorAll('[data-pratinjau]')];
    pratinjau.forEach(kotak=>{kotak.style.backgroundImage=`url("${url}")`;});
    const rasioPecahan=()=>{const r=RASIO_POTONGAN.find(x=>x.id===rasioId)?.rasio;return r?r*NH/NW:null;};

    /* Ukuran gambar di panggung: muat utuh (contain) di dalam panggung. */
    let kotakGambar={x:0,y:0,w:1,h:1};
    const ukurPanggung=()=>{
      /* Ruang 16px di tiap sisi supaya pegangan sudut tetap utuh & mudah diraih walau kotak
         menempel di tepi gambar. */
      const tepi=16,pw=panggung.clientWidth,ph=panggung.clientHeight;
      const s=Math.max(0.0001,Math.min((pw-2*tepi)/NW,(ph-2*tepi)/NH));
      const w=NW*s,h=NH*s;kotakGambar={x:(pw-w)/2,y:(ph-h)/2,w,h};
      Object.assign(gambar.style,{left:`${kotakGambar.x}px`,top:`${kotakGambar.y}px`,width:`${w}px`,height:`${h}px`});
    };
    const gambarUlang=()=>{
      const k=kotakGambar;
      Object.assign(bingkai.style,{left:`${k.x+p.x*k.w}px`,top:`${k.y+p.y*k.h}px`,width:`${p.w*k.w}px`,height:`${p.h*k.h}px`});
      bingkai.setAttribute('aria-valuetext',`kiri ${Math.round(p.x*100)}%, atas ${Math.round(p.y*100)}%, lebar ${Math.round(p.w*100)}%, tinggi ${Math.round(p.h*100)}%`);
      PRATINJAU.forEach((v,i)=>{const g=gayaPratinjauPotongan(p,NW,NH,v.w,v.h);pratinjau[i].style.backgroundSize=g.ukuran;pratinjau[i].style.backgroundPosition=g.posisi;});
      overlay.querySelectorAll('[data-rasio]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.rasio===rasioId)));
    };
    const pilihRasio=id=>{
      rasioId=id;const r=RASIO_POTONGAN.find(x=>x.id===id)?.rasio;
      if(r)p=potonganRasio(r,NW,NH,p.x+p.w/2,p.y+p.h/2);
      gambarUlang();
    };

    /* Seret: badan kotak = geser, sudut = ubah ukuran. */
    let seret=null;
    const titik=e=>({x:(e.clientX-panggung.getBoundingClientRect().left-kotakGambar.x)/kotakGambar.w,y:(e.clientY-panggung.getBoundingClientRect().top-kotakGambar.y)/kotakGambar.h});
    bingkai.addEventListener('pointerdown',e=>{
      e.preventDefault();bingkai.focus({preventScroll:true});
      seret={sudut:e.target.closest('[data-sudut]')?.dataset.sudut||null,awal:titik(e),asal:{...p},id:e.pointerId};
      try{bingkai.setPointerCapture(e.pointerId);}catch{}
    });
    bingkai.addEventListener('pointermove',e=>{
      if(!seret||e.pointerId!==seret.id)return;
      const t=titik(e);
      p=seret.sudut?tarikSudut(seret.asal,seret.sudut,t.x,t.y,rasioPecahan()):geserPotongan(seret.asal,t.x-seret.awal.x,t.y-seret.awal.y);
      gambarUlang();
    });
    const lepas=e=>{if(seret&&e.pointerId===seret.id){seret=null;try{bingkai.releasePointerCapture(e.pointerId);}catch{}}};
    bingkai.addEventListener('pointerup',lepas);bingkai.addEventListener('pointercancel',lepas);
    bingkai.addEventListener('keydown',e=>{
      const langkah=e.shiftKey?0.05:0.01;const arah={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
      if(!arah)return;e.preventDefault();p=geserPotongan(p,arah[0]*langkah,arah[1]*langkah);gambarUlang();
    });

    const pengamat=typeof ResizeObserver==='function'?new ResizeObserver(()=>{ukurPanggung();gambarUlang();}):null;
    pengamat?.observe(panggung);
    const saatUkuran=()=>{ukurPanggung();gambarUlang();};
    if(!pengamat)window.addEventListener('resize',saatUkuran);
    const selesai=hasil=>{pengamat?.disconnect();window.removeEventListener('resize',saatUkuran);document.removeEventListener('keydown',escape);overlay.remove();resolve(hasil);};
    const escape=e=>{if(e.key==='Escape'){e.stopPropagation();selesai(null);}};
    document.addEventListener('keydown',escape);

    overlay.querySelectorAll('[data-rasio]').forEach(b=>b.addEventListener('click',()=>pilihRasio(b.dataset.rasio)));
    overlay.querySelectorAll('[data-batal-potong]').forEach(b=>b.addEventListener('click',()=>selesai(null)));
    overlay.querySelector('[data-potong-penuh]').addEventListener('click',()=>{rasioId='bebas';p={...POTONGAN_PENUH};gambarUlang();});
    overlay.querySelector('[data-pasang-potong]').addEventListener('click',()=>selesai(potonganAman(p)));
    /* Ketukan di luar jendela sengaja TIDAK menutup: potongan yang sedang diatur tidak hilang
       karena jari meleset. Tutup lewat Batal, X, atau Esc. */
    ukurPanggung();gambarUlang();
    setTimeout(()=>bingkai.focus({preventScroll:true}),0);
  });
}
