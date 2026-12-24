/* Burung gaya anime di atas ilustrasi Beranda toko Djawas Tech (v1.5.47, pilihan pemilik).

   Hanya hiasan: kawanan burung bersiluet ramping (sayap bersiku, ujung runcing berbulu,
   ekor bercabang) yang mengepak lalu melayang, terbang dari kanan ke kiri. Burung yang jauh
   lebih kecil dan warnanya memudar ke warna langit. Burung memudar sebelum mencapai judul
   (dihitung di sini, bukan dengan mask CSS yang membuat tablet Android menggambar
   sepotong-sepotong); di HP (tulisan selebar layar) burung terbang di bawah tombol. Digambar dengan canvas 2D tanpa pustaka
   luar; berkas ini tidak menyentuh formulir, pembayaran, maupun data apa pun.

   Hemat daya: gambar berhenti saat Beranda tidak tampil, saat kanvas tergulir keluar layar,
   atau saat tab disembunyikan. Bila perangkat meminta "kurangi gerakan", hanya satu bingkai
   diam (burung melayang) yang digambar. */

const kanvas=document.querySelector('#latar-digital');
const konteks=kanvas?.getContext?.('2d');

if(kanvas&&konteks){
  const diam=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  /* Layar sentuh (tablet/HP): kanvas 1x supaya hemat memori grafis; burungnya kecil, tetap halus. */
  const sentuh=globalThis.matchMedia?.('(pointer: coarse)')?.matches;
  const rasio=sentuh?1:Math.min(globalThis.devicePixelRatio||1,2);
  const WARNA=[30,62,52], LANGIT=[196,222,226];
  let lebar=0,tinggi=0,kawanan=[],terlihat=true,berjalan=false;
  const acak=(a,b)=>a+Math.random()*(b-a);

  function buatKawanan(awal){
    const jauh=Math.random();
    const skala=(1-jauh)+.35;
    const anggota=[];
    const jumlah=Math.round(acak(3,7));
    for(let i=0;i<jumlah;i++)anggota.push({
      dx:i*acak(26,40)*skala,
      dy:(i%2?1:-1)*Math.ceil(i/2)*acak(10,18)*skala+acak(-6,6),
      fase:acak(0,6.28),frek:acak(.0075,.0095),ayun:acak(0,6.28)});
    const m=jauh*.55;
    return {x:awal?acak(lebar*.3,lebar*1.1):lebar+acak(60,260),y:lebar<820?acak(tinggi*.6,tinggi*.76):acak(tinggi*.08,tinggi*.45),
      skala,jauh,kec:acak(.55,1)*skala,anggota,gelombang:acak(0,6.28),
      isi:`rgb(${WARNA.map((c,i)=>Math.round(c+(LANGIT[i]-c)*m)).join(',')})`};
  }

  function ukur(){
    lebar=kanvas.clientWidth;tinggi=kanvas.clientHeight;
    if(!lebar||!tinggi)return false;
    kanvas.width=Math.round(lebar*rasio);kanvas.height=Math.round(tinggi*rasio);
    konteks.setTransform(rasio,0,0,rasio,0,0);
    if(!kawanan.length)kawanan=Array.from({length:lebar<700?3:4},()=>buatKawanan(true));
    return true;
  }

  /* Satu sayap. arah -1 kiri, 1 kanan; kepak 1 (atas) .. -1 (bawah). */
  function sayap(s,arah,kepak){
    const B=30*s;
    const sikuX=arah*B*.4, sikuY=-kepak*8*s-2*s;
    const ujungX=arah*B+3*s, ujungY=-kepak*15*s+(kepak<0?3*s:0);
    konteks.moveTo(0,0);konteks.lineTo(arah*1.5*s,-.8*s);
    konteks.quadraticCurveTo(arah*B*.18,sikuY-2.6*s,sikuX,sikuY-1.4*s);
    konteks.quadraticCurveTo(arah*B*.75,sikuY+(ujungY-sikuY)*.55-2.4*s,ujungX,ujungY);
    const dx=sikuX-ujungX, dy=(sikuY+2.6*s)-ujungY;
    for(const t of [.1,.19,.28]){
      const px=ujungX+dx*t, py=ujungY+dy*t;
      konteks.lineTo(px+2.2*s,py+1.6*s);konteks.lineTo(px+.3*s,py+.2*s);
    }
    konteks.quadraticCurveTo(arah*B*.42,sikuY+3.4*s,arah*2*s,2.4*s);
    konteks.lineTo(-1.5*s,2.4*s);konteks.closePath();
  }
  function burung(x,y,s,kepak,isi,miring){
    konteks.save();konteks.translate(x,y);konteks.rotate(miring);konteks.fillStyle=isi;
    konteks.beginPath();sayap(s,-1,kepak);konteks.fill();
    konteks.beginPath();sayap(s,1,kepak);konteks.fill();
    konteks.beginPath();
    konteks.moveTo(-9.6*s,.5*s);konteks.lineTo(-7.4*s,-.4*s);
    konteks.quadraticCurveTo(-5*s,-1.6*s,-1.5*s,-1.1*s);
    konteks.quadraticCurveTo(4*s,-.7*s,6.6*s,-.2*s);
    konteks.lineTo(11.5*s,-2*s);konteks.lineTo(8.4*s,.7*s);konteks.lineTo(11.5*s,2.8*s);konteks.lineTo(6.4*s,1.4*s);
    konteks.quadraticCurveTo(2*s,2.7*s,-2*s,2.2*s);
    konteks.quadraticCurveTo(-6*s,1.9*s,-7.4*s,1.1*s);konteks.closePath();konteks.fill();
    konteks.restore();
  }

  function gambar(waktu,gerak=true){
    konteks.globalAlpha=1;konteks.clearRect(0,0,lebar,tinggi);
    kawanan.sort((a,b)=>b.jauh-a.jauh);
    for(const k of kawanan){
      if(gerak){k.x-=k.kec;k.gelombang+=.004;}
      for(const b of k.anggota){
        /* Beberapa kali mengepak, lalu melayang. */
        const melayang=!gerak||Math.sin((waktu*b.frek*.12+b.fase)%(Math.PI*2))>.35;
        const kepak=melayang?.18+Math.sin(waktu*.002+b.fase)*.06:Math.sin(waktu*b.frek+b.fase);
        const x=k.x+b.dx;
        const y=k.y+b.dy+Math.sin(k.gelombang*3+b.ayun)*6*k.skala-(melayang?0:kepak*1.5*k.skala);
        /* Memudar di dekat tulisan: PC dari kanan ke kiri, HP dari bawah ke atas. */
        const pudar=lebar<820?(y-tinggi*.52)/(tinggi*.08):(x-lebar*.3)/(lebar*.2);
        if(pudar<=0)continue;
        konteks.globalAlpha=Math.min(1,pudar);
        burung(x,y,k.skala,kepak,k.isi,Math.sin(k.gelombang*2+b.ayun)*.08);
      }
      const ujung=Math.max(...k.anggota.map(b=>b.dx));
      if(gerak&&k.x+ujung<-80)Object.assign(k,buatKawanan(false));
    }
  }

  /* Pengaman: setiap Beranda tampil lagi, gambar sekolah dipaksa digambar ulang utuh
     (di tablet Android sebagian ubinnya bisa terbuang saat pindah menu). */
  const foto=kanvas.closest('.layar')?.querySelector('.hb-foto');
  function segarkanFoto(){
    if(!foto)return;
    foto.style.transform='translateZ(0)';
    requestAnimationFrame(()=>requestAnimationFrame(()=>{foto.style.transform='';}));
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
  function gambarDiam(){if(ukur())gambar(0,false);}

  globalThis.addEventListener('resize',()=>{if(diam)gambarDiam();else if(ukur())mulai();},{passive:true});
  document.addEventListener('visibilitychange',mulai);
  /* Beranda ditampilkan/disembunyikan oleh tampilan.js lewat atribut hidden pada layarnya. */
  const layar=kanvas.closest('.layar');
  if(layar&&'MutationObserver' in globalThis)
    new MutationObserver(()=>{if(!layar.hidden){segarkanFoto();if(diam)gambarDiam();else{ukur();mulai();}}}).observe(layar,{attributes:true,attributeFilter:['hidden']});
  if('IntersectionObserver' in globalThis)
    new IntersectionObserver(([entri])=>{terlihat=entri.isIntersecting;mulai();}).observe(kanvas);

  if(diam)gambarDiam();else{ukur();mulai();}
}
