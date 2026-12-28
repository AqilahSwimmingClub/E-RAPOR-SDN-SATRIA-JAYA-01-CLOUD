# Aturan kerja repository e-Rapor

## Setiap perubahan WAJIB menaikkan versi aplikasi

Pemilik aplikasi meminta setiap perbaikan/perubahan menaikkan nomor versi, supaya dari aplikasi
yang terpasang langsung terlihat apakah perbaikan sudah masuk. Naikkan versi patch (mis. 1.4.2
-> 1.4.3) dan versionCode (+1) dalam commit yang sama dengan perubahannya, di semua tempat ini:

Angka patch paling tinggi 99. Sesudah x.y.99, perubahan berikutnya naik ke x.(y+1).0, bukan
x.y.100. Contoh permintaan pemilik: 1.4.98 -> 1.4.99 -> 1.5.0 -> 1.5.1 -> ... -> 1.5.99 -> 1.6.0.
versionCode tetap naik +1 seperti biasa.

- `package.json` dan `package-lock.json` (dua kolom `"version"` teratas)
- `src/data/version.js`: `APP_VERSION`, `VERSION_CODE`, `BUILD_TAG` (`<versi>-<RINGKASAN>`),
  dan `PREVIOUS_RELEASE` (diisi versi & versionCode sebelumnya)
- `android/app/build.gradle`: bawaan `ERAPOR_VERSION_CODE` dan `ERAPOR_VERSION_NAME`
- `sw.js`: `APP_CACHE_VERSION` (`<versi>-<versionCode>`)
- `tests/migrations.test.js`: test "release v... uses versionCode ..." beserta `BUILD_TAG`
  dan `PREVIOUS_RELEASE`

Pengecualian dari pemilik: versi hanya naik bila aplikasi e-Rapor sendiri yang berubah. Perubahan
website Djawas Tech (`public/beli/`) atau tautan aplikasi lain ke website itu (mis. Djawas Digital
Test, Djawas EduPlay) TIDAK menaikkan versi.

`APP_SCHEMA_VERSION` hanya dinaikkan bila bentuk database memang berubah.

## Pull request

Jangan membuat pull request ke `main` sebelum pemilik selesai menguji build-nya dan memintanya.

## Template Nilai Rapor Manual: kolom Nama Siswa wajib tetap ada

Permintaan pemilik: template Import Nilai Rapor Manual (`reportTemplateCsv` di
`src/services/report-import.js`) WAJIB memuat kolom `Nama Siswa` di kolom B, bersebelahan
dengan `Nilai Manual`. Jangan menghapus atau memindahkannya; test di
`tests/template-nilai-rapor-manual.test.js` menjaganya.
