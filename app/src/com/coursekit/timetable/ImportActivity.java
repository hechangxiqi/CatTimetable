package com.coursekit.timetable;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.text.TextUtils;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.util.Locale;

public class ImportActivity extends Activity {

    private WebView webView;
    private TextView hintView;
    private Button actionBtn;
    private ProgressBar progressBar;
    private String schoolName = "教务系统";
    private String baseUrl = "";
    private String loginUrl = "";
    private String importType = "eams";
    private boolean mockMode = false;
    private boolean loggedIn = false;
    private boolean busy = false;
    private boolean mockInjected = false;

    private boolean isEams() {
        return mockMode || "eams".equalsIgnoreCase(importType);
    }

    private boolean isLoginish(String url) {
        if (url == null) { return false; }
        String u = url.toLowerCase(Locale.US);
        return u.contains("locallogin") || u.contains("login.action") || u.contains("authserver") || u.contains("/cas");
    }

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        mockMode = getIntent().getBooleanExtra("mock", false);
        String n = getIntent().getStringExtra("name");
        String bu = getIntent().getStringExtra("baseUrl");
        String lu = getIntent().getStringExtra("loginUrl");
        String ty = getIntent().getStringExtra("type");
        if (!TextUtils.isEmpty(n)) { schoolName = n; }
        if (bu != null) { baseUrl = bu.replaceAll("/+$", ""); }
        if (lu != null) { loginUrl = lu; }
        if (!TextUtils.isEmpty(ty)) { importType = ty; }
        if (mockMode) {
            schoolName = TextUtils.isEmpty(n) ? "模拟教务导入" : n;
            baseUrl = "http://jwxt.neuq.edu.cn";
        }

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(Color.WHITE);

        LinearLayout topBar = new LinearLayout(this);
        topBar.setOrientation(LinearLayout.HORIZONTAL);
        topBar.setGravity(Gravity.CENTER_VERTICAL);
        topBar.setPadding(dp(8), dp(6), dp(8), dp(6));
        topBar.setBackgroundColor(Color.parseColor("#F7F8FA"));

        Button backBtn = new Button(this);
        backBtn.setText("‹");
        backBtn.setTextSize(22);
        backBtn.setAllCaps(false);
        backBtn.setTextColor(Color.parseColor("#1B1D22"));
        backBtn.setBackgroundColor(Color.TRANSPARENT);
        backBtn.setPadding(0, 0, 0, 0);
        backBtn.setMinWidth(0);
        backBtn.setMinimumWidth(0);
        backBtn.setMinHeight(0);
        backBtn.setMinimumHeight(0);
        backBtn.setOnClickListener(v -> finish());
        topBar.addView(backBtn, new LinearLayout.LayoutParams(dp(40), dp(40)));

        TextView title = new TextView(this);
        title.setText(schoolName);
        title.setTextSize(16);
        title.setTypeface(Typeface.DEFAULT_BOLD);
        title.setTextColor(Color.parseColor("#1B1D22"));
        title.setSingleLine(true);
        title.setEllipsize(TextUtils.TruncateAt.END);
        LinearLayout.LayoutParams titleLp = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
        titleLp.leftMargin = dp(4);
        topBar.addView(title, titleLp);

