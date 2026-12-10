; Buka e-Rapor LANGSUNG dari .exe setelah dipasang, bukan lewat shortcut.
;
; Bawaan electron-builder membuka aplikasi lewat shortcut Start Menu (e-Rapor.lnk) dengan
; ShellExecute "open". Pada sebagian laptop Windows pengaturan berkas .lnk rusak, sehingga
; tepat setelah memasang muncul pesan "This file does not have an app associated with it"
; dan aplikasi tidak terbuka - padahal pemasangannya berhasil. Berkas .exe selalu dapat
; dibuka, jadi $launchLink diarahkan ke sana. Macro ini dijalankan installer sesudah
; $launchLink diisi dan sebelum aplikasi dibuka. Shortcut Desktop dan Start Menu tetap dibuat.
!macro customInstall
  StrCpy $launchLink "$INSTDIR\${APP_EXECUTABLE_FILENAME}"
!macroend
