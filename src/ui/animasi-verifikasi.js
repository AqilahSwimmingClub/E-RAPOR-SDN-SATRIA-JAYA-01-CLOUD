/* Animasi verifikasi pada kotak masuk (v1.4.73).

   Lapisan ini hanya tampilan: ia menutupi isi .login-shell selama akun diperiksa, lalu
   menampilkan hasil berhasil / gagal. Semua fungsi TIDAK PERNAH melempar galat dan selalu
   selesai lewat setTimeout, sehingga alur login asli (authenticate, saveSession, onSuccess)
   tidak bisa terhambat atau rusak oleh animasi, walaupun video gagal diputar. */
export const VIDEO_VERIFIKASI='assets/animasi/verifikasi-masuk.mp4';
export const LAMA_MINIMAL=1200;
export const LAMA_BERHASIL=1300;
export const LAMA_GAGAL=2000;
/* Bilah tarik tali (v1.4.77): anak yang menarik tali di ujung isian bilah, lengkap dengan
   angka persen. Gambarnya satu lembar sprite 19 langkah; dipasang lewat CSS. */
export const KARAKTER_TARIK='assets/animasi/karakter-tarik.webp';
export const PERSEN_PROSES_MAKS=92;
/* Persen selama akun diperiksa: naik cepat lalu melambat, tidak pernah 100 sebelum berhasil. */
export function persenProses(ms){const t=Math.max(0,+ms||0);return PERSEN_PROSES_MAKS*(1-Math.exp(-t/450));}

const tunggu=ms=>new Promise(selesai=>setTimeout(selesai,Math.max(0,ms)));
const geraknyaDikurangi=()=>{try{return !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;}catch{return false;}};

/* Judul gagal mengikuti pesan asli: hanya pesan soal password yang disebut "Password tidak cocok". */
export function judulGagal(pesan){return /password[^.]*tidak sesuai/i.test(String(pesan||''))?'Password tidak cocok':'Gagal masuk';}

const KONFETI=['#f5c542','#5fd38a','#5aa9f0','#f07ea8','#ffffff'];
function buatLapisan(doc){
  const lapis=doc.createElement('div');
  lapis.className='verif-lapis';
  lapis.setAttribute('role','status');lapis.setAttribute('aria-live','polite');
  lapis.innerHTML=`<div class="verif-panggung" aria-hidden="true"><div class="verif-latar"></div><div class="verif-redam"></div>
    <video class="verif-video" muted playsinline loop preload="auto" disablepictureinpicture tabindex="-1"></video>
    <div class="verif-tirai"></div><div class="verif-cincin"></div><div class="verif-konfeti"></div>
    <div class="verif-lencana"><svg viewBox="0 0 24 24" width="44" height="44" fill="none" stroke="#fff" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path class="verif-ikon-ok" d="M5 12.5l4.5 4.5L19 7.5"/><path class="verif-ikon-gagal" d="M6.5 6.5l11 11M17.5 6.5l-11 11"/></svg></div></div>
    <div class="verif-teks"><strong class="verif-judul"></strong><span class="verif-sub"></span></div>
    <div class="verif-tarik" aria-hidden="true"><div class="verif-rel"><i class="verif-isi"></i><b class="verif-anak"></b></div><span class="verif-persen">0%</span></div>`;
  const konfeti=lapis.querySelector('.verif-konfeti');
  for(let i=0;i<18;i++){const b=doc.createElement('i');b.style.left=`${4+((i*37)%92)}%`;b.style.background=KONFETI[i%KONFETI.length];b.style.animationDelay=`${(i%6)*0.06}s`;b.style.setProperty('--putar',`${(i%2?1:-1)*(180+i*25)}deg`);konfeti.append(b);}
  const video=lapis.querySelector('video');
  video.muted=true;video.defaultMuted=true;video.setAttribute('muted','');
  video.src=VIDEO_VERIFIKASI;
  return lapis;
}

