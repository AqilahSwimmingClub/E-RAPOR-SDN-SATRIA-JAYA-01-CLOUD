import * as XLSX from '../../assets/vendor/xlsx.mjs';

function pad(value){return String(value).padStart(2,'0');}
function cellValue(value){if(value instanceof Date&&!Number.isNaN(value.getTime()))return `${value.getFullYear()}-${pad(value.getMonth()+1)}-${pad(value.getDate())}`;return value??'';}

/* Nomor dokumen yang terlanjur tersimpan sebagai bilangan oleh Excel dibaca kembali menjadi
   teks yang utuh. String(1.2345678901234e+21) menghasilkan notasi ilmiah dan nomor peserta
   ujian pun rusak; toLocaleString('fullwide') menuliskan seluruh digitnya apa adanya. Nol di
   depan memang sudah hilang di sisi Excel dan tidak dapat dipulihkan di sini - itulah sebabnya
   template menandai kolom-kolom ini sebagai teks sejak awal. */
export function cellText(value){
  if(typeof value!=='number'||!Number.isFinite(value))return String(value??'').trim();
  return Number.isInteger(value)
    ? value.toLocaleString('fullwide',{useGrouping:false,maximumFractionDigits:0})
    : String(value);
}

/* `textColumns` menandai kolom yang isinya NOMOR DOKUMEN, bukan bilangan: NISN, nomor ijazah,
   nomor surat, nomor peserta ujian. Tanpa penandaan ini Excel memperlakukannya sebagai angka,
   sehingga nol di depan hilang ("007" menjadi 7) dan nomor panjang berubah menjadi notasi
   ilmiah (1,23457E+14). Selnya karena itu ditulis bertipe teks sekaligus diberi format angka
   "@" supaya Excel tetap memperlakukannya sebagai teks ketika guru mengetik atau menempel
   data baru di kolom itu. */
export function createWorkbookBytes(sheetName,rows,{columnWidths=[],textColumns=[]}={}){
  const worksheet=XLSX.utils.aoa_to_sheet(rows);
  if(columnWidths.length)worksheet['!cols']=columnWidths.map(width=>({wch:width}));
  if(textColumns.length&&worksheet['!ref']){
    const rentang=XLSX.utils.decode_range(worksheet['!ref']);
    for(const kolom of textColumns){
      if(!Number.isInteger(kolom)||kolom<rentang.s.c||kolom>rentang.e.c)continue;
      for(let baris=rentang.s.r;baris<=rentang.e.r;baris+=1){
        const alamat=XLSX.utils.encode_cell({r:baris,c:kolom});
        const sel=worksheet[alamat];
        if(!sel)continue;
        if(sel.v===''||sel.v===null||sel.v===undefined)continue;
        sel.t='s';sel.v=String(sel.v);sel.z='@';
        delete sel.f;delete sel.w;
      }
    }
  }
  const workbook=XLSX.utils.book_new();XLSX.utils.book_append_sheet(workbook,worksheet,String(sheetName||'Data').slice(0,31));
  return XLSX.write(workbook,{bookType:'xlsx',type:'array',compression:true});
}

/* LEMBAR KERJA BERFORMAT (v1.5.10) - untuk template yang dibuka guru di Excel/WPS.

   Pustaka xlsx bawaan tidak dapat menulis warna, garis, dan sel gabungan, sehingga isi berkasnya
   ditulis langsung (format Office Open XML) lalu dibungkus zip dengan CFB dari pustaka yang sama.

   lembar = {
     nama, judul, keterangan,
     kolom:[{judul, lebar, tersembunyi, teks, isian, rata}],   // isian = sel yang diisi guru
     baris:[[nilai...]],
     validasiAngka:{kolom, min, max}                          // opsional
   }
   Judul dan keterangan digabung selebar kolom yang tampak; baris judul tabel dibekukan. */
const xmlAman=value=>String(value??'').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g,'')
  .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
