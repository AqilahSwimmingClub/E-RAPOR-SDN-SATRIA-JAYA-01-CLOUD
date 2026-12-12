import com.sun.net.httpserver.HttpServer;
import id.sch.sdn.satriajaya01.erapor.DapodikInti;
import java.io.File;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.Arrays;
import java.util.concurrent.atomic.AtomicReference;

/* Dijalankan tests/dapodik-android-java.test.js. Mencetak "LULUS <nama>" per pemeriksaan,
   atau "GAGAL <nama>" lalu keluar dengan kode 1. */
public class UjiDapodikInti {
    static void cek(String nama, boolean ok) {
        if (!ok) { System.out.println("GAGAL " + nama); System.exit(1); }
        System.out.println("LULUS " + nama);
    }

    public static void main(String[] args) throws Exception {
        File folder = Files.createTempDirectory("dapodik").toFile();
        DapodikInti.Penyandi xor = new DapodikInti.Penyandi() {
            public byte[] enkripsi(byte[] isi) { byte[] h = isi.clone(); for (int i = 0; i < h.length; i++) h[i] ^= 0x5a; return h; }
            public byte[] dekripsi(byte[] isi) { return enkripsi(isi); }
        };
        String[] adaptor = {"127.0.0.1", "192.168.0.12"};
        DapodikInti inti = new DapodikInti(folder, xor, () -> Arrays.asList(adaptor));

        AtomicReference<String> auth = new AtomicReference<>("");
        AtomicReference<String> jalur = new AtomicReference<>("");
        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/", t -> {
            auth.set(String.valueOf(t.getRequestHeaders().getFirst("Authorization")));
            jalur.set(t.getRequestURI().toString());
            int status = 200; String isi = "{\"rows\":{\"npsn\":\"20218098\",\"nama\":\"SD \\\"Contoh\\\"\",\"semester_id\":\"20261\"}}";
            if (t.getRequestURI().getPath().endsWith("getGtk")) { status = 401; isi = ""; }
            if (t.getRequestURI().getPath().endsWith("getPembelajaran")) { status = 302; t.getResponseHeaders().add("Location", "http://8.8.8.8/"); isi = ""; }
            byte[] b = isi.getBytes(StandardCharsets.UTF_8);
            t.sendResponseHeaders(status, b.length == 0 ? -1 : b.length);
            if (b.length > 0) try (OutputStream o = t.getResponseBody()) { o.write(b); }
            t.close();
        });
        server.start();
        String base = "http://127.0.0.1:" + server.getAddress().getPort();

        cek("belum dikonfigurasi", inti.request("GET", "/WebService/getSekolah", "").contains("belum dikonfigurasi"));
        cek("token wajib saat pertama", inti.save(base, "20218098", "", "", "t").contains("Token Dapodik wajib diisi"));
        String pub = inti.save(base, "20218098", "", "RAHASIA-123", "2026-12-12T00:00:00Z");
        cek("bentuk publik tanpa token", pub.contains("\"tokenConfigured\":true") && !pub.contains("RAHASIA"));
        byte[] tersimpan = Files.readAllBytes(new File(folder, "dapodik-token.bin").toPath());
        cek("token tersandi di disk", !new String(tersimpan, StandardCharsets.UTF_8).contains("RAHASIA"));
        cek("konfigurasi tanpa token", !new String(Files.readAllBytes(new File(folder, "dapodik-config.txt").toPath()), StandardCharsets.UTF_8).contains("RAHASIA"));
        cek("token lama dipakai ulang", inti.save(base, "20218098", "20261", "", "t").contains("\"semesterId\":\"20261\"") && inti.loadPublic().contains("\"tokenConfigured\":true"));

        String jawab = inti.request("GET", "/WebService/getSekolah?npsn=20218098", "");
        cek("permintaan berhasil", jawab.startsWith("{\"status\":200,\"text\":"));
        cek("bearer token disisipkan native", auth.get().equals("Bearer RAHASIA-123"));
        cek("npsn ikut di jalur", jalur.get().equals("/WebService/getSekolah?npsn=20218098"));
        cek("teks dikutip aman", jawab.contains("SD \\\\\\\"Contoh\\\\\\\""));
        cek("401 dilaporkan sebagai status", inti.request("GET", "/WebService/getGtk?npsn=1", "").equals("{\"status\":401,\"text\":\"\"}"));
        cek("redirect tidak diikuti", inti.request("GET", "/WebService/getPembelajaran", "").equals("{\"status\":302,\"text\":\"\"}"));
        cek("endpoint bebas ditolak", inti.request("GET", "/../rahasia", "").contains("Endpoint Dapodik tidak dikenal")
            && inti.request("GET", "/WebService/getSekolah?npsn=1&x=2", "").contains("tidak dikenal"));
        cek("POST mengirim isi", inti.request("POST", "/WebService/postNilai", "{\"rows\":[]}").startsWith("{\"status\":200"));
        /* v1.5.8: jalur resmi e-Rapor (sama dengan aplikasi Windows) diterima apa adanya. */
        String[] resmi = {
            "/WebService/getSekolah?npsn=20218098&semester_id=20261",
            "/WebService/getMatevNilai?npsn=20218098&semester_id=20261&a_dari_template=1",
            "/WebService/getNilai?npsn=20218098&semester_id=20261&table=rapor&id_evaluasi=211b8d97-1f0f-4f0a-b74a-e5d5ea683a8c",
            "/WebService/postNilai?npsn=20218098&semester_id=20261&table=rapor"};
        boolean semuaResmi = true;
        for (String r : resmi) {
            String j = inti.request(r.contains("post") ? "POST" : "GET", r, "{}");
            semuaResmi &= j.startsWith("{\"status\":200") && jalur.get().equals(r);
        }
        cek("jalur resmi e-Rapor diterima", semuaResmi);
        cek("parameter asing tetap ditolak", inti.request("GET", "/WebService/getNilai?npsn=1&table=rapor&token=x", "").contains("tidak dikenal")
            && inti.request("GET", "/WebService/getNilai?npsn=1&id_evaluasi=../x", "").contains("tidak dikenal")
            && inti.request("GET", "/WebService/getNilai?semester_id=20261", "").contains("tidak dikenal"));
        cek("uji port hanya alamat privat", !DapodikInti.cobaPort("8.8.8.8", 53, 300) && !DapodikInti.cobaPort("dapodik.example", 80, 300)
            && DapodikInti.cobaPort("127.0.0.1", server.getAddress().getPort(), 1000));

        inti.save("http://8.8.8.8:5774", "20218098", "", "", "t");
        cek("alamat internet ditolak", inti.request("GET", "/WebService/getSekolah", "").contains("jaringan privat"));
        inti.save("http://26.227.137.128:5774", "20218098", "", "", "t");
        cek("Radmin tanpa VPN ditolak", inti.request("GET", "/WebService/getSekolah", "").contains("Sambungkan perangkat ini ke Radmin VPN"));
        inti.save("http://100.101.5.6:5774", "20218098", "", "", "t");
        cek("Tailscale tanpa VPN ditolak", inti.request("GET", "/WebService/getSekolah", "").contains("Tailscale"));
        adaptor[1] = "100.70.1.2";
        String vpn = inti.request("GET", "/WebService/getSekolah", "");
        cek("Tailscale dengan VPN lolos kebijakan", !vpn.contains("jaringan privat") && !vpn.contains("Sambungkan"));
        cek("hapus konfigurasi", inti.clear().contains("\"tokenConfigured\":false") && !new File(folder, "dapodik-token.bin").exists());
        server.stop(0);
    }
}
