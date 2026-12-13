/* Lokasi program git untuk test.

   Di runner GitHub, git selalu ada di PATH. Di laptop Windows pemilik, git sering hanya
   terpasang lewat GitHub Desktop atau Git for Windows tanpa masuk PATH, sehingga test yang
   memanggil 'git' langsung gagal dengan ENOENT padahal kodenya benar. Helper ini mencari git
   di tempat-tempat yang umum, berurutan:
   1. variabel lingkungan GIT_EXE (bila diisi);
   2. 'git' di PATH;
   3. Git for Windows (Program Files / LocalAppData\Programs);
   4. git bawaan GitHub Desktop (versi terbaru).
   Bila tidak ada satu pun, nilainya tetap 'git' supaya pesan galatnya jelas. */
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

function jalan(program){
  try{return spawnSync(program,['--version'],{stdio:'ignore'}).status===0;}catch{return false;}
}

function calonWindows(){
  const env=process.env;const calon=[];
  for(const dasar of [env.ProgramFiles,env['ProgramFiles(x86)'],env.LOCALAPPDATA&&join(env.LOCALAPPDATA,'Programs')])
    if(dasar)calon.push(join(dasar,'Git','cmd','git.exe'));
  if(env.LOCALAPPDATA){
    const desktop=join(env.LOCALAPPDATA,'GitHubDesktop');
    if(existsSync(desktop)){
      const versi=readdirSync(desktop).filter(nama=>/^app-\d/.test(nama))
        .sort((a,b)=>b.localeCompare(a,undefined,{numeric:true}));
      for(const nama of versi)calon.push(join(desktop,nama,'resources','app','git','cmd','git.exe'));
    }
  }
  return calon;
}

function cariGit(){
  if(process.env.GIT_EXE&&jalan(process.env.GIT_EXE))return process.env.GIT_EXE;
  if(jalan('git'))return 'git';
  if(process.platform==='win32')for(const calon of calonWindows())if(existsSync(calon)&&jalan(calon))return calon;
  return 'git';
}

export const GIT=cariGit();
