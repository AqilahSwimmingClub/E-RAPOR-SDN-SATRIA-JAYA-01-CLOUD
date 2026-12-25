import { CLASSES } from '../data/constants.js';
import { dailyAttendanceRecap, semesterAttendanceRecap } from '../services/attendance.js';
import { getAdminAssessmentStatus } from '../services/admin-status.js';
import { getAdminReadiness, mapelTanpaCapaian } from '../services/admin-readiness.js';
import { LABEL_STATUS_ALUR, langkahAdmin, langkahGuru } from '../services/alur-rapor.js';
import { getReportCompleteness } from '../services/documents.js';
import { pemakaianOpsionalKelas } from '../services/completeness.js';
import { statusCetakGuru, statusDokumenAdmin } from '../services/print-settings.js';
import { getAdminProfile, getSchoolMaster, getTeacherProfile } from '../services/master.js';
import { getSubjectMapping } from '../services/storage.js';
import { salamWaktu } from '../services/theme.js';
import { listStudents } from '../services/students.js';
import { rekapGuruMapel } from '../services/dasbor-guru-mapel.js';
import { digitalGauge } from '../ui/digital-gauge.js';
import { icon } from '../ui/icons.js';
import { el, escapeHtml } from '../ui/dom.js';

/* Seluruh angka pada dashboard berasal dari layanan data aplikasi. Tidak ada satu pun deret
   angka karangan: bila datanya belum ada, yang tampil nol beserta keterangan apa adanya. */

const TONES=['cyan','teal','purple','amber'];
/* Garis bantu sumbu Y grafik: skala tetap 0-100 persen, bukan data. */
const AXIS_TICKS=[0,25,50,75,100];

function stat(label,value,iconName,foot,tone){
  return `<article class="dash-stat dash-stat-${tone}"><div class="dash-stat-head"><span class="dash-stat-label">${escapeHtml(label)}</span><span class="dash-stat-icon">${icon(iconName,18)}</span></div><div class="dash-stat-value">${escapeHtml(String(value))}</div><div class="dash-stat-foot">${escapeHtml(foot)}</div></article>`;
}

function categoryProgress(report,key){
  return report.studentCount?Math.round(report.students.filter(row=>row.categories[key]!==false).length/report.studentCount*100):0;
}

/* Grafik area dari deret nilai nyata. Sumbu Y selalu 0-100 supaya perbandingan antar hari
   tidak menyesatkan, dan titik tunggal tetap tergambar sebagai garis datar. */
function sparkArea(points,{labels=[],tone='cyan'}={}){
  const values=points.map(value=>Math.max(0,Math.min(100,Math.round(Number(value)||0))));
  if(!values.length)return '<div class="dash-empty">Belum ada data tersimpan untuk digambarkan.</div>';
  const width=560,height=170,pad=26;
  const span=values.length>1?values.length-1:1;
  const x=index=>pad+(index*(width-pad*2))/span;
  const y=value=>height-pad-(value/100)*(height-pad*2);
  const line=values.map((value,index)=>`${index?'L':'M'}${x(index).toFixed(1)} ${y(value).toFixed(1)}`).join(' ');
  const area=`${line} L${x(values.length-1).toFixed(1)} ${height-pad} L${x(0).toFixed(1)} ${height-pad} Z`;
  const grid=AXIS_TICKS.map(value=>`<line class="dash-grid" x1="${pad}" x2="${width-pad}" y1="${y(value).toFixed(1)}" y2="${y(value).toFixed(1)}"/><text class="dash-axis" x="${pad-8}" y="${(y(value)+4).toFixed(1)}" text-anchor="end">${value}</text>`).join('');
  const dots=values.map((value,index)=>`<circle class="dash-dot" cx="${x(index).toFixed(1)}" cy="${y(value).toFixed(1)}" r="3.5"><title>${escapeHtml(labels[index]||'')}: ${value}%</title></circle>`).join('');
  const ticks=values.map((value,index)=>labels[index]&&(values.length<=8||index===0||index===values.length-1||index%Math.ceil(values.length/6)===0)?`<text class="dash-axis" x="${x(index).toFixed(1)}" y="${height-6}" text-anchor="middle">${escapeHtml(labels[index])}</text>`:'').join('');
  return `<svg class="dash-chart dash-chart-${escapeHtml(tone)}" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" role="img" aria-label="Grafik tren"><defs><linearGradient id="dashFill-${tone}" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" class="dash-fill-top"/><stop offset="100%" class="dash-fill-bottom"/></linearGradient></defs>${grid}<path class="dash-area" d="${area}" fill="url(#dashFill-${tone})"/><path class="dash-line" d="${line}"/>${dots}${ticks}</svg>`;
}

