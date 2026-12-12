package id.sch.sdn.satriajaya01.erapor;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.Inet4Address;
import java.net.Inet6Address;
import java.net.InetAddress;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.List;

/* INTI DAPODIK UNTUK ANDROID (v1.5.7).

   Padanan electron/dapodik-config.cjs + bagian jaringan electron/dapodik-client.cjs. Kelas ini
   sengaja hanya memakai java.* supaya dapat dikompilasi dan diuji tanpa Android SDK
   (tests/dapodik-android-java.test.js). Bagian khusus Android - kunci Android Keystore dan
   jembatan WebView - ada di MainActivity.

   TIGA PENJAGAAN YANG SAMA DENGAN VERSI WINDOWS:
   1. Token Dapodik hanya hidup di sini, terenkripsi, dan TIDAK PERNAH dikembalikan ke halaman.
      Halaman hanya menerima tokenConfigured true/false.
   2. Alamat Dapodik harus loopback/jaringan privat, atau alamat VPN (Radmin 26.x, Tailscale
      100.64/10) yang hanya diterima bila perangkat ini sendiri tersambung ke VPN yang sama.
      Semua alamat hasil DNS diperiksa; satu alamat publik cukup untuk menolak.
   3. Pesan kesalahan tidak pernah memuat URL lengkap, header, atau token. */
public final class DapodikInti {

    public interface Penyandi {
        byte[] enkripsi(byte[] isi) throws Exception;
        byte[] dekripsi(byte[] isi) throws Exception;
    }

    public interface PembacaAdaptor {
        List<String> alamatIpv4();
    }

    static final int BATAS_BYTE = 10 * 1024 * 1024;
    static final int BATAS_WAKTU_MS = 15000;

    private final File folder;
    private final Penyandi penyandi;
    private final PembacaAdaptor adaptor;

    public DapodikInti(File folder, Penyandi penyandi, PembacaAdaptor adaptor) {
        this.folder = folder;
        this.penyandi = penyandi;
        this.adaptor = adaptor;
    }

    private File berkasKonfigurasi() { return new File(folder, "dapodik-config.txt"); }
    private File berkasToken() { return new File(folder, "dapodik-token.bin"); }

    /* ------------------------------------------------------------------ Konfigurasi */

    static String bersih(String nilai, int maks) {
        String s = nilai == null ? "" : nilai.trim().replaceAll("\\s+", " ");
        return s.length() > maks ? s.substring(0, maks) : s;
    }

    static String angka(String nilai, int maks) {
        String s = nilai == null ? "" : nilai.replaceAll("\\D", "");
        return s.length() > maks ? s.substring(0, maks) : s;
    }

    private boolean tokenTersimpan() {
        File f = berkasToken();
        return f.exists() && f.length() > 0;
    }

    /* Berkas konfigurasi: empat baris (baseUrl, npsn, semesterId, updatedAt). Tidak pernah
       memuat token. */
    private String[] bacaKonfigurasi() {
        File f = berkasKonfigurasi();
        if (!f.exists()) return null;
        try {
            String[] baris = new String(bacaSemua(f), StandardCharsets.UTF_8).split("\n", -1);
            String[] hasil = new String[] {"", "", "", ""};
            for (int i = 0; i < 4 && i < baris.length; i++) hasil[i] = baris[i];
            return hasil;
        } catch (Exception e) {
            return null;
        }
    }

    public synchronized String loadPublic() {
        String[] k = bacaKonfigurasi();
        if (k == null) return "{\"baseUrl\":\"\",\"npsn\":\"\",\"semesterId\":\"\",\"updatedAt\":\"\",\"tokenConfigured\":false}";
        return "{\"baseUrl\":" + kutip(bersih(k[0], 300)) + ",\"npsn\":" + kutip(angka(k[1], 10))
            + ",\"semesterId\":" + kutip(bersih(k[2], 20)) + ",\"updatedAt\":" + kutip(bersih(k[3], 40))
            + ",\"tokenConfigured\":" + tokenTersimpan() + "}";
    }