function hurufKolom(index){let n=index+1,s='';while(n>0){const m=(n-1)%26;s=String.fromCharCode(65+m)+s;n=Math.floor((n-1)/26);}return s;}
const GAYA={judul:1,keterangan:2,kepala:3,tengah:4,teks:5,isian:6,samar:7,isianTeks:8,tidakBerlaku:9,isianPanjang:10,teksPanjang:11};
const STYLES_XML=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<fonts count="5"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="14"/><name val="Calibri"/></font><font><i/><sz val="10"/><color rgb="FF595959"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font><font><sz val="10"/><color rgb="FF808080"/><name val="Calibri"/></font></fonts>
<fills count="5"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF4F81BD"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFFF2CC"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFD9D9D9"/><bgColor indexed="64"/></patternFill></fill></fills>
<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="thin"><color auto="1"/></left><right style="thin"><color auto="1"/></right><top style="thin"><color auto="1"/></top><bottom style="thin"><color auto="1"/></bottom><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="12">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment vertical="center"/></xf>
<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>
<xf numFmtId="0" fontId="3" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="49" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>
<xf numFmtId="0" fontId="0" fillId="3" borderId="1" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="49" fontId="4" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>
<xf numFmtId="49" fontId="0" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>
<xf numFmtId="0" fontId="0" fillId="4" borderId="1" xfId="0" applyFill="1" applyBorder="1"/>
<xf numFmtId="49" fontId="0" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>
<xf numFmtId="49" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>
</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;
function selXml(alamat,nilai,gaya,teks=false){
  if(nilai===''||nilai===null||nilai===undefined)return `<c r="${alamat}" s="${gaya}"/>`;
  if(!teks&&typeof nilai==='number'&&Number.isFinite(nilai))return `<c r="${alamat}" s="${gaya}"><v>${nilai}</v></c>`;
  return `<c r="${alamat}" s="${gaya}" t="inlineStr"><is><t xml:space="preserve">${xmlAman(nilai)}</t></is></c>`;
}
function lembarXml({kolom,barisXml,akhir,terakhir,BARIS_KEPALA,akhirTampak,validasi='',beku=true,gabung=true,bekuKolom=0,lanskap=false}){
  const cols=kolom.map((k,i)=>`<col min="${i+1}" max="${i+1}" width="${k.lebar||12}" customWidth="1"${k.tersembunyi?' hidden="1"':''}${k.teks?' style="5"':''}/>`).join('');
  const kolomAktif=hurufKolom(Math.max(0,kolom.findIndex(k=>k.isian)));
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
${lanskap?'<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>':''}<dimension ref="A1:${akhir}${terakhir}"/>
<sheetViews><sheetView workbookViewId="0">${beku&&bekuKolom?`<pane xSplit="${bekuKolom}" ySplit="${BARIS_KEPALA}" topLeftCell="${hurufKolom(bekuKolom)}${BARIS_KEPALA+1}" activePane="bottomRight" state="frozen"/><selection pane="topRight"/><selection pane="bottomLeft"/><selection pane="bottomRight" activeCell="${kolomAktif}${BARIS_KEPALA+1}" sqref="${kolomAktif}${BARIS_KEPALA+1}"/>`:beku?`<pane ySplit="${BARIS_KEPALA}" topLeftCell="A${BARIS_KEPALA+1}" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="${kolomAktif}${BARIS_KEPALA+1}" sqref="${kolomAktif}${BARIS_KEPALA+1}"/>`:''}</sheetView></sheetViews>
<sheetFormatPr defaultRowHeight="15"/>
<cols>${cols}</cols>
<sheetData>${barisXml.join('')}</sheetData>
${gabung?`<mergeCells count="2"><mergeCell ref="A1:${akhirTampak}1"/><mergeCell ref="A2:${akhirTampak}2"/></mergeCells>`:''}
${validasi}
<pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/>
${lanskap?'<pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/>':'<pageSetup paperSize="9" orientation="portrait"/>'}
</worksheet>`;
}
/* kolom.pilihan  -> daftar pilihan (dropdown) pada sel isian;
   kolom.rumus(r) -> rumus Excel pada baris r (mis. kolom VALIDASI);
   lembar.lampiran = {nama, judul, kolom, baris} -> lembar kedua (mis. Daftar TP). */
export function createTemplateWorkbookBytes(lembar){
  const kolom=lembar.kolom||[];const akhir=hurufKolom(kolom.length-1);
  const tampak=kolom.filter(k=>!k.tersembunyi).length||kolom.length;const akhirTampak=hurufKolom(tampak-1);
  const BARIS_KEPALA=3;const barisXml=[];
  barisXml.push(`<row r="1" ht="24" customHeight="1">${selXml('A1',lembar.judul,GAYA.judul,true)}</row>`);
  barisXml.push(`<row r="2" ht="30" customHeight="1">${selXml('A2',lembar.keterangan,GAYA.keterangan,true)}</row>`);
  barisXml.push(`<row r="${BARIS_KEPALA}" ht="${lembar.tinggiKepala||30}" customHeight="1">${kolom.map((k,i)=>selXml(`${hurufKolom(i)}${BARIS_KEPALA}`,k.judul,GAYA.kepala,true)).join('')}</row>`);
  (lembar.baris||[]).forEach((isi,n)=>{
    const r=BARIS_KEPALA+1+n;
    /* v1.5.43: kolom "panjang" (mis. kalimat TP) rata kiri dan dibungkus; tinggi baris dihitung
       dari teks terpanjang supaya kalimat tidak terpotong di layar maupun saat dicetak. */
    const tinggi=kolom.reduce((maks,k,i)=>k.panjang?Math.max(maks,15*Math.ceil(String(isi[i]??'').length/Math.max(8,(k.lebar||12)*1.15))+5):maks,20);
    barisXml.push(`<row r="${r}" ht="${tinggi}" customHeight="1">${kolom.map((k,i)=>{
      const alamat=`${hurufKolom(i)}${r}`;
      if(typeof k.rumus==='function')return `<c r="${alamat}" s="${GAYA.tengah}" t="str"><f>${xmlAman(k.rumus(r))}</f></c>`;
      /* Sel yang tidak berlaku untuk baris ini (mis. mapel agama lain) diberi abu-abu tanpa isi. */
      if(typeof lembar.tidakBerlaku==='function'&&lembar.tidakBerlaku(n,i))return `<c r="${alamat}" s="${GAYA.tidakBerlaku}"/>`;
      /* v1.5.40: kolom isian bertipe teks (nomor dokumen) tetap berformat teks "@" supaya nomor
         panjang yang diketik guru tidak berubah menjadi 1,23E+10 dan nol di depan tidak hilang. */
      const gaya=k.panjang?(k.isian?GAYA.isianPanjang:GAYA.teksPanjang):k.isian?(k.teks?GAYA.isianTeks:GAYA.isian):k.tersembunyi?GAYA.samar:k.rata==='tengah'?GAYA.tengah:GAYA.teks;
      return selXml(alamat,isi[i],gaya,Boolean(k.teks||k.tersembunyi||k.panjang));
    }).join('')}</row>`);
  });
  const terakhir=Math.max(BARIS_KEPALA,BARIS_KEPALA+(lembar.baris||[]).length);
  const aturan=[];
  const v=lembar.validasiAngka;
  if(v&&terakhir>BARIS_KEPALA){const h=hurufKolom(v.kolom);aturan.push(`<dataValidation type="decimal" allowBlank="1" showErrorMessage="1" errorTitle="Nilai tidak valid" error="Isi nilai ${v.min} sampai ${v.max}." sqref="${h}${BARIS_KEPALA+1}:${h}${terakhir}"><formula1>${v.min}</formula1><formula2>${v.max}</formula2></dataValidation>`);}
  kolom.forEach((k,i)=>{
    if(!k.angka||terakhir<=BARIS_KEPALA)return;
    const h=hurufKolom(i);
    aturan.push(`<dataValidation type="decimal" allowBlank="1" showErrorMessage="1" errorTitle="Nilai tidak valid" error="Isi angka ${k.angka.min} sampai ${k.angka.max}." sqref="${h}${BARIS_KEPALA+1}:${h}${terakhir}"><formula1>${k.angka.min}</formula1><formula2>${k.angka.max}</formula2></dataValidation>`);
  });
  kolom.forEach((k,i)=>{
    if(!Array.isArray(k.pilihan)||!k.pilihan.length||terakhir<=BARIS_KEPALA)return;
    const h=hurufKolom(i);
    aturan.push(`<dataValidation type="list" allowBlank="1" showErrorMessage="1" errorTitle="Pilihan tidak valid" error="Pilih: ${xmlAman(k.pilihan.join(' / '))}." sqref="${h}${BARIS_KEPALA+1}:${h}${terakhir}"><formula1>"${xmlAman(k.pilihan.join(','))}"</formula1></dataValidation>`);
  });
  const validasi=aturan.length?`<dataValidations count="${aturan.length}">${aturan.join('')}</dataValidations>`:'';
  const lembarSatu=lembarXml({kolom,barisXml,akhir,terakhir,BARIS_KEPALA,akhirTampak,validasi,bekuKolom:Number(lembar.bekuKolom)||0,lanskap:lembar.lanskap===true});
  const namaAman=nama=>xmlAman(String(nama||'Data').replace(/[\\/?*[\]:]/g,' ').slice(0,31));
  const lampiran=lembar.lampiran||null;
  let lembarDua=null;
  if(lampiran){
    const k2=lampiran.kolom||[];const baris2=[];
    baris2.push(`<row r="1" ht="24" customHeight="1">${selXml('A1',lampiran.judul||lampiran.nama,GAYA.judul,true)}</row>`);
    baris2.push(`<row r="2" ht="30" customHeight="1">${selXml('A2',lampiran.keterangan||'',GAYA.keterangan,true)}</row>`);
    baris2.push(`<row r="3" ht="24" customHeight="1">${k2.map((k,i)=>selXml(`${hurufKolom(i)}3`,k.judul,GAYA.kepala,true)).join('')}</row>`);
    (lampiran.baris||[]).forEach((isi,n)=>{const r=4+n;baris2.push(`<row r="${r}">${k2.map((k,i)=>selXml(`${hurufKolom(i)}${r}`,isi[i],k.rata==='tengah'?GAYA.tengah:GAYA.teks,true)).join('')}</row>`);});
    lembarDua=lembarXml({kolom:k2,barisXml:baris2,akhir:hurufKolom(Math.max(0,k2.length-1)),terakhir:Math.max(3,3+(lampiran.baris||[]).length),BARIS_KEPALA:3,akhirTampak:hurufKolom(Math.max(0,k2.length-1)),beku:false});
  }
  const sheets=[{nama:namaAman(lembar.nama),xml:lembarSatu},...(lembarDua?[{nama:namaAman(lampiran.nama),xml:lembarDua}]:[])];
  return paketXlsx(sheets,STYLES_XML);
}

const namaLembarAman=nama=>xmlAman(String(nama||'Data').replace(/[\\/?*[\]:]/g,' ').slice(0,31));
function paketXlsx(sheets,stylesXml){
  const berkas={
    '[Content_Types].xml':`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${sheets.map((_,i)=>`<Override PartName="/xl/worksheets/sheet${i+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`,
    '_rels/.rels':`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml':`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets.map((s,i)=>`<sheet name="${s.nama}" sheetId="${i+1}" r:id="rId${i+1}"/>`).join('')}</sheets><calcPr calcId="0" fullCalcOnLoad="1"/></workbook>`,
    'xl/_rels/workbook.xml.rels':`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_,i)=>`<Relationship Id="rId${i+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i+1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    'xl/styles.xml':stylesXml,
  };
  sheets.forEach((s,i)=>{berkas[`xl/worksheets/sheet${i+1}.xml`]=s.xml;});
  const zip=XLSX.CFB.utils.cfb_new({fileType:'zip'});const enc=new TextEncoder();
  for(const [jalur,isi] of Object.entries(berkas))XLSX.CFB.utils.cfb_add(zip,jalur,enc.encode(isi));
  return new Uint8Array(XLSX.CFB.write(zip,{fileType:'zip',type:'array',compression:true}));
}

/* LEGER NILAI RAPOR SEPERTI e-RAPOR KEMENDIKBUD (v1.5.13).
   Bentuknya mengikuti berkas leger resmi (f_leger_Kelas.xlsx):
     baris 1  LEGER NILAI RAPOR SISWA TAHUN PELAJARAN ... (tebal 14)
     baris 2  SEKOLAH  :  <nama sekolah>
     baris 3  Kelas    :  Kelas <rombel>
     baris 4-7 kepala biru bertulisan putih: NO · NAMA SISWA · NISN · NIS (digabung 4 baris),
              MATA PELAJARAN (digabung di atas singkatan mapel; tiap singkatan digabung 3 baris),
              Ketidakhadiran (digabung 3 baris) dengan Sakit · Izin · Alpa di baris 7
     baris 8+ satu baris per siswa, bergaris
     di bawah: KETERANGAN MAPEL : lalu "SINGKATAN : Nama mapel" per baris.
   Lembar kedua "Rekap" berisi Jumlah, Rata-rata, Peringkat, serta nilai tertinggi/terendah/rata-rata
   mapel milik e-Rapor ini, supaya tidak ada fitur lama yang hilang. */
const GAYA_LEGER={judul:1,kepala:2,teks:3,tengah:4,tebal:5,nomor:6};
const STYLES_LEGER=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<fonts count="4"><font><sz val="11"/><color rgb="FF000000"/><name val="Calibri"/></font><font><b/><sz val="14"/><color rgb="FF000000"/><name val="Calibri"/></font><font><b/><sz val="12"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FF000000"/><name val="Calibri"/></font></fonts>
<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF4F81BD"/><bgColor indexed="64"/></patternFill></fill></fills>
<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="thin"><color rgb="FF000000"/></left><right style="thin"><color rgb="FF000000"/></right><top style="thin"><color rgb="FF000000"/></top><bottom style="thin"><color rgb="FF000000"/></bottom><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="7">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="0" fontId="2" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
<xf numFmtId="49" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="top" wrapText="1"/></xf>
<xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;

/* Singkatan mapel seperti leger resmi: huruf awal setiap kata ("Pendidikan Agama Islam dan Budi
   Pekerti" -> PAIDBP, "Ilmu Pengetahuan Alam dan Sosial (IPAS)" -> IPADSI). Nama satu kata
   memakai tiga huruf pertamanya (Matematika -> MAT) supaya tidak tinggal satu huruf. */
export function singkatanMapel(nama){
  const kata=String(nama||'').match(/[A-Za-z0-9]+/g)||[];
  if(!kata.length)return '-';
  if(kata.length===1)return kata[0].slice(0,3).toUpperCase();
  return kata.map(k=>k[0]).join('').toUpperCase();
}

function lembarLegerXml({judul,sekolah,kelas,mapel,baris}){
  const n=mapel.length;const kolomS=4+n;const akhirKolom=kolomS+2;
  const H=hurufKolom;const sel=(c,r,nilai,gaya,teks=false)=>selXml(`${H(c)}${r}`,nilai,gaya,teks);
  const xml=[];const gabung=[];
  xml.push(`<row r="1" ht="20" customHeight="1">${sel(0,1,judul,GAYA_LEGER.judul,true)}</row>`);
  xml.push(`<row r="2">${sel(0,2,'SEKOLAH',0,true)}${sel(2,2,`:  ${sekolah}`,0,true)}</row>`);
  xml.push(`<row r="3">${sel(0,3,'Kelas',0,true)}${sel(2,3,`:  ${kelas}`,0,true)}</row>`);
  /* Kepala 4 baris. Sel yang tertutup gabungan tetap diberi gaya supaya garis dan warnanya utuh. */
  for(let r=4;r<=7;r++){
    const isi=[];
    for(let c=0;c<=akhirKolom;c++){
      let nilai='';
      if(r===4&&c<4)nilai=['NO','NAMA SISWA','NISN','NIS'][c];
      else if(r===4&&c===4&&n)nilai='MATA PELAJARAN';
      else if(r===5&&c>=4&&c<kolomS)nilai=mapel[c-4].singkat;
      else if(r===4&&c===kolomS)nilai='Ketidakhadiran';
      else if(r===7&&c>=kolomS)nilai=['Sakit','Izin','Alpa'][c-kolomS];
      isi.push(sel(c,r,nilai,GAYA_LEGER.kepala,true));
    }
    xml.push(`<row r="${r}"${r===5?' ht="20" customHeight="1"':''}>${isi.join('')}</row>`);
  }
  for(let c=0;c<4;c++)gabung.push(`${H(c)}4:${H(c)}7`);
  if(n){gabung.push(`E4:${H(kolomS-1)}4`);for(let c=4;c<kolomS;c++)gabung.push(`${H(c)}5:${H(c)}7`);}
  gabung.push(`${H(kolomS)}4:${H(akhirKolom)}6`);
  baris.forEach((b,i)=>{
    const r=8+i;
    const nilai=b.nilai.map((v,k)=>sel(4+k,r,Number.isFinite(v)?v:'',GAYA_LEGER.tengah));
    const absen=[b.sakit,b.izin,b.alpa].map((v,k)=>sel(kolomS+k,r,Number.isFinite(v)?v:0,GAYA_LEGER.tengah));
    xml.push(`<row r="${r}">${sel(0,r,i+1,GAYA_LEGER.nomor)}${sel(1,r,b.nama,GAYA_LEGER.nomor,true)}${sel(2,r,b.nisn||'',GAYA_LEGER.teks,true)}${sel(3,r,b.nis||'',GAYA_LEGER.teks,true)}${nilai.join('')}${absen.join('')}</row>`);
  });
  const awalKet=8+baris.length+1;
  xml.push(`<row r="${awalKet}">${sel(0,awalKet,'KETERANGAN MAPEL :',GAYA_LEGER.tebal,true)}</row>`);
  mapel.forEach((m,i)=>{const r=awalKet+1+i;xml.push(`<row r="${r}">${sel(1,r,`${m.singkat} : ${m.nama}`,0,true)}</row>`);});
  const terakhir=awalKet+mapel.length;
  const lebar=[4,43,17,17,...mapel.map(()=>6),6,6,6];
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>
<dimension ref="A1:${H(akhirKolom)}${terakhir}"/>
<sheetViews><sheetView workbookViewId="0"><pane xSplit="2" ySplit="7" topLeftCell="C8" activePane="bottomRight" state="frozen"/><selection pane="bottomRight" activeCell="C8" sqref="C8"/></sheetView></sheetViews>
<sheetFormatPr defaultRowHeight="14.4"/>
<cols>${lebar.map((w,i)=>`<col min="${i+1}" max="${i+1}" width="${w}" customWidth="1"/>`).join('')}</cols>
<sheetData>${xml.join('')}</sheetData>
<mergeCells count="${gabung.length}">${gabung.map(ref=>`<mergeCell ref="${ref}"/>`).join('')}</mergeCells>
<pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/>
<pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/>
</worksheet>`;
}

