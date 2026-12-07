import { cpElements } from './curriculum-cp.js';

/* TP BAWAAN - TUJUAN PEMBELAJARAN TURUNAN CP, PER KELAS DAN PER SEMESTER (v1.4.47).

   DARI MANA ISINYA. Setiap TP diturunkan dari kalimat Capaian Pembelajaran resmi yang dimuat
   di `curriculum-cp-naskah.js`: Keputusan Kepala BSKAP Nomor 046/H/KR/2025 untuk mapel
   nasional dan Keputusan Kepala Dinas Pendidikan Provinsi Jawa Barat Nomor
   32817/Pk.05.02/Sekre/2022 untuk Bahasa Sunda. Tidak ada kompetensi yang ditambahkan di luar
   naskah CP tersebut.

   YANG BUKAN DARI PEMERINTAH. CP ditetapkan per FASE (dua kelas). Pembagiannya ke kelas dan
   semester di bawah ini adalah usulan urutan belajar yang wajar (misalnya bilangan sampai 20
   di kelas 1 sebelum sampai 100 di kelas 2). Pemerintah tidak menetapkan pembagian itu, jadi
   sekolah bebas mengubah, memindah, atau mengganti TP-nya.

   TIDAK OTOMATIS DIPAKAI. TP bawaan hanya masuk ke data sekolah bila Guru/Admin menekan
   "Pakai TP Bawaan" atau mengimpor berkas Excel TP Bawaan. Setelah itu TP menjadi TP sekolah
   biasa yang dapat diedit lewat Isi TP Semester.

   BENTUK: TP_BAWAAN[subjectId][kelas] = [ [TP Semester 1], [TP Semester 2] ]
   Satu TP ditulis 'Awal nama elemen CP | Kalimat TP'. Awal nama elemen dicocokkan dengan nama
   elemen CP fase tersebut (test menjaga setiap TP menemukan elemennya). */

