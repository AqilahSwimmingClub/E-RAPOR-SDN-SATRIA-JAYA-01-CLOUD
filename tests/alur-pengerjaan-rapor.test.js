/* Alur pengerjaan rapor (v1.4.58). Permintaan pemilik: menu dan Dashboard berurutan sesuai proses
   pengerjaan sampai rapor jadi, dari Admin hingga Guru, tanpa mengganggu fungsi utama. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { flattenNavigation, navigationForRole } from '../src/data/navigation.js';
import { canonicalRoute, resolveRoute } from '../src/core/router.js';
import { langkahAdmin, langkahGuru } from '../src/services/alur-rapor.js';

const read=p=>readFileSync(new URL(`../${p}`,import.meta.url),'utf8');
const rute=role=>flattenNavigation(role).map(item=>item.route);

test('A. grup menu bernomor berurutan 1, 2, 3, ... untuk Admin dan Guru',()=>{
  for(const role of ['admin','teacher']){
    const nomor=navigationForRole(role).map(g=>g.label.match(/^(\d+)\. /)?.[1]).filter(Boolean).map(Number);
    assert.deepEqual(nomor,nomor.map((_,i)=>i+1),role);
    assert.equal(navigationForRole(role)[0].label,'UTAMA');
  }
});

test('B. urutan menu Guru mengikuti proses: data kelas -> nilai -> olah rapor -> cetak',()=>{
  const r=rute('teacher');const pos=x=>r.indexOf(x);
  const urutan=['student-update','objectives','weights','assessment','attendance','report-input','homeroom-note','promotion-input','print-report','print-ledger'];
  for(let i=1;i<urutan.length;i++)assert.ok(pos(urutan[i-1])<pos(urutan[i]),`${urutan[i-1]} sebelum ${urutan[i]}`);
});

test('C. urutan menu Admin mengikuti proses: data sekolah -> mapel/CP -> akun guru -> dokumen -> pantau',()=>{
  const r=rute('admin');const pos=x=>r.indexOf(x);
  const urutan=['dapodik-pull','reference-school','reference-students','reference-mapping','reference-learning','teacher-assignments','teacher-readiness','reference-branding','assessment-status','transcript-print','backup'];
  for(let i=1;i<urutan.length;i++)assert.ok(pos(urutan[i-1])<pos(urutan[i]),`${urutan[i-1]} sebelum ${urutan[i]}`);
});

test('D. menu ganda Mapping Mapel di Transkrip dihapus; tautan lama tetap sampai ke halaman yang sama',()=>{
  assert.equal(rute('admin').includes('transcript-mapping'),false);
  assert.equal(canonicalRoute('transcript-mapping','admin'),'reference-mapping');
  assert.equal(resolveRoute('transcript-mapping',{role:'admin'}),'reference-mapping');
  /* Halaman yang tersisa memang halaman yang sama. */
  assert.match(read('src/app.js'),/case 'reference-mapping': return renderSubjectMapping\(session\);/);
});

test('E. tidak ada fungsi lain yang hilang: semua route lama (kecuali duplikat) tetap ada',()=>{
  const admin=rute('admin');
  for(const r of ['dashboard','profile','dapodik-service','dapodik-pull','dapodik-push','teacher-assignments','teacher-readiness',
    'reference-school','reference-teachers','reference-students','student-handover','reference-classes','reference-subjects','reference-learning',
    'reference-mapping','reference-branding','reference-report-date','assessment-status','assessment-statistics','admin-progress','admin-progress-graph',
    'transcript-settings','transcript-number-import','transcript-input','transcript-import','transcript-print','lan-server','backup','account-settings','about-updates'])
    assert.ok(admin.includes(r),r);
  assert.equal(admin.length,30);
  /* v1.5.11: + Cek Nilai Rapor dan Cek Deskripsi Rapor (Nilai Tersimpan, seperti Kemendikbud). */
  assert.equal(rute('teacher').length,22,'menu Guru tidak berkurang');
});

const siswa=(o={})=>({categories:{identity:true,religion:true,scores:true,descriptions:true,attendance:true,homeroomNote:true,...o}});

