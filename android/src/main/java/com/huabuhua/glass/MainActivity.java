package com.huabuhua.glass;

import android.app.Activity;
import android.content.Intent;
import android.content.res.Configuration;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.util.AtomicFile;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public final class MainActivity extends Activity {
    private static final String HOST = "glass.huabuhua.invalid";
    private static final String HOME = "https://" + HOST + "/index.html";
    private static final int OPEN = 1;
    private static final int SAVE = 2;
    private static final int MAX_BACKUP_BYTES = 20 * 1024 * 1024;
    private static String mimeType(String path) {
        if (path == null) return null;
        switch (path) {
            case "/index.html": return "text/html";
            case "/app.js":
            case "/ledger.js":
            case "/icons.js": return "application/javascript";
            case "/glass.css": return "text/css";
            case "/pig.png": return "image/png";
            default: return null;
        }
    }

    private final ExecutorService files = Executors.newSingleThreadExecutor();
    private FrameLayout root;
    private WebView web;
    private boolean ready;
    private boolean pickerOpen;
    private String pendingResult;
    private AtomicFile stagedBackup;
    private SharedPreferences ledger;

    @Override
    public void onCreate(Bundle savedState) {
        super.onCreate(savedState);
        ledger = getSharedPreferences("ledger", MODE_PRIVATE);
        stagedBackup = new AtomicFile(new File(getCacheDir(), "pending-export.json"));
        pickerOpen = savedState != null && savedState.getBoolean("pickerOpen");

        root = new FrameLayout(this);
        web = new WebView(this);
        root.addView(web, new FrameLayout.LayoutParams(-1, -1));
        setContentView(root);
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            root.setOnApplyWindowInsetsListener((view, insets) -> {
                android.graphics.Insets occupied = insets.getInsets(
                        WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout()
                                | WindowInsets.Type.ime());
                view.setPadding(occupied.left, occupied.top, occupied.right, occupied.bottom);
                return WindowInsets.CONSUMED;
            });
            root.requestApplyInsets();
        }

        setColors(isSystemDark(), isSystemDark() ? "#121214" : "#F5F5F7");
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.getSettings().setAllowFileAccess(false);
        web.getSettings().setAllowContentAccess(false);
        web.getSettings().setBlockNetworkLoads(true);
        web.addJavascriptInterface(new Bridge(), "HuaNative");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return true;
            }

            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                String mime = mimeType(uri.getEncodedPath());
                if ("https".equals(uri.getScheme()) && HOST.equals(uri.getEncodedAuthority())
                        && mime != null && "GET".equals(request.getMethod())) {
                    try {
                        return new WebResourceResponse(mime, "UTF-8",
                                getAssets().open(uri.getEncodedPath().substring(1)));
                    } catch (IOException ignored) {
                        // Fall through to the local 404 response.
                    }
                }
                return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found",
                        java.util.Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                if (!HOME.equals(url)) return;
                ready = true;
                if (pendingResult != null) {
                    web.evaluateJavascript(pendingResult, null);
                    pendingResult = null;
                }
            }
        });
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                    android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::onBackPressed);
        }
        web.loadUrl(HOME);
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        outState.putBoolean("pickerOpen", pickerOpen);
    }

    @Override
    public void onConfigurationChanged(Configuration config) {
        super.onConfigurationChanged(config);
        if (ready) web.evaluateJavascript("window.hbhSystemTheme()", null);
    }

    private boolean isSystemDark() {
        return (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK)
                == Configuration.UI_MODE_NIGHT_YES;
    }

    private void setColors(boolean dark, String background) {
        int color = Color.parseColor(background);
        root.setBackgroundColor(color);
        web.setBackgroundColor(color);
        if (Build.VERSION.SDK_INT >= 30) {
            int bars = android.view.WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                    | android.view.WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
            getWindow().getInsetsController().setSystemBarsAppearance(dark ? 0 : bars, bars);
            getWindow().setNavigationBarContrastEnforced(false);
        } else {
            getWindow().setStatusBarColor(color);
            getWindow().setNavigationBarColor(dark || Build.VERSION.SDK_INT < 26 ? Color.BLACK : color);
            int bars = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
            if (Build.VERSION.SDK_INT >= 26) bars |= View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
            getWindow().getDecorView().setSystemUiVisibility(dark ? 0 : bars);
        }
    }

    private boolean authenticating,verified;
    private static final String LOCK="hbh.ui.v16.lock";
    private boolean locked(){return "1".equals(ledger.getString(LOCK,"0"));}
    private void secure(boolean active){
        int flag=android.view.WindowManager.LayoutParams.FLAG_SECURE;
        if(active)getWindow().addFlags(flag);else getWindow().clearFlags(flag);
    }
    @Override protected void onStop(){
        super.onStop();
        if(locked()){verified=false;web.setVisibility(View.INVISIBLE);}
    }
    @Override protected void onResume(){
        super.onResume();
        secure(locked());
        if(!locked()||verified){web.setVisibility(View.VISIBLE);return;}
        web.setVisibility(View.INVISIBLE);
        if(authenticating)return;
        Intent i=getSystemService(android.app.KeyguardManager.class).createConfirmDeviceCredentialIntent("花不花","验证身份后查看账本");
        if(i==null){android.widget.Toast.makeText(this,"请先在系统设置中恢复锁屏密码",1).show();finish();return;}
        authenticating=true;
        startActivityForResult(i,16);
    }
    @Override public void onRequestPermissionsResult(int code,String[] perms,int[] result){
        super.onRequestPermissionsResult(code,perms,result);
        if(code==17&&ready)web.evaluateJavascript("window.hbhPermission()",null);
    }
    private final class Bridge {
        @JavascriptInterface public boolean deviceLock(boolean active){
            if(active&&!getSystemService(android.app.KeyguardManager.class).isDeviceSecure())return false;
            if(!ledger.edit().putString(LOCK,active?"1":"0").commit())return false;
            runOnUiThread(()->{verified=active;secure(active);});
            return true;
        }
        @JavascriptInterface public void schedule(String config){runOnUiThread(()->Notices.plan(MainActivity.this,config));}
        @JavascriptInterface public boolean notificationsAllowed(){return Notices.allowed(MainActivity.this);}
        @JavascriptInterface public void askNotifications(){
            if(Build.VERSION.SDK_INT>=33)runOnUiThread(()->requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"},17));
        }
        @JavascriptInterface
        public String readItem(String key) {
            return ledger.getString(key, null);
        }

        @JavascriptInterface
        public boolean writeItem(String key, String value) {
            return ledger.edit().putString(key, value).commit();
        }

        @JavascriptInterface
        public boolean systemDark() {
            return isSystemDark();
        }

        @JavascriptInterface
        public void theme(boolean dark, String background) {
            if (background == null || !background.matches("#[a-fA-F0-9]{6}")) return;
            runOnUiThread(() -> setColors(dark, background));
        }

        @JavascriptInterface
        public void chooseBackup() {
            runOnUiThread(() -> {
                if (pickerOpen) return;
                Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType("*/*");
                launchPicker(intent, OPEN);
            });
        }

        @JavascriptInterface
        public void createBackup(String filename, String json) {
            runOnUiThread(() -> {
                if (pickerOpen) return;
                pickerOpen = true;
                files.execute(() -> stageExport(filename, json));
            });
        }
    }

    private void stageExport(String filename, String json) {
        try {
            byte[] bytes = json.getBytes(StandardCharsets.UTF_8);
            if (bytes.length > MAX_BACKUP_BYTES) throw new IOException("Backup too large");
            FileOutputStream stream = stagedBackup.startWrite();
            try {
                stream.write(bytes);
                stagedBackup.finishWrite(stream);
            } catch (IOException error) {
                stagedBackup.failWrite(stream);
                throw error;
            }
            runOnUiThread(() -> {
                if (isDestroyed() || isFinishing()) {
                    stagedBackup.delete();
                    return;
                }
                Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType("application/json");
                intent.putExtra(Intent.EXTRA_TITLE, filename);
                launchPicker(intent, SAVE);
            });
        } catch (IOException error) {
            complete("error", "无法准备备份文件，请检查可用存储空间和文件大小。");
        }
    }

    private void launchPicker(Intent intent, int request) {
        try {
            pickerOpen = true;
            startActivityForResult(intent, request);
        } catch (android.content.ActivityNotFoundException | SecurityException error) {
            if (request == SAVE) stagedBackup.delete();
            complete("error", "无法打开系统文件选择器。");
        }
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if(request==16){authenticating=false;verified=result==RESULT_OK;if(!verified)finish();return;}
        if (request != OPEN && request != SAVE) return;
        Uri uri = data == null ? null : data.getData();
        if (result != RESULT_OK || uri == null) {
            if (request == SAVE) stagedBackup.delete();
            complete("cancel", "");
            return;
        }
        files.execute(() -> {
            if (request == SAVE) writeBackup(uri);
            else readBackup(uri);
        });
    }

    private void readBackup(Uri uri) {
        try (InputStream input = getContentResolver().openInputStream(uri)) {
            if (input == null) throw new IOException("No input stream");
            ByteArrayOutputStream output = new ByteArrayOutputStream();
            byte[] buffer = new byte[8192];
            int count;
            while ((count = input.read(buffer)) != -1) {
                if (output.size() + count > MAX_BACKUP_BYTES) {
                    complete("error", "备份文件超过 20 MB。");
                    return;
                }
                output.write(buffer, 0, count);
            }
            String json = new String(output.toByteArray(), StandardCharsets.UTF_8);
            complete("import", json.startsWith("\uFEFF") ? json.substring(1) : json);
        } catch (IOException | SecurityException error) {
            complete("error", "无法读取所选备份文件。");
        }
    }

    private void writeBackup(Uri uri) {
        try {
            try (InputStream input = stagedBackup.openRead();
                 OutputStream output = getContentResolver().openOutputStream(uri, "wt")) {
                if (output == null) throw new IOException("No output stream");
                byte[] buffer = new byte[8192];
                int count;
                while ((count = input.read(buffer)) != -1) output.write(buffer, 0, count);
            }
            complete("export", "");
        } catch (IOException | SecurityException error) {
            complete("error", "备份写入失败，请重新导出。");
        } finally {
            stagedBackup.delete();
        }
    }

    private void complete(String type, String value) {
        String script = "window.hbhFileResult(" + JSONObject.quote(type) + ","
                + JSONObject.quote(value) + ")";
        runOnUiThread(() -> {
            pickerOpen = false;
            if (isDestroyed()) return;
            if (ready) web.evaluateJavascript(script, null);
            else pendingResult = script;
        });
    }

    @Override
    public void onBackPressed() {
        if (!ready) {
            super.onBackPressed();
            return;
        }
        web.evaluateJavascript("window.hbhBack()", result -> {
            if ("false".equals(result)) finish();
        });
    }

    @Override
    protected void onDestroy() {
        files.shutdown();
        ready = false;
        root.removeView(web);
        web.destroy();
        super.onDestroy();
    }
}


