package id.sch.sdn.satriajaya01.erapor;

import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.os.ParcelFileDescriptor;
import android.print.PageRange;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintManager;
import android.provider.Settings;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;

import com.getcapacitor.BridgeActivity;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Locale;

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
            WebView webView = getBridge().getWebView();
            manager.print(jobName, new AdaptorCetakRapor(webView, webView.createPrintDocumentAdapter(jobName)), attributes);
        });
    }

    /* GARIS KAKI RAPOR MENGIKUTI MARGIN PRINTER YANG SEBENARNYA (v1.4.50).
       Setiap kali guru memilih printer atau ukuran kertas di dialog cetak, Android memanggil
       onLayout dengan ukuran kertas dan margin minimum printer itu. Ukuran tersebut diteruskan ke
       halaman (src/services/kaki-rapor.js) supaya jarak garis kaki dihitung ulang dengan area
       cetak yang benar, baru kemudian WebView menyusun halamannya. Bila halaman tidak menjawab,
       pencetakan tetap berjalan seperti biasa. */
    private static final class AdaptorCetakRapor extends PrintDocumentAdapter {
        private final WebView webView;
        private final PrintDocumentAdapter asli;
        AdaptorCetakRapor(WebView webView, PrintDocumentAdapter asli) { this.webView = webView; this.asli = asli; }
        @Override public void onStart() { asli.onStart(); }
        @Override public void onFinish() { asli.onFinish(); }
        @Override public void onWrite(PageRange[] pages, ParcelFileDescriptor destination, CancellationSignal cancellationSignal, WriteResultCallback callback) {
            asli.onWrite(pages, destination, cancellationSignal, callback);
        }
        @Override public void onLayout(PrintAttributes oldAttributes, PrintAttributes newAttributes, CancellationSignal cancellationSignal, LayoutResultCallback callback, Bundle extras) {
            String js = "0";
            try {
                PrintAttributes.MediaSize kertas = newAttributes.getMediaSize();
                PrintAttributes.Margins margin = newAttributes.getMinMargins();
                if (kertas != null) {
                    double lebar = kertas.getWidthMils() * 0.0254, tinggi = kertas.getHeightMils() * 0.0254;
                    double atas = margin == null ? 0 : margin.getTopMils() * 0.0254, bawah = margin == null ? 0 : margin.getBottomMils() * 0.0254;
                    double kiri = margin == null ? 0 : margin.getLeftMils() * 0.0254, kanan = margin == null ? 0 : margin.getRightMils() * 0.0254;
                    js = String.format(Locale.US,
                        "(function(){try{return globalThis.eRaporAturKakiRapor?globalThis.eRaporAturKakiRapor({lebar:%.2f,tinggi:%.2f,atas:%.2f,bawah:%.2f,kiri:%.2f,kanan:%.2f}):-1}catch(e){return -2}})()",
                        lebar, tinggi, atas, bawah, kiri, kanan);
                }
            } catch (RuntimeException ignored) { js = "0"; }
            final boolean[] selesai = { false };
            Runnable lanjut = () -> {
                if (selesai[0]) return;
                selesai[0] = true;
                asli.onLayout(oldAttributes, newAttributes, cancellationSignal, callback, extras);
            };
            try {
                webView.evaluateJavascript(js, hasil -> lanjut.run());
                /* Pengaman: dialog cetak tidak boleh tertahan bila halaman tidak menjawab. */
                webView.postDelayed(lanjut, 3000);
            } catch (RuntimeException gagal) {
                lanjut.run();
            }
        }
    }

    private static final class NativeFileIOBridge {
        private final MainActivity activity;
        NativeFileIOBridge(MainActivity activity) { this.activity = activity; }
        @JavascriptInterface public void saveBase64(String filename, String mime, String base64) { activity.saveBase64Document(filename, mime, base64); }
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
}
