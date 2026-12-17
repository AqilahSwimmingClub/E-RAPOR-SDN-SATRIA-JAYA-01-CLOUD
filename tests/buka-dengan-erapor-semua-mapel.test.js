import test from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from '../assets/vendor/xlsx.mjs';
import { ACADEMIC_YEAR, CLASSES, SUBJECTS_DEFAULT } from '../src/data/constants.js';
import { assignableSubjects } from '../src/services/teacher-assignments.js';
import { commitReportImport, mapelBerkasImport, previewReportImport, reportImportText, reportTemplateXlsx } from '../src/services/report-import.js';
import { getReportScore } from '../src/services/report.js';
import { createStudent } from '../src/services/students.js';
import { invalidateDbCache } from '../src/services/storage.js';
import { ambilBerkasMasuk, periksaBerkasMasuk } from '../src/services/berkas-masuk.js';
import { saveSubjectMapping } from './helpers/penugasan.js';

/* ALUR SEKOLAH UNTUK SETIAP MATA PELAJARAN (v1.5.24).

   Template Excel diunduh dari aplikasi -> diisi teman di Excel/WPS (nilai diketik di kolom
   Nilai Rapor) -> dikirim balik -> dibuka dengan e-Rapor. Setiap mapel di setiap kelas harus
   terbaca utuh. */

function siapkan(kelas,semester){
  const nilai=new Map();
  globalThis.localStorage={getItem:k=>nilai.has(k)?nilai.get(k):null,setItem:(k,v)=>nilai.set(k,String(v)),removeItem:k=>nilai.delete(k),clear:()=>nilai.clear()};
  invalidateDbCache();
  const session={role:'teacher',classId:kelas,academicYear:ACADEMIC_YEAR,semester:`${semester} ${ACADEMIC_YEAR}`};
  saveSubjectMapping(session,SUBJECTS_DEFAULT.map((item,index)=>({...item,active:true,order:index+1})));
  const siswa=[];
  for(let i=0;i<28;i+=1)siswa.push(createStudent(session,{classId:kelas,nis:`2324010${String(i).padStart(2,'0')}`,nisn:`31600000${String(i).padStart(2,'0')}`,name:`SISWA ISLAM ${i+1}`,gender:i%2?'P':'L',religion:'Islam',photo:''}));
  for(let i=0;i<2;i+=1)siswa.push(createStudent(session,{classId:kelas,nis:`2324019${i}`,nisn:`316999999${i}`,name:`SISWA KRISTEN ${i+1}`,gender:'L',religion:'Kristen',photo:''}));
  return {session,siswa};
}

/* Teman membuka template di Excel dan mengetik nilai di kolom Nilai Rapor tiap baris siswa. */
function isiSeperti(teman,bytes){
  const wb=XLSX.read(bytes,{type:'array'});const ws=wb.Sheets[wb.SheetNames[0]];
  const baris=XLSX.utils.sheet_to_json(ws,{header:1,defval:''});
  const kepala=baris.findIndex(b=>b.includes('Nilai Rapor')&&b.includes('NIS'));
  const kolomNilai=baris[kepala].indexOf('Nilai Rapor');const kolomNama=baris[kepala].indexOf('Nama Siswa');
  const diisi=new Map();
  for(let r=kepala+1;r<baris.length;r+=1){
    const nama=String(baris[r][kolomNama]||'').trim();if(!nama)continue;
    const angka=70+((r*7)%30);diisi.set(nama,angka);
    ws[XLSX.utils.encode_cell({r,c:kolomNilai})]={t:'n',v:angka};
  }
  return {bytes:new Uint8Array(XLSX.write(wb,{type:'array',bookType:'xlsx'})),diisi,teman};
}

/* Semua rombel kelas 1A-6D, kedua semester, setiap mapel yang berlaku di fase kelas itu
   (Koding dan KA hanya Fase C, kelas 5-6). */
for(const kelas of CLASSES){
  for(const semester of ['Ganjil','Genap']){
    test(`${kelas} ${semester}: setiap mapel - template terisi teman, dibuka dengan e-Rapor, terbaca dan tersimpan utuh`,()=>{
      const {session}=siapkan(kelas,semester);
      const mapelKelas=assignableSubjects(session,kelas);
      assert.ok(mapelKelas.length>=8,`${kelas}: ${mapelKelas.length} mapel`);
      assert.equal(mapelKelas.some(m=>m.id==='koding'),/^[56]/.test(kelas),'Koding hanya kelas 5-6');
      for(const mapel of mapelKelas)ujiSatuMapel(kelas,semester,mapel.id);
    });
  }
}

function ujiSatuMapel(kelas,semester,mapelId){
  const {session,siswa}=siapkan(kelas,semester);
  const {bytes,diisi}=isiSeperti('teman',new Uint8Array(reportTemplateXlsx(session,mapelId)));
  assert.equal(diisi.size,30,`${kelas} ${mapelId}: template memuat semua siswa`);
  const nama=`TEMPLATE-NILAI-RAPOR-NAMA-SISWA-${kelas}-${mapelId}-${semester.toUpperCase()}.xlsx`;
  const json=JSON.stringify({name:nama,lastModified:Date.now(),base64:Buffer.from(bytes).toString('base64')});
  assert.equal(periksaBerkasMasuk({ambilBerkasMasuk:()=>json}),true);
  const teks=reportImportText(ambilBerkasMasuk());
  assert.equal(mapelBerkasImport(teks),mapelId,`${kelas} ${mapelId}: mapel berkas`);
  const preview=previewReportImport(session,mapelId,teks);
  assert.equal(preview.invalidCount,0,`${kelas} ${mapelId}: ${JSON.stringify(preview.rows.filter(r=>r.errors?.length).slice(0,2))}`);
  assert.equal(preview.skippedCount,0,`${kelas} ${mapelId}: dikosongkan`);
  assert.equal(preview.validCount,30,`${kelas} ${mapelId}: valid`);
  commitReportImport(session,preview);
  for(const s of siswa)assert.equal(getReportScore(session,mapelId,s.id)?.finalScore,diisi.get(s.name),`${kelas} ${semester} ${mapelId} ${s.name}`);
}
