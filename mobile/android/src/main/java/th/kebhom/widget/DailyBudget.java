package th.kebhom.widget;

import android.app.PendingIntent;
import android.appwidget.*;
import android.content.*;
import android.net.Uri;
import android.widget.RemoteViews;
import java.util.Locale;
import org.json.JSONObject;

public class DailyBudget extends AppWidgetProvider {
    static void refresh(Context c) {
        SharedPreferences p = Balance.prefs(c);
        String site = p.getString("site", "");
        String key = WidgetStore.key(p);
        boolean visible = p.getBoolean("visible", false);
        String value = key.isEmpty() ? "แตะเพื่อจับคู่" : "฿ ••••••";
        String status = "Kebhom · งบวันนี้";
        String sub = "";
        if (visible && !key.isEmpty()) {
            try {
                JSONObject result = WidgetStore.balance(p, site, key);
                if (result == null) {
                    if (!key.equals(WidgetStore.key(p))) return;
                    p.edit().clear().apply();
                    key = "";
                    value = "จับคู่ใหม่";
                } else {
                    double monthlyBudget = result.optDouble("monthlyBudget", 0);
                    double dailyBudget = result.optDouble("dailyBudget", 0);
                    double dailyRemaining = result.optDouble("dailyRemaining", 0);
                    double spentToday = result.optDouble("spentToday", 0);
                    if (monthlyBudget <= 0) {
                        value = "ยังไม่ได้ตั้งงบ";
                        sub = "ตั้งงบเดือนในเว็บ Kebhom";
                    } else if (dailyRemaining < 0) {
                        value = String.format(Locale.US, "เกิน ฿ %,.0f", Math.abs(dailyRemaining));
                        sub = String.format(Locale.US, "ใช้ไป ฿ %,.0f / งบวันละ ฿ %,.0f", spentToday, dailyBudget);
                    } else {
                        value = String.format(Locale.US, "฿ %,.0f", dailyRemaining);
                        sub = String.format(Locale.US, "ใช้ไป ฿ %,.0f / งบวันละ ฿ %,.0f", spentToday, dailyBudget);
                    }
                    if (result.optBoolean("cached")) status = "ข้อมูลเดิม";
                    status += " · " + new java.text.SimpleDateFormat("dd/MM HH:mm", Locale.US)
                        .format(new java.util.Date(result.getLong("updated")));
                }
            } catch (Exception e) { value = "อัปเดตไม่ได้"; }
        }
        if (!key.equals(WidgetStore.key(p)) || (visible != p.getBoolean("visible", false) && !key.isEmpty())) return;
        RemoteViews views = new RemoteViews(c.getPackageName(), R.layout.widget_daily);
        views.setTextViewText(R.id.value, value);
        views.setTextViewText(R.id.status, status);
        views.setTextViewText(R.id.sub, sub);
        int flags = PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT;
        PendingIntent openApp = PendingIntent.getActivity(c, 10, new Intent(c, MainActivity.class), flags);
        views.setOnClickPendingIntent(R.id.value, openApp);
        views.setOnClickPendingIntent(R.id.status, openApp);
        for (int id : new int[]{R.id.add, R.id.scan}) {
            String action = id == R.id.add ? "add" : "scan";
            Intent deepLink = new Intent(Intent.ACTION_VIEW, Uri.parse("kebhom://" + action), c, MainActivity.class);
            views.setOnClickPendingIntent(id, PendingIntent.getActivity(c, id + 10, deepLink, flags));
        }
        AppWidgetManager.getInstance(c).updateAppWidget(new ComponentName(c, DailyBudget.class), views);
    }

    @Override public void onUpdate(Context c, AppWidgetManager manager, int[] ids) {
        PendingResult pending = goAsync();
        Balance.queue.execute(() -> {
            try { refresh(c); } finally { pending.finish(); }
        });
    }
}
