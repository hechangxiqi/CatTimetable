package com.coursekit.timetable;

import android.annotation.SuppressLint;
import android.Manifest;
import android.content.ClipData;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.util.Base64;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.webkit.WebChromeClient;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;
import org.xmlpull.v1.XmlPullParser;
import org.xmlpull.v1.XmlPullParserFactory;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.List;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

public class MainActivity extends android.app.Activity {

    private static final int REQ_ICS = 2002;
    private String pendingIcs;
    private int pendingIcsRequest;
    private static final int REQ_IMPORT = 1001;
    private static final int REQ_FILE_CHOOSER = 2001;
    private static final int REQ_CALENDAR = 3001;
    private static final int REQ_NOTIFICATIONS = 3002;
    private static final String PERM_PREFS = "permission_flags";
    private WebView webView;
    private ValueCallback<Uri[]> filePathCallback;
    private long lastBackPressedAt = 0L;
    private boolean darkTheme = false;
    private FrameLayout rootView;
    private int navInset = 0;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
        }

        rootView = new FrameLayout(this);
        FrameLayout root = rootView;
        root.setLayoutParams(new ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        root.setBackgroundColor(Color.parseColor("#F7F8FA"));

        webView = new WebView(this);
        webView.setLayoutParams(new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        root.addView(webView);
        setContentView(root);
        if (Build.VERSION.SDK_INT >= 30) {
            bindInsetsV30(root);
        } else {
            bindInsetsLegacy(root);
        }

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(true);
        settings.setCacheMode(WebSettings.LOAD_DEFAULT);
        settings.setMediaPlaybackRequiresUserGesture(true);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        settings.setTextZoom(100);

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onJsConfirm(WebView view, String url, String message, android.webkit.JsResult result) {
                if (!"file:///android_asset/index.html".equals(url)) return false;
                if (isFinishing() || isDestroyed()) { result.cancel(); return true; }
                int style = darkTheme ? android.R.style.Theme_Material_Dialog_Alert
                        : android.R.style.Theme_Material_Light_Dialog_Alert;
                new android.app.AlertDialog.Builder(MainActivity.this, style)
                        .setTitle(R.string.app_name)
                        .setMessage(message)
                        .setNegativeButton("取消", (dialog, which) -> result.cancel())
                        .setPositiveButton("确定", (dialog, which) -> result.confirm())
                        .setOnCancelListener(dialog -> result.cancel()).show();
                return true;
            }

            @Override
            public boolean onConsoleMessage(android.webkit.ConsoleMessage message) {
                android.util.Log.d("WebViewConsole", message.message() + " @" + message.lineNumber()
                        + " of " + message.sourceId());
                return true;
            }

            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback,
                                             FileChooserParams params) {
                if (filePathCallback != null) {
                    filePathCallback.onReceiveValue(null);
                }
                filePathCallback = callback;
                try {
                    Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                    intent.addCategory(Intent.CATEGORY_OPENABLE);
                    String[] accept = params.getAcceptTypes();
                    java.util.ArrayList<String> mimes = new java.util.ArrayList<>();
                    if (accept != null) {
                        for (String part : accept) {
                            if (part == null) { continue; }
                            String p = part.trim().toLowerCase(java.util.Locale.US);
                            if (p.isEmpty()) { continue; }
                            if (p.indexOf('/') >= 0) {
                                mimes.add(p);
                            } else if (p.equals(".html") || p.equals(".htm")) {
                                mimes.add("text/html");
                            } else if (p.equals(".csv")) {
                                mimes.add("text/csv");
                            } else if (p.equals(".txt") || p.equals(".tsv")) {
                                mimes.add("text/plain");
                            } else if (p.equals(".xls")) {
                                mimes.add("application/vnd.ms-excel");
                            } else if (p.equals(".xlsx")) {
                                mimes.add("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
                            }
                        }
                    }
                    intent.setType("*/*");
                    if (!mimes.isEmpty()) {
                        intent.putExtra(Intent.EXTRA_MIME_TYPES, mimes.toArray(new String[0]));
                    }
                    startActivityForResult(intent, REQ_FILE_CHOOSER);
                    return true;
                } catch (Exception e) {
                    filePathCallback = null;
                    toast("无法打开文件选择器");
                    return false;
                }
            }
        });

        webView.addJavascriptInterface(new AppBridge(), "AndroidApp");

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                String url = request.getUrl().toString();
                return !url.startsWith("file:///android_asset/");
            }

            @Override
            public void onPageStarted(WebView view, String url, android.graphics.Bitmap favicon) {
                super.onPageStarted(view, url, favicon);
                view.evaluateJavascript(
                        "(function(){window.onerror=function(m,s,l,c){console.log('JS_ERROR: '+m+' @'+l+':'+c);};})()",
                        null);
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                view.evaluateJavascript("window.__androidReady && window.__androidReady();", null);
                sendNavInset(navInset);
            }
        });

        webView.loadUrl("file:///android_asset/index.html");
        // The web app refreshes CourseData before requesting a catch-up.
    }

    private void sendNavInset(int px) {
        navInset = Math.max(0, px);
        if (webView != null) {
            webView.evaluateJavascript("window.setNavInset && window.setNavInset(" + navInset + ")", null);
        }
    }

    @android.annotation.TargetApi(30)
    private void bindInsetsV30(final FrameLayout root) {
        root.setOnApplyWindowInsetsListener((v, insets) -> {
            int top = insets.getInsets(WindowInsets.Type.statusBars()).top;
            int bottom = insets.getInsets(WindowInsets.Type.navigationBars()).bottom;
            v.setPadding(0, top, 0, 0);
            sendNavInset(bottom);
            return insets;
        });
    }

    @SuppressWarnings("deprecation")
    private void bindInsetsLegacy(final FrameLayout root) {
        root.setOnApplyWindowInsetsListener((v, insets) -> {
            int bottom = insets.getSystemWindowInsetBottom();
            sendNavInset(bottom);
            return insets;
        });
    }

    public class AppBridge {
        @JavascriptInterface
        public void startImportForSchool(final String json) {
            runOnUiThread(() -> {
                try {
                    JSONObject o = new JSONObject(json);
                    Intent intent = new Intent(MainActivity.this, ImportActivity.class);
                    intent.putExtra("name", o.optString("name", "教务系统"));
                    intent.putExtra("baseUrl", o.optString("baseUrl", ""));
                    intent.putExtra("loginUrl", o.optString("loginUrl", ""));
                    intent.putExtra("type", o.optString("type", "eams"));
                    startActivityForResult(intent, REQ_IMPORT);
                } catch (Exception e) {
                    toast("启动教务系统失败：" + e.getMessage());
                }
            });
        }

        @JavascriptInterface
        public void startMockImport() {
            runOnUiThread(() -> {
                Intent intent = new Intent(MainActivity.this, ImportActivity.class);
                intent.putExtra("mock", true);
                startActivityForResult(intent, REQ_IMPORT);
            });
        }

        @JavascriptInterface
        public void clearJwCookies() {
            runOnUiThread(() -> {
                CookieManager cm = CookieManager.getInstance();
                cm.removeAllCookies(null);
                cm.flush();
                toast("已清除教务登录状态");
            });
        }

        @JavascriptInterface
        public void toast(final String msg) {
            runOnUiThread(() -> Toast.makeText(MainActivity.this, msg, Toast.LENGTH_SHORT).show());
        }

        @JavascriptInterface
        public void setThemeDark(boolean dark) {
            runOnUiThread(() -> applySystemBars(dark));
        }

        @JavascriptInterface
        public String getVersion() {
            return "1.2.2";
        }

        @JavascriptInterface
        public void openUrl(final String url) {
            if (url == null || url.trim().isEmpty()) { return; }
            runOnUiThread(() -> {
                try {
                    Intent it = new Intent(Intent.ACTION_VIEW, Uri.parse(url.trim()));
                    startActivity(it);
                } catch (Exception e) {
                    Toast.makeText(MainActivity.this, "没有可打开链接的应用", Toast.LENGTH_SHORT).show();
                }
            });
        }

        @JavascriptInterface
        public String getDeviceInfo() {
            try {
                JSONObject o = new JSONObject();
                o.put("manufacturer", String.valueOf(Build.MANUFACTURER));
                o.put("brand", String.valueOf(Build.BRAND));
                o.put("model", String.valueOf(Build.MODEL));
                o.put("device", String.valueOf(Build.DEVICE));
                o.put("release", String.valueOf(Build.VERSION.RELEASE));
                o.put("sdkInt", Build.VERSION.SDK_INT);
                String ua = "";
                try { ua = WebSettings.getDefaultUserAgent(MainActivity.this); } catch (Exception e2) { }
                o.put("webview", ua);
                return o.toString();
            } catch (Exception e) {
                return "{}";
            }
        }

        @JavascriptInterface
        public boolean isHarmonyOS() {
            try {
                String s = (String.valueOf(Build.MANUFACTURER) + " "
                        + String.valueOf(Build.BRAND) + " "
                        + String.valueOf(Build.DISPLAY)).toUpperCase();
                return s.contains("HUAWEI") || s.contains("HARMONY");
            } catch (Exception e) {
                return false;
            }
        }

        @JavascriptInterface
        public boolean hasCalendarPermission() {
            return CalendarSync.hasPermission(MainActivity.this);
        }

        @JavascriptInterface
        public void requestCalendarPermission() {
            getSharedPreferences(PERM_PREFS, MODE_PRIVATE).edit()
                    .putBoolean("calendar_requested", true).apply();
            runOnUiThread(() -> requestPermissions(new String[]{
                    Manifest.permission.READ_CALENDAR,
                    Manifest.permission.WRITE_CALENDAR
            }, REQ_CALENDAR));
        }

        @JavascriptInterface
        public String getCalendarPermissionState() {
            if (CalendarSync.hasPermission(MainActivity.this)) {
                return "granted";
            }
            SharedPreferences prefs = getSharedPreferences(PERM_PREFS, MODE_PRIVATE);
            if (!prefs.getBoolean("calendar_requested", false)) {
                return "first";
            }
            try {
                if (shouldShowRequestPermissionRationale(Manifest.permission.READ_CALENDAR)
                        || shouldShowRequestPermissionRationale(Manifest.permission.WRITE_CALENDAR)) {
                    return "denied";
                }
            } catch (Throwable ignored) { }
            return "blocked";
        }

        @JavascriptInterface
        public boolean saveCourseData(String json) {
            return updateCourseData(json, false);
        }

        @JavascriptInterface
        public boolean configureCalendar(String json) {
            return updateCourseData(json, true);
        }

        private boolean updateCourseData(String json, boolean explicit) {
            JSONObject old = CourseData.read(MainActivity.this);
            if (old.toString().equals(json) && !explicit) return true;
            if (!CourseData.save(MainActivity.this, json)) return false;
            try {
                TimetableWidget.refresh(MainActivity.this);
            } catch (RuntimeException widgetError) {
                android.util.Log.w("CatTimetable", "Widget refresh unavailable");
            }
            boolean enabled = CourseData.isAutoEnabled(MainActivity.this);
            if (enabled) {
                CourseData.setLastSyncMonday(MainActivity.this, "");
                if (explicit) {
                    SyncScheduler.scheduleNext(MainActivity.this);
                    if (!old.optBoolean("calendarAutoSync")) requestNotificationPermissionOnce();
                } else {
                    SyncScheduler.onAppStart(MainActivity.this);
                }
            } else {
                SyncScheduler.cancel(MainActivity.this);
            }
            return true;
        }

        @JavascriptInterface
        public String calendarStatus(String target) {
            return SyncEngine.status(MainActivity.this, target);
        }

        @JavascriptInterface
        public void calendarTask(int request, String action, String payload) {
            final android.content.Context app = getApplicationContext();
            new Thread(() -> {
                try {
                    JSONObject result;
                    if ("list".equals(action)) {
                        if (!CalendarSync.hasPermission(app)) throw new SecurityException();
                        result = new JSONObject().put("targets", CalendarSync.list(app));
                    } else if ("export".equals(action)) {
                        long now = System.currentTimeMillis();
                        CalendarPlan plan = new CalendarPlan(new JSONObject(payload), now, java.util.TimeZone.getDefault(), true);
                        if (plan.entries.isEmpty()) {
                            result = SyncEngine.error("所选范围没有课程或考试，可改选整个学期");
                        } else {
                            String text = IcsWriter.write(plan, now);
                            runOnUiThread(() -> chooseIcsFile(request, text));
                            return;
                        }
                    } else if ("sync".equals(action) || "clear".equals(action)) {
                        result = SyncEngine.manual(app, payload, "clear".equals(action));
                    } else {
                        result = SyncEngine.error("未知操作");
                    }
                    calendarReply(request, result);
                } catch (Exception e) {
                    calendarReply(request, SyncEngine.error("export".equals(action)
                            ? "导出失败，请检查课程节次、作息和考试时间" : "无法读取日历，请检查权限后刷新"));
                }
            }, "calendar-task").start();
        }

        @JavascriptInterface
        public void catchUpCalendar() {
            SyncScheduler.onAppStart(MainActivity.this);
        }

        @JavascriptInterface
        public void shareTimetableImage(final String json) {
            runOnUiThread(() -> doShareTimetableImage(json));
        }

        @JavascriptInterface
        public void shareCourseFile(final String fileName, final String json) {
            runOnUiThread(() -> doShareCourseFile(fileName, json));
        }

        @JavascriptInterface
        public String parseXlsxBase64(String base64) {
            try {
                if (base64 == null || base64.isEmpty()) {
                    return "{\"error\":\"空文件\"}";
                }
                byte[] data = Base64.decode(base64, Base64.DEFAULT);
                List<List<String>> rows = XlsxReader.read(new ByteArrayInputStream(data));
                JSONArray out = new JSONArray();
                for (List<String> row : rows) {
                    JSONArray r = new JSONArray();
                    for (String cell : row) {
                        r.put(cell == null ? "" : cell);
                    }
                    out.put(r);
                }
                return new JSONObject().put("rows", out).toString();
            } catch (Throwable t) {
                try {
                    String msg = t.getMessage();
                    return new JSONObject().put("error", msg == null ? "解析失败" : msg).toString();
                } catch (Throwable ignored) {
                    return "{\"error\":\"解析失败\"}";
                }
            }
        }

        @JavascriptInterface
        public boolean isSystemDark() {
            int mode = getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK;
            return mode == Configuration.UI_MODE_NIGHT_YES;
        }
    }

    private void calendarReply(int request, JSONObject result) {
        runOnUiThread(() -> {
            if (!isDestroyed() && webView != null) {
                webView.evaluateJavascript("window.CalendarPanel && CalendarPanel.receive(" + request + ","
                        + JSONObject.quote(result.toString()) + ")", null);
            }
        });
    }

    private void chooseIcsFile(int request, String text) {
        if (isDestroyed() || isFinishing()) return;
        if (pendingIcs != null) {
            calendarReply(request, SyncEngine.error("请先完成上一次导出"));
            return;
        }
        try {
            pendingIcs = text;
            pendingIcsRequest = request;
            Intent pick = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                    .setType("text/calendar").putExtra(Intent.EXTRA_TITLE, "小猫课程表-"
                            + CalendarPlan.iso(System.currentTimeMillis(), java.util.TimeZone.getDefault()) + ".ics");
            startActivityForResult(pick, REQ_ICS);
        } catch (Exception e) {
            pendingIcs = null;
            calendarReply(request, SyncEngine.error("无法打开系统文件选择器"));
        }
    }

    private void saveIcs(int resultCode, Intent data) {
        final String text = pendingIcs;
        final int request = pendingIcsRequest;
        pendingIcs = null;
        if (text == null) { toast("页面已重新加载，请再次导出"); return; }
        Uri uri = data == null ? null : data.getData();
        if (resultCode != RESULT_OK || uri == null) {
            calendarReply(request, SyncEngine.error("已取消导出"));
            return;
        }
        new Thread(() -> {
            try {
                try (java.io.OutputStream stream = getContentResolver().openOutputStream(uri,"wt")) {
                    if (stream == null) throw new IOException();
                    stream.write(text.getBytes(java.nio.charset.StandardCharsets.UTF_8));
                }
                calendarReply(request, new JSONObject().put("exported",true));
            } catch (Exception e) {
                calendarReply(request, SyncEngine.error("文件保存失败，请更换位置后重试"));
            }
        }, "save-ics").start();
    }

    private void requestNotificationPermissionOnce() {
        if (Build.VERSION.SDK_INT < 33) { return; }
        try {
            if (checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)
                    == PackageManager.PERMISSION_GRANTED) {
                return;
            }
            SharedPreferences prefs = getSharedPreferences(PERM_PREFS, MODE_PRIVATE);
            if (prefs.getBoolean("notif_requested", false)) { return; }
            prefs.edit().putBoolean("notif_requested", true).apply();
            runOnUiThread(() -> {
                try {
                    requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, REQ_NOTIFICATIONS);
                } catch (Throwable ignored) { }
            });
        } catch (Throwable ignored) { }
    }

    private static final class XlsxReader {
        private static final int MAX_ROWS = 500;
        private static final int MAX_COLS = 30;

        static List<List<String>> read(InputStream input) throws Exception {
            ZipInputStream zis = new ZipInputStream(input);
            byte[] sharedBytes = null;
            byte[] sheet1 = null;
            byte[] firstSheet = null;
            ZipEntry entry;
            while ((entry = zis.getNextEntry()) != null) {
                String name = entry.getName();
                if ("xl/sharedStrings.xml".equals(name)) {
                    sharedBytes = readAll(zis);
                } else if ("xl/worksheets/sheet1.xml".equals(name)) {
                    sheet1 = readAll(zis);
                } else if (name.startsWith("xl/worksheets/") && name.endsWith(".xml") && firstSheet == null) {
                    firstSheet = readAll(zis);
                }
            }
            zis.close();
            byte[] sheet = sheet1 != null ? sheet1 : firstSheet;
            if (sheet == null) {
                throw new Exception("缺少工作表");
            }
            return parseSheet(sheet, parseShared(sharedBytes));
        }

        private static byte[] readAll(InputStream is) throws IOException {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            int n;
            int total = 0;
            while ((n = is.read(buf)) != -1) {
                total += n;
                if (total > 12 * 1024 * 1024) {
                    throw new IOException("文件过大");
                }
                out.write(buf, 0, n);
            }
            return out.toByteArray();
        }

        private static XmlPullParser parser(byte[] data) throws Exception {
            XmlPullParserFactory factory = XmlPullParserFactory.newInstance();
            factory.setNamespaceAware(false);
            XmlPullParser p = factory.newPullParser();
            p.setInput(new ByteArrayInputStream(data), "UTF-8");
            return p;
        }

        private static String localName(XmlPullParser p) {
            String name = p.getName();
            if (name == null) { return ""; }
            int idx = name.indexOf(':');
            return idx >= 0 ? name.substring(idx + 1) : name;
        }

        private static List<String> parseShared(byte[] data) throws Exception {
            List<String> out = new ArrayList<>();
            if (data == null) { return out; }
            XmlPullParser p = parser(data);
            int event = p.getEventType();
            boolean inSi = false;
            boolean inT = false;
            StringBuilder sb = null;
            while (event != XmlPullParser.END_DOCUMENT) {
                if (event == XmlPullParser.START_TAG) {
                    String name = localName(p);
                    if ("si".equals(name)) {
                        inSi = true;
                        sb = new StringBuilder();
                    } else if ("t".equals(name) && inSi) {
                        inT = true;
                    }
                } else if (event == XmlPullParser.TEXT && inSi && inT && sb != null) {
                    sb.append(p.getText());
                } else if (event == XmlPullParser.END_TAG) {
                    String name = localName(p);
                    if ("t".equals(name)) {
                        inT = false;
                    } else if ("si".equals(name) && inSi) {
                        out.add(sb == null ? "" : sb.toString());
                        inSi = false;
                        sb = null;
                    }
                }
                event = p.next();
            }
            return out;
        }

        private static int columnIndex(String ref) {
            int col = 0;
            for (int i = 0; i < ref.length(); i++) {
                char c = Character.toUpperCase(ref.charAt(i));
                if (c < 'A' || c > 'Z') { break; }
                col = col * 26 + (c - 'A' + 1);
            }
            return col - 1;
        }

        private static List<List<String>> parseSheet(byte[] data, List<String> shared) throws Exception {
            List<List<String>> rows = new ArrayList<>();
            XmlPullParser p = parser(data);
            int event = p.getEventType();
            List<String> current = null;
            int cellCol = -1;
            String cellType = "";
            boolean inCell = false;
            boolean inV = false;
            boolean inT = false;
            StringBuilder cellValue = null;
            StringBuilder inlineValue = null;

            while (event != XmlPullParser.END_DOCUMENT) {
                if (event == XmlPullParser.START_TAG) {
                    String name = localName(p);
                    if ("row".equals(name)) {
                        cellCol = -1;
                        int rowNum = 0;
                        String r = p.getAttributeValue(null, "r");
                        if (r != null) {
                            try { rowNum = Integer.parseInt(r.trim()); } catch (Exception ignored) { }
                        }
                        if (rowNum <= 0) { rowNum = rows.size() + 1; }
                        if (rowNum <= MAX_ROWS) {
                            while (rows.size() < rowNum) { rows.add(new ArrayList<>()); }
                            current = new ArrayList<>();
                            rows.set(rowNum - 1, current);
                        } else {
                            current = null;
                        }
                    } else if ("c".equals(name) && current != null) {
                        cellType = p.getAttributeValue(null, "t");
                        if (cellType == null) { cellType = ""; }
                        String ref = p.getAttributeValue(null, "r");
                        if (ref != null && !ref.isEmpty()) {
                            cellCol = columnIndex(ref);
                        } else {
                            cellCol += 1;
                        }
                        for (int k = current.size(); k < cellCol && k < MAX_COLS; k++) { current.add(""); }
                        cellValue = new StringBuilder();
                        inlineValue = new StringBuilder();
                        inCell = true;
                    } else if ("v".equals(name) && inCell) {
                        inV = true;
                    } else if ("t".equals(name) && inCell && "inlineStr".equals(cellType)) {
                        inT = true;
                    }
                } else if (event == XmlPullParser.TEXT) {
                    if (inV && cellValue != null) {
                        cellValue.append(p.getText());
                    } else if (inT && inlineValue != null) {
                        inlineValue.append(p.getText());
                    }
                } else if (event == XmlPullParser.END_TAG) {
                    String name = localName(p);
                    if ("v".equals(name)) {
                        inV = false;
                    } else if ("t".equals(name)) {
                        inT = false;
                    } else if ("c".equals(name) && inCell) {
                        inCell = false;
                        if (current != null && cellCol >= 0 && cellCol < MAX_COLS) {
                            String value = "";
                            if ("s".equals(cellType)) {
                                try {
                                    int idx = Integer.parseInt(cellValue.toString().trim());
                                    if (idx >= 0 && idx < shared.size()) { value = shared.get(idx); }
                                } catch (Exception ignored) { }
                            } else if ("inlineStr".equals(cellType)) {
                                value = inlineValue.toString();
                            } else {
                                value = cellValue.toString();
                            }
                            while (current.size() <= cellCol) { current.add(""); }
                            current.set(cellCol, value);
                        }
                        cellValue = null;
                        inlineValue = null;
                    } else if ("row".equals(name)) {
                        current = null;
                    }
                }
                event = p.next();
            }

            int maxCol = 0;
            for (List<String> row : rows) {
                if (row.size() > maxCol) { maxCol = row.size(); }
            }
            if (maxCol > MAX_COLS) { maxCol = MAX_COLS; }
            for (List<String> row : rows) {
                while (row.size() < maxCol) { row.add(""); }
            }
            if (rows.size() > MAX_ROWS) {
                return new ArrayList<>(rows.subList(0, MAX_ROWS));
            }
            return rows;
        }
    }

    private File shareDir() {
        File dir = new File(getCacheDir(), "share");
        if (!dir.exists()) {
            dir.mkdirs();
        }
        return dir;
    }

    private void shareUri(Uri uri, String type) {
        Intent send = new Intent(Intent.ACTION_SEND);
        send.setType(type);
        send.putExtra(Intent.EXTRA_STREAM, uri);
        send.setClipData(ClipData.newUri(getContentResolver(), "小猫课程表", uri));
        send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        Intent chooser = Intent.createChooser(send, "分享");
        chooser.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        startActivity(chooser);
    }

    private void doShareTimetableImage(String json) {
        try {
            JSONObject o = new JSONObject(json);
            float dpr = (float) o.optDouble("dpr", 1);
            if (dpr <= 0) {
                dpr = 1f;
            }
            int vw = webView.getWidth();
            int vh = webView.getHeight();
            if (vw <= 0 || vh <= 0) {
                toast("分享失败：视图未就绪");
                return;
            }
            Bitmap full = Bitmap.createBitmap(vw, vh, Bitmap.Config.ARGB_8888);
            Canvas canvas = new Canvas(full);
            webView.draw(canvas);
            int x = Math.round((float) o.optDouble("x", 0) * dpr);
            int y = Math.round((float) o.optDouble("y", 0) * dpr);
            int w = Math.round((float) o.optDouble("width", vw / dpr) * dpr);
            int h = Math.round((float) o.optDouble("height", vh / dpr) * dpr);
            x = Math.max(0, Math.min(x, vw - 1));
            y = Math.max(0, Math.min(y, vh - 1));
            w = Math.max(1, Math.min(w, vw - x));
            h = Math.max(1, Math.min(h, vh - y));
            Bitmap cropped = Bitmap.createBitmap(full, x, y, w, h);
            File file = new File(shareDir(), "课表-" + System.currentTimeMillis() + ".png");
            FileOutputStream fos = new FileOutputStream(file);
            cropped.compress(Bitmap.CompressFormat.PNG, 100, fos);
            fos.close();
            if (cropped != full) {
                cropped.recycle();
            }
            full.recycle();
            Uri uri = Uri.parse("content://" + ShareProvider.AUTHORITY + "/" + Uri.encode(file.getName()));
            shareUri(uri, "image/png");
        } catch (Exception e) {
            toast("分享失败：" + e.getMessage());
        }
    }

    private void doShareCourseFile(String fileName, String json) {
        try {
            String name = fileName == null ? "" : fileName.trim();
            name = name.replace("/", "_").replace("\\", "_");
            if (name.isEmpty()) {
                name = "小猫课程表.json";
            }
            if (!name.toLowerCase().endsWith(".json") && !name.toLowerCase().endsWith(".html")
                    && !name.toLowerCase().endsWith(".htm")) {
                name += ".json";
            }
            File file = new File(shareDir(), name);
            FileOutputStream fos = new FileOutputStream(file);
            fos.write(String.valueOf(json).getBytes("UTF-8"));
            fos.close();
            Uri uri = Uri.parse("content://" + ShareProvider.AUTHORITY + "/" + Uri.encode(file.getName()));
            String lowerName = name.toLowerCase();
            shareUri(uri, (lowerName.endsWith(".html") || lowerName.endsWith(".htm")) ? "text/html" : "application/json");
        } catch (Exception e) {
            toast("分享失败：" + e.getMessage());
        }
    }

    private void applySystemBars(boolean dark) {
        darkTheme = dark;
        try {
            if (rootView != null) {
                rootView.setBackgroundColor(dark ? Color.parseColor("#0F1014") : Color.parseColor("#F7F8FA"));
            }
            if (Build.VERSION.SDK_INT >= 30) {
                getWindow().setStatusBarColor(Color.TRANSPARENT);
            } else {
                getWindow().setStatusBarColor(dark ? Color.parseColor("#0F1014") : Color.parseColor("#F7F8FA"));
            }
            getWindow().setNavigationBarColor(Color.TRANSPARENT);
            if (Build.VERSION.SDK_INT >= 29) {
                try {
                    getWindow().setNavigationBarContrastEnforced(false);
                } catch (Throwable ignored) { }
            }
            View decor = getWindow().getDecorView();
            int flags = decor.getSystemUiVisibility();
            if (Build.VERSION.SDK_INT < 30) {
                flags |= View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE;
            }
            if (dark) {
                flags &= ~(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
            } else {
                flags |= View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
                if (Build.VERSION.SDK_INT >= 26) {
                    flags |= View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
                }
            }
            decor.setSystemUiVisibility(flags);
        } catch (Exception ignored) {
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == REQ_ICS) { saveIcs(resultCode, data); return; }
        if (requestCode == REQ_FILE_CHOOSER) {
            Uri[] results = null;
            if (resultCode == RESULT_OK && data != null) {
                if (data.getClipData() != null) {
                    int count = data.getClipData().getItemCount();
                    results = new Uri[count];
                    for (int i = 0; i < count; i++) {
                        results[i] = data.getClipData().getItemAt(i).getUri();
                    }
                } else if (data.getData() != null) {
                    results = new Uri[]{data.getData()};
                }
            }
            if (filePathCallback != null) {
                filePathCallback.onReceiveValue(results);
                filePathCallback = null;
            }
            return;
        }
        if (requestCode == REQ_IMPORT && resultCode == RESULT_OK && data != null) {
            String json = data.getStringExtra("importJson");
            if (json != null) {
                webView.evaluateJavascript(
                        "window.TimetableApp && window.TimetableApp.onImportResult(" + JSONObject.quote(json) + ");", null);
            }
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == REQ_CALENDAR) {
            boolean granted = grantResults.length > 0;
            for (int result : grantResults) {
                granted = granted && result == PackageManager.PERMISSION_GRANTED;
            }
            if (webView != null) {
                webView.evaluateJavascript(
                        "window.__onCalendarPermissionResult && window.__onCalendarPermissionResult(" + granted + ")",
                        null);
            }
        }
    }

    @Override
    public void onBackPressed() {        webView.evaluateJavascript(
                "(function(){try{return !!(window.__onAndroidBack&&window.__onAndroidBack())}catch(e){return false}})()",
                new ValueCallback<String>() {
                    @Override
                    public void onReceiveValue(String value) {
                        if ("true".equals(value)) {
                            return;
                        }
                        long now = System.currentTimeMillis();
                        if (now - lastBackPressedAt < 2000) {
                            finish();
                        } else {
                            lastBackPressedAt = now;
                            toast("再按一次退出");
                        }
                    }
                });
    }

    @Override
    public void onConfigurationChanged(Configuration newConfig) {
        super.onConfigurationChanged(newConfig);
        boolean dark = (newConfig.uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
        if (webView != null) {
            webView.evaluateJavascript(
                    "window.__onSystemThemeChanged && window.__onSystemThemeChanged(" + (dark ? "true" : "false") + ")",
                    null);
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (webView != null) {
            webView.onResume();
        }
    }

    @Override
    protected void onPause() {
        super.onPause();
        if (webView != null) {
            webView.onPause();
        }
    }

    @Override
    protected void onDestroy() {
        if (webView != null) {
            webView.destroy();
        }
        super.onDestroy();
    }

    private void toast(String msg) {
        Toast.makeText(this, msg, Toast.LENGTH_SHORT).show();
    }
}
