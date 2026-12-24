import { ASSESSMENT_TYPES, MID_SUMMATIVE_TYPE, SCOPE_SUMMATIVE_PARTS, SCOPE_SUMMATIVE_TYPE, getAssessmentSettings, getAssessmentSheet, saveAssessmentScores, scopeSummativeAverage, sumatifTengahDipakai } from './assessment.js';
import { createTemplateWorkbookBytes, readWorkbookRows, SEL_RUMUS_TANPA_NILAI } from './excel.js';
import { listStudents } from './students.js';
import { requireActiveSubject } from './subjects.js';

/* Template Nilai dibuat sama seperti Template Data Siswa: berkas unduhan sudah berisi seluruh
   siswa rombel aktif beserta nilai yang tersimpan, sehingga guru tinggal mengisi sel kosong
   lalu mengimpornya kembali. Baris informasi di atas header mengunci berkas pada tahun
   pelajaran, semester, rombel, dan mata pelajaran yang sedang dibuka supaya template mapel
   lain tidak bisa masuk ke mapel yang salah. */
export const ASSESSMENT_IDENTITY_HEADERS=['NIS','NISN','Nama'];
export const ASSESSMENT_ID_HEADER='ID Sistem (jangan diubah)';
/* Kolom nilai mengikuti Daftar Nilai kertas: Sumatif Lingkup Materi dipecah menjadi satu kolom
   per bab (LM1-LM5). Rata-rata lingkup yang terisi menjadi nilai komponen tersebut. */
/* Kolom Sumatif Tengah Semester (opsional) hanya muncul di template mapel yang memakainya, jadi
   template sekolah yang tidak mengadakan STS tetap sama persis seperti sebelumnya. Berkas yang
   memuat kolom itu tetap dikenali saat diimpor. */
const jenisTemplate=denganSts=>ASSESSMENT_TYPES.filter(type=>!type.opsional||denganSts);
const headerNilai=denganSts=>jenisTemplate(denganSts).flatMap(type=>type.id===SCOPE_SUMMATIVE_TYPE
  ?SCOPE_SUMMATIVE_PARTS.map(part=>`Sumatif ${part.label}`)
  :[type.label]);
export const ASSESSMENT_SCORE_HEADERS=headerNilai(false);
export const ASSESSMENT_HEADERS=[...ASSESSMENT_IDENTITY_HEADERS,...ASSESSMENT_SCORE_HEADERS,ASSESSMENT_ID_HEADER];
export const ASSESSMENT_HEADERS_STS=[...ASSESSMENT_IDENTITY_HEADERS,...headerNilai(true),ASSESSMENT_ID_HEADER];
const INFO_LABEL='Tahun Pelajaran';

function normalize(value){return String(value??'').trim();}
function headerKey(value){return normalize(value).toLowerCase().replace(/[_.-]+/g,' ').replace(/\s+/g,' ');}
function kunciNomor(value){return normalize(value).replace(/\s+/g,'').toUpperCase();}
const TYPE_BY_HEADER=new Map(ASSESSMENT_TYPES.map(type=>[headerKey(type.label),type.id]));
/* Kolom lingkup materi dikenali dari "Sumatif LM1" maupun penulisan singkat "LM1". */
const PART_BY_HEADER=new Map();
SCOPE_SUMMATIVE_PARTS.forEach(part=>{
  [`sumatif ${part.label}`,part.label,`sumatif lingkup materi ${part.label}`,`${part.label} sumatif`].forEach(nama=>PART_BY_HEADER.set(headerKey(nama),part.id));
});
/* Penulisan pendek yang lazim dipakai guru tetap dikenali. */
[['formatif','formative'],['harian','daily'],['penilaian harian','daily'],['kehadiran','daily'],['nilai kehadiran','daily'],['praktik','practice'],['sumatif lingkup materi','scopeSummative'],['sumatif lingkup','scopeSummative'],['sumatif tengah semester','midSummative'],['sumatif tengah','midSummative'],['sts','midSummative'],['pts','midSummative'],['sumatif akhir','semesterSummative'],['sumatif akhir semester','semesterSummative']]
  .forEach(([label,id])=>TYPE_BY_HEADER.set(label,id));

function infoRow(session,subject){
  return [`${INFO_LABEL}: ${session.academicYear}`,`Semester: ${session.semester}`,`Rombel: ${session.classId}`,`Mapel: ${subject.name}`,`Mapel ID: ${subject.id}`];
}

