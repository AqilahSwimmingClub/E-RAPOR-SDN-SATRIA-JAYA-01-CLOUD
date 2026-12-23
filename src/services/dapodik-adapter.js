/* Normalisasi respons Dapodik. Modul ini murni: tidak membaca atau menulis basis data lokal,
   tidak menyentuh jaringan, dan hanya menyimpan kolom yang benar-benar dipakai aplikasi ini.
   Bentuk payload yang tidak dikenal ditolak lebih dulu supaya data lokal tidak pernah berubah
   berdasarkan tebakan struktur. */

function clean(value,max=180){return String(value??'').trim().replace(/\s+/g,' ').slice(0,max);}
function digits(value,max=20){return String(value??'').replace(/\D/g,'').slice(0,max);}
function isObject(value){return value!==null&&typeof value==='object'&&!Array.isArray(value);}

export function normalizeDapodikEnvelope(payload){
  if(Array.isArray(payload))return payload;
  if(isObject(payload)){
    for(const key of ['rows','data','results']){
      if(Array.isArray(payload[key]))return payload[key];
    }
    /* Beberapa endpoint Dapodik (mis. getSekolah) mengirim satu record sebagai objek, bukan
       daftar. Objek itu dibungkus menjadi daftar satu baris. */
    for(const key of ['rows','data']){
      if(isObject(payload[key]))return [payload[key]];
    }
    if(payload.result!==undefined)return normalizeDapodikEnvelope(payload.result);
  }
  throw new Error('Format respons Dapodik tidak didukung.');
}

function requireId(value,label,index){
  const id=clean(value,120);
  if(!id)throw new Error(`${label} baris ${index+1} tidak memiliki ID Dapodik.`);
  return id;
}

function requireName(value,label,index){
  const name=clean(value,150);
  if(!name)throw new Error(`Nama ${label} baris ${index+1} kosong pada respons Dapodik.`);
  return name;
}

/* ID Dapodik kembar berarti respons tidak konsisten; sinkronisasi dihentikan sebelum preview
   dibuat supaya tidak ada baris yang menimpa baris lain secara diam-diam. */
function assertUniqueIds(rows,label){
  const seen=new Set();
  for(const row of rows){
    if(seen.has(row.dapodikId))throw new Error(`${label} dengan ID Dapodik kembar: ${row.dapodikId}.`);
    seen.add(row.dapodikId);
  }
  return rows;
}

function activeFlag(row){return row?.soft_delete!==1&&row?.soft_delete!=='1';}
function first(row,keys,max=180){for(const key of keys){const value=clean(row?.[key],max);if(value)return value;}return '';}

/* Tanggal Dapodik datang sebagai "2014-05-21" atau "2014-05-21 00:00:00"; hanya bagian
   tanggal yang disimpan. Nilai yang bukan tanggal dibuang, tidak ditebak. */
function isoDate(value){const match=String(value??'').match(/^(\d{4})-(\d{2})-(\d{2})/);return match?`${match[1]}-${match[2]}-${match[3]}`:'';}

/* Agama mengikuti daftar agama aplikasi. "Katholik" pada referensi Dapodik = Katolik. */
const AGAMA={islam:'Islam',kristen:'Kristen',protestan:'Kristen',katholik:'Katolik',katolik:'Katolik',hindu:'Hindu',budha:'Buddha',buddha:'Buddha',konghucu:'Konghucu','khong hu chu':'Konghucu'};
function religion(value){const text=clean(value,40).toLowerCase();if(!text)return '';const key=Object.keys(AGAMA).find(item=>text.includes(item));return key?AGAMA[key]:clean(value,40);}

function schoolStatus(row){
  const text=first(row,['status_sekolah_str','status_sekolah','status'],20).toLowerCase();
  if(text==='1'||text.startsWith('negeri'))return 'Negeri';
  if(text==='2'||text.startsWith('swasta'))return 'Swasta';
  return '';
}