/* Grafik batang horizontal untuk daftar bernama, misalnya kelengkapan rapor tiap rombel. */
function barChart(rows,{tone='cyan'}={}){
  if(!rows.length)return '<div class="dash-empty">Belum ada data tersimpan untuk digambarkan.</div>';
  return `<div class="dash-bars dash-bars-${escapeHtml(tone)}">${rows.map(row=>{
    const value=Math.max(0,Math.min(100,Math.round(Number(row.value)||0)));
    return `<div class="dash-bar-row"><span class="dash-bar-name">${escapeHtml(row.name)}</span><span class="dash-bar-track"><span class="dash-bar-fill" style="width:${value}%"></span></span><span class="dash-bar-value">${value}%</span></div>`;
  }).join('')}</div>`;
}

function donut(parts){
  const total=parts.reduce((sum,part)=>sum+part.value,0);
  if(!total)return '<div class="dash-empty">Belum ada rekap kehadiran tersimpan.</div>';
  let offset=0;
  const segments=parts.map(part=>{
    const share=part.value/total*100;
    const dash=`${share.toFixed(2)} ${(100-share).toFixed(2)}`;
    const circle=`<circle class="dash-donut-seg dash-donut-${part.tone}" cx="21" cy="21" r="15.9155" stroke-dasharray="${dash}" stroke-dashoffset="${(100-offset).toFixed(2)}"><title>${escapeHtml(part.name)}: ${part.value}</title></circle>`;
    offset+=share;
    return circle;
  }).join('');
  return `<div class="dash-donut-wrap"><svg class="dash-donut" viewBox="0 0 42 42" role="img" aria-label="Rekap kehadiran"><circle class="dash-donut-track" cx="21" cy="21" r="15.9155"/>${segments}<text class="dash-donut-total" x="21" y="20.5" text-anchor="middle">${total}</text><text class="dash-donut-cap" x="21" y="25" text-anchor="middle">catatan</text></svg><ul class="dash-legend">${parts.map(part=>`<li><i class="dash-dot-${part.tone}"></i>${escapeHtml(part.name)}<b>${part.value}</b></li>`).join('')}</ul></div>`;
}

/* RINCIAN KERJA UTAMA (v1.5.11), seperti dasbor e-Rapor Kemendikbud: tabel No · Jenis Kegiatan ·
   Status Pekerjaan · Progress, lalu satu batang "Progres Kerja Utama". Isinya langkah yang sama
   dengan Alur Pengerjaan Rapor, sehingga statusnya selalu sama dengan panel itu. */
const STATUS_KERJA=Object.freeze({selesai:'Sudah dikerjakan',siap:'Sudah dikerjakan',proses:'Sedang dikerjakan',belum:'Belum dikerjakan',tunggu:'Belum dikerjakan',opsional:'Opsional',info:'Periksa'});
export function rincianKerjaUtama(langkah){
  const baris=langkah.map((item,index)=>{
    const progres=item.status==='selesai'||item.status==='siap'?100:item.status==='proses'?item.persen||0:0;
    return {no:index+1,judul:item.judul,route:item.route,status:item.status,label:STATUS_KERJA[item.status]||'',progres,dihitung:!['opsional','info'].includes(item.status)&&!item.opsional};
  });
  const dihitung=baris.filter(item=>item.dihitung);
  const total=dihitung.length?Math.round(dihitung.reduce((jumlah,item)=>jumlah+item.progres,0)/dihitung.length):0;
  return {baris,total};
}
function panelRincianKerja(langkah,isAdmin){
  const {baris,total}=rincianKerjaUtama(langkah);
  const peran=isAdmin?'Administrator':'Guru dan Wali Kelas';
  return `<article class="dash-panel rincian-kerja-panel" data-rincian-kerja><div class="dash-panel-head"><div><h3>Rincian Kerja Utama ${peran}</h3><p>Progres Kerja Utama ${peran}: <strong>${total}%</strong></p></div><span class="dash-chip">${total}%</span></div><div class="bar rincian-kerja-total"><span style="width:${total}%"></span></div><div class="table-scroll"><table class="data-table rincian-kerja-table"><thead><tr><th>No</th><th>Jenis Kegiatan ${peran}</th><th>Status Pekerjaan</th><th>Progress</th></tr></thead><tbody>${baris.map(item=>`<tr data-alur-route="${escapeHtml(item.route)}"><td>${item.no}</td><td>${escapeHtml(item.judul)}</td><td><span class="badge ${item.progres>=100?'badge-active':item.dihitung?'badge-inactive':''}">${escapeHtml(item.label)}</span></td><td>${item.dihitung?`<div class="bar"><span style="width:${item.progres}%"></span></div><small>${item.progres}%</small>`:'<small class="muted">—</small>'}</td></tr>`).join('')}</tbody></table></div></article>`;
}