function sheetsOf(session,subjectId){
  return new Map(ASSESSMENT_TYPES.map(type=>[type.id,new Map(getAssessmentSheet(session,subjectId,type.id).rows.map(row=>[row.studentId,row.score]))]));
}
function scopePartsOf(session,subjectId){
  return new Map(getAssessmentSheet(session,subjectId,SCOPE_SUMMATIVE_TYPE).rows.map(row=>[row.studentId,row.parts||{}]));
}

export function assessmentTemplateWorkbook(session,subjectId){
  const subject=requireActiveSubject(session,subjectId);
  const students=listStudents(session,{classId:session.classId});
  const nilai=sheetsOf(session,subjectId);
  const lingkup=scopePartsOf(session,subjectId);
  const denganSts=sumatifTengahDipakai(getAssessmentSettings(session,subjectId),[...nilai.get(MID_SUMMATIVE_TYPE).values()].some(v=>v!==null&&v!==undefined));
  const rows=students.map(student=>[
    student.nis,student.nisn,student.name,
    ...jenisTemplate(denganSts).flatMap(type=>{
      if(type.id===SCOPE_SUMMATIVE_TYPE){
        const parts=lingkup.get(student.id)||{};
        return SCOPE_SUMMATIVE_PARTS.map(part=>parts[part.id]??'');
      }
      const score=nilai.get(type.id).get(student.id);
      return [score===null||score===undefined?'':score];
    }),
    student.id,
  ]);
  /* v1.5.43: template berformat. Baris keterangan memuat informasi pengunci berkas (tahun,
     semester, rombel, mapel) dengan pemisah " | " seperti dulu, lalu petunjuk pengisian. */
  const kepala=denganSts?ASSESSMENT_HEADERS_STS:ASSESSMENT_HEADERS;
  const kolom=kepala.map((judul,i)=>{
    if(i===0)return {judul,lebar:13,teks:true};
    if(i===1)return {judul,lebar:15,teks:true};
    if(i===2)return {judul,lebar:32};
    if(judul===ASSESSMENT_ID_HEADER)return {judul,lebar:20,tersembunyi:true};
    return {judul,lebar:/^Sumatif LM/i.test(judul)?10:13,isian:true,angka:{min:0,max:100}};
  });
  return createTemplateWorkbookBytes({
    nama:'Nilai',
    judul:`FORMAT IMPORT NILAI PENILAIAN ${String(subject.name).toUpperCase().replace(/,/g,'')} - KELAS ${session.classId}`,
    keterangan:`${infoRow(session,subject).join(' | ')} | Isi nilai 0-100 pada kolom kuning. Sel kosong tidak mengubah nilai lama. Jangan mengubah kolom tersembunyi ID Sistem.`,
    tinggiKepala:44,bekuKolom:3,lanskap:true,kolom,baris:rows
  });
}

export function assessmentTemplateFilename(session,subjectId){
  const subject=requireActiveSubject(session,subjectId);
  const bersih=value=>String(value||'').trim().replace(/[^a-zA-Z0-9]+/g,'-').replace(/^-|-$/g,'').toUpperCase();
  return `TEMPLATE-NILAI-${bersih(session.classId)}-${bersih(subject.name)}-${bersih(String(session.semester).split(' ')[0])}-${bersih(session.academicYear)}.xlsx`;
}

/* Baris informasi dibaca dari semua baris di atas kepala tabel: berkas lama menaruhnya di baris 1,
   template berformat (v1.5.43) menaruhnya di baris keterangan (baris 2). */
function bacaInfo(rows){
  const kepala=cariHeader(rows);
  const gabungan=(kepala>0?rows.slice(0,kepala):rows.slice(0,1)).flat().map(normalize).join(' | ');
  const ambil=label=>{const cocok=new RegExp(`${label}\\s*:\\s*([^|]+)`,'i').exec(gabungan);return cocok?cocok[1].trim():'';};
  return {academicYear:ambil('Tahun Pelajaran'),semester:ambil('Semester'),classId:ambil('Rombel'),subjectId:ambil('Mapel ID'),ada:Boolean(gabungan.trim())};
}

function cariHeader(rows){
  return rows.findIndex(row=>{
    const kunci=row.map(headerKey);
    return kunci.includes('nis')&&kunci.includes('nama')&&kunci.some(item=>TYPE_BY_HEADER.has(item)||PART_BY_HEADER.has(item));
  });
}

