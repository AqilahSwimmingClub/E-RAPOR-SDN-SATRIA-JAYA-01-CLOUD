package id.sch.sdn.satriajaya01.erapor;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.NetworkInterface;
import java.net.Socket;
import java.net.SocketTimeoutException;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.util.Collections;
import java.util.Iterator;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/**
 * Jalur Dapodik untuk aplikasi Android, setara dengan proses utama aplikasi Windows.
 *
 * - Token Dapodik disimpan terenkripsi dengan kunci Android Keystore dan TIDAK PERNAH
 *   dikembalikan ke halaman. Halaman hanya mengirim penanda; token dipasang di sini.
 * - Permintaan HTTP hanya boleh ke alamat IP jaringan lokal (laptop Dapodik di WiFi sekolah)
 *   atau komputer ini sendiri, sehingga token tidak pernah terkirim ke internet.
 * - Seluruh logika format e-Rapor ada di src/services/dapodik-client-core.js (sama dengan
 *   Windows); kelas ini hanya menyediakan HTTP, uji port, alamat jaringan, dan penyimpanan.
 */
final class NativeDapodikBridge {
    static final String TOKEN_PLACEHOLDER = "__TOKEN_DAPODIK_ANDROID__";
    private static final String PREFS = "erapor_dapodik";
    private static final String KEY_ALIAS = "erapor_dapodik_token";
    private static final int MAX_BODY = 10 * 1024 * 1024;

    private final Context context;
    private final WebView webView;
    private final ExecutorService pool = Executors.newFixedThreadPool(32);

    NativeDapodikBridge(Context context, WebView webView) {
        this.context = context.getApplicationContext();
        this.webView = webView;
    }

