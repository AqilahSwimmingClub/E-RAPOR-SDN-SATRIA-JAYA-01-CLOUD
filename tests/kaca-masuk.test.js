/* Papan kaca halaman Masuk (v1.4.36): papan identitas sekolah, papan pengembang, dan kotak Masuk
   tembus pandang; teks tetap >= 4,5 : 1 di atas bagian gambar yang tepat di belakangnya. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DAFTAR_TEMA } from '../src/data/themes.js';
import { campur, kacaDanTeks, kacaKartu, kacaPapan, parseWarna, pikselKotak, rasioKontras, rentangLatar, turunkanWarnaSendiri } from '../src/services/theme.js';

const read=p=>readFileSync(new URL(`../${p}`,import.meta.url),'utf8');
const C=(r,g,b)=>({r,g,b,a:1});
const LATAR={
  'hitam-putih':[C(0,0,0),C(255,255,255)],
  'langit terang':[C(120,170,220),C(250,250,250)],
  'malam':[C(5,8,30),C(60,70,120)],
  'belang':[C(20,40,30),C(240,230,200)],
};
const lulus=(teks,papan,latar)=>Math.min(...latar.map(l=>rasioKontras(parseWarna(teks),campur(parseWarna(papan),l))));
const semuaWarna=[...DAFTAR_TEMA.filter(t=>t.warna).map(t=>[t.id,t.warna]),
  ...[[200,40,40],[30,30,30],[240,240,240],[40,120,60],[20,60,160]].map(([r,g,b])=>[`foto ${r},${g},${b}`,turunkanWarnaSendiri({r,g,b,a:1})])];

test('A. setiap tema & warna foto: teks papan identitas/pengembang >= 4,5 di atas latar mana pun',()=>{
  for(const [id,w] of semuaWarna)for(const [nama,latar] of Object.entries(LATAR)){
    const k=kacaPapan(w,latar);
    assert.ok(lulus(k.teks,k.latar,latar)>=4.5,`${id} ${nama} teks`);
    assert.ok(lulus(k.teksRedup,k.latar,latar)>=4.5,`${id} ${nama} redup`);
  }
});
test('B. kotak Masuk: teks di kartu, kolom isian, dan catatan/versi >= 4,5',()=>{
  for(const [id,w] of semuaWarna)for(const [nama,latar] of Object.entries(LATAR)){
    const k=kacaKartu(w,latar);const diKartu=latar.map(l=>campur(parseWarna(k.kartu),l));
    for(const teks of [k.tinta,k.redup,k.aksen]){
      assert.ok(lulus(teks,k.kartu,latar)>=4.5,`${id} ${nama} kartu ${teks}`);
      assert.ok(lulus(teks,k.isian,diKartu)>=4.5,`${id} ${nama} isian ${teks}`);
      assert.ok(lulus(teks,k.kartu2,diKartu)>=4.5,`${id} ${nama} catatan ${teks}`);
    }
  }
});
test('C. papan benar-benar lebih tipis dari papan pekat tema, dan tidak pernah lebih pekat',()=>{
  for(const [id,w] of semuaWarna){
    const k=kacaPapan(w,LATAR['langit terang']),kk=kacaKartu(w,LATAR['langit terang']);
    assert.ok(parseWarna(k.latar).a<=0.7&&parseWarna(k.latar).a<parseWarna(w.papan).a,`${id} papan ${k.latar}`);
    assert.ok(parseWarna(kk.kartu).a<=0.65,`${id} kartu ${kk.kartu}`);
    for(const [,latar] of Object.entries(LATAR))assert.ok(parseWarna(kacaPapan(w,latar).latar).a<=parseWarna(w.papan).a+1e-9);
  }
});
test('D. rona teks tetap mengikuti tema (hanya dipertegas, tidak berganti warna)',()=>{
  const w=DAFTAR_TEMA.find(t=>t.id==='sakura').warna;
  const k=kacaDanTeks(w.kartu,{aksen:w.aksen},LATAR['hitam-putih'],{target:0.6});
  const a=parseWarna(k.teks.aksen),b=parseWarna(w.aksen);
  assert.ok(a.r>=a.b&&b.r>=b.b,'tetap kemerahan seperti aksen Sakura');
});
test('E. rentang latar: kecerahan & cadangan diperhitungkan; potongan piksel tepat',()=>{
  const data=[10,10,10,255, 200,200,200,255];
  const [g,t]=rentangLatar(data,0,0);assert.deepEqual([g.r,t.r],[10,200]);
  const [g2,t2]=rentangLatar(data,-50,0);assert.ok(g2.r<10&&t2.r<200,'diredupkan');
  const [g3,t3]=rentangLatar(data,0,0.5);assert.ok(g3.r<10&&t3.r>200,'cadangan melebar');
  const kanvas=[];for(let i=0;i<16;i++)kanvas.push(i,0,0,255);
  assert.deepEqual(pikselKotak(kanvas,4,4,1,1,3,2).filter((_,i)=>i%4===0),[5,6]);
});
test('F. CSS: kaca hanya di halaman Masuk, dengan papan pekat sebagai cadangan; hanya bila sudah diukur',()=>{
  const tema=read('src/styles/tema.css'),app=read('src/app.js');
  assert.match(tema,/\.login-brand,html\[data-tema\]\[data-route="login"\] \.login-credit\{\s*background:var\(--kaca,var\(--t-papan\)\)/);
  assert.match(tema,/\.login-shell\{background:var\(--kaca,var\(--t-kartu\)\)/);
  assert.match(tema,/\.login-field\{background:var\(--kaca-isian,var\(--t-isian\)\)/);
  assert.match(tema,/\.login-stage\[data-kaca\] \.login-shell\{-webkit-backdrop-filter:blur\(18px\);backdrop-filter:blur\(18px\)/);
  assert.match(tema,/color:var\(--kaca-tinta,var\(--t-tinta\)\)/);
  assert.equal((app.match(/pasangKacaMasuk\(/g)||[]).length,1);
  const login=app.slice(app.indexOf("if(route==='login'){"),app.indexOf('return;',app.indexOf("if(route==='login'){")));
  assert.match(login,/pasangKacaMasuk\(app\.querySelector\('\.login-stage'\)\)/);
  /* Variabel kaca hanya dipakai di aturan halaman Masuk. */
  for(const baris of tema.replace(/\/\*[\s\S]*?\*\//g,'').split('}').filter(b=>/var\(--kaca(2|-isian|-tinta|-redup|-aksen|-teks)?[,)]/.test(b)))assert.match(baris,/data-route="login"/,baris);
});