function bacaNilai(value){
  /* v1.5.19: rumus tanpa hasil (mis. nilai disalin dari berkas lain) tidak lagi terbaca kosong. */
  if(value===SEL_RUMUS_TANPA_NILAI)return {score:null,error:'berupa rumus yang tidak menghasilkan angka. Tempel sebagai nilai saja lalu upload ulang.'};
  const teks=normalize(value);
  if(teks==='')return {score:null,error:null};
  const angka=Number(teks.replace(',','.'));
  if(!Number.isFinite(angka))return {score:null,error:`Nilai "${teks}" bukan angka.`};
  if(angka<0||angka>100)return {score:null,error:`Nilai ${angka} di luar rentang 0 sampai 100.`};
  return {score:Number(angka.toFixed(2)),error:null};
}

/* Siswa dicocokkan dengan ID sistem lebih dulu, lalu NISN, lalu NIS. Nomor kosong tidak pernah
   dipakai mencocokkan sehingga nilai siswa tidak mungkin masuk ke siswa lain, dan siswa yang
   belum punya NIS tetap dapat menerima nilai. */
export function matchAssessmentStudent(raw,students){
  const id=normalize(raw.studentId);
  if(id){const cocok=students.find(item=>item.id===id);if(cocok)return cocok;}
  const nisn=kunciNomor(raw.nisn);
  if(nisn){const cocok=students.find(item=>kunciNomor(item.nisn)===nisn);if(cocok)return cocok;}
  const nis=kunciNomor(raw.nis);
  if(nis){const cocok=students.find(item=>kunciNomor(item.nis)===nis);if(cocok)return cocok;}
  return null;
}

export function previewAssessmentImport(session,subjectId,data){
  const subject=requireActiveSubject(session,subjectId);
  const rows=Array.isArray(data)?data:readWorkbookRows(data,{tandaiRumus:true});
  if(!rows.length)throw new Error('Berkas nilai kosong.');
  const info=bacaInfo(rows);
  if(info.ada){
    if(info.subjectId&&info.subjectId!==subjectId)throw new Error(`Berkas ini milik mata pelajaran ${info.subjectId}, bukan ${subjectId}. Pilih mapel yang sesuai lalu ulangi.`);
    if(info.classId&&info.classId.toUpperCase()!==String(session.classId).toUpperCase())throw new Error(`Berkas ini milik rombel ${info.classId}, bukan ${session.classId}.`);
    if(info.academicYear&&info.academicYear!==session.academicYear)throw new Error(`Berkas ini milik tahun pelajaran ${info.academicYear}.`);
    if(info.semester&&info.semester!==session.semester)throw new Error(`Berkas ini milik ${info.semester}.`);
  }
  const headerIndex=cariHeader(rows);
  if(headerIndex<0)throw new Error('Baris header template nilai tidak ditemukan. Unduh Template Nilai lalu isi berkas itu.');
  const headers=rows[headerIndex].map(headerKey);
  const kolom={nis:headers.indexOf('nis'),nisn:headers.indexOf('nisn'),name:headers.indexOf('nama'),
    studentId:headers.findIndex(item=>item.startsWith('id sistem'))};
  const komponen=ASSESSMENT_TYPES.map(type=>({type,column:headers.findIndex(item=>TYPE_BY_HEADER.get(item)===type.id)})).filter(item=>item.column>=0);
  /* Kolom Lingkup Materi dibaca terpisah lalu dirata-ratakan menjadi nilai komponen. */
  const kolomLingkup=SCOPE_SUMMATIVE_PARTS.map(part=>({part,column:headers.findIndex(item=>PART_BY_HEADER.get(item)===part.id)})).filter(item=>item.column>=0);
  if(!komponen.length&&!kolomLingkup.length)throw new Error('Tidak ada kolom komponen penilaian pada berkas.');
  const students=listStudents(session,{classId:session.classId});
  const sebelum=sheetsOf(session,subjectId);
  const dipakai=new Set();
  const daftar=rows.slice(headerIndex+1).filter(row=>row.some(cell=>normalize(cell)!=='')).map((cells,index)=>{
    const ambil=column=>column>=0?cells[column]:'';
    const raw={nis:normalize(ambil(kolom.nis)),nisn:normalize(ambil(kolom.nisn)),name:normalize(ambil(kolom.name)),studentId:normalize(ambil(kolom.studentId))};
    const errors=[];
    const student=matchAssessmentStudent(raw,students);
    if(!student)errors.push(`Siswa ${raw.name||raw.nis||raw.nisn||'tanpa identitas'} tidak ditemukan pada rombel ${session.classId}.`);
    else if(dipakai.has(student.id))errors.push('Siswa muncul lebih dari satu kali pada berkas.');
    if(student)dipakai.add(student.id);
    const scores={};const parts={};let terisi=0,baru=0,diperbarui=0;
    const catat=(id,label,score)=>{
      scores[id]=score;
      if(score===null)return;
      terisi+=1;
      const lama=student?sebelum.get(id).get(student.id)??null:null;
      if(lama===null)baru+=1;else if(lama!==score)diperbarui+=1;
    };
    komponen.forEach(({type,column})=>{
      const {score,error}=bacaNilai(cells[column]);
      if(error){errors.push(`${type.label}: ${error}`);return;}
      catat(type.id,type.label,score);
    });
    if(kolomLingkup.length){
      let adaIsi=false;
      kolomLingkup.forEach(({part,column})=>{
        const {score,error}=bacaNilai(cells[column]);
        if(error){errors.push(`Sumatif ${part.label}: ${error}`);return;}
        parts[part.id]=score;
        if(score!==null)adaIsi=true;
      });
      catat(SCOPE_SUMMATIVE_TYPE,'Sumatif Lingkup Materi',adaIsi?scopeSummativeAverage(parts):null);
    }
    return {rowNumber:headerIndex+index+2,studentId:student?.id||null,studentName:student?.name||raw.name||'—',
      nis:raw.nis,nisn:raw.nisn,scores,parts,filledCount:terisi,newCount:baru,updatedCount:diperbarui,
      valid:errors.length===0,errors:[...new Set(errors)]};
  });
  const invalidCount=daftar.filter(row=>!row.valid).length;
  const valid=daftar.filter(row=>row.valid);
  return {sourceRows:rows,subjectId,subjectName:subject.name,classId:session.classId,semester:session.semester,academicYear:session.academicYear,
    components:[...komponen.map(item=>item.type.id),...(kolomLingkup.length?[SCOPE_SUMMATIVE_TYPE]:[])],
    scopeParts:kolomLingkup.map(item=>item.part.id),rows:daftar,studentCount:students.length,
    validCount:daftar.length-invalidCount,invalidCount,
    newScoreCount:valid.reduce((sum,row)=>sum+row.newCount,0),
    updatedScoreCount:valid.reduce((sum,row)=>sum+row.updatedCount,0),
    filledScoreCount:valid.reduce((sum,row)=>sum+row.filledCount,0),
    canCommit:daftar.length>0&&invalidCount===0};
}

