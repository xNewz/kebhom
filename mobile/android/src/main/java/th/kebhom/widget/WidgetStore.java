package th.kebhom.widget;

import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.util.Arrays;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import org.json.JSONObject;

final class WidgetStore {
    private static final String ALIAS = "kebhom.widget";
    private static SecretKey secret() throws Exception {
        KeyStore store = KeyStore.getInstance("AndroidKeyStore");
        store.load(null);
        SecretKey key = (SecretKey) store.getKey(ALIAS, null);
        if (key != null) return key;
        KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES,"AndroidKeyStore");
        generator.init(new KeyGenParameterSpec.Builder(ALIAS,
                KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build());
        return generator.generateKey();
    }

    private static String encrypt(String value, String context) throws Exception {
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.ENCRYPT_MODE, secret());
        cipher.updateAAD(context.getBytes(StandardCharsets.UTF_8));
        byte[] iv = cipher.getIV();
        byte[] encrypted = cipher.doFinal(value.getBytes(StandardCharsets.UTF_8));
        byte[] payload = Arrays.copyOf(iv, iv.length + encrypted.length);
        System.arraycopy(encrypted, 0, payload, iv.length, encrypted.length);
        return Base64.encodeToString(payload, Base64.NO_WRAP);
    }

    private static String read(SharedPreferences p, String name) throws Exception {
        String raw = p.getString(name, "");
        if (raw.isEmpty()) return "";
        byte[] payload = Base64.decode(raw, Base64.NO_WRAP);
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.DECRYPT_MODE, secret(), new GCMParameterSpec(128, payload, 0, 12));
        cipher.updateAAD((name + p.getString("site", "")).getBytes(StandardCharsets.UTF_8));
        return new String(cipher.doFinal(payload,12,payload.length-12),StandardCharsets.UTF_8);
    }

    static synchronized void pair(SharedPreferences p, String site, String key) throws Exception {
        p.edit().putString("site",site).putString("session",encrypt(key,"session"+site))
          .remove("key").remove("last").apply();
    }

    static synchronized String key(SharedPreferences p) {
        try {
            if (p.contains("key")) pair(p,p.getString("site",""),p.getString("key",""));
            return read(p,"session");
        } catch (Exception unavailable) { return ""; }
    }

    static JSONObject balance(SharedPreferences p,String site,String key) throws Exception {
        JSONObject result;
        try {
            result = Balance.call(site,"balance",key);
        } catch (java.io.IOException unavailable) {
            JSONObject cached = new JSONObject(read(p,"last"));
            long updated = cached.getLong("updated");
            long age = System.currentTimeMillis()-updated;
            java.time.ZoneId zone = java.time.ZoneId.of("Asia/Bangkok");
            if (age < 0 || age > 21600000 || !java.time.Instant.ofEpochMilli(updated).atZone(zone)
                .toLocalDate().equals(java.time.LocalDate.now(zone))) throw unavailable;
            return cached.put("cached",true);
        }
        if (result != null && key.equals(key(p)) && p.getBoolean("visible",false)) {
            try { p.edit().putString("last",encrypt(result.toString(),"last"+site)).apply(); }
            catch (Exception ignored) { p.edit().remove("last").apply(); }
        }
        return result;
    }
}