    public synchronized String save(String baseUrl, String npsn, String semesterId, String token, String sekarang) {
        try {
            String alamat = bersih(baseUrl, 300);
            if (alamat.isEmpty()) return galat("Alamat Web Service Dapodik wajib diisi.");
            String nomor = angka(npsn, 10);
            if (nomor.isEmpty()) return galat("NPSN Dapodik wajib diisi.");
            String semester = angka(semesterId, 5);
            String rahasia = bersih(token, 500);
            /* Token cukup diisi sekali: kolom token kosong saat menyimpan ulang berarti
               "pakai token yang sudah tersimpan". */
            boolean pakaiLama = rahasia.isEmpty() && tokenTersimpan();
            if (rahasia.isEmpty() && !pakaiLama) return galat("Token Dapodik wajib diisi.");
            byte[] tersandi = null;
            if (!pakaiLama) {
                try { tersandi = penyandi.enkripsi(rahasia.getBytes(StandardCharsets.UTF_8)); }
                catch (Exception e) { return galat("Penyimpanan aman Android tidak tersedia. Token tidak disimpan."); }
            }
            if (!folder.exists() && !folder.mkdirs()) return galat("Konfigurasi Dapodik gagal disimpan. Folder aplikasi tidak dapat dibuat.");
            tulisAtomik(berkasKonfigurasi(), (alamat + "\n" + nomor + "\n" + semester + "\n" + bersih(sekarang, 40)).getBytes(StandardCharsets.UTF_8));
            if (tersandi != null) tulisAtomik(berkasToken(), tersandi);
            return loadPublic();
        } catch (Exception e) {
            return galat("Konfigurasi Dapodik gagal disimpan. Periksa ruang penyimpanan lalu coba lagi.");
        }
    }

    public synchronized String clear() {
        berkasKonfigurasi().delete();
        berkasToken().delete();
        return loadPublic();
    }

    private String bacaToken() throws Exception {
        if (!tokenTersimpan()) return "";
        return new String(penyandi.dekripsi(bacaSemua(berkasToken())), StandardCharsets.UTF_8).trim();
    }

    /* ------------------------------------------------------------------ Kebijakan alamat */

    static int[] oktet(String alamat) {
        if (alamat == null) return null;
        String[] p = alamat.trim().split("\\.");
        if (p.length != 4) return null;
        int[] hasil = new int[4];
        for (int i = 0; i < 4; i++) {
            if (!p[i].matches("\\d{1,3}")) return null;
            hasil[i] = Integer.parseInt(p[i]);
            if (hasil[i] > 255) return null;
        }
        return hasil;
    }

    static boolean privat(InetAddress alamat) {
        if (alamat.isLoopbackAddress() || alamat.isSiteLocalAddress() || alamat.isLinkLocalAddress()) return true;
        if (alamat instanceof Inet6Address) {
            byte b = alamat.getAddress()[0];
            return (b & 0xfe) == 0xfc; /* fc00::/7 */
        }
        return false;
    }

    /* "Radmin VPN", "Tailscale", atau null. */
    static String jaringanVpn(String alamat) {
        int[] o = oktet(alamat);
        if (o == null) return null;
        if (o[0] == 26) return "Radmin VPN";
        if (o[0] == 100 && o[1] >= 64 && o[1] <= 127) return "Tailscale";
        return null;
    }

    String periksaAlamat(InetAddress[] daftar) {
        if (daftar == null || daftar.length == 0) return "URL Dapodik harus mengarah ke komputer lokal atau jaringan privat.";
        List<String> lokal;
        try { lokal = adaptor.alamatIpv4(); } catch (Exception e) { lokal = java.util.Collections.emptyList(); }
        for (InetAddress a : daftar) {
            if (privat(a)) continue;
            String vpn = a instanceof Inet4Address ? jaringanVpn(a.getHostAddress()) : null;
            boolean satuVpn = false;
            if (vpn != null && lokal != null) for (String l : lokal) if (vpn.equals(jaringanVpn(l))) satuVpn = true;
            if (satuVpn) continue;
            if (vpn != null) return "Alamat ini milik jaringan " + vpn + ". Sambungkan perangkat ini ke " + vpn + " sekolah terlebih dahulu, lalu coba lagi.";
            return "URL Dapodik harus mengarah ke komputer lokal atau jaringan privat.";
        }
        return null;
    }