/* Nilai ditulis lewat saveAssessmentScores yang sama dengan halaman Penilaian, sehingga hasil
   import langsung terbaca Input Nilai Rapor, Nilai Tersimpan, Rapor, dan Leger. Hanya komponen
   yang kolomnya ada di berkas yang disentuh; sel kosong berarti belum ada nilai, bukan nol. */
export function commitAssessmentImport(session,preview){
  if(!preview||!Array.isArray(preview.sourceRows))throw new Error('Preview import nilai tidak valid.');
  const checked=previewAssessmentImport(session,preview.subjectId,preview.sourceRows);
  if(!checked.canCommit)throw new Error(checked.rows.flatMap(row=>row.errors)[0]||'Berkas nilai belum valid.');
  const perKomponen=new Map(checked.components.map(id=>[id,{}]));
  checked.rows.forEach(row=>{
    checked.components.forEach(id=>{
      if(!Object.hasOwn(row.scores,id))return;
      /* Sumatif Lingkup Materi disimpan beserta rincian tiap bab sehingga rata-ratanya
         dihitung ulang oleh layanan penilaian yang sama dengan halaman Penilaian. */
      perKomponen.get(id)[row.studentId]=id===SCOPE_SUMMATIVE_TYPE&&checked.scopeParts?.length?{parts:row.parts}:row.scores[id];
    });
  });
  const hasil=[];
  /* Import adalah KOREKSI atas angka yang sekarang tersimpan - templatenya memang dibangkitkan
     dari angka itu - sehingga bukti Butir CP yang menopangnya ikut diganti. Tanpa ini, halaman
     Penilaian tetap menampilkan angka lama sesudah import, misalnya nilai hasil Isi Semua
     Nilai, sementara Nilai Akhir sudah memakai angka baru. */
  perKomponen.forEach((values,id)=>{if(Object.keys(values).length)hasil.push(saveAssessmentScores(session,checked.subjectId,id,values,{replaceInheritedEvidence:true}));});
  return {subjectId:checked.subjectId,components:checked.components,sheets:hasil,
    studentCount:checked.rows.length,newScoreCount:checked.newScoreCount,updatedScoreCount:checked.updatedScoreCount};
}