export function animasiVerifikasi(shell){
  let lapis=null,mulaiPada=0,urutan=0,jam=null,persen=0;
  const aman=fn=>{try{return fn();}catch{return undefined;}};
  function tulisPersen(p){
    persen=Math.max(0,Math.min(100,p));
    const tarik=lapis?.querySelector('.verif-tarik');if(!tarik)return;
    tarik.style.setProperty('--p',persen.toFixed(2));
    const teks=tarik.querySelector('.verif-persen');if(teks)teks.textContent=`${Math.round(persen)}%`;
  }
  function hentikanPersen(){if(jam!==null){clearInterval(jam);jam=null;}}
  /* Satu pengatur waktu saja; selalu dihentikan saat lapisan ditutup atau keadaan berganti. */
  function jalankanPersen(hitung){
    hentikanPersen();
    const awal=Date.now();
    const langkah=()=>aman(()=>{const hasil=hitung(Date.now()-awal);tulisPersen(hasil.p);if(hasil.selesai)hentikanPersen();});
    langkah();
    jam=setInterval(langkah,40);
  }
  function mulaiLangkahKarakter(){
    const anak=lapis?.querySelector('.verif-anak');if(!anak)return;
    anak.style.animation='none';void anak.offsetWidth;anak.style.animation='';
  }
  function pasang(){
    if(lapis&&lapis.isConnected)return lapis;
    if(!shell||!shell.ownerDocument)return null;
    lapis=buatLapisan(shell.ownerDocument);shell.append(lapis);return lapis;
  }
  function tulis(judul,sub,kelas){
    if(!lapis)return;
    lapis.classList.remove('verif-proses','verif-ok','verif-gagal');lapis.classList.add(kelas);
    lapis.querySelector('.verif-judul').textContent=judul;
    lapis.querySelector('.verif-sub').textContent=sub;
  }
  /* Latar panggung = gambar tema (--t-gambar, lewat CSS). Tanpa tema, dipakai gambar latar
     halaman masuk yang sedang tampil, diambil dari gaya .login-stage, sehingga selalu sama. */
  function pasangLatar(){
    const latar=lapis?.querySelector('.verif-latar');if(!latar)return;
    latar.style.backgroundImage='';
    const view=shell.ownerDocument.defaultView;if(!view?.getComputedStyle)return;
    if(view.getComputedStyle(shell.ownerDocument.documentElement).getPropertyValue('--t-gambar').trim())return;
    const panggung=shell.closest?.('.login-stage');if(!panggung)return;
    const semua=String(view.getComputedStyle(panggung).backgroundImage||'').match(/url\((?:"[^"]*"|'[^']*'|[^)]*)\)/g);
    if(semua?.length)latar.style.backgroundImage=semua[semua.length-1];
  }
  /* Kotak masuk bisa lebih tinggi dari layar (HP landscape). Isi lapisan dipusatkan pada bagian
     kotak yang sedang terlihat, supaya animasi dan tulisannya tidak terpotong di luar layar. */
  function pasCakupan(){
    if(!lapis||!lapis.classList.contains('tampil'))return;
    const view=shell.ownerDocument.defaultView,r=shell.getBoundingClientRect(),tinggiLayar=view?.innerHeight||r.height;
    const atas=Math.max(0,Math.min(r.height,-r.top)),bawah=Math.max(0,Math.min(r.height,r.bottom-tinggiLayar));
    const terlihat=r.height-atas-bawah;
    lapis.style.paddingTop=terlihat>=160?`${Math.round(atas)+14}px`:'';
    lapis.style.paddingBottom=terlihat>=160?`${Math.round(bawah)+14}px`:'';
  }
  const ikuti=()=>aman(pasCakupan);
  function dengar(aktif){
    const view=shell?.ownerDocument?.defaultView;if(!view)return;
    const cara=aktif?'addEventListener':'removeEventListener';
    view[cara]('resize',ikuti);view[cara]('scroll',ikuti,true);
  }
  function putar(){
    const video=lapis?.querySelector('video');if(!video)return;
    aman(()=>{video.currentTime=0;});
    if(geraknyaDikurangi())return;
    aman(()=>{const p=video.play();if(p&&typeof p.catch==='function')p.catch(()=>{});});
  }
  return {
    mulai(){
      aman(()=>{
        urutan++;mulaiPada=Date.now();
        if(!pasang())return;
        shell.classList.add('verif-aktif');
        aman(pasangLatar);
        tulis('Memverifikasi akun…','Mencocokkan username dan password','verif-proses');
        tulisPersen(0);aman(mulaiLangkahKarakter);
        jalankanPersen(ms=>({p:persenProses(ms),selesai:false}));
        lapis.getBoundingClientRect();lapis.classList.add('tampil');
        aman(pasCakupan);aman(()=>dengar(true));
        putar();
      });
    },
    async berhasil(){
      try{
        const ke=urutan;await tunggu(LAMA_MINIMAL-(Date.now()-mulaiPada));
        if(ke!==urutan||!lapis)return;
        tulis('Berhasil! Selamat datang','Membuka halaman utama…','verif-ok');
        const dari=persen;
        jalankanPersen(ms=>{const k=Math.min(1,ms/400);return {p:dari+(100-dari)*k,selesai:k>=1};});
        await tunggu(geraknyaDikurangi()?500:LAMA_BERHASIL);
      }catch{}
    },
    async gagal(pesan){
      try{
        const ke=urutan;await tunggu(LAMA_MINIMAL-(Date.now()-mulaiPada));
        if(ke!==urutan||!lapis)return;
        const judul=judulGagal(pesan);
        tulis(judul,judul==='Gagal masuk'&&pesan?String(pesan):'Periksa kembali username dan password Anda','verif-gagal');
        hentikanPersen();
        await tunggu(geraknyaDikurangi()?900:LAMA_GAGAL);
      }catch{}
      this.tutup();
    },
    tutup(){
      aman(()=>{
        urutan++;
        hentikanPersen();
        shell?.classList.remove('verif-aktif');
        aman(()=>dengar(false));
        if(!lapis)return;
        lapis.classList.remove('tampil','verif-ok','verif-gagal');
        aman(()=>lapis.querySelector('video')?.pause());
      });
    }
  };
}