    /* ------------------------------------------------------------------ Permintaan */

    /* Jalur yang boleh diminta halaman: nama layanan Dapodik plus parameter yang dipakai e-Rapor
       resmi (v1.5.8: npsn, semester_id, a_dari_template, table, id_evaluasi). Parameter lain
       ditolak, supaya halaman tidak dapat menyusun URL bebas. */
    static final String POLA_JALUR = "/WebService/[A-Za-z]+(\\?npsn=\\d{1,10}"
        + "(&(semester_id=\\d{1,5}|a_dari_template=[01]|table=[a-z]{1,20}|id_evaluasi=[0-9A-Fa-f-]{1,40}))*)?";

    /* endpoint: "/WebService/getSekolah?npsn=...&semester_id=..." - jalur tetap milik aplikasi,
       bukan URL bebas. Jawaban: {"status":200,"text":"..."} atau {"error":"..."}. */
    public String request(String method, String endpoint, String bodyJson) {
        String metode = "POST".equals(method) ? "POST" : "GET";
        if (endpoint == null || !endpoint.matches(POLA_JALUR))
            return galat("Endpoint Dapodik tidak dikenal.");
        String[] k;
        String token;
        synchronized (this) {
            k = bacaKonfigurasi();
            if (k == null || bersih(k[0], 300).isEmpty() || !tokenTersimpan()) return galat("Dapodik belum dikonfigurasi pada perangkat ini.");
            try { token = bacaToken(); } catch (Exception e) { return galat("Konfigurasi Dapodik gagal dibaca. Simpan ulang token Dapodik."); }
            if (token.isEmpty()) return galat("Dapodik belum dikonfigurasi pada perangkat ini.");
        }
        URL dasar;
        try { dasar = new URL(bersih(k[0], 300)); }
        catch (Exception e) { return galat("URL Dapodik tidak valid. Contoh: http://192.168.1.10:5774"); }
        if (!"http".equals(dasar.getProtocol()) && !"https".equals(dasar.getProtocol())) return galat("URL Dapodik harus HTTP atau HTTPS.");
        InetAddress[] daftar;
        try { daftar = InetAddress.getAllByName(dasar.getHost()); }
        catch (Exception e) { return galat("Nama host Dapodik tidak dapat ditemukan pada jaringan ini."); }
        String tolak = periksaAlamat(daftar);
        if (tolak != null) return galat(tolak);

        HttpURLConnection sambungan = null;
        try {
            String jalur = dasar.getPath().replaceAll("/+$", "");
            URL tujuan = new URL(dasar.getProtocol(), dasar.getHost(), dasar.getPort(), jalur + endpoint);
            sambungan = (HttpURLConnection) tujuan.openConnection();
            sambungan.setInstanceFollowRedirects(false);
            sambungan.setConnectTimeout(BATAS_WAKTU_MS);
            sambungan.setReadTimeout(BATAS_WAKTU_MS);
            sambungan.setRequestMethod(metode);
            sambungan.setRequestProperty("Accept", "application/json");
            sambungan.setRequestProperty("Authorization", "Bearer " + token);
            if ("POST".equals(metode)) {
                byte[] isi = (bodyJson == null ? "{}" : bodyJson).getBytes(StandardCharsets.UTF_8);
                if (isi.length > 5 * 1024 * 1024) return galat("Data yang dikirim ke Dapodik terlalu besar.");
                sambungan.setDoOutput(true);
                /* Sama dengan e-Rapor resmi dan aplikasi Windows: satu baris JSON dengan
                   Content-Type form-urlencoded. */
                sambungan.setRequestProperty("Content-Type", "application/x-www-form-urlencoded");
                try (OutputStream out = sambungan.getOutputStream()) { out.write(isi); }
            }
            int status = sambungan.getResponseCode();
            if (status < 200 || status >= 300) return "{\"status\":" + status + ",\"text\":\"\"}";
            if (sambungan.getContentLengthLong() > BATAS_BYTE) return galat("Respons Dapodik terlalu besar untuk diproses.");
            byte[] jawaban;
            try (InputStream in = sambungan.getInputStream()) { jawaban = bacaTerbatas(in); }
            if (jawaban == null) return galat("Respons Dapodik terlalu besar untuk diproses.");
            return "{\"status\":" + status + ",\"text\":" + kutip(new String(jawaban, StandardCharsets.UTF_8)) + "}";
        } catch (java.net.SocketTimeoutException e) {
            return galat("Dapodik tidak menjawab tepat waktu. Pastikan aplikasi Dapodik sedang berjalan.");
        } catch (Exception e) {
            /* Pesan asli dapat memuat URL; diganti pesan yang dapat ditindaklanjuti. */
            return galat("Tidak dapat terhubung ke Dapodik. Pastikan aplikasi Dapodik berjalan, perangkat ini satu jaringan dengan komputer Dapodik, dan alamatnya benar.");
        } finally {
            if (sambungan != null) sambungan.disconnect();
        }
    }