const TP_BAWAAN={

  /* ---------------------------------------- Pendidikan Agama Islam dan Budi Pekerti */
  agama:{
    1:[[
      'Al-Qur|Mengenal dan melafalkan huruf hijaiah berharakat dengan benar',
      'Al-Qur|Membaca dan menghafal Surah al-Fātiḥah dengan benar',
      'Akidah|Menyebutkan rukun iman dan menunjukkan sikap beriman kepada Allah Swt.',
      'Akhlak|Membiasakan menyucikan dan memuji Allah Swt. melalui bacaan tasbih dan tahmid',
      'Fikih|Menyebutkan rukun Islam dan melafalkan dua kalimat syahadat (syahadatain) beserta artinya',
    ],[
      'Al-Qur|Membaca huruf hijaiah bersambung dengan benar',
      'Al-Qur|Membaca dan menghafal beberapa surah pendek Al-Qur’an dengan benar',
      'Akidah|Mengenal beberapa asmaulhusna beserta artinya',
      'Fikih|Mempraktikkan tata cara bersuci (istinja dan wudu) dengan benar',
      'Sejarah|Menceritakan kisah Nabi Adam a.s. dan meneladani sikapnya',
    ]],
    2:[[
      'Al-Qur|Membaca dan menghafal Surah al-Ikhlāṣ dan al-‘Aṣr dengan benar',
      'Al-Qur|Memahami hadis tentang kebersihan dan membiasakan hidup bersih',
      'Akidah|Menjelaskan iman kepada malaikat dan menyebutkan nama malaikat beserta tugasnya',
      'Fikih|Mempraktikkan tata cara salat fardu dengan benar',
    ],[
      'Akidah|Menjelaskan makna beberapa asmaulhusna dan meneladaninya dalam kehidupan sehari-hari',
      'Akhlak|Menunjukkan akhlak terpuji terhadap diri sendiri seperti jujur, disiplin, dan menjaga kebersihan diri',
      'Fikih|Melafalkan azan dan ikamah serta membiasakan zikir dan berdoa setelah salat',
      'Sejarah|Menceritakan kisah Nabi Nuh a.s. dan Nabi Ibrahim a.s. serta meneladani sikapnya',
    ]],
    3:[[
      'Al-Qur|Membaca dan menghafal beberapa surah pendek dengan tartil',
      'Akidah|Menjelaskan sifat-sifat wajib Allah Swt. dan meyakininya',
      'Akhlak|Menunjukkan sikap berbaik sangka (husnuzan) kepada Allah Swt.',
      'Fikih|Menjelaskan ketentuan puasa Ramadan dan membiasakan berpuasa',
    ],[
      'Al-Qur|Memahami ayat Al-Qur’an dan hadis tentang kewajiban salat',
      'Akidah|Menjelaskan makna beberapa asmaulhusna dan meneladaninya',
      'Akhlak|Menunjukkan akhlak terpuji terhadap orang tua dan keluarga',
      'Sejarah|Menceritakan kisah Nabi Muhammad saw. sebelum diangkat menjadi rasul',
    ]],
    4:[[
      'Al-Qur|Memahami ayat Al-Qur’an dan hadis tentang menjaga hubungan baik dengan sesama',
      'Akidah|Menjelaskan iman kepada kitab-kitab Allah Swt. dan rasul penerimanya',
      'Akhlak|Menunjukkan akhlak terpuji terhadap pendidik',
      'Fikih|Menjelaskan ketentuan dan tata cara salat Jumat',
    ],[
      'Akidah|Menjelaskan iman kepada rasul-rasul Allah Swt. dan sifat-sifatnya',
      'Fikih|Mempraktikkan tata cara salat sunah',
      'Fikih|Menjelaskan pengertian balig dan tanggung jawab yang menyertainya (taklīf)',
      'Sejarah|Menceritakan kisah Nabi Muhammad saw. setelah menjadi rasul pada periode Makkah',
    ]],
    5:[[
      'Al-Qur|Membaca dengan tartil dan memahami ayat Al-Qur’an tentang keragaman',
      'Akidah|Menjelaskan makna beberapa asmaulhusna dan meneladaninya dalam kehidupan sehari-hari',
      'Akhlak|Membiasakan berdoa dan bertawakal kepada Allah Swt.',
      'Fikih|Menjelaskan ketentuan puasa sunah dan membiasakannya',
    ],[
      'Al-Qur|Memahami hadis tentang keragaman dan menghargai perbedaan',
      'Akidah|Menjelaskan iman kepada hari akhir dan peristiwa yang terjadi pada hari akhir',
      'Akhlak|Menunjukkan akhlak terpuji terhadap teman dan tetangga',
      'Fikih|Menjelaskan ketentuan zakat, infak, dan sedekah',
      'Sejarah|Menceritakan kisah Nabi Muhammad saw. periode Madinah',
    ]],
    6:[[
      'Al-Qur|Membaca dan menghafal beberapa surah pendek dengan tartil serta memahami pesannya',
      'Akidah|Menjelaskan iman kepada qadāʾ dan qadr serta contohnya dalam kehidupan',
      'Akhlak|Menunjukkan sikap toleran dan akhlak terpuji terhadap nonmuslim',
      'Fikih|Membedakan hadiah, infak, dan sedekah serta membiasakan berbagi',
    ],[
      'Al-Qur|Menunjukkan sikap menghargai keragaman sesuai pesan ayat Al-Qur’an dan hadis',
      'Akhlak|Menunjukkan akhlak terpuji terhadap hewan dan tumbuhan',
      'Fikih|Membedakan makanan dan minuman yang halal dan haram serta membiasakan mengonsumsi yang halal',
      'Sejarah|Menceritakan kisah khulafaurasyidin dan meneladani sikapnya',
    ]],
  },

  /* ---------------------------------------- Pendidikan Agama Kristen dan Budi Pekerti */
  agama_kristen:{
    1:[[
      'Allah|Menjelaskan bahwa Allah menciptakan dirinya sebagai pribadi yang istimewa',
      'Allah|Mensyukuri dirinya sebagai ciptaan Allah melalui interaksi yang baik dengan lingkungan terdekat',
      'Manusia|Menceritakan dirinya sebagai pribadi yang bertumbuh dan berkembang',
      'Manusia|Menunjukkan sikap baik, ramah, dan sopan di rumah dan di sekolah',
    ],[
      'Gereja|Menjelaskan gereja sebagai tempat berkumpul dan beribadah',
      'Gereja|Membiasakan berdoa dan memuji Tuhan dalam kehidupan sehari-hari',
      'Alam|Menyebutkan alam dan lingkungan hidup sebagai ciptaan Allah',
      'Alam|Melakukan tugas sederhana memelihara alam dan lingkungan di rumah dan di sekolah',
    ]],
    2:[[
      'Allah|Menjelaskan pemeliharaan Allah pada dirinya melalui kehadiran keluarga',
      'Allah|Mensyukuri pemeliharaan Allah dengan menghormati anggota keluarga',
      'Manusia|Menunjukkan perbuatan baik kepada sesama di rumah dan di sekolah',
    ],[
      'Gereja|Menjelaskan keragaman suku bangsa sebagai anugerah Allah',
      'Gereja|Menunjukkan sikap menghargai teman yang berbeda suku bangsa',
      'Alam|Menjaga kebersihan lingkungan rumah dan sekolah sebagai tanggung jawab terhadap ciptaan Allah',
    ]],
    3:[[
      'Allah|Menjelaskan Allah menciptakan flora dan fauna',
      'Allah|Menjelaskan Allah menciptakan manusia, perempuan dan laki-laki, dengan keunikannya',
      'Allah|Menjelaskan pemeliharaan Allah melalui kehadiran orang-orang di sekitarnya',
      'Manusia|Menjelaskan diri sebagai makhluk individu dan sosial yang dapat bergaul dan bekerja sama dengan teman, saudara, dan orang tua',
    ],[
      'Manusia|Menunjukkan sikap disiplin di rumah dan di sekolah',
      'Gereja|Menjelaskan tugas panggilan gereja untuk bersekutu, bersaksi, dan melayani',
      'Alam|Menjelaskan kehadiran Allah dalam berbagai fenomena alam',
    ]],
    4:[[
      'Allah|Menjelaskan Allah sebagai penyelamat dalam kehidupan manusia',
      'Allah|Mengenal Allah sebagai pembaru kehidupan',
      'Gereja|Mengambil bagian dalam kegiatan bersekutu, bersaksi, dan melayani sesuai usianya',
    ],[
      'Gereja|Menjelaskan keragaman budaya dan agama sebagai anugerah Allah',
      'Gereja|Menunjukkan sikap menghargai teman yang berbeda budaya dan agama',
      'Alam|Melakukan upaya memelihara alam dan lingkungan sekitarnya',
    ]],
    5:[[
      'Allah|Menjelaskan karya Allah Pencipta melalui keluarga, sekolah, dan masyarakat',
      'Allah|Menjelaskan Allah memelihara seluruh umat manusia termasuk mereka yang berkebutuhan khusus',
      'Manusia|Menjelaskan bahwa manusia adalah makhluk terbatas yang membutuhkan Allah dan sesama',
      'Manusia|Menerapkan buah Roh dalam interaksi dengan sesama',
    ],[
      'Gereja|Menjelaskan pelayanan terhadap sesama sebagai tanggung jawab orang beriman',
      'Gereja|Melakukan tindakan pelayanan sederhana kepada sesama di lingkungan sekitar',
      'Alam|Menjelaskan kehadiran Allah melalui alam ciptaan-Nya',
    ]],
    6:[[
      'Allah|Menjelaskan karya Allah menyelamatkan manusia melalui Yesus Kristus',
      'Allah|Menjelaskan Allah membarui hidup manusia dan contohnya dalam kehidupan',
      'Manusia|Mewujudkan buah Roh seperti kasih, sukacita, dan kesabaran dalam pergaulan sehari-hari',
    ],[
      'Gereja|Menjelaskan pentingnya hidup rukun dan toleransi dalam masyarakat majemuk',
      'Gereja|Menunjukkan sikap toleran dan rukun dengan sesama yang berbeda',
      'Alam|Menjelaskan tanggung jawab orang beriman dalam memelihara alam dan lingkungan hidup',
      'Alam|Melakukan aksi nyata memelihara alam dan lingkungan hidup di sekitarnya',
    ]],
  },

  /* ---------------------------------------------------------------- Pendidikan Pancasila */
  pancasila:{
    1:[[
      'Pancasila|Mengenal bendera negara Merah Putih dan lagu kebangsaan Indonesia Raya',
      'Pancasila|Mengenal simbol dan sila-sila Pancasila dalam lambang negara Garuda Pancasila',
      'Undang-Undang|Mengenal aturan di lingkungan keluarga',
      'Undang-Undang|Menunjukkan sikap mematuhi aturan di lingkungan keluarga',
    ],[
      'Bhinneka|Mengenal semboyan Bhinneka Tunggal Ika',
      'Bhinneka|Mengidentifikasi identitas dirinya sesuai jenis kelamin, hobi, dan bahasa',
      'Negara|Mengenal karakteristik lingkungan tempat tinggal sebagai bagian dari wilayah NKRI',
    ]],
    2:[[
      'Pancasila|Menyebutkan sila-sila Pancasila beserta simbolnya dengan benar',
      'Pancasila|Menerapkan nilai-nilai Pancasila di lingkungan keluarga',
      'Undang-Undang|Menceritakan pengalaman mematuhi aturan di lingkungan keluarga',
    ],[
      'Bhinneka|Menghargai perbedaan identitas diri dan teman, termasuk agama dan kepercayaan, di lingkungan sekitar',
      'Negara|Mengenal karakteristik lingkungan sekolah sebagai bagian dari wilayah NKRI',
      'Negara|Mempraktikkan kerja sama menjaga lingkungan sekitar dalam keberagaman',
    ]],
    3:[[
      'Pancasila|Mengidentifikasi makna sila-sila Pancasila',
      'Pancasila|Memberi contoh penerapan sila-sila Pancasila dalam kehidupan sehari-hari',
      'Undang-Undang|Mengidentifikasi dan melaksanakan aturan di sekolah',
      'Undang-Undang|Mengidentifikasi hak dan kewajiban sebagai anggota keluarga',
    ],[
      'Bhinneka|Membedakan identitas diri, keluarga, dan teman sesuai budaya dan suku bangsa',
      'Bhinneka|Menghargai perbedaan identitas teman di lingkungan sekitar',
      'Negara|Mengidentifikasi lingkungan tempat tinggal (RT, RW, desa atau kelurahan, dan kecamatan) sebagai bagian dari wilayah NKRI',
    ]],
    4:[[
      'Pancasila|Mengenal karakter para perumus Pancasila',
      'Pancasila|Menunjukkan sikap bangga menggunakan bahasa Indonesia sebagai bahasa persatuan',
      'Undang-Undang|Mengidentifikasi dan melaksanakan aturan di lingkungan tempat tinggal',
      'Undang-Undang|Menerapkan hak dan kewajiban sebagai warga sekolah',
    ],[
      'Bhinneka|Membedakan dan menghargai keragaman bahasa, agama, dan kepercayaan di lingkungan sekitar',
      'Negara|Menunjukkan perilaku bekerja sama dalam keberagaman suku bangsa, sosial, dan budaya',
      'Negara|Menunjukkan sikap menjaga persatuan dan kesatuan di lingkungan sekitar',
    ]],
    5:[[
      'Pancasila|Menjelaskan kronologi sejarah kelahiran Pancasila',
      'Pancasila|Meneladani sikap para perumus Pancasila dan menerapkannya di lingkungan masyarakat',
      'Undang-Undang|Mengidentifikasi bentuk-bentuk norma yang berlaku di masyarakat',
      'Undang-Undang|Menerapkan hak dan kewajiban sebagai warga negara',
    ],[
      'Bhinneka|Mengidentifikasi sikap menghormati, menjaga, dan melestarikan keberagaman budaya di lingkungan sekitar',
      'Bhinneka|Menyajikan hasil identifikasi keberagaman budaya dalam bingkai Bhinneka Tunggal Ika',
      'Negara|Mengenal wilayah kabupaten/kota tempat tinggal sebagai bagian dari wilayah NKRI',
    ]],
    6:[[
      'Pancasila|Menghubungkan sila-sila Pancasila sebagai suatu kesatuan yang utuh',
      'Pancasila|Menguraikan makna nilai-nilai Pancasila sebagai dasar negara dan pandangan hidup bangsa',
      'Undang-Undang|Mengenal Pembukaan Undang-Undang Dasar Negara Republik Indonesia Tahun 1945',
      'Undang-Undang|Mempraktikkan musyawarah untuk membuat kesepakatan dan aturan bersama di keluarga dan sekolah',
    ],[
      'Bhinneka|Menunjukkan sikap menghormati dan melestarikan keberagaman budaya dalam kehidupan sehari-hari',
      'Negara|Mengenal wilayah provinsi tempat tinggal sebagai bagian dari wilayah NKRI',
      'Negara|Menunjukkan perilaku gotong royong untuk menjaga persatuan sebagai wujud bela negara',
    ]],
  },

  /* -------------------------------------------------------------------- Bahasa Indonesia */
  bindo:{
    1:[[
      'Menyimak|Memahami informasi dari percakapan sederhana tentang diri dan keluarga yang didengarkan',
      'Membaca|Mengenal huruf serta membaca suku kata dan kata sederhana dengan benar',
      'Berbicara|Bertanya dan menjawab dengan santun dalam percakapan tentang diri dan keluarga',
      'Menulis|Menulis permulaan huruf, suku kata, dan kata dengan benar di atas kertas',
    ],[
      'Menyimak|Memahami pesan dari teks sastra (dongeng, puisi anak, lagu) yang dibacakan',
      'Membaca|Membaca kalimat sederhana dengan fasih tentang diri dan keluarga',
      'Berbicara|Mengungkapkan perasaan dan gagasan secara lisan dengan bantuan gambar',
      'Menulis|Menulis kalimat sederhana dengan tulisan tangan yang rapi',
    ]],
    2:[[
      'Menyimak|Memahami informasi dari percakapan tentang kesehatan dan lingkungan sekitar yang didengarkan',
      'Membaca|Memahami isi bacaan sederhana tentang kesehatan dan lingkungan sekitar',
      'Berbicara|Menanggapi komentar teman, pendidik, atau orang dewasa dengan baik dan santun',
      'Menulis|Menulis beberapa kalimat sederhana tentang diri dan keluarga',
    ],[
      'Membaca|Memahami isi tayangan yang dipirsa tentang diri, keluarga, dan lingkungan sekitar',
      'Berbicara|Menceritakan kembali isi teks yang dibaca, dipirsa, atau didengar',
      'Menulis|Mengembangkan tulisan tangan yang semakin baik dengan huruf yang jelas dan rapi',
      'Menulis|Menulis teks sederhana tentang lingkungan sekitar dengan beberapa kalimat',
    ]],
    3:[[
      'Menyimak|Menentukan ide pokok informasi dari teks nonsastra yang dibacakan',
      'Membaca|Membaca kata-kata baru dengan fasih dari bacaan atau tayangan',
      'Membaca|Menentukan ide pokok dan ide pendukung dalam teks nonsastra',
      'Menulis|Menulis teks sederhana dengan rangkaian kalimat yang beragam',
    ],[
      'Menyimak|Memahami isi teks sastra (cerita, puisi) yang dibacakan',
      'Membaca|Menemukan pesan dalam teks sastra yang dibaca',
      'Berbicara|Menceritakan kembali isi teks yang dibaca, dipirsa, atau didengar dengan runtut',
      'Menulis|Menggunakan huruf kapital dan tanda baca dengan tepat dalam menulis',
    ]],
    4:[[
      'Membaca|Menemukan informasi dalam teks nonsastra berbentuk cetak atau elektronik',
      'Berbicara|Menyajikan pendapat dengan pilihan kata dan gestur yang sesuai',
      'Berbicara|Menggunakan volume dan intonasi yang tepat sesuai konteks saat berbicara',
      'Menulis|Menggunakan kosakata baru yang bermakna denotatif dalam menulis teks',
    ],[
      'Menyimak|Menyimpulkan isi informasi dari teks aural nonsastra dan sastra',
      'Membaca|Menemukan ide pokok, ide pendukung, dan pesan dalam teks sastra dan nonsastra',
      'Berbicara|Menanggapi pendapat dalam diskusi sesuai tata cara',
      'Menulis|Menulis berbagai tipe teks sederhana sesuai konteks dengan kaidah kebahasaan yang tepat',
    ]],
    5:[[
      'Menyimak|Menganalisis informasi dari teks nonsastra yang dibacakan atau didengarkan',
      'Membaca|Membaca kata-kata dengan berbagai pola kombinasi huruf dengan fasih',
      'Membaca|Menganalisis informasi dalam teks nonsastra berwujud visual atau audiovisual',
      'Menulis|Menulis teks berdasarkan hasil pengamatan dengan rangkaian kalimat kompleks',
    ],[
      'Menyimak|Menganalisis isi teks sastra yang dibacakan atau didengarkan',
      'Membaca|Menganalisis nilai-nilai dalam teks sastra',
      'Berbicara|Mempresentasikan gagasan dari berbagai tipe teks dengan efektif dan santun',
      'Menulis|Menulis teks berdasarkan pengalaman secara kreatif dan menarik',
    ]],
    6:[[
      'Membaca|Menganalisis informasi dan nilai dalam teks sastra dan nonsastra audiovisual',
      'Berbicara|Menyampaikan perasaan berdasarkan fakta atau imajinasi dalam bentuk teks sastra',
      'Menulis|Menggunakan kosakata bermakna denotatif dan konotatif dalam menulis',
      'Menulis|Menulis teks berdasarkan gagasan dengan kaidah kebahasaan yang tepat',
    ],[
      'Menyimak|Menyimpulkan informasi penting dari teks aural nonsastra dan sastra',
      'Berbicara|Mempresentasikan gagasan dengan penggunaan kosakata secara kreatif',
      'Menulis|Menulis teks sastra (cerita atau puisi) berdasarkan imajinasi secara kreatif dan indah',
      'Menulis|Menyunting tulisan sendiri sesuai kaidah kebahasaan',
    ]],
  },

  /* ------------------------------------------------------------------------- Matematika */
  mtk:{
    1:[[
      'Bilangan|Membaca, menulis, dan membilang bilangan cacah sampai 20 menggunakan benda konkret',
      'Bilangan|Membandingkan dan mengurutkan bilangan cacah sampai 20',
      'Bilangan|Melakukan penjumlahan dan pengurangan bilangan cacah sampai 10 menggunakan benda konkret',
      'Geometri|Menentukan posisi benda terhadap benda lain (kanan, kiri, depan, belakang, atas, bawah)',
    ],[
      'Bilangan|Melakukan penjumlahan dan pengurangan bilangan cacah sampai 20 menggunakan benda konkret',
      'Aljabar|Mengenali, meniru, dan melanjutkan pola bukan bilangan (gambar, warna, bunyi)',
      'Pengukuran|Membandingkan panjang dan berat benda secara langsung',
      'Geometri|Mengenal bangun datar (segitiga, segiempat, segi banyak, lingkaran) dan bangun ruang (balok, kubus, kerucut, bola)',
    ]],
    2:[[
      'Bilangan|Membaca, menulis, menentukan nilai tempat, membandingkan, dan mengurutkan bilangan cacah sampai 100',
      'Bilangan|Menyusun (komposisi) dan mengurai (dekomposisi) bilangan cacah sampai 100',
      'Aljabar|Memahami makna simbol "=" dalam kalimat matematika penjumlahan dan pengurangan sampai 20 menggunakan gambar',
      'Pengukuran|Mengukur dan mengestimasi panjang dan berat benda menggunakan satuan tidak baku',
    ],[
      'Bilangan|Mengenal pecahan setengah dan seperempat melalui konteks membagi benda sama banyak',
      'Pengukuran|Membandingkan durasi waktu berbagai kegiatan',
      'Geometri|Menyusun dan mengurai bangun datar (segitiga, segiempat, segi banyak)',
      'Analisis|Mengurutkan, mengelompokkan, dan menyajikan data dengan turus dan piktogram paling banyak 4 kategori',
    ]],
    3:[[
      'Bilangan|Membaca, menulis, menentukan nilai tempat, membandingkan, dan mengurutkan bilangan cacah sampai 1.000',
      'Bilangan|Menyelesaikan masalah penjumlahan dan pengurangan bilangan cacah sampai 1.000',
      'Aljabar|Menemukan nilai yang tidak diketahui dalam kalimat matematika penjumlahan dan pengurangan sampai 100',
      'Pengukuran|Mengukur panjang dan berat benda menggunakan satuan baku',
    ],[
      'Bilangan|Melakukan perkalian dan pembagian bilangan cacah sampai 100 dengan bantuan benda konkret dan gambar',
      'Bilangan|Membandingkan dan mengurutkan pecahan berpembilang satu dan pecahan berpenyebut sama',
      'Aljabar|Mengidentifikasi, meniru, dan mengembangkan pola gambar atau objek sederhana',
      'Analisis|Menyajikan dan membaca data dalam bentuk tabel, diagram gambar, dan piktogram',
    ]],
    4:[[
      'Bilangan|Membaca, menulis, membandingkan, mengurutkan, menyusun, dan mengurai bilangan cacah sampai 10.000',
      'Bilangan|Menyelesaikan masalah perkalian dan pembagian bilangan cacah sampai 100 serta mengenal kelipatan dan faktor',
      'Bilangan|Mengenal pecahan senilai serta menyatakan pecahan sebagai desimal dan persen',
      'Aljabar|Mengembangkan pola bilangan membesar dan mengecil yang melibatkan penjumlahan dan pengurangan sampai 100',
    ],[
      'Pengukuran|Menentukan hubungan antarsatuan panjang (cm, m) dan antarsatuan berat (g, kg)',
      'Pengukuran|Mengukur dan mengestimasi luas dan volume menggunakan satuan tidak baku dan satuan baku',
      'Geometri|Mendeskripsikan ciri bangun datar serta menyusun dan mengurainya dengan lebih dari satu cara',
      'Analisis|Menyajikan, menganalisis, dan menginterpretasi data dalam bentuk diagram batang',
    ]],
    5:[[
      'Bilangan|Membaca, menulis, menentukan nilai tempat, membandingkan, dan mengurutkan bilangan cacah sampai 1.000.000',
      'Bilangan|Melakukan operasi hitung bilangan cacah sampai 100.000 dan menyelesaikan masalah yang berkaitan dengan uang',
      'Bilangan|Membandingkan dan mengurutkan pecahan termasuk pecahan campuran serta mengubah pecahan ke bentuk lain',
      'Bilangan|Melakukan penjumlahan dan pengurangan pecahan',
    ],[
      'Bilangan|Melakukan perkalian dan pembagian pecahan dengan bilangan asli',
      'Aljabar|Menemukan nilai yang belum diketahui dalam kalimat matematika yang melibatkan empat operasi hitung sampai 1.000',
      'Pengukuran|Menentukan keliling dan luas segitiga, segiempat, dan segi banyak serta gabungannya',
      'Pengukuran|Menghitung durasi waktu dan mengukur besar sudut',
    ]],
    6:[[
      'Bilangan|Menyelesaikan masalah yang berkaitan dengan KPK dan FPB',
      'Bilangan|Membandingkan dan mengurutkan bilangan desimal satu angka di belakang koma',
      'Aljabar|Mengembangkan pola bilangan membesar dan mengecil yang melibatkan perkalian dan pembagian',
      'Aljabar|Menyelesaikan masalah sehari-hari yang berkaitan dengan rasio satuan dan proporsi',
    ],[
      'Geometri|Menyusun dan mengurai bangun ruang kubus, balok, dan gabungannya serta mengenali tampak depan, atas, dan samping',
      'Geometri|Membandingkan karakteristik antarbangun datar dan antarbangun ruang serta menentukan lokasi pada peta berpetak',
      'Analisis|Menyajikan dan menganalisis data dalam diagram batang dan tabel frekuensi',
      'Analisis|Menentukan kejadian dengan kemungkinan lebih besar atau lebih kecil dalam percobaan acak',
    ]],
  },

  /* ---------------------------------------------- IPAS (Fase B dan C, kelas 3 sampai 6) */
  ipas:{
    3:[[
      'Pemahaman|Menjelaskan bentuk dan fungsi pancaindra serta cara merawatnya',
      'Pemahaman|Menganalisis siklus hidup makhluk hidup dan upaya pelestariannya',
      'Pemahaman|Menyimpulkan proses perubahan wujud zat dalam kehidupan sehari-hari',
      'Keterampilan|Mengamati fenomena sederhana dan mencatat hasil pengamatannya',
    ],[
      'Pemahaman|Menjelaskan sumber dan bentuk energi serta perubahan bentuk energi dalam kehidupan sehari-hari',
      'Pemahaman|Menjelaskan peran, tugas, dan tanggung jawab serta interaksi sosial di sekitar tempat tinggal dan sekolah',
      'Pemahaman|Menjelaskan nilai mata uang dan fungsinya serta cara mengelola keuangan secara bijak',
      'Keterampilan|Mengajukan pertanyaan dan membuat prediksi sebelum melakukan pengamatan',
    ]],
    4:[[
      'Pemahaman|Membedakan jenis gaya dan pengaruhnya terhadap arah, gerak, dan bentuk benda',
      'Pemahaman|Menghasilkan solusi pelestarian sumber daya alam sebagai upaya mitigasi perubahan iklim',
      'Pemahaman|Mengenali letak kabupaten/kota dan provinsi tempat tinggal menggunakan peta konvensional atau digital',
      'Keterampilan|Melakukan penyelidikan sederhana menggunakan alat ukur sederhana dengan panduan pendidik',
    ],[
      'Pemahaman|Mengklasifikasikan ragam bentang alam dan keterkaitannya dengan profesi masyarakat',
      'Pemahaman|Mengidentifikasi ragam budaya daerah dan upaya melestarikannya',
      'Pemahaman|Menganalisis sejarah masyarakat di lingkungan tempat tinggal',
      'Keterampilan|Menyajikan data dalam bentuk turus dan diagram gambar serta mengomunikasikan hasil penyelidikan',
    ]],
    5:[[
      'Pemahaman|Menjelaskan sistem organ tubuh manusia dan cara menjaga kesehatannya',
      'Pemahaman|Menganalisis hubungan komponen biotik dan abiotik serta pengaruhnya terhadap ekosistem',
      'Pemahaman|Menjelaskan fenomena gelombang bunyi dan cahaya dalam kehidupan sehari-hari',
      'Keterampilan|Mengamati fenomena, mencatat hasilnya, serta mencari persamaan dan perbedaannya',
    ],[
      'Pemahaman|Menghasilkan upaya penghematan energi dan pemanfaatan sumber energi alternatif di sekitarnya',
      'Pemahaman|Menjelaskan letak dan kondisi geografis Indonesia menggunakan peta konvensional atau digital',
      'Pemahaman|Menerapkan kegiatan ekonomi masyarakat di lingkungan sekitar',
      'Keterampilan|Merencanakan dan melakukan penyelidikan secara mandiri untuk menjawab pertanyaan',
    ]],
    6:[[
      'Pemahaman|Menjelaskan sistem tata surya',
      'Pemahaman|Menjelaskan rotasi dan revolusi bumi serta akibatnya',
      'Pemahaman|Meninjau sejarah perjuangan para pahlawan di lingkungan sekitar tempat tinggal',
      'Keterampilan|Mengolah data dalam tabel dan grafik serta membandingkannya dengan prediksi',
    ],[
      'Pemahaman|Menemukan keragaman budaya nasional berdasarkan nilai kearifan lokal di wilayah tempat tinggal',
      'Pemahaman|Menunjukkan sikap menghargai keragaman budaya dalam konteks kebinekaan',
      'Keterampilan|Merefleksikan penyelidikan yang dilakukan dan memberikan saran perbaikan',
      'Keterampilan|Mengomunikasikan hasil penyelidikan secara utuh disertai argumen dalam berbagai media',
    ]],
  },

  /* -------------------------------------------- Pendidikan Jasmani, Olahraga, dan Kesehatan */
  pjok:{
    1:[[
      'Terampil|Mempraktikkan gerak dasar lokomotor (berjalan, berlari, melompat) dalam berbagai situasi gerak',
      'Terampil|Mempraktikkan gerak dasar nonlokomotor (menekuk, meliuk, memutar) dalam aktivitas jasmani',
      'Belajar|Menaati peraturan permainan untuk menumbuhkan fair play',
      'Memilih|Mengenali gaya hidup aktif dan sehat',
    ],[
      'Terampil|Mempraktikkan gerak dasar manipulatif (melempar, menangkap, menendang) dalam permainan sederhana',
      'Bergaya|Berpartisipasi dalam berbagai aktivitas jasmani dan menyebutkan manfaatnya',
      'Memilih|Mengenali manfaat komponen makanan bergizi seimbang',
      'Memilih|Mengenali situasi berisiko terhadap kesehatan dan keselamatan serta cara meminta bantuan orang dewasa terpercaya',
    ]],
    2:[[
      'Terampil|Mengeksplorasi berbagai strategi gerak dalam permainan sederhana',
      'Terampil|Mengeksplorasi konsep gerak (ruang, usaha, dan hubungan) dan menyimpulkan efektivitasnya',
      'Belajar|Menerapkan strategi kolaborasi saat berpartisipasi dalam aktivitas jasmani',
      'Bergaya|Berpartisipasi dalam aktivitas jasmani secara rutin dan mengidentifikasi manfaatnya',
    ],[
      'Terampil|Menerapkan gerak fundamental dalam aktivitas senam dan gerak berirama',
      'Belajar|Menaati peraturan dan bekerja sama dalam permainan kelompok',
      'Memilih|Membiasakan perilaku hidup bersih dan sehat dalam kehidupan sehari-hari',
      'Memilih|Mengenali potensi bahaya di rumah, sekolah, dan jalan serta strategi mencari bantuan',
    ]],
    3:[[
      'Terampil|Menghaluskan gerak fundamental lokomotor dan nonlokomotor dalam situasi gerak baru',
      'Terampil|Menyesuaikan strategi gerak dalam permainan bola untuk mendapatkan capaian keterampilan gerak',
      'Belajar|Menerapkan peraturan untuk menumbuhkan fair play dalam permainan',
      'Bergaya|Berpartisipasi dalam aktivitas jasmani dan mengenali faktor yang membuat aktivitas jasmani menyenangkan',
    ],[
      'Terampil|Menghaluskan gerak manipulatif dalam permainan dan olahraga sederhana',
      'Terampil|Memperagakan konsep gerak dalam rangkaian gerak senam',
      'Belajar|Berpartisipasi secara positif dalam kelompok atau tim',
      'Memilih|Mengidentifikasi pola makan sehat dan bergizi seimbang untuk menunjang aktivitas sehari-hari',
    ]],
    4:[[
      'Terampil|Menerapkan gerak fundamental dalam aktivitas atletik (lari, lompat, lempar)',
      'Belajar|Menerapkan strategi gerak sederhana dan memecahkan masalah gerak dalam permainan',
      'Bergaya|Melakukan aktivitas jasmani yang menyenangkan secara teratur',
      'Memilih|Mengenali risiko kesehatan akibat gaya hidup kurang aktif dan aktivitas jasmani untuk mencegahnya',
    ],[
      'Terampil|Memperagakan rangkaian gerak dalam aktivitas senam dan gerak berirama',
      'Belajar|Bekerja sama dan menaati peraturan dalam permainan beregu',
      'Memilih|Mempraktikkan penanganan cedera ringan sesuai prinsip pertolongan pertama',
    ]],
    5:[[
      'Terampil|Menyesuaikan keterampilan gerak dalam permainan bola besar dan bola kecil',
      'Terampil|Mentransfer strategi gerak yang dikuasai ke dalam situasi gerak yang berbeda',
      'Belajar|Menguji efektivitas penerapan strategi gerak dalam permainan',
      'Bergaya|Menjelaskan pengaruh aktivitas jasmani yang teratur terhadap kesehatan',
    ],[
      'Terampil|Menginvestigasi konsep gerak untuk meningkatkan keterampilan atletik',
      'Belajar|Merancang peraturan alternatif dan modifikasi permainan untuk mendukung fair play dan partisipasi inklusif',
      'Memilih|Menghubungkan gaya hidup, risiko kesehatan, dan aktivitas pencegahannya',
      'Memilih|Menjelaskan pola makan sehat berdasarkan informasi kandungan gizi pada makanan',
    ]],
    6:[[
      'Terampil|Menyesuaikan keterampilan gerak dalam rangkaian gerak senam dan aktivitas ritmik',
      'Belajar|Menjalankan berbagai peran untuk mencapai keberhasilan tim dalam permainan',
      'Bergaya|Mengidentifikasi rekomendasi aktivitas jasmani dan cara mencegah perilaku sedenter',
    ],[
      'Terampil|Menerapkan keterampilan dan strategi gerak dalam berbagai permainan dan olahraga',
      'Bergaya|Melakukan aktivitas jasmani sesuai rekomendasi untuk menjaga kebugaran',
      'Memilih|Mempraktikkan penanganan cedera sedang sesuai prinsip pertolongan pertama',
      'Memilih|Menerapkan pola hidup sehat sesuai rekomendasi otoritas kesehatan',
    ]],
  },

  /* --------------------------------------------------------------------------- Seni Rupa */
  seni_rupa:{
    1:[[
      'Mengalami|Mengenali dan menyebutkan unsur rupa titik dan garis pada benda di sekitar',
      'Berpikir|Mengenali dan menguji coba alat dan bahan menggambar yang dimiliki',
      'Menciptakan|Membuat gambar berdasarkan pengalaman sehari-hari',
      'Merefleksikan|Menceritakan karya sendiri dan bagian yang disukai',
    ],[
      'Mengalami|Mengenali dan menyebutkan unsur rupa warna dan bentuk pada benda di sekitar',
      'Menciptakan|Membuat karya seni rupa berdasarkan hasil pengamatan lingkungan sekitar',
      'Berdampak|Menghasilkan karya seni rupa yang mengungkapkan perasaan dirinya',
    ]],
    2:[[
      'Mengalami|Mengenali unsur rupa bidang dan tekstur pada benda di sekitar dan karya seni rupa',
      'Berpikir|Menguji coba alat dan bahan untuk mewarnai dan menempel',
      'Menciptakan|Membuat karya kolase dari bahan di sekitar',
      'Merefleksikan|Mengapresiasi karya sendiri dengan menyebutkan unsur rupa yang digunakan',
    ],[
      'Berpikir|Mengenali dan menguji coba bahan lunak untuk membentuk (plastisin atau tanah liat)',
      'Menciptakan|Membuat karya tiga dimensi sederhana berdasarkan pengamatan',
      'Berdampak|Menghasilkan karya seni rupa yang membuat dirinya senang dan bangga',
    ]],
    3:[[
      'Mengalami|Mengidentifikasi unsur rupa pada benda di sekitar dan karya seni rupa',
      'Berpikir|Mengenali alat dan bahan menggambar serta prosedur penggunaannya',
      'Menciptakan|Membuat gambar ekspresi berdasarkan pengalaman',
      'Merefleksikan|Mengapresiasi karya diri sendiri dan teman dengan kosakata seni rupa yang sesuai',
    ],[
      'Mengalami|Mengidentifikasi prinsip desain (keseimbangan, irama, kesatuan) pada benda di sekitar',
      'Menciptakan|Membuat karya pola hias berdasarkan pengamatan lingkungan sekitar',
      'Berdampak|Menghasilkan karya seni rupa yang menggambarkan perasaannya',
    ]],
    4:[[
      'Mengalami|Mengidentifikasi unsur rupa dan prinsip desain dalam karya seni rupa daerah',
      'Berpikir|Menguji coba alat dan bahan cetak atau cap serta prosedur penggunaannya',
      'Menciptakan|Membuat karya cetak sederhana berdasarkan pengamatan lingkungan',
    ],[
      'Berpikir|Menguji coba alat dan bahan karya tiga dimensi serta prosedur penggunaannya',
      'Menciptakan|Membuat karya tiga dimensi dari bahan di sekitar',
      'Merefleksikan|Mengapresiasi karya teman sekelas dengan kosakata seni rupa yang sesuai',
      'Berdampak|Menghasilkan karya seni rupa yang mewakili harapannya',
    ]],
    5:[[
      'Mengalami|Menjelaskan unsur rupa dalam benda di sekitar dan karya seni rupa',
      'Berpikir|Menguji coba variasi teknik menggambar dan mewarnai',
      'Menciptakan|Membuat gambar ilustrasi berdasarkan pengamatan dengan pengembangan imajinasi',
      'Merefleksikan|Mengapresiasi karya sendiri dan teman menggunakan kosakata seni rupa',
    ],[
      'Mengalami|Menjelaskan prinsip desain dalam benda di sekitar dan karya seni rupa',
      'Berpikir|Menguji coba variasi teknik penggunaan alat dan bahan untuk karya tiga dimensi',
      'Menciptakan|Membuat karya tiga dimensi berdasarkan pengalaman dengan pengembangan imajinasi',
    ]],
    6:[[
      'Mengalami|Menjelaskan unsur rupa dan prinsip desain pada karya seni rupa Nusantara',
      'Berpikir|Menguji coba variasi teknik pada media campuran',
      'Menciptakan|Membuat karya seni rupa media campuran berdasarkan imajinasi',
    ],[
      'Menciptakan|Merancang dan membuat karya seni rupa berdasarkan minatnya',
      'Merefleksikan|Mempresentasikan dan mengapresiasi karya sendiri dan teman dengan kosakata seni rupa',
      'Berdampak|Menghasilkan karya seni rupa yang mewakili minatnya untuk dipamerkan',
    ]],
  },

  /* ------------------------------------------- Bahasa Inggris (Fase B dan C, kelas 3-6) */
  bing:{
    3:[[
      'Menyimak|Merespons sapaan, perkenalan diri, dan instruksi sederhana dalam bahasa Inggris secara verbal atau nonverbal',
      'Menyimak|Menyebutkan nama benda di kelas, warna, dan angka dalam bahasa Inggris',
      'Membaca|Memahami kata dan kalimat pendek tentang diri sendiri dengan bantuan gambar',
      'Menulis|Menulis kata-kata sederhana tentang benda di sekitar dengan ejaan yang benar',
    ],[
      'Menyimak|Memahami dan merespons teks lisan sederhana tentang anggota keluarga dan hewan',
      'Membaca|Memahami teks tulis pendek tentang keluarga dan hewan peliharaan',
      'Menulis|Menulis kalimat pendek sederhana tentang keluarga',
    ]],
    4:[[
      'Menyimak|Memahami dan merespons teks lisan tentang kegiatan sehari-hari, hari, dan waktu',
      'Membaca|Memahami teks tulis pendek tentang kegiatan sehari-hari dan meresponsnya',
      'Menulis|Menulis kalimat sederhana tentang kegiatan sehari-hari',
    ],[
      'Menyimak|Memahami dan merespons teks multimodal sederhana tentang makanan, minuman, dan tempat di sekitar',
      'Membaca|Memahami teks pendek tentang makanan dan tempat umum lalu meresponsnya',
      'Menulis|Mengomunikasikan gagasan tentang benda kesukaan dalam teks tulis pendek atau multimodal',
    ]],
    5:[[
      'Menyimak|Memahami alur informasi teks lisan tentang topik sehari-hari dan meresponsnya dengan kalimat pendek',
      'Membaca|Menemukan gagasan utama dan informasi rinci dalam teks pendek tentang kegiatan sehari-hari',
      'Menulis|Menulis teks deskripsi sederhana tentang orang, hewan, atau benda',
    ],[
      'Menyimak|Merespons percakapan sederhana tentang kesukaan dan kemampuan secara lisan',
      'Membaca|Memahami alur informasi dalam teks multimodal tentang topik sehari-hari',
      'Menulis|Mengomunikasikan pengalaman dalam teks tulis sederhana',
    ]],
    6:[[
      'Menyimak|Merespons teks lisan tentang petunjuk arah dan lokasi dengan kalimat pendek',
      'Membaca|Memahami gagasan utama dan informasi rinci dari teks petunjuk sederhana',
      'Menulis|Menulis teks prosedur sederhana',
    ],[
      'Menyimak|Merespons teks lisan tentang rencana dan pengalaman sesuai konteks',
      'Membaca|Memahami teks naratif pendek dan meresponsnya sesuai konteks',
      'Menulis|Mempresentasikan ide dan pengalaman dalam teks tulis sederhana atau multimodal',
    ]],
  },

  /* ------------------------------------------------------------------------ Bahasa Sunda */
  sunda:{
    1:[[
      'Menyimak|Menyimak instruksi lisan sederhana berbahasa Sunda dengan saregep',
      'Membaca|Mengenal kosakata bahasa Sunda tentang anggota tubuh dan anggota keluarga dengan bantuan ilustrasi',
      'Berbicara|Melafalkan teks pendek berbahasa Sunda (kakawihan) dengan lafal dan lentong yang tepat',
      'Menulis|Menulis kata-kata bahasa Sunda dengan huruf lepas',
    ],[
      'Menyimak|Memahami pesan dari dongeng pendek berbahasa Sunda yang dibacakan',
      'Membaca|Memahami informasi dari teks pendek berbahasa Sunda tentang diri dan lingkungan',
      'Berbicara|Bertanya dan menjawab dengan bahasa Sunda yang benar dan santun',
      'Menulis|Menulis teks pendek berbahasa Sunda dengan beberapa kata',
    ]],
    2:[[
      'Menyimak|Memahami informasi dari teks aural berbahasa Sunda tentang lingkungan sekitar',
      'Membaca|Menambah kosakata bahasa Sunda tentang lingkungan sekitar dari teks bergambar',
      'Berbicara|Mengungkapkan gagasan berbahasa Sunda dengan bantuan gambar',
      'Menulis|Menulis kata-kata bahasa Sunda dengan huruf tegak bersambung',
    ],[
      'Membaca|Memahami isi teks fiksi pendek berbahasa Sunda yang dibaca',
      'Berbicara|Menceritakan kembali informasi yang dibaca atau didengar sesuai tatakrama Sunda',
      'Menulis|Menulis teks pendek berbahasa Sunda tentang kehidupan sehari-hari',
    ]],
    3:[[
      'Menyimak|Memahami ide pokok dan ide pendukung dari teks nonfiksi berbahasa Sunda yang didengar',
      'Membaca|Membaca teks deskripsi berbahasa Sunda dengan fasih dan memahami informasinya',
      'Berbicara|Berbicara bahasa Sunda dengan pilihan kata dan gestur yang santun sesuai norma budaya Sunda',
      'Menulis|Menulis tegak bersambung kalimat sederhana berbahasa Sunda',
    ],[
      'Menyimak|Memahami isi dongeng berbahasa Sunda melalui media audio atau audiovisual',
      'Membaca|Menambah kosakata baru dari teks berbahasa Sunda sesuai topik',
      'Berbicara|Mengajukan dan menanggapi pertanyaan berbahasa Sunda dalam percakapan',
      'Menulis|Menulis teks deskripsi sederhana berbahasa Sunda sesuai kaidah ejaan',
    ]],
    4:[[
      'Menyimak|Memaknai ide pokok dari instruksi lisan dan teks aural berbahasa Sunda',
      'Membaca|Memahami ide pokok dan ide pendukung teks informasional berbahasa Sunda',
      'Berbicara|Mengungkapkan gagasan dalam diskusi berbahasa Sunda sesuai kaidah bahasa dan norma budaya Sunda',
    ],[
      'Membaca|Memahami penokohan dalam teks narasi berbahasa Sunda',
      'Berbicara|Menceritakan kembali isi teks fiksi atau nonfiksi berbahasa Sunda',
      'Menulis|Menulis teks narasi sederhana berbahasa Sunda sesuai kaidah ejaan dan tata bahasa',
    ]],
    5:[[
      'Menyimak|Menganalisis informasi berupa fakta dan ciri objek dari teks berbahasa Sunda yang didengar',
      'Membaca|Membaca teks berbahasa Sunda dengan lancar dan memahami kosakata bermakna denotatif dan konotatif',
      'Berbicara|Menyampaikan informasi berbahasa Sunda secara fasih dan santun sesuai undak usuk basa',
      'Menulis|Menulis teks nonfiksi berbahasa Sunda dari hasil pengamatan',
    ],[
      'Menyimak|Menganalisis urutan proses dan nilai-nilai dari teks berbahasa Sunda yang didengar',
      'Membaca|Mengidentifikasi ide pokok, struktur, dan nilai dalam teks fiksi berbahasa Sunda',
      'Berbicara|Menyampaikan pesan dalam bentuk puisi Sunda secara indah dan menarik',
      'Menulis|Menulis kata-kata sederhana menggunakan aksara Sunda',
    ]],
    6:[[
      'Membaca|Membaca kalimat sederhana yang menggunakan aksara Sunda',
      'Berbicara|Menyampaikan informasi berdasarkan fakta atau pengalaman untuk meyakinkan mitra tutur',
      'Menulis|Menulis teks berbahasa Sunda yang menjelaskan hubungan sebab-akibat',
    ],[
      'Membaca|Menafsirkan nilai-nilai dalam teks fiksi dan nonfiksi berbahasa Sunda',
      'Berbicara|Menyajikan cerita atau puisi berbahasa Sunda secara kreatif untuk menghibur',
      'Menulis|Menulis prosa atau puisi berbahasa Sunda berdasarkan fakta dan imajinasi secara kreatif',
      'Menulis|Menulis teks untuk meyakinkan pembaca sesuai kaidah bahasa dan norma budaya Sunda',
    ]],
  },

  /* ---------------------------- Koding dan Kecerdasan Artifisial (Fase C, kelas 5 dan 6) */
  koding:{
    5:[[
      'Berpikir|Mengidentifikasi permasalahan sederhana dalam kehidupan sehari-hari',
      'Berpikir|Menerapkan langkah-langkah pemecahan masalah secara sistematis',
      'Literasi Digital|Menjelaskan konsep dasar, manfaat, dan dampak teknologi digital',
      'Literasi Digital|Mengenal bagian-bagian sistem komputer dan fungsinya',
    ],[
      'Berpikir|Menuliskan instruksi logis dan terstruktur menggunakan kosakata atau simbol',
      'Literasi Digital|Menerapkan pengamanan informasi pribadi dalam komunikasi daring',
      'Literasi Digital|Memanfaatkan internet untuk mencari informasi secara bijak',
      'Literasi Digital|Membuat dan membagikan konten digital berupa teks dan gambar',
    ]],
    6:[[
      'Literasi dan Etika|Menjelaskan konsep kecerdasan artifisial (KA) sederhana beserta manfaat dan dampaknya dalam kehidupan sehari-hari',
      'Literasi dan Etika|Menjelaskan prinsip bahwa KA dikembangkan untuk kesejahteraan manusia dan tidak boleh merugikan manusia',
      'Literasi dan Etika|Membedakan manusia dan komputer dalam penginderaan serta membedakan mesin cerdas dan mesin non-cerdas',
      'Literasi dan Etika|Menerapkan etika dasar penggunaan KA seperti empati dan tidak menyakiti orang lain',
    ],[
      'Pemanfaatan|Menyimulasikan secara sederhana cara kerja KA dalam mengenali pola',
      'Pemanfaatan|Mengklasifikasi benda konkret berdasarkan sifatnya seperti cara kerja KA',
      'Pemanfaatan|Menjelaskan bagaimana prediksi sistem KA dipengaruhi input benda konkret',
      'Berpikir|Menyusun instruksi terstruktur untuk menyelesaikan masalah sederhana',
    ]],
  },
};

