package th.kebhom.widget;

import android.app.Activity;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.graphics.Typeface;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowInsetsController;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import org.json.JSONObject;

public class MainActivity extends Activity {
    static final String DEFAULT_SITE = "https://money.pargorn.com";
    private static final int FILE_CHOOSER_REQUEST = 1001;

    private WebView webView;
    private View splashView;
    private LinearLayout errorView;
    private TextView errorMessage;
    private ProgressBar topProgress;
    private ValueCallback<Uri[]> filePathCallback;
    private String pendingAction;
    private String pendingAuthToken;
    private final Handler mainHandler = new Handler(Looper.getMainLooper());

    static String getSite(SharedPreferences p) {
        String saved = p.getString("site", "");
        return saved.isEmpty() ? DEFAULT_SITE : saved;
    }

    static String normalizeSite(String raw) {
        if (raw == null) return null;
        String trimmed = raw.trim();
        while (trimmed.endsWith("/")) {
            trimmed = trimmed.substring(0, trimmed.length() - 1);
        }
        try {
            Uri u = Uri.parse(trimmed);
            if (!"https".equals(u.getScheme()) || u.getHost() == null || u.getHost().isEmpty()) {
                return null;
            }
            int port = u.getPort();
            return port > 0 ? "https://" + u.getHost() + ":" + port : "https://" + u.getHost();
        } catch (Exception e) {
            return null;
        }
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        try {
            SharedPreferences prefs = Balance.prefs(this);
            if (!prefs.contains("site")) {
                prefs.edit().putString("site", DEFAULT_SITE).apply();
            }
            if (!prefs.contains("visible")) {
                prefs.edit().putBoolean("visible", true).apply();
            }

            FrameLayout root = new FrameLayout(this);
            root.setBackgroundColor(Color.parseColor("#171718"));
            root.setFitsSystemWindows(true);

            webView = new WebView(this);
            webView.setBackgroundColor(Color.parseColor("#171718"));
            configureWebView(webView);
            root.addView(webView, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            ));

            topProgress = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
            topProgress.setIndeterminate(true);
            topProgress.setVisibility(View.GONE);
            FrameLayout.LayoutParams progressLp = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, dp(3)
            );
            progressLp.gravity = Gravity.TOP;
            root.addView(topProgress, progressLp);