/* Panel Alur Pengerjaan Rapor (v1.4.58): langkah bernomor sesuai urutan menu, dengan status dari
   data tersimpan. Setiap langkah adalah tombol yang membuka menunya. */
function panelAlur(langkah,isAdmin){
  /* Langkah opsional yang sudah dipakai tampil hijau tetapi tidak ikut hitungan wajib. */
  const selesai=langkah.filter(item=>item.status==='selesai'&&!item.opsional).length;
  const wajib=langkah.filter(item=>!['opsional','info'].includes(item.status)&&!item.opsional).length;
  const isi=langkah.map(item=>`<button type="button" class="alur-item alur-${item.status}${item.berikutnya?' is-next':''}" data-alur-route="${escapeHtml(item.route)}">
      <span class="alur-nomor">${item.status==='selesai'?icon('check',15):item.nomor}</span>
      <span class="alur-teks"><strong>${escapeHtml(item.judul)}</strong><small>${escapeHtml(item.ket)}</small></span>
      <span class="alur-status">${item.berikutnya?'Kerjakan sekarang':escapeHtml(item.status==='proses'?`${item.persen}%`:LABEL_STATUS_ALUR[item.status]||'')}</span>
    </button>`).join('');
  return `<article class="dash-panel alur-panel" data-alur-rapor><div class="dash-panel-head"><div><h3>Alur Pengerjaan Rapor</h3><p>${isAdmin?'Persiapan sekolah oleh Admin':'Pekerjaan wali kelas'}, berurutan dari atas sesuai nomor menu di samping. Ketuk satu langkah untuk membukanya.</p></div><span class="dash-chip">${selesai}/${wajib} selesai</span></div><div class="alur-daftar" style="--baris:${Math.ceil(langkah.length/2)}">${isi}</div></article>`;
}

function panel(title,subtitle,body,extra=''){
  return `<article class="dash-panel"><div class="dash-panel-head"><div><h3>${escapeHtml(title)}</h3><p>${escapeHtml(subtitle)}</p></div>${extra}</div>${body}</article>`;
}

/* Dasbor akun Guru Mapel (v1.5.13), seperti dasbor guru bidang e-Rapor Kemendikbud: sapaan,
   Rekap Data, lalu Status Kerja Guru dengan dua pekerjaan utama. Absensi, catatan wali kelas, dan
   kelengkapan rapor kelas tidak ditampilkan karena bukan pekerjaan guru mapel. */
