package th.kebhom.widget;

import android.app.Activity;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.graphics.Typeface;
import android.os.Bundle;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.Switch;
import android.widget.TextView;
import android.widget.Toast;

public class Setup extends Activity {
    private void refreshAll() {
        Balance.queue.execute(() -> {
            Balance.refresh(getApplicationContext());
            DailyBudget.refresh(getApplicationContext());
        });
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }

    @Override
    public void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().setStatusBarColor(Color.parseColor("#052820"));
        getWindow().setNavigationBarColor(Color.parseColor("#052820"));

        SharedPreferences p = Balance.prefs(this);

        ScrollView scroll = new ScrollView(this);
        scroll.setBackgroundColor(Color.parseColor("#052820"));
        scroll.setFitsSystemWindows(true);

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setPadding(dp(20), dp(24), dp(20), dp(28));
        scroll.addView(root);
        setContentView(scroll);

        TextView title = new TextView(this);
        title.setText("ตั้งค่าวิดเจ็ต Kebhom");
        title.setTextSize(24);
        title.setTypeface(Typeface.DEFAULT_BOLD);
        title.setTextColor(Color.WHITE);
        root.addView(title);

        boolean paired = !WidgetStore.key(p).isEmpty();
        TextView status = new TextView(this);
        status.setText(paired
            ? "เชื่อมต่อวิดเจ็ตแล้ว · เพิ่มวิดเจ็ตจากหน้าจอหลักได้เลย"
            : "ล็อกอินในแอป Kebhom เพื่อเชื่อมต่ออัตโนมัติ หรือวางรหัสจับคู่ด้านล่าง");
        status.setTextSize(14);
        status.setTextColor(Color.parseColor(paired ? "#71E1AC" : "#F5B971"));
        status.setPadding(0, dp(8), 0, dp(20));
        root.addView(status);

        Switch visible = new Switch(this);
        visible.setText("แสดงยอดบนหน้าจอหลัก");
        visible.setTextColor(Color.WHITE);
        visible.setChecked(p.getBoolean("visible", true));
        visible.setPadding(0, dp(8), 0, dp(16));
        visible.setOnCheckedChangeListener((button, checked) -> {
            p.edit().putBoolean("visible", checked).apply();
            refreshAll();
        });
        root.addView(visible);

        Button refreshBtn = new Button(this);
        refreshBtn.setText("รีเฟรชวิดเจ็ตตอนนี้");
        refreshBtn.setOnClickListener(v -> {
            refreshAll();
            Toast.makeText(this, "รีเฟรชวิดเจ็ตแล้ว", Toast.LENGTH_SHORT).show();
        });
        root.addView(refreshBtn);

        TextView siteLabel = new TextView(this);
        siteLabel.setText("URL เว็บ Kebhom");
        siteLabel.setTextColor(Color.parseColor("#B8E6D5"));
        siteLabel.setPadding(0, dp(22), 0, dp(6));
        root.addView(siteLabel);

        EditText siteInput = new EditText(this);
        siteInput.setText(MainActivity.getSite(p));
        siteInput.setHint(MainActivity.DEFAULT_SITE);
        siteInput.setTextColor(Color.WHITE);
        siteInput.setHintTextColor(Color.parseColor("#7AA899"));
        siteInput.setSingleLine(true);
        root.addView(siteInput);

        Button saveSiteBtn = new Button(this);
        saveSiteBtn.setText("บันทึก URL");
        saveSiteBtn.setOnClickListener(v -> {
            String clean = MainActivity.normalizeSite(siteInput.getText().toString());
            if (clean == null) {
                Toast.makeText(this, "กรุณากรอก URL ที่ขึ้นต้นด้วย https", Toast.LENGTH_SHORT).show();
                return;
            }
            if (!clean.equals(MainActivity.getSite(p))) {
                p.edit().putString("site", clean).remove("session").remove("key").remove("last").apply();
                status.setText("เปลี่ยน URL แล้ว กรุณาล็อกอินใหม่");
                refreshAll();
            }
            Toast.makeText(this, "บันทึก URL แล้ว", Toast.LENGTH_SHORT).show();
            finish();
        });
        root.addView(saveSiteBtn);

        TextView manualLabel = new TextView(this);
        manualLabel.setText("จับคู่ด้วยรหัส (กรณีต้องการจับคู่เอง)");
        manualLabel.setTextColor(Color.parseColor("#B8E6D5"));
        manualLabel.setPadding(0, dp(22), 0, dp(6));
        root.addView(manualLabel);

        EditText code = new EditText(this);
        code.setHint("วางรหัสจับคู่");
        code.setTextColor(Color.WHITE);
        code.setHintTextColor(Color.parseColor("#7AA899"));
        code.setInputType(android.text.InputType.TYPE_CLASS_TEXT | android.text.InputType.TYPE_TEXT_VARIATION_PASSWORD);
        code.setImportantForAutofill(android.view.View.IMPORTANT_FOR_AUTOFILL_NO);
        root.addView(code);

        Button pair = new Button(this);
        pair.setText("จับคู่");
        root.addView(pair);

        Button clear = new Button(this);
        clear.setText("ลบการจับคู่ในเครื่อง");
        root.addView(clear);

        Button backBtn = new Button(this);
        backBtn.setText("กลับหน้าแอป Kebhom");
        backBtn.setOnClickListener(v -> finish());
        root.addView(backBtn);

        clear.setOnClickListener(v -> {
            String site = MainActivity.getSite(p);
            p.edit().clear().putString("site", site).putBoolean("visible", true).apply();
            visible.setChecked(true);
            status.setText("ลบการจับคู่แล้ว");
            status.setTextColor(Color.parseColor("#F5B971"));
            refreshAll();
        });

        pair.setOnClickListener(v -> {
            String text = code.getText().toString().trim();
            if (!text.matches("https://[a-zA-Z0-9.-]+(:[0-9]+)?#[a-f0-9]{64}")) {
                status.setText("รูปแบบรหัสไม่ถูกต้อง");
                status.setTextColor(Color.parseColor("#FF7A7A"));
                return;
            }
            String[] parts = text.split("#");
            pair.setEnabled(false);
            clear.setEnabled(false);
            code.setText("");
            Balance.queue.execute(() -> {
                try {
                    String key = Balance.call(parts[0], "pair", parts[1]).getString("key");
                    WidgetStore.pair(p, parts[0], key);
                    runOnUiThread(() -> {
                        status.setText("เชื่อมต่อวิดเจ็ตแล้ว · เพิ่มวิดเจ็ตจากหน้าจอหลักได้เลย");
                        status.setTextColor(Color.parseColor("#71E1AC"));
                    });
                    Balance.refresh(getApplicationContext());
                    DailyBudget.refresh(getApplicationContext());
                } catch (Exception e) {
                    runOnUiThread(() -> {
                        status.setText("จับคู่ไม่ได้ กรุณาตรวจสอบเครือข่ายและสร้างรหัสใหม่");
                        status.setTextColor(Color.parseColor("#FF7A7A"));
                    });
                } finally {
                    runOnUiThread(() -> {
                        pair.setEnabled(true);
                        clear.setEnabled(true);
                    });
                }
            });
        });

        refreshAll();
    }
}