        actionBtn = new Button(this);
        actionBtn.setText("开始导入");
        actionBtn.setAllCaps(false);
        actionBtn.setTextSize(13);
        actionBtn.setTextColor(Color.WHITE);
        GradientDrawable actionBg = new GradientDrawable();
        actionBg.setColor(Color.parseColor("#4F7CF7"));
        actionBg.setCornerRadius(dp(18));
        actionBtn.setBackground(actionBg);
        actionBtn.setPadding(dp(14), 0, dp(14), 0);
        actionBtn.setMinWidth(0);
        actionBtn.setMinimumWidth(0);
        actionBtn.setMinHeight(0);
        actionBtn.setMinimumHeight(0);
        actionBtn.setEnabled(false);
        actionBtn.setOnClickListener(v -> startImport());
        if (!isEams()) { actionBtn.setVisibility(View.GONE); }
        topBar.addView(actionBtn, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, dp(36)));
        root.addView(topBar, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        progressBar = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        progressBar.setIndeterminate(true);
        progressBar.setVisibility(View.GONE);
        root.addView(progressBar, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(4)));

        webView = new WebView(this);
        webView.setAlpha(0f);
        root.addView(webView, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));

        hintView = new TextView(this);
        hintView.setTextSize(12);
        hintView.setTextColor(Color.parseColor("#888888"));
        hintView.setGravity(Gravity.CENTER);
        hintView.setBackgroundColor(Color.parseColor("#F7F8FA"));
        hintView.setPadding(dp(12), dp(8), dp(12), dp(8));
        hintView.setText("正在加载教务系统…");
        root.addView(hintView, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        setContentView(root);

        WebSettings s = webView.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setUseWideViewPort(true);
        s.setLoadWithOverviewMode(true);
        s.setJavaScriptCanOpenWindowsAutomatically(true);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        CookieManager cm = CookieManager.getInstance();
        cm.setAcceptCookie(true);
        cm.setAcceptThirdPartyCookies(webView, true);

        webView.setWebChromeClient(new WebChromeClient());
        webView.addJavascriptInterface(new ImportBridge(), "ImportBridge");
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                view.loadUrl(url);
                return true;
            }

            @Override
            public void onPageStarted(WebView view, String url, android.graphics.Bitmap favicon) {
                super.onPageStarted(view, url, favicon);
                if (!mockMode && isEams() && isLoginish(url)) {
                    view.setAlpha(0f);
                    view.postDelayed(() -> { if (view.getAlpha() < 1f) { view.setAlpha(1f); } }, 1500);
                }
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                if (mockMode) {
                    view.setAlpha(1f);
                    loggedIn = true;
                    hintView.setText("已进入模拟教务系统，正在导入…");
                    actionBtn.setEnabled(true);
                    if (!mockInjected) {
                        mockInjected = true;
                        view.postDelayed(() -> injectNeuq("http://jwxt.neuq.edu.cn"), 300);
                    }
                    return;
                }
                if (isEams()) {
                    if (isLoginish(url)) {
                        loggedIn = false;
                        hintView.setText("请先在下方登录教务系统");
                        actionBtn.setEnabled(false);
                    } else {
                        loggedIn = true;
                        if (!busy) {
                            hintView.setText("已进入教务系统，可点击右上角【开始导入】");
                            actionBtn.setEnabled(true);
                        }
                    }
                } else {
                    actionBtn.setVisibility(View.GONE);
                    actionBtn.setEnabled(false);
                    hintView.setText(isLoginish(url) ? "请先登录教务系统" : "已进入教务系统（当前仅支持登录浏览）");
                }
                if (isEams() && !mockMode && isLoginish(url)) {
                    injectLoginMobileFix(view);
                } else {
                    view.setAlpha(1f);
                }
            }
        });
        String startUrl = mockMode ? "file:///android_asset/import/mock_eams.html" : (TextUtils.isEmpty(loginUrl) ? baseUrl : loginUrl);
        webView.loadUrl(startUrl);
    }

    private void startImport() {
        if (busy || !isEams()) { return; }
        if (!mockMode && !loggedIn) { return; }
        busy = true;
        actionBtn.setEnabled(false);
        progressBar.setVisibility(View.VISIBLE);
        hintView.setText("正在读取课表参数…");
        injectNeuq(baseUrl);
    }

    private void injectNeuq(String base) {
        String script;
        try {
            script = readAsset("import/neuq.js");
        } catch (Exception e) {
            importFailed("读取导入脚本失败：" + e.getMessage());
            return;
        }
        String b = base == null ? "" : base.replaceAll("/+$", "");
        webView.evaluateJavascript("window.__EAMS_BASE=" + JSONObject.quote(b) + ";" + script, null);
    }

    /**
     * 树维 EAMS 的 localLogin 页面是固定 1260px 的桌面版且没有 viewport meta，
     * 手机上会被裁切。这里注入一小段移动端 viewport + CSS（login_mobile.js）。
     * 注入完成后再显示 WebView，避免先闪一下巨大的桌面页面。
     */
    private void injectLoginMobileFix(final WebView view) {
        String script;
        try {
            script = readAsset("import/login_mobile.js");
        } catch (Exception e) {
            view.setAlpha(1f);
            return;
        }
        try {
            view.evaluateJavascript(script, value -> view.setAlpha(1f));
        } catch (Exception e) {
            view.setAlpha(1f);
        }
    }

    private String readAsset(String path) throws Exception {
        InputStream is = getAssets().open(path);
        ByteArrayOutputStream bos = new ByteArrayOutputStream();
        byte[] buf = new byte[8192];
        int n;
        while ((n = is.read(buf)) > 0) {
            bos.write(buf, 0, n);
        }
        is.close();
        return new String(bos.toByteArray(), "UTF-8");
    }

    private void importFailed(String msg) {
        busy = false;
        progressBar.setVisibility(View.GONE);
        hintView.setText("导入失败，可重试或检查登录状态");
        if (isEams()) { actionBtn.setEnabled(true); }
        new AlertDialog.Builder(this)
                .setTitle("导入失败")
                .setMessage(msg)
                .setPositiveButton("知道了", (dialog, which) -> {
                    hintView.setText("导入失败，可重试或检查登录状态");
                    if (isEams()) { actionBtn.setEnabled(true); }
                })
                .show();
    }

    public class ImportBridge {
        @JavascriptInterface
        public void pickSemester(final String namesJson, final int defaultIndex) {
            runOnUiThread(() -> {
                try {
                    JSONArray arr = new JSONArray(namesJson);
                    final String[] names = new String[arr.length()];
                    for (int i = 0; i < arr.length(); i++) {
                        names[i] = arr.getString(i);
                    }
                    int checked = (defaultIndex >= 0 && defaultIndex < names.length) ? defaultIndex : 0;
                    new AlertDialog.Builder(ImportActivity.this)
                            .setTitle("选择要导入的学期")
                            .setSingleChoiceItems(names, checked, (dialog, which) -> {
                                dialog.dismiss();
                                webView.evaluateJavascript(
                                        "window.__eamsSemesterResult && window.__eamsSemesterResult(" + which + ")", null);
                            })
                            .setOnCancelListener(d ->
                                    webView.evaluateJavascript(
                                            "window.__eamsSemesterResult && window.__eamsSemesterResult(-1)", null))
                            .show();
                } catch (Exception e) {
                    importFailed("学期列表无效：" + e.getMessage());
                }
            });
        }

        @JavascriptInterface
        public void toast(final String msg) {
            runOnUiThread(() -> hintView.setText(msg == null ? "" : msg));
        }

        @JavascriptInterface
        public void onResult(final String json) {
            runOnUiThread(() -> {
                busy = false;
                progressBar.setVisibility(View.GONE);
                CookieManager.getInstance().flush();
                Intent data = new Intent();
                data.putExtra("importJson", json);
                setResult(RESULT_OK, data);
                finish();
            });
        }

        @JavascriptInterface
        public void onError(final String msg) {
            runOnUiThread(() -> importFailed(msg));
        }

        @JavascriptInterface
        public void onCancel() {
            runOnUiThread(() -> {
                busy = false;
                setResult(RESULT_CANCELED);
                finish();
            });
        }
    }

    private int dp(int v) {
        return (int) (v * getResources().getDisplayMetrics().density + 0.5f);
    }
}