const FASE_KELAS={1:'A',2:'A',3:'B',4:'B',5:'C',6:'C'};

function kunci(teks){return String(teks||'').toLowerCase().replace(/[’']/g,"'").replace(/\s+/g,' ').trim();}

/* Elemen CP dari awal nama elemen yang ditulis di data. */
function elemenDari(subjectId,phase,awal){
  const cari=kunci(awal);
  return cpElements(subjectId,phase).find(item=>kunci(item.name).startsWith(cari))||null;
}

export function subjectsWithTpBawaan(){return Object.keys(TP_BAWAAN);}

export function kelasTpBawaan(subjectId){
  return Object.keys(TP_BAWAAN[subjectId]||{}).map(Number);
}

/* TP bawaan satu mapel, satu kelas (1-6 atau "5A"), satu semester (1/2):
   [{name, elementId, elementName}] berurutan. Tidak ada: []. */
export function tpBawaan(subjectId,kelas,semester){
  const tingkat=Number.parseInt(String(kelas??''),10);
  const daftar=TP_BAWAAN[subjectId]?.[tingkat]?.[Number(semester)-1];
  if(!daftar)return [];
  const phase=FASE_KELAS[tingkat];
  return daftar.map(baris=>{
    const pisah=baris.indexOf('|');
    const elemen=elemenDari(subjectId,phase,baris.slice(0,pisah));
    return {name:baris.slice(pisah+1).trim(),elementId:elemen?.id||null,elementName:elemen?.name||''};
  });
}

export function jumlahTpBawaan(){
  let total=0;
  for(const mapel of Object.values(TP_BAWAAN))for(const semester of Object.values(mapel))for(const daftar of semester)total+=daftar.length;
  return total;
}