export function normalizeSchool(payload){
  const [row]=normalizeDapodikEnvelope(payload);
  if(!isObject(row))throw new Error('Data sekolah Dapodik tidak ditemukan.');
  const npsn=digits(row.npsn,10);
  if(!npsn)throw new Error('Data sekolah Dapodik tidak memiliki NPSN.');
  const postal=digits(row.kode_pos,5);
  return {
    npsn,name:clean(row.nama||row.name,150),semesterId:clean(row.semester_id||row.semesterId,20),
    sekolahId:clean(row.sekolah_id,120),
    status:schoolStatus(row),
    address:first(row,['alamat_jalan','alamat'],200),
    village:first(row,['desa_kelurahan','kelurahan','desa'],120),
    district:first(row,['kecamatan'],120),
    city:first(row,['kabupaten_kota','kabupaten','kota'],120),
    province:first(row,['propinsi','provinsi'],120),
    postalCode:postal.length===5?postal:'',
    phone:first(row,['nomor_telepon','telepon'],40),
    email:first(row,['email'],180).toLowerCase(),
    website:first(row,['website'],180),
    principalName:first(row,['nama_kepala_sekolah','kepala_sekolah'],150),
    principalNip:first(row,['nip_kepala_sekolah'],40)
  };
}

function normalizeStudent(row,index){
  const ayah=first(row,['nama_ayah'],150),ibu=first(row,['nama_ibu','nama_ibu_kandung'],150);
  return {
    dapodikId:requireId(row.peserta_didik_id||row.id,'Siswa',index),
    nisn:digits(row.nisn),
    /* Dapodik menamai NIS sebagai "nipd" (kolom NIS/NIPD). */
    nis:clean(row.nipd||row.nis,40),
    name:requireName(row.nama||row.name,'siswa',index),
    gender:clean(row.jenis_kelamin||row.gender,4).toUpperCase(),
    classDapodikId:clean(row.rombongan_belajar_id||row.rombel_id,120),
    birthPlace:first(row,['tempat_lahir'],120),
    birthDate:isoDate(row.tanggal_lahir),
    religion:religion(row.agama_id_str||row.agama),
    fatherName:ayah,motherName:ibu,parentName:ayah||ibu||first(row,['nama_wali'],150),
    address:first(row,['alamat_jalan','alamat'],250),
    phone:first(row,['nomor_telepon_seluler','nomor_telepon_rumah','nomor_telepon'],40),
    isActive:activeFlag(row)
  };
}

/* Kepala sekolah dikenali dari jabatan/tugas tambahan yang menyebut "Kepala Sekolah". */
function isPrincipalRow(row){
  return ['jenis_ptk_id_str','jabatan_ptk_id_str','tugas_tambahan','tugas_tambahan_str','jabatan']
    .some(key=>/kepala\s+sekolah/i.test(String(row?.[key]??'')));
}

function normalizeTeacher(row,index){
  return {
    dapodikId:requireId(row.ptk_id||row.id,'Guru',index),
    name:requireName(row.nama||row.name,'guru',index),
    nip:clean(row.nip,40),
    nuptk:clean(row.nuptk,40),
    gender:clean(row.jenis_kelamin||row.gender,4).toUpperCase(),
    /* Jenis PTK Dapodik (mis. "Guru Kelas", "Guru Mapel"), seperti kolom e-Rapor resmi. Dipakai
       kelak untuk membedakan guru kelas dan guru mapel; kosong bila Dapodik tidak melaporkannya. */
    jenisPtk:first(row,['jenis_ptk_id_str','jenis_ptk_str','jenis_ptk'],60),
    isPrincipal:isPrincipalRow(row),
    isActive:activeFlag(row)
  };
}

/* jenis_rombel 1 = reguler; 51 = ekstrakurikuler (referensi Dapodik). Kosong dianggap reguler. */
function classKind(row){
  const jenis=clean(row.jenis_rombel,10);
  if(!jenis||jenis==='1')return 'regular';
  if(jenis==='51'||/ekskul|ekstra/i.test(clean(row.jenis_rombel_str,40)))return 'extracurricular';
  return 'other';
}

