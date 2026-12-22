package th.kebhom.widget;

import android.app.Activity;
import android.os.Bundle;
import android.widget.*;
import android.content.SharedPreferences;

public class Setup extends Activity {
    private void refreshAll() {
        Balance.queue.execute(() -> {
            Balance.refresh(getApplicationContext());
            DailyBudget.refresh(getApplicationContext());
        });
    }

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        SharedPreferences p = Balance.prefs(this);
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setPadding(48, 150, 48, 48);
        setContentView(root);
        TextView title = new TextView(this);
        title.setTextSize(24);
        title.setText("Kebhom Widget");
        root.addView(title);
        TextView status = new TextView(this);
        status.setText((p.contains("key") || p.contains("session")) ? "จับคู่แล้ว · เพิ่มวิดเจ็ตจากหน้าจอหลัก" : "คัดลอกรหัสจากเมนูวิดเจ็ตหน้าจอหลักในเว็บ Kebhom");
        root.addView(status);
        EditText code = new EditText(this);
        code.setHint("วางรหัสจับคู่");
        code.setInputType(android.text.InputType.TYPE_CLASS_TEXT | android.text.InputType.TYPE_TEXT_VARIATION_PASSWORD);
        code.setImportantForAutofill(android.view.View.IMPORTANT_FOR_AUTOFILL_NO);
        root.addView(code);
        Button pair = new Button(this);
        pair.setText("จับคู่");
        root.addView(pair);
        Switch visible = new Switch(this);
        visible.setText("แสดงยอดบนหน้าจอหลัก");
        visible.setChecked(p.getBoolean("visible", false));
        visible.setOnCheckedChangeListener((button, checked) -> {
            p.edit().putBoolean("visible", checked).apply();
            refreshAll();
        });
        root.addView(visible);
        Button clear = new Button(this);
        clear.setText("ลบการจับคู่ในเครื่อง");
        root.addView(clear);
        clear.setOnClickListener(v -> {
            p.edit().clear().apply();
            visible.setChecked(false);
            status.setText("ลบการจับคู่แล้ว");
            refreshAll();
        });
        pair.setOnClickListener(v -> {
            String text = code.getText().toString().trim();
            if (!text.matches("https://[a-zA-Z0-9.-]+(:[0-9]+)?#[a-f0-9]{64}")) {
                status.setText("รูปแบบรหัสไม่ถูกต้อง");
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
                    runOnUiThread(() -> status.setText("จับคู่แล้ว · เพิ่มวิดเจ็ตจากหน้าจอหลัก"));
                    Balance.refresh(getApplicationContext());
                    DailyBudget.refresh(getApplicationContext());
                } catch (Exception e) {
                    runOnUiThread(() -> status.setText("จับคู่ไม่ได้ กรุณาตรวจสอบเครือข่ายและสร้างรหัสใหม่"));
                } finally {
                    runOnUiThread(() -> { pair.setEnabled(true); clear.setEnabled(true); });
                }
            });
        });
        refreshAll();
    }
}