function lembarRekapXml(baris){
  const lebarKolom=Math.max(1,...baris.map(b=>b.length));
  const xml=baris.map((isi,i)=>`<row r="${i+1}">${isi.map((v,c)=>selXml(`${hurufKolom(c)}${i+1}`,v,i===0?GAYA_LEGER.judul:isi[0]==='NO'?GAYA_LEGER.kepala:isi.length>3?(c===1||c===2||c===3?GAYA_LEGER.teks:GAYA_LEGER.tengah):0,c===2||c===3)).join('')}</row>`);
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<dimension ref="A1:${hurufKolom(lebarKolom-1)}${Math.max(1,baris.length)}"/>
<sheetFormatPr defaultRowHeight="14.4"/>
<cols><col min="1" max="1" width="16" customWidth="1"/><col min="2" max="2" width="34" customWidth="1"/><col min="3" max="4" width="14" customWidth="1"/><col min="5" max="${Math.max(5,lebarKolom)}" width="11" customWidth="1"/></cols>
<sheetData>${xml.join('')}</sheetData>
<pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/>
</worksheet>`;
}

/* leger = {judul, sekolah, kelas, mapel:[{singkat,nama}], baris:[{nama,nisn,nis,nilai:[angka|null],sakit,izin,alpa}], rekap:[[...]]} */
export function createLegerWorkbookBytes(leger){
  const sheets=[{nama:'Worksheet',xml:lembarLegerXml(leger)}];
  if(Array.isArray(leger.rekap)&&leger.rekap.length)sheets.push({nama:namaLembarAman('Rekap'),xml:lembarRekapXml(leger.rekap)});
  return paketXlsx(sheets,STYLES_LEGER);
}

/* Leger Semua Semester (v1.5.14): satu lembar leger per semester, bentuk sama dengan leger
   satu semester; rekap tiap semester menyusul di lembar "Rekap <semester>".
   daftar = [{label:'Ganjil', leger:{...seperti createLegerWorkbookBytes}}] */
export function createLegerSemuaSemesterBytes(daftar){
  if(!Array.isArray(daftar)||!daftar.length)throw new Error('Belum ada semester yang dapat dibuat legernya.');
  const sheets=daftar.map(item=>({nama:namaLembarAman(`Semester ${item.label}`),xml:lembarLegerXml(item.leger)}));
  daftar.forEach(item=>{if(Array.isArray(item.leger.rekap)&&item.leger.rekap.length)sheets.push({nama:namaLembarAman(`Rekap ${item.label}`),xml:lembarRekapXml(item.leger.rekap)});});
  return paketXlsx(sheets,STYLES_LEGER);
}

/* SEL RUMUS TANPA HASIL (v1.5.19). Nilai yang disalin dari berkas lain sering ikut tersalin
   sebagai rumus yang merujuk ke berkas itu, dan sebagian aplikasi lembar kerja di tablet
   menyimpan rumus tanpa hasil hitungnya. Sel seperti itu dulu terbaca kosong sehingga nilai
   diam-diam dilewati. Dengan `tandaiRumus`, sel rumus tanpa hasil dan sel galat (#REF!, #N/A,
   ...) diganti penanda SEL_RUMUS_TANPA_NILAI supaya importir dapat menjelaskannya. Rumus yang
   hasilnya tersimpan tetap dibaca hasilnya. */
export const SEL_RUMUS_TANPA_NILAI='#RUMUS-TANPA-NILAI#';
export function readWorkbookRows(data,{tandaiRumus=false}={}){
  if(!(data instanceof ArrayBuffer)&&!ArrayBuffer.isView(data))throw new Error('Data workbook Excel tidak valid.');
  const workbook=XLSX.read(data,{type:'array',cellDates:true});const sheetName=workbook.SheetNames[0];if(!sheetName)throw new Error('Workbook Excel tidak memiliki worksheet.');
  const sheet=workbook.Sheets[sheetName];
  const rows=XLSX.utils.sheet_to_json(sheet,{header:1,defval:'',raw:true,blankrows:true}).map(row=>row.map(cellValue));
  if(tandaiRumus&&sheet['!ref']){
    /* Sel rumus dengan <v> kosong dibuang SheetJS kecuali sheetStubs aktif. Pembacaan kedua ini
       hanya untuk mencari sel tersebut; isi baris tetap dari pembacaan biasa di atas. */
    const salinan=XLSX.read(data,{type:'array',cellDates:true,sheetStubs:true}).Sheets[sheetName];
    const awal=XLSX.utils.decode_range(sheet['!ref']).s;
    for(const alamat of Object.keys(salinan)){
      if(alamat.startsWith('!'))continue;
      const sel=salinan[alamat];
      /* Rumus tanpa hasil terbaca sebagai sel kosong (t:'z'); galat bertipe 'e'. */
      const tanpaHasil=(sel?.f&&(sel.t==='z'||sel.v===undefined||sel.v===null||sel.v===''))||sel?.t==='e';
      if(!tanpaHasil)continue;
      const {r,c}=XLSX.utils.decode_cell(alamat);const baris=r-awal.r,kolom=c-awal.c;
      if(baris<0||kolom<0)continue;
      while(rows.length<=baris)rows.push([]);
      while(rows[baris].length<=kolom)rows[baris].push('');
      rows[baris][kolom]=SEL_RUMUS_TANPA_NILAI;
    }
  }
  return rows;
}

export function isExcelFileName(name){return /\.(xlsx|xls)$/i.test(String(name||''));}