function normalizeClass(row,index){
  const grade=Number.parseInt(row.tingkat_pendidikan_id??row.tingkat??'',10);
  const anggota=Array.isArray(row.anggota_rombel)?row.anggota_rombel:[];
  return {
    dapodikId:requireId(row.rombongan_belajar_id||row.id,'Rombel',index),
    name:requireName(row.nama||row.name,'rombel',index),
    grade:Number.isFinite(grade)?grade:null,
    teacherDapodikId:clean(row.ptk_id,120),
    kind:classKind(row),
    /* Kurikulum rombel (K13 / Merdeka), seperti kolom Kurikulum di e-Rapor resmi. Bentuk rapor
       berbeda antar kurikulum, jadi id dan labelnya disimpan; kosong bila Dapodik tidak melapor. */
    curriculumId:clean(row.kurikulum_id,20),
    curriculum:first(row,['kurikulum_id_str','nama_kurikulum','kurikulum_str'],80),
    members:anggota.filter(activeFlag).map(item=>clean(item?.peserta_didik_id,120)).filter(Boolean),
    isActive:activeFlag(row)
  };
}

function normalizeSubject(row,index){
  return {
    dapodikId:requireId(row.mata_pelajaran_id||row.id,'Mata pelajaran',index),
    name:requireName(row.nama||row.name,'mata pelajaran',index),
    isActive:activeFlag(row)
  };
}

function normalizeLesson(row,index){
  return {
    dapodikId:requireId(row.pembelajaran_id||row.id,'Pembelajaran',index),
    classDapodikId:clean(row.rombongan_belajar_id||row.rombel_id,120),
    subjectDapodikId:clean(row.mata_pelajaran_id,120),
    teacherDapodikId:clean(row.ptk_id,120),
    /* Sub Pembelajaran: pembelajaran yang menginduk ke pembelajaran lain (mis. satu mapel diajar
       lebih dari satu guru / team teaching), seperti kolom Sub Pembelajaran di e-Rapor resmi.
       Kosong untuk pembelajaran utama. */
    parentLessonDapodikId:clean(row.induk_pembelajaran_id,120),
    isSubLesson:Boolean(clean(row.induk_pembelajaran_id,120)),
    isActive:activeFlag(row)
  };
}

function normalizeList(payload,mapper,label){
  if(payload===undefined||payload===null)return [];
  return assertUniqueIds(normalizeDapodikEnvelope(payload).map(mapper),label);
}

/* Pembelajaran bisa datang sebagai daftar sendiri atau menempel di tiap rombel. */
function nestedLessons(payload){
  if(payload===undefined||payload===null)return [];
  let rows;try{rows=normalizeDapodikEnvelope(payload);}catch{return [];}
  return rows.flatMap(rombel=>(Array.isArray(rombel?.pembelajaran)?rombel.pembelajaran:[])
    .map(item=>({...item,rombongan_belajar_id:item?.rombongan_belajar_id||rombel?.rombongan_belajar_id})));
}

/* getSekolah tidak selalu menyebut semester. Bila kosong, semester dibaca dari baris rombel atau
   siswa, dan hanya dipakai bila SEMUA baris menyebut semester yang sama. */
function semesterDariBaris(...daftarPayload){
  for(const payload of daftarPayload){
    let rows;try{rows=normalizeDapodikEnvelope(payload);}catch{continue;}
    const kode=new Set(rows.filter(activeFlag).map(row=>digits(row?.semester_id,5)).filter(item=>/^\d{4}[12]$/.test(item)));
    if(kode.size===1)return [...kode][0];
    if(kode.size>1)return '';
  }
  return '';
}