function renderDashboardGuruMapel(session){
  const school=getSchoolMaster();const rekap=rekapGuruMapel(session);const nama=session.profile?.name||session.displayName||'Guru Mapel';
  const kartu=[['Rombel',rekap.rombel,'school',TONES[0]],['Siswa',rekap.siswa,'users',TONES[1]],['Mapel',rekap.mapel,'book',TONES[2]],['Pembelajaran',rekap.pembelajaran,'target',TONES[3]]]
    .map(([label,nilai,ikon,tone])=>stat(label,nilai,ikon,label==='Pembelajaran'?'Mapel × rombel yang diampu':label==='Rombel'?'Pilih Kelas di atas untuk berpindah':'Pada semester aktif',tone)).join('');
  const baris=rekap.kerja.map(item=>`<tr data-alur-route="${escapeHtml(item.route)}"><td>${item.no}</td><td>${escapeHtml(item.judul)}</td><td><span class="badge ${item.sudah?'badge-active':'badge-inactive'}">${item.sudah?'Sudah dikerjakan':'Belum dikerjakan'}</span></td><td><div class="bar"><span style="width:${Math.min(100,item.progres)}%"></span></div><small>${item.progres}%</small></td></tr>`).join('');
  const root=el(`<div class="dash dash-guru-mapel">
    <section class="card dash-selamat" data-selamat-guru-mapel><div class="dash-selamat-ikon">${icon('shield',22)}</div><div><h3>Selamat Datang di Halaman Guru Mapel, Aplikasi e-Rapor</h3><p>Anda sedang login sebagai Guru Mapel (${escapeHtml(nama)}) pada ${escapeHtml(school.name||'sekolah')}, Semester ${escapeHtml(session.semester)}.</p></div></section>
    <section class="dash-panel-grid dash-panel-grid-wide"><article class="dash-panel"><div class="dash-panel-head"><div><h3>Rekap Data</h3><p>Rombel dan mapel yang ditugaskan Admin kepada Anda.</p></div></div><div class="dash-stat-grid">${kartu}</div></article></section>
    <section class="dash-panel-grid dash-panel-grid-wide"><article class="dash-panel rincian-kerja-panel" data-rincian-kerja><div class="dash-panel-head"><div><h3>Status Kerja Guru Mapel</h3><p>Rincian Kerja Utama Guru Mapel. Ketuk satu baris untuk membuka menunya.</p></div><span class="dash-chip">${rekap.total}%</span></div><div class="table-scroll"><table class="data-table rincian-kerja-table"><thead><tr><th>No</th><th>Jenis Kegiatan Guru Mapel</th><th>Status Pekerjaan</th><th>Progress</th></tr></thead><tbody>${baris}</tbody></table></div><p class="rincian-kerja-label">Progres Kerja Utama Guru Mapel: <strong>${rekap.total}%</strong></p><div class="bar rincian-kerja-total"><span style="width:${Math.min(100,rekap.total)}%"></span></div></article></section>
  </div>`);
  root.querySelectorAll('[data-alur-route]').forEach(tombol=>{tombol.onclick=()=>{location.hash=tombol.dataset.alurRoute;};});
  return root;
}

