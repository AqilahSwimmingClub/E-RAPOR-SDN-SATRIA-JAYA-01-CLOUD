/* Lapisan "digital" di atas ilustrasi Beranda toko Djawas Tech (v1.5.45).

   Hanya hiasan: titik cahaya yang naik pelan, garis jaringan tipis di antaranya, dan sapuan
   cahaya. Digambar dengan canvas 2D di bagian kanan gambar supaya tulisan di kiri tetap
   bersih. Berkas ini tidak menyentuh formulir, pembayaran, maupun data apa pun.

   Hemat daya: gambar berhenti saat Beranda tidak tampil, saat kanvas tergulir keluar layar,
   atau saat tab disembunyikan. Bila perangkat meminta "kurangi gerakan", hanya satu bingkai
   diam yang digambar. */

const kanvas=document.querySelector('#latar-digital');
const konteks=kanvas?.getContext?.('2d');

if(kanvas&&konteks){
  const diam=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  const rasio=Math.min(globalThis.devicePixelRatio||1,1.5);
  let lebar=0,tinggi=0,titik=[],terlihat=true,berjalan=false;
  const acak=(a,b)=>a+Math.random()*(b-a);

  function ukur(){
    lebar=kanvas.clientWidth;tinggi=kanvas.clientHeight;
    if(!lebar||!tinggi)return false;
    kanvas.width=Math.round(lebar*rasio);kanvas.height=Math.round(tinggi*rasio);
    konteks.setTransform(rasio,0,0,rasio,0,0);
    const jumlah=Math.min(lebar<700?55:130,Math.round(lebar*tinggi/9000));
    titik=Array.from({length:jumlah},()=>({x:acak(lebar*.35,lebar),y:acak(0,tinggi),r:acak(.6,2.2),v:acak(.08,.35),f:acak(0,6.28)}));
    return true;
  }

  function gambar(waktu){
    konteks.clearRect(0,0,lebar,tinggi);
    for(const t of titik){t.y-=t.v;if(t.y<-5){t.y=tinggi+5;t.x=acak(lebar*.35,lebar);}}
    konteks.lineWidth=.6;
    for(let i=0;i<titik.length;i++)for(let j=i+1;j<titik.length;j++){
      const a=titik[i],b=titik[j],dx=a.x-b.x,dy=a.y-b.y,jarak=dx*dx+dy*dy;
      if(jarak<9000){
        konteks.strokeStyle=`rgba(120,240,225,${.22*(1-jarak/9000)})`;
        konteks.beginPath();konteks.moveTo(a.x,a.y);konteks.lineTo(b.x,b.y);konteks.stroke();
      }
    }
    for(const t of titik){
      const kedip=.55+.45*Math.sin(waktu/600+t.f);
      const cahaya=konteks.createRadialGradient(t.x,t.y,0,t.x,t.y,t.r*5);
      cahaya.addColorStop(0,`rgba(210,255,248,${.9*kedip})`);cahaya.addColorStop(1,'rgba(64,224,208,0)');
      konteks.fillStyle=cahaya;konteks.beginPath();konteks.arc(t.x,t.y,t.r*5,0,7);konteks.fill();
    }
    const posisi=((waktu/9000)%1)*(lebar+600)-300;
    const sapuan=konteks.createLinearGradient(posisi-200,0,posisi+200,0);
    sapuan.addColorStop(0,'rgba(255,255,255,0)');sapuan.addColorStop(.5,'rgba(190,255,245,.10)');sapuan.addColorStop(1,'rgba(255,255,255,0)');
    konteks.fillStyle=sapuan;konteks.fillRect(0,0,lebar,tinggi);
  }

  const bolehJalan=()=>terlihat&&!document.hidden&&kanvas.clientWidth>0;
  function putar(waktu){
    if(!bolehJalan()){berjalan=false;return;}
    gambar(waktu);
    requestAnimationFrame(putar);
  }
  function mulai(){
    if(diam||berjalan||!bolehJalan())return;
    if(!lebar&&!ukur())return;
    berjalan=true;requestAnimationFrame(putar);
  }
  function gambarDiam(){if(ukur()){for(let i=0;i<40;i++)gambar(4000);}}

  globalThis.addEventListener('resize',()=>{if(diam)gambarDiam();else if(ukur())mulai();},{passive:true});
  document.addEventListener('visibilitychange',mulai);
  /* Beranda ditampilkan/disembunyikan oleh tampilan.js lewat atribut hidden pada layarnya. */
  const layar=kanvas.closest('.layar');
  if(layar&&'MutationObserver' in globalThis)
    new MutationObserver(()=>{if(!layar.hidden){if(diam)gambarDiam();else{ukur();mulai();}}}).observe(layar,{attributes:true,attributeFilter:['hidden']});
  if('IntersectionObserver' in globalThis)
    new IntersectionObserver(([entri])=>{terlihat=entri.isIntersecting;mulai();}).observe(kanvas);

  if(diam)gambarDiam();else{ukur();mulai();}
}