export function normalizeDapodikDataset(payload){
  if(!isObject(payload))throw new Error('Format respons Dapodik tidak didukung.');
  const classes=normalizeList(payload.classes,normalizeClass,'Rombel');
  const students=normalizeList(payload.students,normalizeStudent,'Siswa');
  /* Siswa tanpa rombongan_belajar_id dilengkapi dari anggota rombel reguler. */
  const rombelSiswa=new Map();
  for(const rombel of classes.filter(item=>item.kind==='regular'))for(const id of rombel.members)if(!rombelSiswa.has(id))rombelSiswa.set(id,rombel.dapodikId);
  for(const siswa of students)if(!siswa.classDapodikId&&rombelSiswa.has(siswa.dapodikId))siswa.classDapodikId=rombelSiswa.get(siswa.dapodikId);
  const lessons=new Map();
  for(const lesson of [...normalizeList(payload.lessons,normalizeLesson,'Pembelajaran'),...nestedLessons(payload.classes).map((row,index)=>normalizeLesson(row,index))]){
    if(!lessons.has(lesson.dapodikId))lessons.set(lesson.dapodikId,lesson);
  }
  const school=normalizeSchool(payload.school);
  if(!school.semesterId)school.semesterId=semesterDariBaris(payload.classes,payload.students);
  return {
    school,
    teachers:normalizeList(payload.teachers,normalizeTeacher,'Guru'),
    students,
    classes,
    subjects:normalizeList(payload.subjects,normalizeSubject,'Mata pelajaran'),
    lessons:[...lessons.values()],
    extracurriculars:classes.filter(item=>item.kind==='extracurricular').map(item=>({dapodikId:item.dapodikId,name:item.name,members:[...item.members],isActive:item.isActive}))
  };
}

/* Kode semester Dapodik: tahun awal tahun pelajaran + 1 (Ganjil) atau 2 (Genap).
   Contoh: Ganjil 2026/2027 = 20261, Genap 2026/2027 = 20262. */
export function semesterDapodikDariSesi(session){
  const tahun=String(session?.academicYear||'').match(/^(\d{4})/)?.[1]
    ||String(session?.semester||'').match(/(\d{4})\s*\/\s*\d{4}/)?.[1]||'';
  const jenis=/genap/i.test(String(session?.semester||''))?'2':/ganjil/i.test(String(session?.semester||''))?'1':'';
  return tahun&&jenis?`${tahun}${jenis}`:'';
}

export function namaSemesterDapodik(kode){
  const m=String(kode||'').match(/^(\d{4})([12])$/);
  if(!m)return kode?`semester ${kode}`:'semester (kosong)';
  const awal=Number(m[1]);
  return `${m[2]==='1'?'Ganjil':'Genap'} ${awal}/${awal+1}`;
}

/* Dipanggil sebelum preview dibuat. NPSN atau semester yang berbeda berarti operator sedang
   terhubung ke sekolah atau periode lain, sehingga proses dihentikan sebelum ada mutasi lokal.
   Mode otomatis (otomatis:true): semester tidak diketik operator, melainkan semester periode
   e-Rapor yang sedang dibuka. Bila Dapodik tidak melaporkan semesternya, hanya NPSN yang
   dicocokkan, karena data Dapodik selalu milik semester aktifnya sendiri. */
export function validateSchoolContext(school,expected){
  const npsn=digits(school?.npsn,10),harapan=digits(expected?.npsn,10);
  if(!harapan)throw new Error('NPSN sekolah pada pengaturan Dapodik belum diisi.');
  if(npsn!==harapan)throw new Error(`NPSN Dapodik berbeda dari NPSN sekolah (${npsn||'kosong'}).`);
  const semester=clean(school?.semesterId,20),semesterHarapan=clean(expected?.semesterId,20);
  if(expected?.otomatis){
    if(!semester||!semesterHarapan)return true;
    if(semester!==semesterHarapan)throw new Error(`Semester Dapodik berbeda: Dapodik sedang di ${namaSemesterDapodik(semester)}, sedangkan e-Rapor dibuka pada ${namaSemesterDapodik(semesterHarapan)}. Masuk ke e-Rapor pada semester yang sama dengan Dapodik.`);
    return true;
  }
  if(!semesterHarapan)throw new Error('Semester Dapodik pada pengaturan belum diisi.');
  if(semester!==semesterHarapan)throw new Error(`Semester Dapodik berbeda dari semester aktif (${semester||'kosong'}).`);
  return true;
}