    private SharedPreferences prefs() { return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE); }

    // ---------- Penyimpanan konfigurasi ----------

    @JavascriptInterface
    public String loadPublic() {
        SharedPreferences p = prefs();
        try {
            JSONObject o = new JSONObject();
            o.put("baseUrl", p.getString("baseUrl", ""));
            o.put("npsn", p.getString("npsn", ""));
            o.put("semesterId", p.getString("semesterId", ""));
            o.put("updatedAt", p.getString("updatedAt", ""));
            o.put("tokenConfigured", !p.getString("token", "").isEmpty());
            return o.toString();
        } catch (Exception e) {
            return "{\"baseUrl\":\"\",\"npsn\":\"\",\"semesterId\":\"\",\"updatedAt\":\"\",\"tokenConfigured\":false}";
        }
    }

    @JavascriptInterface
    public String save(String json) {
        try {
            JSONObject in = new JSONObject(json);
            String baseUrl = in.optString("baseUrl", "").trim();
            String npsn = in.optString("npsn", "").replaceAll("\\D", "");
            // Semester boleh kosong = otomatis ikut semester aktif Dapodik (sama dengan Windows).
            String semesterId = in.optString("semesterId", "").replaceAll("\\D", "");
            String token = in.optString("token", "").trim();
            if (baseUrl.isEmpty()) return error("Alamat Web Service Dapodik wajib diisi.");
            if (npsn.isEmpty()) return error("NPSN Dapodik wajib diisi.");
            SharedPreferences.Editor e = prefs().edit();
            if (!token.isEmpty()) {
                e.putString("token", encrypt(token));
            } else if (prefs().getString("token", "").isEmpty()) {
                return error("Token Dapodik wajib diisi.");
            }
            e.putString("baseUrl", baseUrl.length() > 300 ? baseUrl.substring(0, 300) : baseUrl);
            e.putString("npsn", npsn.length() > 10 ? npsn.substring(0, 10) : npsn);
            e.putString("semesterId", semesterId.length() > 5 ? semesterId.substring(0, 5) : semesterId);
            e.putString("updatedAt", new java.text.SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss'Z'", java.util.Locale.US) {{ setTimeZone(java.util.TimeZone.getTimeZone("UTC")); }}.format(new java.util.Date()));
            e.apply();
            return loadPublic();
        } catch (Exception ex) {
            return error("Konfigurasi Dapodik gagal disimpan di HP ini.");
        }
    }

    @JavascriptInterface
    public void clear() { prefs().edit().clear().apply(); }

    private static String error(String message) {
        try { return new JSONObject().put("error", message).toString(); } catch (Exception e) { return "{\"error\":\"Gagal.\"}"; }
    }

    private SecretKey key() throws Exception {
        KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
        ks.load(null);
        if (ks.containsAlias(KEY_ALIAS)) return ((KeyStore.SecretKeyEntry) ks.getEntry(KEY_ALIAS, null)).getSecretKey();
        KeyGenerator gen = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        gen.init(new KeyGenParameterSpec.Builder(KEY_ALIAS, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256).build());
        return gen.generateKey();
    }

    private String encrypt(String plain) throws Exception {
        Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
        c.init(Cipher.ENCRYPT_MODE, key());
        byte[] iv = c.getIV();
        byte[] enc = c.doFinal(plain.getBytes(StandardCharsets.UTF_8));
        return Base64.encodeToString(iv, Base64.NO_WRAP) + ":" + Base64.encodeToString(enc, Base64.NO_WRAP);
    }

    private String decryptToken() throws Exception {
        String saved = prefs().getString("token", "");
        if (saved.isEmpty()) return "";
        String[] parts = saved.split(":", 2);
        Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
        c.init(Cipher.DECRYPT_MODE, key(), new GCMParameterSpec(128, Base64.decode(parts[0], Base64.NO_WRAP)));
        return new String(c.doFinal(Base64.decode(parts[1], Base64.NO_WRAP)), StandardCharsets.UTF_8);
    }

    // ---------- Jaringan ----------

    /** Hanya IP jaringan lokal atau komputer ini; nama domain tidak diterima di Android. */
    static boolean isPrivateIPv4(String host) {
        String[] p = host.split("\\.");
        if (p.length != 4) return false;
        int[] n = new int[4];
        for (int i = 0; i < 4; i++) {
            if (!p[i].matches("\\d{1,3}")) return false;
            n[i] = Integer.parseInt(p[i]);
            if (n[i] > 255) return false;
        }
        return n[0] == 127 || n[0] == 10 || (n[0] == 172 && n[1] >= 16 && n[1] <= 31) || (n[0] == 192 && n[1] == 168);
    }

    @JavascriptInterface
    public String localIPv4() {
        JSONArray out = new JSONArray();
        try {
            for (NetworkInterface ni : Collections.list(NetworkInterface.getNetworkInterfaces())) {
                if (!ni.isUp() || ni.isLoopback()) continue;
                for (InetAddress a : Collections.list(ni.getInetAddresses())) {
                    if (a instanceof Inet4Address && isPrivateIPv4(a.getHostAddress())) out.put(a.getHostAddress());
                }
            }
        } catch (Exception ignored) { }
        return out.toString();
    }

    @JavascriptInterface
    public void probe(String id, String host, int port, int timeoutMs) {
        pool.execute(() -> {
            boolean open = false;
            if (isPrivateIPv4(host)) {
                try (Socket s = new Socket()) {
                    s.connect(new InetSocketAddress(host, port), Math.max(100, Math.min(timeoutMs, 3000)));
                    open = true;
                } catch (Exception ignored) { }
            }
            deliver(id, "{\"open\":" + open + "}");
        });
    }

    @JavascriptInterface
    public void request(String id, String json) {
        pool.execute(() -> deliver(id, doRequest(json)));
    }

    private String doRequest(String json) {
        HttpURLConnection conn = null;
        try {
            JSONObject in = new JSONObject(json);
            URL url = new URL(in.getString("url"));
            String host = url.getHost();
            if ("localhost".equalsIgnoreCase(host)) host = "127.0.0.1";
            if (!"http".equals(url.getProtocol()) && !"https".equals(url.getProtocol())) return failure("network");
            if (!isPrivateIPv4(host)) return failure("private");
            URL target = new URL(url.getProtocol(), host, url.getPort(), url.getFile());
            int timeout = Math.max(1000, Math.min(in.optInt("timeoutMs", 15000), 120000));
            conn = (HttpURLConnection) target.openConnection();
            conn.setInstanceFollowRedirects(false);
            conn.setConnectTimeout(timeout);
            conn.setReadTimeout(timeout);
            String method = in.optString("method", "GET").toUpperCase(java.util.Locale.US);
            conn.setRequestMethod(method);
            JSONObject headers = in.optJSONObject("headers");
            if (headers != null) {
                Iterator<String> keys = headers.keys();
                while (keys.hasNext()) {
                    String k = keys.next();
                    String v = headers.getString(k);
                    if ("authorization".equalsIgnoreCase(k)) {
                        // Token asli dipasang di sini; halaman hanya mengirim penanda.
                        if (!v.contains(TOKEN_PLACEHOLDER)) continue;
                        String token = decryptToken();
                        if (token.isEmpty()) continue;
                        v = v.replace(TOKEN_PLACEHOLDER, token);
                    }
                    conn.setRequestProperty(k, v);
                }
            }
            String body = in.has("body") && !in.isNull("body") ? in.getString("body") : null;
            if (body != null) {
                conn.setDoOutput(true);
                byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
                conn.setFixedLengthStreamingMode(bytes.length);
                try (OutputStream os = conn.getOutputStream()) { os.write(bytes); }
            }
            int status = conn.getResponseCode();
            InputStream is = status >= 400 ? conn.getErrorStream() : conn.getInputStream();
            String text = "";
            if (is != null) {
                try (InputStream stream = is) {
                    ByteArrayOutputStream buf = new ByteArrayOutputStream();
                    byte[] chunk = new byte[16384];
                    int n;
                    while ((n = stream.read(chunk)) != -1) {
                        if (buf.size() + n > MAX_BODY) return failure("too-large");
                        buf.write(chunk, 0, n);
                    }
                    text = new String(buf.toByteArray(), StandardCharsets.UTF_8);
                }
            }
            return new JSONObject().put("status", status).put("body", text).toString();
        } catch (SocketTimeoutException e) {
            return failure("timeout");
        } catch (Exception e) {
            // Pesan asli bisa memuat alamat atau token; tidak pernah diteruskan.
            return failure("network");
        } finally {
            if (conn != null) conn.disconnect();
        }
    }

    private static String failure(String code) { return "{\"failure\":\"" + code + "\"}"; }

    private void deliver(String id, String resultJson) {
        String safeId = JSONObject.quote(id == null ? "" : id);
        String script = "window.__nativeDapodikDone&&window.__nativeDapodikDone(" + safeId + "," + JSONObject.quote(resultJson) + ")";
        webView.post(() -> webView.evaluateJavascript(script, null));
    }
}
