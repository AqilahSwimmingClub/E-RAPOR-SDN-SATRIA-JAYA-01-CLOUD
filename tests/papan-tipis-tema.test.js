/* Papan nama tipis & senada (v1.4.41): gaya Panel Gambar & Bingkai Sobek. Papan berwarna utama
   tema, setipis mungkin menurut gambar di belakangnya, teks putih tetap >= 4,5 : 1. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DAFTAR_TEMA } from '../src/data/themes.js';
import { campur, papanTipisTema, parseWarna, rasioKontras, turunkanWarnaSendiri } from '../src/services/theme.js';

const read=p=>readFileSync(new URL(`../${p}`,import.meta.url),'utf8');
const C=(r,g,b)=>({r,g,b,a:1}),PUTIH=C(255,255,255);
const LATAR={gelap:[C(5,8,20),C(40,50,70)],terang:[C(200,220,240),C(255,255,255)],belang:[C(10,10,10),C(250,250,240)],sedang:[C(90,110,130),C(150,160,170)]};
const semua=[...DAFTAR_TEMA.filter(t=>t.warna).map(t=>[t.id,t.warna]),
  ...[[200,40,40],[30,30,30],[240,240,240],[40,120,60],[20,60,160],[250,220,90]].map(([r,g,b])=>[`foto ${r},${g},${b}`,turunkanWarnaSendiri({r,g,b,a:1})])];
const alfa=s=>Number(s.match(/,([\d.]+)\)/)[1]);

test('A. teks putih >= 4,5 di atas papan (kedua ujung gradasi) untuk semua tema & warna foto & latar',()=>{
  for(const [id,w] of semua)for(const [nama,latar] of Object.entries(LATAR)){
    const k=papanTipisTema(w,latar);
    for(const kunci of ['utama','utamaHover']){
      const p={...parseWarna(w[kunci]),a:k.alfa};
      for(const l of latar)assert.ok(rasioKontras(PUTIH,campur(p,l))>=4.5,`${id} ${nama} ${kunci} a=${k.alfa}`);
    }
    assert.equal(alfa(k.latar.split('),')[0]+')'),k.alfa);
  }
});
test('B. papan tipis di atas gambar gelap, lebih pekat hanya bila gambarnya terang',()=>{
  for(const [id,w] of semua){
    const g=papanTipisTema(w,LATAR.gelap),t=papanTipisTema(w,LATAR.terang);
    assert.ok(g.alfa<=0.5,`${id}: gambar gelap -> papan tipis (${g.alfa})`);
    assert.ok(t.alfa>=g.alfa,`${id}`);
    assert.ok(t.alfa<=1);
  }
});
test('C. dipasang hanya untuk Panel & Bingkai, di papan nama & pengembang; formulir tidak disentuh',()=>{
  const svc=read('src/services/theme.js');
  assert.match(svc,/if\(!kaca\)\{[\s\S]*?querySelectorAll\('\.login-brand,\.login-credit'\)[\s\S]*?--papan-tema[\s\S]*?return;\s*\}/);
  assert.match(svc,/pref\.gayaMasuk==='panel'\?seluruh:latarDi\(el\)/);
  const css=read('src/styles/tema.css');
  assert.equal((css.match(/background:var\(--papan-tema,linear-gradient\(135deg,var\(--t-utama\),var\(--t-utama-hover\)\)\)/g)||[]).length,3);
  assert.ok(!/login-shell[^{]*\{[^}]*--papan-tema/.test(css),'kotak Masuk tidak memakai papan tipis');
});