    /* Cari Dapodik di Jaringan (v1.5.8): hanya membuka sambungan TCP sesaat ke alamat IPv4
       privat atau loopback yang ditulis langsung (tanpa DNS). Tidak ada token atau data yang
       dikirim. Padanan tcpOpen pada electron/dapodik-client.cjs. */
    public static boolean cobaPort(String host, int port, int batasMs) {
        int[] o = oktet(host);
        if (o == null || port < 1 || port > 65535) return false;
        boolean boleh = o[0] == 127 || o[0] == 10 || (o[0] == 172 && o[1] >= 16 && o[1] <= 31) || (o[0] == 192 && o[1] == 168);
        if (!boleh) return false;
        try (java.net.Socket s = new java.net.Socket()) {
            s.connect(new java.net.InetSocketAddress(host.trim(), port), Math.max(100, Math.min(batasMs, 5000)));
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    /* ------------------------------------------------------------------ Utilitas */

    static String galat(String pesan) { return "{\"error\":" + kutip(pesan) + "}"; }

    static String kutip(String s) {
        StringBuilder b = new StringBuilder(s.length() + 16).append('"');
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            switch (c) {
                case '"': b.append("\\\""); break;
                case '\\': b.append("\\\\"); break;
                case '\n': b.append("\\n"); break;
                case '\r': b.append("\\r"); break;
                case '\t': b.append("\\t"); break;
                default:
                    if (c < 0x20 || c == 0x2028 || c == 0x2029) b.append(String.format("\\u%04x", (int) c));
                    else b.append(c);
            }
        }
        return b.append('"').toString();
    }

    private static byte[] bacaTerbatas(InputStream in) throws Exception {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buffer = new byte[65536];
        int n;
        while ((n = in.read(buffer)) != -1) {
            out.write(buffer, 0, n);
            if (out.size() > BATAS_BYTE) return null;
        }
        return out.toByteArray();
    }

    private static byte[] bacaSemua(File f) throws Exception {
        try (InputStream in = new FileInputStream(f)) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buffer = new byte[8192];
            int n;
            while ((n = in.read(buffer)) != -1) out.write(buffer, 0, n);
            return out.toByteArray();
        }
    }

    private static void tulisAtomik(File tujuan, byte[] isi) throws Exception {
        File sementara = new File(tujuan.getParentFile(), tujuan.getName() + ".tmp");
        try (FileOutputStream out = new FileOutputStream(sementara, false)) {
            out.write(isi);
            out.flush();
            out.getFD().sync();
        }
        if (!sementara.renameTo(tujuan)) {
            tujuan.delete();
            if (!sementara.renameTo(tujuan)) throw new Exception("rename");
        }
    }
}
