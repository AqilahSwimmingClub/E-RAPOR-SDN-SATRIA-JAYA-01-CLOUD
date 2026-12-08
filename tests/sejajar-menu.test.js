/* v1.4.67: papan menu melayang (Lukisan Alam, Pastel Ceria) setinggi area isi halaman. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { hitungSejajarMenu } from '../src/ui/sejajar-menu.js';

const read=p=>readFileSync(new URL(`../${p}`,import.meta.url),'utf8');
const css=read('src/styles/tema.css');

test('A. mengukur bilah atas + jarak atas isi, dan tinggi kaki halaman',()=>{
  const gaya=new Map();
  const root={style:{setProperty:(k,v)=>gaya.set(k,v)}};
  const node={'.topbar':{offsetHeight:68},'.content':{},'.footer':{offsetHeight:52.6}};
  const lama=globalThis.getComputedStyle;
  globalThis.getComputedStyle=()=>({paddingTop:'24px'});
  try{
    assert.deepEqual(hitungSejajarMenu({querySelector:s=>node[s]||null},root),{atas:92,bawah:53});
    assert.equal(gaya.get('--isi-atas'),'92px');
    assert.equal(gaya.get('--isi-bawah'),'53px');
    assert.equal(hitungSejajarMenu({querySelector:()=>null},root),null,'tanpa tata letak: tidak mengubah apa pun');
  }finally{globalThis.getComputedStyle=lama;}
});

test('B. Pastel Ceria & Lukisan Alam memakai ukuran itu untuk tepi atas & bawah papan menu',()=>{
  assert.match(css,/data-gaya-dashboard="ceria"\] \.sidebar\{align-self:start;top:0;max-height:none;\s*height:calc\(100vh - var\(--isi-atas,92px\) - var\(--isi-bawah,53px\)\);height:calc\(100dvh - var\(--isi-atas,92px\) - var\(--isi-bawah,53px\)\);\s*margin:var\(--isi-atas,92px\) 0 var\(--isi-bawah,53px\) 14px;/);
  assert.match(css,/data-gaya-dashboard="lukis"\] \.sidebar\{[^}]*padding:var\(--isi-atas,92px\) 10px var\(--isi-bawah,53px\) 14px\}/);
  assert.match(css,/data-gaya-dashboard="lukis"\] \.nav\{flex:1 1 auto;/);
  assert.match(css,/data-gaya-dashboard="ceria"\] \.nav\{flex:1 1 auto;min-height:0\}/);
});

test('C. dipasang oleh tata letak dan ikut cache offline',()=>{
  assert.match(read('src/ui/layout.js'),/pasangSejajarMenu\(shell\);\n  return shell;/);
  assert.match(read('sw.js'),/'\.\/src\/ui\/sejajar-menu\.js'/);
});

test('D. v1.4.70: papan menu, bilah atas, dan kaki menyatu jadi satu bingkai (tanpa garis pemisah)',()=>{
  const H='html[data-tema][data-di-aplikasi]:not([data-route="print"]):not([data-gaya-dashboard="ceria"]):not([data-gaya-dashboard="lukis"])';
  const bagian=css.slice(css.indexOf('Bingkai papan menyatu'));
  assert.ok(bagian.startsWith('Bingkai papan menyatu (v1.4.70)'));
  assert.match(bagian,/@media screen and \(min-width:768px\)\{/,'HP (laci) tidak berubah');
  for(const aturan of [' .sidebar{border-right-color:transparent}',' .topbar{border-bottom-color:transparent}',' .footer{border-top-color:transparent}'])
    assert.ok(bagian.includes(H+aturan),aturan);
  assert.ok(bagian.includes(H+' .topbar::after{top:calc(100% + 1px);background:radial-gradient(circle at 100% 100%,rgba(0,0,0,0) 21.5px,var(--t-papan) 22px)}'),'sudut atas menempel di bilah atas');
  assert.ok(bagian.includes(H+' .footer::before{bottom:calc(100% + 1px);background:radial-gradient(circle at 100% 0,rgba(0,0,0,0) 21.5px,var(--t-papan) 22px)}'),'sudut bawah menempel di kaki');
  assert.doesNotMatch(css,/\.main::(before|after)|--tinggi-atas/,'v1.4.72: tidak lagi memakai tinggi hasil ukur (celah 1px)');
  assert.match(bagian,/pointer-events:none/,'sudut tidak menghalangi klik');
});

test('E. v1.4.71: bingkai menyatu juga tanpa tema (Langit Biru) dan tidak dipasang saat papan menu berupa laci',()=>{
  const L='html[data-di-aplikasi]:not([data-tema]):not([data-route="print"]):not([data-gaya-dashboard="ceria"]):not([data-gaya-dashboard="lukis"])';
  for(const aturan of [' .sidebar{background:var(--langit-papan);border-right-color:transparent;box-shadow:none}',
    ' .topbar{background:var(--langit-papan);border-bottom-color:transparent}',' .footer{background:var(--langit-papan);border-top-color:transparent}'])
    assert.ok(css.includes(L+aturan),aturan);
  assert.match(css,/html\[data-di-aplikasi\]:not\(\[data-tema\]\)\{--langit-papan:rgba\(234,250,250,\.9\)\}/);
  assert.match(css,/@media \(min-width:768px\) and \(max-width:1024px\) and \(orientation:portrait\),\(max-height:540px\) and \(orientation:landscape\) and \(max-width:1024px\)\{\nhtml\[data-di-aplikasi\] \.topbar::after,html\[data-di-aplikasi\] \.footer::before\{display:none!important\}/);
});