export function renderDashboard(session){
  if(session?.guruMapel===true)return renderDashboardGuruMapel(session);
  const isAdmin=session.role==='admin';
  const school=getSchoolMaster();
  const profile=isAdmin?getAdminProfile():session.guruMapel?session.profile:getTeacherProfile(session.classId);
  const activeSubjects=getSubjectMapping(session).filter(subject=>subject.active).length;
  const students=listStudents(session,{classId:isAdmin?'ALL':session.classId});
  const today=new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,10);

  const adminStatus=isAdmin?getAdminAssessmentStatus(session):null;
  const report=isAdmin?null:getReportCompleteness(session);
  const daily=isAdmin?null:dailyAttendanceRecap(session,today,{classId:session.classId});
  const recap=isAdmin?null:semesterAttendanceRecap(session,{classId:session.classId});
  const attendancePercentage=daily?.saved&&students.length?Math.round(daily.totals.Hadir/students.length*100):0;
  const reportPercentage=isAdmin?adminStatus.reportPercentage:report.overallPercentage;

  const stats=isAdmin
    ?[stat('Jumlah Rombel',CLASSES.length,'school','Kelas 1A sampai 6D',TONES[0]),
      stat('Data Siswa',adminStatus.totalStudents,'users','Semester aktif',TONES[1]),
      stat('Rombel Lengkap',`${adminStatus.completeClasses}/${adminStatus.classCount}`,'check-circle',`${adminStatus.incompleteClasses} rombel belum lengkap`,TONES[2]),
      stat('Mata Pelajaran',activeSubjects,'book','Mengikuti mapping aktif',TONES[3])]
    :[stat('Rombel Aktif',session.classId,'school',session.semester,TONES[0]),
      stat('Jumlah Siswa',students.length,'users',students.length?'Data siswa tersimpan':'Belum ada data siswa',TONES[1]),
      stat('Kehadiran Hari Ini',daily?.saved?`${attendancePercentage}%`:'—','calendar',daily?.saved?`${daily.totals.Hadir} dari ${students.length} siswa`:'Absensi hari ini belum diisi',TONES[2]),
      stat('Kelengkapan Rapor',`${reportPercentage}%`,'check-circle',`${report.completeStudents} dari ${report.studentCount} siswa lengkap`,TONES[3])];

  const gauges=isAdmin
    ?[digitalGauge(adminStatus.scorePercentage,{label:'Nilai',caption:`${adminStatus.classCount} rombel`}),
      digitalGauge(adminStatus.descriptionPercentage,{label:'Deskripsi',tone:'blue',caption:`${adminStatus.classCount} rombel`}),
      digitalGauge(adminStatus.reportPercentage,{label:'Kelengkapan',tone:'green',caption:'Seluruh kelas'})]
    :[digitalGauge(attendancePercentage,{label:'Hadir Hari Ini',tone:'blue',caption:daily?.saved?'Absensi tersimpan':'Belum tersimpan'}),
      digitalGauge(reportPercentage,{label:'Rapor Lengkap',tone:'green',caption:`Kelas ${session.classId}`})];

  /* Admin: kelengkapan rapor tiap rombel, langsung dari ringkasan penilaian. */
  const classRows=isAdmin?adminStatus.classes.map(item=>({name:`Kelas ${item.classId}`,value:item.reportPercentage})):[];
  const gradeSeries=isAdmin
    ?[...new Set(CLASSES.map(classId=>Number.parseInt(classId,10)))].sort((a,b)=>a-b).map(grade=>{
        const anggota=adminStatus.classes.filter(item=>Number.parseInt(item.classId,10)===grade);
        const total=anggota.reduce((sum,item)=>sum+item.reportTotalItems,0);
        const selesai=anggota.reduce((sum,item)=>sum+item.reportCompletedItems,0);
        return {label:`Kelas ${grade}`,value:total?Math.round(selesai/total*100):0};
      })
    :[];

  /* Guru: tren kehadiran harian dihitung dari tanggal absensi yang benar-benar tersimpan. */
  const attendanceSeries=isAdmin?[]:recap.dates.map(date=>{
    const harian=dailyAttendanceRecap(session,date,{classId:session.classId});
    const jumlah=harian.total||students.length;
    return {label:date.slice(8),value:jumlah?Math.round(harian.totals.Hadir/jumlah*100):0};
  });
  const categoryRows=isAdmin?[]:['scores','descriptions','attendance','extracurricular','homeroomNote',...(String(session.semester).startsWith('Genap ')?['finalStatus']:[])]
    .map(key=>({name:{scores:'Nilai',descriptions:'Deskripsi',attendance:'Absensi',extracurricular:'Ekskul',homeroomNote:'Catatan',finalStatus:'Status Akhir'}[key],value:categoryProgress(report,key)}));

  const chartPanel=isAdmin
    ?panel('Kelengkapan Rapor per Tingkat','Persentase butir rapor yang sudah terisi pada setiap tingkat kelas.',sparkArea(gradeSeries.map(item=>item.value),{labels:gradeSeries.map(item=>item.label),tone:'cyan'}))
    :panel('Tren Kehadiran Kelas','Persentase siswa hadir pada setiap hari absensi yang tersimpan.',sparkArea(attendanceSeries.map(item=>item.value),{labels:attendanceSeries.map(item=>item.label),tone:'cyan'}),`<span class="dash-chip">${recap.daysRecorded} hari tercatat</span>`);

  const listPanel=isAdmin
    ?panel('Progres Rapor per Rombel','Diurutkan sesuai daftar rombel 1A sampai 6D.',barChart(classRows,{tone:'teal'}))
    :panel('Status Kelengkapan Kelas','Dihitung dari data kelengkapan rapor yang tersimpan.',barChart(categoryRows,{tone:'teal'}));

  const sidePanel=isAdmin
    ?panel('Data Master Aktif','Identitas yang dipakai seluruh dokumen.',`<div class="dash-list"><div class="dash-list-item"><strong>${escapeHtml(school.name)}</strong><span>Kepala Sekolah: ${escapeHtml(school.principalName||'belum diisi')}</span></div><div class="dash-list-item"><strong>${escapeHtml(profile.name)}</strong><span>Administrator · NIP ${escapeHtml(profile.nip||'belum diisi')}</span></div><div class="dash-list-item"><strong>${escapeHtml(adminStatus.academicYear)}</strong><span>${escapeHtml(adminStatus.semester)}</span></div></div>`)
    :panel('Rekap Kehadiran Semester','Seluruh catatan absensi yang tersimpan pada semester ini.',donut([
        {name:'Hadir',value:recap.totals.Hadir,tone:'cyan'},
        {name:'Sakit',value:recap.totals.Sakit,tone:'teal'},
        {name:'Izin',value:recap.totals.Izin,tone:'purple'},
        {name:'Alpa',value:recap.totals.Alpa,tone:'amber'}
      ]));

  const langkah=isAdmin
    ?langkahAdmin({kesiapan:getAdminReadiness(session),persenRapor:adminStatus.reportPercentage,dokumen:statusDokumenAdmin(session)})
    :langkahGuru({report,mapelTanpaCp:mapelTanpaCapaian(session),genap:String(session.semester).startsWith('Genap '),cetak:statusCetakGuru(session),opsional:pemakaianOpsionalKelas(session)});

  /* Pita gambar tema (v1.4.27): tersembunyi pada tampilan bawaan, tampil hanya saat tema
     bergambar aktif. Murni gambar tanpa teks, jadi tidak ada tulisan yang bisa tenggelam. */
  /* Tombol "Lanjutkan" di spanduk sapaan (gaya Pastel Ceria) = langkah alur berikutnya. */
  const lanjut=langkah.find(item=>item.berikutnya)||null;
  /* Tanggal hari ini untuk spanduk sapaan (v1.4.68); dihitung sekali saat dashboard dibuka. */
  const tanggalHariIni=new Date().toLocaleDateString('id-ID',{weekday:'long',day:'numeric',month:'long',year:'numeric'});
  /* Gaya Dashboard (v1.4.60): setiap bagian diberi penanda dash-bagian-* supaya gaya pilihan
     guru dapat MENYUSUN ULANG bagian lewat CSS (order) tanpa kode tambahan. Sapaan .dash-sapa
     hanya tampil pada gaya Sapaan; teks salamnya dihitung sekali saat dashboard dibuka (tanpa
     pewaktu, supaya ringan). Tidak ada gambar baru dan tidak ada animasi di dashboard.
     .dash-isi (v1.4.61) membungkus isi dashboard; biasanya display:contents (tidak berpengaruh),
     pada gaya Panggung Kaca menjadi bingkai kaca gelap di atas gambar tema. */
  const root=el(`<div class="dash">
    <div class="dash-sampul dash-bagian-sampul">
      <div class="tema-pita" aria-hidden="true"></div>
      <div class="dash-sapa"><span class="dash-sapa-tanggal">${icon('calendar',14)} ${escapeHtml(tanggalHariIni)}</span><span class="dash-sapa-salam">${escapeHtml(salamWaktu())},</span><strong class="dash-sapa-nama">${escapeHtml(profile.name)}</strong><span class="dash-sapa-ket">${escapeHtml(school.name)}${isAdmin?'':` · Wali Kelas ${escapeHtml(session.classId)}`}</span><span class="dash-sapa-info"><span class="dash-sapa-chip">${icon('clipboard',14)} ${escapeHtml(session.semester)}</span><span class="dash-sapa-chip">${icon(isAdmin?'settings':'users',14)} ${isAdmin?'Administrator':`Kelas ${escapeHtml(session.classId)} · ${students.length} siswa`}</span></span>${lanjut?`<button type="button" class="btn btn-primary dash-sapa-aksi" data-alur-route="${escapeHtml(lanjut.route)}">${icon('activity',17)} Lanjutkan: ${escapeHtml(lanjut.judul)}</button>`:''}</div>
    </div>
    <div class="dash-isi">
    <section class="dash-hero dash-bagian-hero">
      <div class="dash-hero-text">
        <span class="dash-chip">${escapeHtml(session.semester)}</span>
        <h1>Dashboard ${escapeHtml(profile.name)}</h1>
        <p>${escapeHtml(school.name)}${isAdmin?'':` · Wali Kelas ${escapeHtml(session.classId)}`}</p>
        <div class="dash-ringkas"><h2>Ringkasan Hari Ini</h2><p>${isAdmin?'Progres nilai, deskripsi, dan kelengkapan rapor seluruh rombel.':`Kehadiran hari ini dan kelengkapan rapor Kelas ${escapeHtml(session.classId)}.`}</p></div>
      </div>
      <div class="dash-hero-gauges">${gauges.join('')}</div>
    </section>
    <section class="dash-panel-grid dash-panel-grid-wide dash-bagian-alur">${panelAlur(langkah,isAdmin)}</section>
    <section class="dash-panel-grid dash-panel-grid-wide dash-bagian-rincian">${panelRincianKerja(langkah,isAdmin)}</section>
    <section class="dash-stat-grid dash-bagian-angka">${stats.join('')}</section>
    <section class="dash-panel-grid dash-bagian-grafik">${chartPanel}${listPanel}</section>
    <section class="dash-panel-grid dash-panel-grid-wide dash-bagian-samping">${sidePanel}</section>
    <p class="dash-kutip" aria-hidden="true">Mendidik dengan Hati, Menilai dengan Teliti</p>
    </div>
  </div>`);
  root.querySelectorAll('[data-alur-route]').forEach(tombol=>{tombol.onclick=()=>{location.hash=tombol.dataset.alurRoute;};});
  return root;
}
