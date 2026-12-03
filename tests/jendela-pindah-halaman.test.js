import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { closeOpenDialogs } from '../src/ui/dom.js';

/* Jendela (modal) dipasang pada <body>. Pindah halaman - termasuk lewat tombol Kembali HP -
   dulu membiarkannya tetap menutupi halaman baru sehingga layar tidak dapat diklik. */

function jendela({punyaBatal}){
  const overlay={isConnected:true,dibatalkan:false,remove(){this.isConnected=false;},
    querySelector:sel=>sel==='[data-cancel]'&&punyaBatal?{click:()=>{overlay.dibatalkan=true;overlay.remove();}}:null};
  return overlay;
}

test('Pindah halaman menutup seluruh jendela yang masih terbuka',()=>{
  const konfirmasi=jendela({punyaBatal:true});
  const info=jendela({punyaBatal:false});
  closeOpenDialogs({querySelectorAll:sel=>sel==='.modal-backdrop'?[konfirmasi,info]:[]});
  assert.equal(konfirmasi.dibatalkan,true,'konfirmasi dijawab Batal, tidak ada yang tersimpan diam-diam');
  assert.equal(konfirmasi.isConnected,false);
  assert.equal(info.isConnected,false,'jendela tanpa tombol Batal tetap dilepas');
});

test('Router menutup jendela setiap kali halaman dipasang',()=>{
  const app=readFileSync(new URL('../src/app.js',import.meta.url),'utf8');
  assert.match(app,/function mount\(requestedRoute\)\{[\s\S]{0,200}closeOpenDialogs\(\)/);
});