            errorView = buildErrorView();
            errorView.setVisibility(View.GONE);
            root.addView(errorView, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            ));

            splashView = buildSplashView();
            root.addView(splashView, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            ));

            setContentView(root);
            applySystemBarColors(Color.parseColor("#171718"), true);

            mainHandler.postDelayed(this::dismissSplash, 6000);

            handleIntent(getIntent(), true);
            loadInitialUrl();
        } catch (Throwable err) {
            showStartupCrashScreen(err);
        }
    }

    private void showStartupCrashScreen(Throwable err) {
        LinearLayout layout = new LinearLayout(this);
        layout.setOrientation(LinearLayout.VERTICAL);
        layout.setGravity(Gravity.CENTER);
        layout.setBackgroundColor(Color.parseColor("#052820"));
        layout.setPadding(dp(24), dp(24), dp(24), dp(24));

        TextView heading = new TextView(this);
        heading.setText("เปิดแอป Kebhom ไม่สำเร็จ");
        heading.setTextSize(20);
        heading.setTypeface(Typeface.DEFAULT_BOLD);
        heading.setTextColor(Color.WHITE);
        heading.setGravity(Gravity.CENTER);
        layout.addView(heading);

        TextView detail = new TextView(this);
        String msg = err.getClass().getSimpleName() + ": " + (err.getMessage() != null ? err.getMessage() : "unknown error");
        detail.setText(msg);
        detail.setTextSize(13);
        detail.setTextColor(Color.parseColor("#FFB4B4"));
        detail.setGravity(Gravity.CENTER);
        detail.setPadding(0, dp(12), 0, dp(20));
        layout.addView(detail);

        Button settings = new Button(this);
        settings.setText("เปิดหน้าตั้งค่าวิดเจ็ต");
        settings.setOnClickListener(v -> startActivity(new Intent(this, Setup.class)));
        layout.addView(settings);

        setContentView(layout);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleIntent(intent, false);
    }

    @Override
    protected void onResume() {
        super.onResume();
        String currentSite = getSite(Balance.prefs(this));
        String loadedUrl = webView != null ? webView.getUrl() : null;
        if (loadedUrl != null) {
            String loadedOrigin = normalizeSite(loadedUrl);
            if (loadedOrigin != null && !loadedOrigin.equals(currentSite)) {
                loadInitialUrl();
            }
        }
    }

    private void configureWebView(WebView wv) {
        WebSettings s = wv.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(true);
        s.setAllowContentAccess(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setSupportMultipleWindows(false);
        s.setUseWideViewPort(true);
        s.setLoadWithOverviewMode(true);
        s.setUserAgentString(s.getUserAgentString() + " KebhomAndroid/1.0");

        CookieManager cm = CookieManager.getInstance();
        cm.setAcceptCookie(true);
        cm.setAcceptThirdPartyCookies(wv, true);

        wv.addJavascriptInterface(new KebhomBridge(), "__kebhomAndroid");

        wv.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageStarted(WebView view, String url, android.graphics.Bitmap favicon) {
                errorView.setVisibility(View.GONE);
                if (splashView.getVisibility() != View.VISIBLE) {
                    topProgress.setVisibility(View.VISIBLE);
                }
                injectBridgeShim(view);
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                topProgress.setVisibility(View.GONE);
                injectBridgeShim(view);
                injectThemeSync(view);
                dismissSplash();
                if (pendingAuthToken != null) {
                    String token = pendingAuthToken;
                    pendingAuthToken = null;
                    completeWebAuth(token);
                }
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (uri == null) return false;
                String scheme = uri.getScheme();
                if ("kebhom".equals(scheme)) {
                    handleDeepLink(uri, false);
                    return true;
                }
                if ("http".equals(scheme) || "https".equals(scheme)) {
                    String siteHost = Uri.parse(getSite(Balance.prefs(MainActivity.this))).getHost();
                    String targetHost = uri.getHost();
                    if (siteHost != null && siteHost.equalsIgnoreCase(targetHost)) {
                        return false;
                    }
                    startActivity(new Intent(Intent.ACTION_VIEW, uri));
                    return true;
                }
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, uri));
                } catch (Exception ignored) {}
                return true;
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request != null && request.isForMainFrame()) {
                    topProgress.setVisibility(View.GONE);
                    dismissSplash();
                    String desc = error != null && error.getDescription() != null
                        ? error.getDescription().toString()
                        : "ไม่สามารถเชื่อมต่ออินเทอร์เน็ตได้";
                    errorMessage.setText(desc);
                    errorView.setVisibility(View.VISIBLE);
                }
            }
        });

        wv.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(
                WebView webView,
                ValueCallback<Uri[]> filePathCallback,
                FileChooserParams fileChooserParams
            ) {
                if (MainActivity.this.filePathCallback != null) {
                    MainActivity.this.filePathCallback.onReceiveValue(null);
                }
                MainActivity.this.filePathCallback = filePathCallback;
                try {
                    Intent intent = fileChooserParams.createIntent();
                    startActivityForResult(intent, FILE_CHOOSER_REQUEST);
                    return true;
                } catch (Exception e) {
                    Intent fallback = new Intent(Intent.ACTION_GET_CONTENT);
                    fallback.addCategory(Intent.CATEGORY_OPENABLE);
                    fallback.setType("*/*");
                    startActivityForResult(Intent.createChooser(fallback, "เลือกไฟล์"), FILE_CHOOSER_REQUEST);
                    return true;
                }
            }
        });
    }

    private void injectBridgeShim(WebView view) {
        boolean needsPair = WidgetStore.key(Balance.prefs(this)).isEmpty();
        String js = "(function(){"
            + "if(!window.webkit){window.webkit={};}"
            + "if(!window.webkit.messageHandlers){window.webkit.messageHandlers={};}"
            + "if(!window.webkit.messageHandlers.kebhom){"
            + "  window.webkit.messageHandlers.kebhom={postMessage:function(msg){"
            + "    try{if(window.__kebhomAndroid){window.__kebhomAndroid.postMessage(JSON.stringify(msg));}}catch(e){}"
            + "  }};"
            + "}"
            + (needsPair ? "window.__kebhomNeedsPair=true;" : "")
            + "})();";
        view.evaluateJavascript(js, null);
    }

    private void injectThemeSync(WebView view) {
        String js = "(function(){"
            + "function syncTheme(){"
            + "  try{"
            + "    var header=document.querySelector('header');"
            + "    var bg=header?getComputedStyle(header).backgroundColor:'';"
            + "    if(!bg||bg==='rgba(0, 0, 0, 0)'||bg==='transparent'){bg=getComputedStyle(document.body).backgroundColor;}"
            + "    if(!bg||bg==='rgba(0, 0, 0, 0)'||bg==='transparent'){bg=getComputedStyle(document.documentElement).backgroundColor;}"
            + "    var m=bg&&bg.match(/rgba?\\((\\d+),\\s*(\\d+),\\s*(\\d+)/);"
            + "    if(m&&window.webkit&&window.webkit.messageHandlers&&window.webkit.messageHandlers.kebhom){"
            + "      var r=parseInt(m[1],10),g=parseInt(m[2],10),b=parseInt(m[3],10);"
            + "      var lum=(0.299*r+0.587*g+0.114*b)/255;"
            + "      window.webkit.messageHandlers.kebhom.postMessage({type:'theme',r:r/255,g:g/255,b:b/255,isDark:lum<0.5});"
            + "    }"
            + "  }catch(e){}"
            + "}"
            + "syncTheme();"
            + "if(!window.__kebhomThemeObs){"
            + "  window.__kebhomThemeObs=new MutationObserver(function(){requestAnimationFrame(syncTheme);});"
            + "  window.__kebhomThemeObs.observe(document.documentElement,{attributes:true,attributeFilter:['class','style','data-theme']});"
            + "}"
            + "})();";
        view.evaluateJavascript(js, null);
    }

    private void loadInitialUrl() {
        String site = getSite(Balance.prefs(this));
        String url = site;
        if (pendingAction != null) {
            url = site + "/?widget=" + pendingAction;
            pendingAction = null;
        }
        errorView.setVisibility(View.GONE);
        webView.loadUrl(url);
    }

    private void handleIntent(Intent intent, boolean isInitial) {
        if (intent == null) return;
        Uri data = intent.getData();
        if (data != null && "kebhom".equals(data.getScheme())) {
            handleDeepLink(data, isInitial);
        }
    }

    private void handleDeepLink(Uri uri, boolean isInitial) {
        String host = uri.getHost();
        if (host == null) return;
        if ("auth".equals(host)) {
            handleAuthCallback(uri);
        } else if ("settings".equals(host)) {
            startActivity(new Intent(this, Setup.class));
        } else if ("add".equals(host) || "scan".equals(host)) {
            if (!isInitial && webView != null && webView.getUrl() != null) {
                String js = "if(window.__kebhomOpenAction){window.__kebhomOpenAction('" + host + "');true;}else{false;}";
                webView.evaluateJavascript(js, value -> {
                    if (!"true".equals(value)) {
                        webView.loadUrl(getSite(Balance.prefs(this)) + "/?widget=" + host);
                    }
                });
            } else {
                pendingAction = host;
            }
        }
    }

    private void handleAuthCallback(Uri uri) {
        String fragment = uri.getEncodedFragment();
        if (fragment == null || fragment.isEmpty()) return;
        String token = null;
        String code = null;
        for (String pair : fragment.split("&")) {
            String[] kv = pair.split("=", 2);
            if (kv.length == 2) {
                String k = decodeUrl(kv[0]);
                String v = decodeUrl(kv[1]);
                if ("token".equals(k)) token = v;
                else if ("code".equals(k)) code = v;
            }
        }
        if (code != null && !code.isEmpty()) {
            pairWidgetAsync(getSite(Balance.prefs(this)), code);
        }
        if (token != null && !token.isEmpty()) {
            completeWebAuth(token);
        }
    }

    private void completeWebAuth(String token) {
        String quoted = JSONObject.quote(token);
        String js = "if(window.__kebhomCompleteAuth){window.__kebhomCompleteAuth(" + quoted + ");true;}else{false;}";
        webView.evaluateJavascript(js, value -> {
            if (!"true".equals(value)) {
                pendingAuthToken = token;
                webView.loadUrl(getSite(Balance.prefs(this)) + "/login");
            }
        });
    }

    private void pairWidgetAsync(String origin, String code) {
        Balance.queue.execute(() -> {
            try {
                SharedPreferences prefs = Balance.prefs(this);
                String site = getSite(prefs);
                if (!site.equals(origin)) return;
                String key = Balance.call(origin, "pair", code).getString("key");
                WidgetStore.pair(prefs, origin, key);
                if (!prefs.contains("visible")) {
                    prefs.edit().putBoolean("visible", true).apply();
                }
                Balance.refresh(getApplicationContext());
                DailyBudget.refresh(getApplicationContext());
                mainHandler.post(() -> Toast.makeText(this, "เชื่อมวิดเจ็ตอัตโนมัติแล้ว", Toast.LENGTH_SHORT).show());
            } catch (Exception ignored) {}
        });
    }

    private void dismissSplash() {
        if (splashView != null && splashView.getVisibility() == View.VISIBLE) {
            splashView.animate()
                .alpha(0f)
                .setDuration(260)
                .withEndAction(() -> splashView.setVisibility(View.GONE))
                .start();
        }
    }

    private void applySystemBarColors(int color, boolean isDark) {
        try {
            Window window = getWindow();
            window.setStatusBarColor(color);
            window.setNavigationBarColor(color);
            View decor = window.peekDecorView();
            if (decor == null) return;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                WindowInsetsController ctrl = window.getInsetsController();
                if (ctrl != null) {
                    int mask = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                        | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
                    ctrl.setSystemBarsAppearance(isDark ? 0 : mask, mask);
                }
            } else {
                int flags = decor.getSystemUiVisibility();
                if (isDark) {
                    flags &= ~View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
                } else {
                    flags |= View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
                }
                decor.setSystemUiVisibility(flags);
            }
        } catch (Exception ignored) {}
    }

    private View buildSplashView() {
        LinearLayout layout = new LinearLayout(this);
        layout.setOrientation(LinearLayout.VERTICAL);
        layout.setGravity(Gravity.CENTER);
        layout.setBackgroundColor(Color.parseColor("#052820"));
        layout.setPadding(dp(24), dp(24), dp(24), dp(24));

        TextView title = new TextView(this);
        title.setText("Kebhom");
        title.setTextSize(32);
        title.setTypeface(Typeface.DEFAULT_BOLD);
        title.setTextColor(Color.WHITE);
        title.setGravity(Gravity.CENTER);
        layout.addView(title);

        TextView subtitle = new TextView(this);
        subtitle.setText("กำลังโหลดข้อมูลการเงิน...");
        subtitle.setTextSize(14);
        subtitle.setTextColor(Color.parseColor("#B8E6D5"));
        subtitle.setGravity(Gravity.CENTER);
        subtitle.setPadding(0, dp(8), 0, dp(24));
        layout.addView(subtitle);

        ProgressBar spinner = new ProgressBar(this);
        layout.addView(spinner);
        return layout;
    }

    private LinearLayout buildErrorView() {
        LinearLayout layout = new LinearLayout(this);
        layout.setOrientation(LinearLayout.VERTICAL);
        layout.setGravity(Gravity.CENTER);
        layout.setBackgroundColor(Color.parseColor("#052820"));
        layout.setPadding(dp(28), dp(28), dp(28), dp(28));

        TextView heading = new TextView(this);
        heading.setText("ไม่สามารถเชื่อมต่อเว็บ Kebhom ได้");
        heading.setTextSize(20);
        heading.setTypeface(Typeface.DEFAULT_BOLD);
        heading.setTextColor(Color.WHITE);
        heading.setGravity(Gravity.CENTER);
        layout.addView(heading);

        errorMessage = new TextView(this);
        errorMessage.setTextSize(13);
        errorMessage.setTextColor(Color.parseColor("#B8E6D5"));
        errorMessage.setGravity(Gravity.CENTER);
        errorMessage.setPadding(0, dp(10), 0, dp(20));
        layout.addView(errorMessage);

        LinearLayout buttons = new LinearLayout(this);
        buttons.setOrientation(LinearLayout.HORIZONTAL);
        buttons.setGravity(Gravity.CENTER);

        Button retry = new Button(this);
        retry.setText("ลองใหม่");
        retry.setOnClickListener(v -> loadInitialUrl());
        buttons.addView(retry);

        Button settings = new Button(this);
        settings.setText("ตั้งค่า URL");
        settings.setOnClickListener(v -> startActivity(new Intent(this, Setup.class)));
        buttons.addView(settings);

        layout.addView(buttons);
        return layout;
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }

    private static String decodeUrl(String value) {
        try {
            return URLDecoder.decode(value, StandardCharsets.UTF_8.name());
        } catch (Exception e) {
            return value;
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode == FILE_CHOOSER_REQUEST) {
            if (filePathCallback != null) {
                Uri[] results = WebChromeClient.FileChooserParams.parseResult(resultCode, data);
                if (results == null && resultCode == RESULT_OK && data != null && data.getData() != null) {
                    results = new Uri[]{data.getData()};
                }
                filePathCallback.onReceiveValue(results);
                filePathCallback = null;
            }
            return;
        }
        super.onActivityResult(requestCode, resultCode, data);
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }

    private final class KebhomBridge {
        @JavascriptInterface
        public void postMessage(String rawJson) {
            if (rawJson == null || rawJson.isEmpty()) return;
            try {
                JSONObject body = new JSONObject(rawJson);
                String type = body.optString("type", "");
                switch (type) {
                    case "theme": {
                        int r = (int) Math.round(body.optDouble("r", 0.09) * 255);
                        int g = (int) Math.round(body.optDouble("g", 0.09) * 255);
                        int b = (int) Math.round(body.optDouble("b", 0.095) * 255);
                        boolean dark = body.optBoolean("isDark", true);
                        int color = Color.rgb(clamp(r), clamp(g), clamp(b));
                        mainHandler.post(() -> {
                            applySystemBarColors(color, dark);
                            if (webView != null) webView.setBackgroundColor(color);
                        });
                        break;
                    }
                    case "startAuth": {
                        String url = getSite(Balance.prefs(MainActivity.this)) + "/login?native=1";
                        mainHandler.post(() -> startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url))));
                        break;
                    }
                    case "pair": {
                        String origin = body.optString("origin", "");
                        String code = body.optString("code", "");
                        if (!origin.isEmpty() && !code.isEmpty()) {
                            pairWidgetAsync(origin, code);
                        }
                        break;
                    }
                    case "refreshWidgets": {
                        Balance.queue.execute(() -> {
                            Balance.refresh(getApplicationContext());
                            DailyBudget.refresh(getApplicationContext());
                        });
                        break;
                    }
                    case "openWidgetSettings": {
                        mainHandler.post(() -> startActivity(new Intent(MainActivity.this, Setup.class)));
                        break;
                    }
                    default:
                        break;
                }
            } catch (Exception ignored) {}
        }

        private int clamp(int v) {
            return Math.max(0, Math.min(255, v));
        }
    }
}