test('E2. v1.4.59: Hak Akses Guru dihapus tanpa memutus login & batas akses Guru',()=>{
  assert.equal(rute('admin').includes('teacher-access'),false);
  assert.equal(resolveRoute('teacher-access',{role:'admin'}),'assessment-status','tautan lama ke Status Penilaian');
  const app=read('src/app.js');
  assert.equal(app.includes("case 'teacher-access'"),false);
  /* Yang membuat Guru bisa login & bekerja tetap ada. */
  assert.match(app,/case 'teacher-assignments': return renderUsers\(session,'assignments'\);/);
  assert.match(app,/case 'teacher-readiness': return renderUsers\(session,'readiness'\);/);
  const users=read('src/pages/users.js');
  assert.match(users,/setTeacherActive/);assert.match(users,/activateTeacherUsage/);
  assert.equal(users.includes('drawAccess'),false);
});

test('F. alur Guru: langkah berikutnya = langkah wajib pertama yang belum selesai',()=>{
  const report={students:[siswa({attendance:false,homeroomNote:false}),siswa({homeroomNote:false})],status:'INCOMPLETE'};
  const l=langkahGuru({report,mapelTanpaCp:[]});
  assert.deepEqual(l.map(x=>x.nomor),l.map((_,i)=>i+1));
  const absensi=l.find(x=>x.id==='absensi');assert.equal(absensi.status,'proses');assert.equal(absensi.persen,50);
  assert.equal(l.find(x=>x.berikutnya).id,'absensi');
  assert.equal(l.find(x=>x.id==='catatan').status,'belum');
  assert.equal(l.find(x=>x.id==='cetak').status,'tunggu');
  assert.equal(l.some(x=>x.id==='kenaikan'),false,'kenaikan kelas hanya di semester Genap');
  assert.ok(langkahGuru({report,genap:true}).some(x=>x.id==='kenaikan'));
});

test('G. alur Guru: CP kosong ditandai; semua lengkap -> cetak siap & menjadi berikutnya',()=>{
  const belumCp=langkahGuru({report:{students:[siswa()],status:'COMPLETE'},mapelTanpaCp:['Matematika']});
  assert.equal(belumCp.find(x=>x.berikutnya).id,'cp');
  assert.match(belumCp.find(x=>x.id==='cp').ket,/Matematika/);
  const lengkap=langkahGuru({report:{students:[siswa()],status:'COMPLETE'},mapelTanpaCp:[]});
  assert.equal(lengkap.find(x=>x.berikutnya).id,'cetak');
  assert.equal(lengkap.find(x=>x.id==='cetak').status,'siap');
  const kosong=langkahGuru({report:{students:[],status:'INCOMPLETE'}});
  assert.equal(kosong.find(x=>x.berikutnya).id,'siswa');
});

test('H. alur Admin mengikuti butir kesiapan; setiap langkah membuka menu yang ada',()=>{
  const items=['school-identity','principal','period','class-teachers','subject-mapping','assessment-settings','students','learning-objectives','teacher-accounts','teacher-assignments']
    .map(id=>({id,done:id!=='students',reason:`alasan ${id}`}));
  const l=langkahAdmin({kesiapan:{items,active:false},persenRapor:0});
  assert.equal(l.find(x=>x.berikutnya).id,'siswa');
  assert.equal(l.find(x=>x.id==='siswa').ket,'alasan students');
  assert.equal(l.find(x=>x.id==='buka').status,'belum');
  for(const role of ['admin','teacher']){
    const ada=new Set(rute(role));
    const langkah=role==='admin'?l:langkahGuru({report:{students:[],status:'INCOMPLETE'}});
    for(const x of langkah)assert.ok(ada.has(x.route),`${role}: ${x.route} ada di menu`);
  }
});

test('I. Dashboard menampilkan panel alur yang bisa diketuk, dan tidak ikut tercetak',()=>{
  const d=read('src/pages/dashboard.js');
  assert.match(d,/data-alur-route="\$\{escapeHtml\(item\.route\)\}"/);
  assert.match(d,/tombol\.onclick=\(\)=>\{location\.hash=tombol\.dataset\.alurRoute;\}/);
  assert.match(read('src/styles/app.css'),/@media print\{\.alur-panel\{display:none!important\}\}/);
  assert.ok(read('sw.js').includes("'./src/services/alur-rapor.js'"));
});
