package th.kebhom.widget;

import android.app.PendingIntent;
import android.appwidget.*;
import android.content.*;
import android.net.Uri;
import android.widget.RemoteViews;
import java.net.URL;
import javax.net.ssl.HttpsURLConnection;
import java.util.concurrent.Executors;
import java.util.concurrent.ExecutorService;
import java.util.Scanner;
import java.util.Locale;
import org.json.JSONObject;

public class Balance extends AppWidgetProvider {
    static final ExecutorService queue = Executors.newSingleThreadExecutor();
    static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences("widget", Context.MODE_PRIVATE);
    }

    static JSONObject call(String site, String action, String token) throws Exception {
        HttpsURLConnection conn = (HttpsURLConnection) new URL(site + "/api/widget?action=" + action).openConnection();
        try {
            conn.setInstanceFollowRedirects(false);
            conn.setConnectTimeout(3000);
            conn.setReadTimeout(4000);
            conn.setRequestMethod("POST");
            conn.setRequestProperty("Authorization", "Bearer " + token);
            if (conn.getResponseCode() == 401 || conn.getResponseCode() == 403) return null;
            if (conn.getResponseCode() != 200) throw new java.io.IOException();
            try (Scanner input = new Scanner(conn.getInputStream(), "UTF-8")) {
                return new JSONObject(input.useDelimiter("\\A").next());
            }
        } finally { conn.disconnect(); }
    }

    static void refresh(Context c) {
        SharedPreferences p = prefs(c);
        String site = p.getString("site", "");
        String key = WidgetStore.key(p);
        boolean visible = p.getBoolean("visible", false);
        String value = key.isEmpty() ? "แตะเพื่อจับคู่" : "฿ ••••••";
        String status = "Kebhom · ยอดคงเหลือ";
        if (visible && !key.isEmpty()) {
            try {
                JSONObject result = WidgetStore.balance(p, site, key);
                if (result == null) {
                    if (!key.equals(WidgetStore.key(p))) return;
                    p.edit().clear().apply();
                    key = "";
                    value = "จับคู่ใหม่";
                } else {
                    value = String.format(Locale.US, "฿ %,.2f", result.getDouble("balance"));
                    if (result.optBoolean("cached")) status = "ข้อมูลเดิม";
                    status += " · " + new java.text.SimpleDateFormat("dd/MM HH:mm", Locale.US)
                        .format(new java.util.Date(result.getLong("updated")));
                }
            } catch (Exception e) { value = "อัปเดตไม่ได้"; }
        }
        if (!key.equals(WidgetStore.key(p)) || (visible != p.getBoolean("visible", false) && !key.isEmpty())) return;
        RemoteViews views = new RemoteViews(c.getPackageName(), R.layout.widget);
        views.setTextViewText(R.id.value, value);
        views.setTextViewText(R.id.status, status);
        int flags = PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT;
        PendingIntent openApp = PendingIntent.getActivity(c, 0, new Intent(c, MainActivity.class), flags);
        views.setOnClickPendingIntent(R.id.value, openApp);
        views.setOnClickPendingIntent(R.id.status, openApp);
        for (int id : new int[]{R.id.add, R.id.scan}) {
            String action = id == R.id.add ? "add" : "scan";
            Intent deepLink = new Intent(Intent.ACTION_VIEW, Uri.parse("kebhom://" + action), c, MainActivity.class);
            views.setOnClickPendingIntent(id, PendingIntent.getActivity(c, id, deepLink, flags));
        }
        AppWidgetManager.getInstance(c).updateAppWidget(new ComponentName(c, Balance.class), views);
    }

    @Override public void onUpdate(Context c, AppWidgetManager manager, int[] ids) {
        PendingResult pending = goAsync();
        queue.execute(() -> {
            try { refresh(c); } finally { pending.finish(); }
        });
    }
}
