package id.sch.sdn.satriajaya01.erapor;

import android.content.Context;
import android.content.Intent;
import android.database.Cursor;
import android.provider.DocumentsContract;
import android.provider.OpenableColumns;
import org.json.JSONObject;
import android.net.Uri;
import android.os.Bundle;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.provider.Settings;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;

import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.NetworkInterface;
import java.security.KeyStore;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

import com.getcapacitor.BridgeActivity;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

public class MainActivity extends BridgeActivity {
    private static final int SAVE_DOCUMENT_REQUEST = 6011;
    private byte[] pendingDocument;
    private String pendingMime = "application/octet-stream";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        WebView webView = getBridge().getWebView();
        webView.addJavascriptInterface(new NativeFileIOBridge(this), "NativeFileIO");
        webView.addJavascriptInterface(new NativePrintBridge(this), "NativePrint");
        webView.addJavascriptInterface(new NativeDbBridge(getFilesDir()), "NativeDb");
        webView.addJavascriptInterface(new NativeDapodikBridge(new DapodikInti(new File(getFilesDir(), "dapodik"), new PenyandiKeystore(), MainActivity::alamatIpv4Lokal)), "NativeDapodik");
        // BridgeActivity.load() (di super.onCreate) sudah meneruskan intent pembuka ke onNewIntent.
    }

    /* BUKA DENGAN e-RAPOR (v1.5.24).

       Alur sekolah: template Nilai Rapor diunduh, dikirim ke rekan lewat WhatsApp, lalu dikirim
       balik terisi DENGAN NAMA YANG SAMA. Lewat pemilih berkas Android, yang terpilih sering template
       kosong di folder Download. Kini berkas Excel/CSV dapat dibuka langsung dari WhatsApp atau
       pengelola berkas ("Buka dengan" / "Bagikan" -> e-Rapor): aplikasi membaca berkas ITU persis,
       lalu halaman Import Nilai Rapor mengambilnya lewat NativeFileIO.ambilBerkasMasuk(). */
    private static final int BATAS_BERKAS_MASUK = 10 * 1024 * 1024;
    private final Object kunciBerkasMasuk = new Object();
    private String berkasMasuk = null;

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        terimaBerkas(intent);
    }

    private static final String PENANDA_BERKAS = "id.sch.sdn.satriajaya01.erapor.BERKAS_DIPROSES";

    @SuppressWarnings("deprecation")
    private void terimaBerkas(Intent intent) {
        if (intent == null || intent.getBooleanExtra(PENANDA_BERKAS, false)) return;
        String action = intent.getAction();
        Uri uri = null;
        if (Intent.ACTION_VIEW.equals(action)) uri = intent.getData();
        else if (Intent.ACTION_SEND.equals(action)) {
            Object stream = intent.getParcelableExtra(Intent.EXTRA_STREAM);
            if (stream instanceof Uri) uri = (Uri) stream;
        }
        if (uri == null) return;
        // Satu intent hanya diproses sekali (Capacitor juga meneruskannya saat aplikasi dibuat ulang).
        intent.putExtra(PENANDA_BERKAS, true);
        final Uri sumber = uri;
        new Thread(() -> {
            try {
                String nama = "berkas.xlsx";
                long diubah = 0L;
                try (Cursor cursor = getContentResolver().query(sumber, null, null, null, null)) {
                    if (cursor != null && cursor.moveToFirst()) {
                        int kolomNama = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME);
                        if (kolomNama >= 0 && !cursor.isNull(kolomNama)) nama = cursor.getString(kolomNama);
                        int kolomWaktu = cursor.getColumnIndex(DocumentsContract.Document.COLUMN_LAST_MODIFIED);
                        if (kolomWaktu >= 0 && !cursor.isNull(kolomWaktu)) diubah = cursor.getLong(kolomWaktu);
                    }
                } catch (Exception ignored) {
                    // Nama dan waktu hanya keterangan; isi berkas tetap dibaca.
                }
                byte[] isi;
                try (InputStream masuk = getContentResolver().openInputStream(sumber)) {
                    if (masuk == null) return;
                    ByteArrayOutputStream keluar = new ByteArrayOutputStream();
                    byte[] buffer = new byte[16384];
                    int dibaca;
                    while ((dibaca = masuk.read(buffer)) != -1) {
                        if (keluar.size() + dibaca > BATAS_BERKAS_MASUK) return;
                        keluar.write(buffer, 0, dibaca);
                    }
                    isi = keluar.toByteArray();
                }
                JSONObject berkas = new JSONObject();
                berkas.put("name", nama);
                berkas.put("lastModified", diubah);
                berkas.put("base64", Base64.encodeToString(isi, Base64.NO_WRAP));
                synchronized (kunciBerkasMasuk) { berkasMasuk = berkas.toString(); }
            } catch (Exception ignored) {
                // Berkas yang tidak dapat dibaca diabaikan; guru tetap dapat memakai tombol Upload.
            }
        }).start();
    }

    /* Diambil SEKALI oleh halaman; setelah itu kosong lagi. */
    private String ambilBerkasMasuk() {
        synchronized (kunciBerkasMasuk) {
            String hasil = berkasMasuk == null ? "" : berkasMasuk;
            berkasMasuk = null;
            return hasil;
        }
    }

    private void saveBase64Document(String filename, String mime, String base64) {
        runOnUiThread(() -> {
            try {
                pendingDocument = Base64.decode(base64, Base64.DEFAULT);
                pendingMime = mime == null || mime.isEmpty() ? "application/octet-stream" : mime;
                Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType(pendingMime);
                intent.putExtra(Intent.EXTRA_TITLE, filename);
                startActivityForResult(intent, SAVE_DOCUMENT_REQUEST);
            } catch (Exception ignored) {
                pendingDocument = null;
            }
        });
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode != SAVE_DOCUMENT_REQUEST) return;
        byte[] document = pendingDocument;
        pendingDocument = null;
        if (resultCode != RESULT_OK || data == null || document == null) return;
        Uri uri = data.getData();
        if (uri == null) return;
        try (OutputStream stream = getContentResolver().openOutputStream(uri, "wt")) {
            if (stream != null) stream.write(document);
        } catch (Exception ignored) {
            // The Storage Access Framework keeps existing application data untouched.
        }
    }

    private String openPrinterSettings() {
        try {
            Intent intent = new Intent(Settings.ACTION_PRINT_SETTINGS);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(intent);
            return "OK";
        } catch (Exception first) {
            try {
                Intent intent = new Intent(Settings.ACTION_SETTINGS);
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(intent);
                return "OK";
            } catch (Exception second) {
                return "GAGAL:" + second;
            }
        }
    }

    private void printCurrentDocument(String title) {
        printDocument(title, "portrait");
    }

    /* Leger dicetak A4 LANDSCAPE. Dialog cetak Android tidak membaca @page dari halaman, jadi
       ukuran dan orientasi kertas diberikan lewat PrintAttributes; dokumen lain A4 potret. */
    private void printDocument(String title, String orientation) {
        runOnUiThread(() -> {
            PrintManager manager = (PrintManager) getSystemService(Context.PRINT_SERVICE);
            String jobName = title == null || title.isEmpty() ? getString(R.string.app_name) : title;
            /* v1.4.49: dokumen potret (Rapor, Cover, Perlengkapan, Transkrip) dibuka langsung
               dengan kertas A4. Sebelumnya atribut null membuat dialog memilih bawaan printer
               (sering Letter), padahal seluruh dokumen disusun untuk A4. Guru masih dapat
               mengganti ukuran kertas di dialog cetak. */
            PrintAttributes.MediaSize kertas = "landscape".equals(orientation)
                ? PrintAttributes.MediaSize.ISO_A4.asLandscape()
                : PrintAttributes.MediaSize.ISO_A4.asPortrait();
            PrintAttributes attributes = new PrintAttributes.Builder()
                .setMediaSize(kertas)
                .build();
            manager.print(jobName, getBridge().getWebView().createPrintDocumentAdapter(jobName), attributes);
        });
    }

    private static final class NativeFileIOBridge {
        private final MainActivity activity;
        NativeFileIOBridge(MainActivity activity) { this.activity = activity; }
        @JavascriptInterface public void saveBase64(String filename, String mime, String base64) { activity.saveBase64Document(filename, mime, base64); }
        @JavascriptInterface public String ambilBerkasMasuk() { return activity.ambilBerkasMasuk(); }
    }

    private static final class NativePrintBridge {
        private final MainActivity activity;
        NativePrintBridge(MainActivity activity) { this.activity = activity; }
        @JavascriptInterface public void printCurrentDocument(String title) { activity.printCurrentDocument(title); }
        @JavascriptInterface public void printDocument(String title, String orientation) { activity.printDocument(title, orientation); }
        /* Membuka pengaturan Pencetakan Android, tempat layanan cetak (Default Print Service,
           Mopria, plugin merek printer) diaktifkan agar printer muncul di dialog cetak. */
        @JavascriptInterface public String openPrinterSettings() { return activity.openPrinterSettings(); }
    }

    /* Database e-Rapor di folder data aplikasi (bukan localStorage WebView yang dibatasi ~5 MB).
       Protokolnya berupa teks dan tidak pernah melempar ke JavaScript; lihat src/services/native-db.js.
       Penulisan atomik: berkas sementara -> fsync -> versi lama menjadi .bak -> ganti berkas utama. */
    private static final class NativeDbBridge {
        private final File dir;
        NativeDbBridge(File filesDir) { this.dir = new File(filesDir, "erapor"); }
        private File utama() { return new File(dir, "database.json"); }
        private File cadangan() { return new File(dir, "database.json.bak"); }
        private File sementara() { return new File(dir, "database.json.tmp"); }

        private static String bacaTeks(File file) throws Exception {
            try (InputStream in = new FileInputStream(file); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
                byte[] buffer = new byte[65536];
                int n;
                while ((n = in.read(buffer)) != -1) out.write(buffer, 0, n);
                return new String(out.toByteArray(), StandardCharsets.UTF_8);
            }
        }

        @JavascriptInterface public synchronized String read() {
            try {
                File file = utama();
                if (!file.exists() || file.length() == 0) file = cadangan();
                if (!file.exists() || file.length() == 0) return "KOSONG";
                return "ADA:" + bacaTeks(file);
            } catch (Throwable error) {
                return "GAGAL:" + error;
            }
        }

        @JavascriptInterface public synchronized String write(String raw) {
            try {
                if (raw == null) return "GAGAL:isi kosong";
                if (!dir.exists() && !dir.mkdirs()) return "GAGAL:folder data aplikasi tidak dapat dibuat";
                byte[] bytes = raw.getBytes(StandardCharsets.UTF_8);
                if (dir.getUsableSpace() < (long) bytes.length + 1048576L) return "PENUH:ruang kosong tidak cukup";
                File tmp = sementara();
                try (FileOutputStream out = new FileOutputStream(tmp, false)) {
                    out.write(bytes);
                    out.flush();
                    out.getFD().sync();
                }
                if (tmp.length() != bytes.length) { tmp.delete(); return "GAGAL:berkas sementara tidak utuh"; }
                File main = utama();
                if (main.exists() && main.length() > 0 && !main.renameTo(cadangan())) { tmp.delete(); return "GAGAL:cadangan tidak dapat dibuat"; }
                if (!tmp.renameTo(main)) return "GAGAL:berkas database tidak dapat diganti";
                return "OK";
            } catch (Throwable error) {
                String pesan = String.valueOf(error);
                if (pesan.contains("ENOSPC") || pesan.toLowerCase().contains("no space")) return "PENUH:" + pesan;
                return "GAGAL:" + pesan;
            }
        }

        @JavascriptInterface public synchronized String discard() {
            try {
                sementara().delete();
                utama().delete();
                cadangan().delete();
                return "OK";
            } catch (Throwable error) {
                return "GAGAL:" + error;
            }
        }
    }

    /* ------------------------------------------------------------------ Dapodik (v1.5.7) */

    /* Alamat IPv4 milik perangkat ini, termasuk adaptor VPN (Tailscale/ZeroTier). Dipakai
       DapodikInti untuk memastikan alamat VPN Dapodik hanya diterima bila HP ini sendiri
       tersambung ke VPN yang sama. */
    static List<String> alamatIpv4Lokal() {
        List<String> hasil = new ArrayList<>();
        try {
            for (NetworkInterface ni : Collections.list(NetworkInterface.getNetworkInterfaces())) {
                if (!ni.isUp()) continue;
                for (InetAddress a : Collections.list(ni.getInetAddresses()))
                    if (a instanceof Inet4Address) hasil.add(a.getHostAddress());
            }
        } catch (Exception ignored) {
            // Tanpa daftar adaptor, alamat VPN ditolak; alamat lokal tetap dapat dipakai.
        }
        return hasil;
    }

    /* Token Dapodik dienkripsi AES-GCM dengan kunci yang tersimpan di Android Keystore. Kunci
       tidak pernah meninggalkan Keystore dan ikut terhapus bila aplikasi di-uninstall. */
    private static final class PenyandiKeystore implements DapodikInti.Penyandi {
        private static final String ALIAS = "erapor-dapodik-token";

        private SecretKey kunci() throws Exception {
            KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
            ks.load(null);
            if (ks.containsAlias(ALIAS)) return ((KeyStore.SecretKeyEntry) ks.getEntry(ALIAS, null)).getSecretKey();
            KeyGenerator gen = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
            gen.init(new KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .build());
            return gen.generateKey();
        }

        @Override public byte[] enkripsi(byte[] isi) throws Exception {
            Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
            c.init(Cipher.ENCRYPT_MODE, kunci());
            byte[] iv = c.getIV();
            byte[] sandi = c.doFinal(isi);
            byte[] hasil = new byte[1 + iv.length + sandi.length];
            hasil[0] = (byte) iv.length;
            System.arraycopy(iv, 0, hasil, 1, iv.length);
            System.arraycopy(sandi, 0, hasil, 1 + iv.length, sandi.length);
            return hasil;
        }

        @Override public byte[] dekripsi(byte[] isi) throws Exception {
            int panjangIv = isi[0] & 0xff;
            Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
            c.init(Cipher.DECRYPT_MODE, kunci(), new GCMParameterSpec(128, isi, 1, panjangIv));
            return c.doFinal(isi, 1 + panjangIv, isi.length - 1 - panjangIv);
        }
    }

    /* Jembatan ke halaman: hanya bentuk publik konfigurasi yang dikembalikan, token tidak
       pernah. Permintaan jaringan dikerjakan di thread latar; halaman mengambil jawabannya
       lewat ambil(id) secara berkala sehingga tidak ada yang membeku menunggu Dapodik. */
    private static final class NativeDapodikBridge {
        private final DapodikInti inti;
        private final ExecutorService pekerja = Executors.newSingleThreadExecutor();
        private final java.util.Map<String, String> jawaban = new java.util.concurrent.ConcurrentHashMap<>();
        NativeDapodikBridge(DapodikInti inti) { this.inti = inti; }

        @JavascriptInterface public String loadPublic() { return inti.loadPublic(); }
        @JavascriptInterface public String save(String baseUrl, String npsn, String semesterId, String token) {
            java.text.SimpleDateFormat waktu = new java.text.SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss'Z'", java.util.Locale.ROOT);
            waktu.setTimeZone(java.util.TimeZone.getTimeZone("UTC"));
            return inti.save(baseUrl, npsn, semesterId, token, waktu.format(new java.util.Date()));
        }
        @JavascriptInterface public String clear() { return inti.clear(); }
        @JavascriptInterface public void kirim(final String id, final String method, final String endpoint, final String body) {
            if (id == null || id.isEmpty()) return;
            /* Jawaban yang tidak pernah diambil (halaman ditutup) dibuang supaya tidak menumpuk. */
            if (jawaban.size() > 32) jawaban.clear();
            pekerja.execute(() -> {
                String hasil;
                try { hasil = inti.request(method, endpoint, body); }
                catch (Throwable t) { hasil = DapodikInti.galat("Permintaan ke Dapodik gagal. Coba lagi."); }
                jawaban.put(id, hasil);
            });
        }
        /* "MENUNGGU" selama Dapodik belum menjawab; jawaban hanya dapat diambil sekali. */
        @JavascriptInterface public String ambil(String id) {
            String hasil = id == null ? null : jawaban.remove(id);
            return hasil == null ? "MENUNGGU" : hasil;
        }

        /* Cari Dapodik di Jaringan (v1.5.8). Uji port memakai pekerja terpisah supaya tidak
           mengantre di belakang permintaan Dapodik, dan jawabannya disimpan di peta sendiri. */
        private final ExecutorService pekerjaPort = Executors.newFixedThreadPool(32);
        private final java.util.Map<String, String> jawabanPort = new java.util.concurrent.ConcurrentHashMap<>();
        @JavascriptInterface public String alamatLokal() {
            StringBuilder b = new StringBuilder("[");
            for (String a : alamatIpv4Lokal()) { if (b.length() > 1) b.append(','); b.append(DapodikInti.kutip(a)); }
            return b.append(']').toString();
        }
        @JavascriptInterface public void cobaPort(final String id, final String host, final int port, final int batasMs) {
            if (id == null || id.isEmpty()) return;
            if (jawabanPort.size() > 1024) jawabanPort.clear();
            pekerjaPort.execute(() -> jawabanPort.put(id, String.valueOf(DapodikInti.cobaPort(host, port, batasMs))));
        }
        @JavascriptInterface public String ambilPort(String id) {
            String hasil = id == null ? null : jawabanPort.remove(id);
            return hasil == null ? "MENUNGGU" : hasil;
        }
    }
}
