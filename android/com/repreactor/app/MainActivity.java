package com.repreactor.app;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.res.Configuration;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Set;
import java.util.regex.Pattern;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONObject;

public final class MainActivity extends Activity {
    private static final String HOST = "app.repreactor.invalid";
    private static final String ROOT = "https://" + HOST + "/";
    private static final int SAVE_FILE = 10;
    private static final int RESTORE_FILE = 11;
    private static final int HEALTH = 12;
    private static final int MAX_FILE_BYTES = 10_000_000;
    private static final Set<String> ASSETS = new java.util.HashSet<>(
        java.util.Arrays.asList("index.html", "style.css", "model.js", "visuals.js", "planner.js", "wear-bridge.js", "recovery.js", "app.js", "i18n.js", "gym-catalog.js", "exercise-images.js", "inter.woff2", "space.woff2"));
    private static final Pattern EXERCISE_IMAGE = Pattern.compile("exercises/[a-z0-9]+(?:-[a-z0-9]+)*-(0|1|thumb)\\.jpg");
    private final ExecutorService files = Executors.newSingleThreadExecutor();
    private WebView web;
    private String exportContent;
    private WearLink wear;
    private boolean webReady;
    private String watchPayload;

    @Override public void onCreate(Bundle saved) {
        super.onCreate(saved);
        if (saved != null) exportContent = saved.getString("exportContent");
        web = new WebView(this);
        web.setBackgroundColor(UiAppearance.background(UiAppearance.dark(this)));
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setSupportMultipleWindows(false);
        if (Build.VERSION.SDK_INT >= 33) settings.setAlgorithmicDarkeningAllowed(false);
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return !ROOT.concat("index.html").equals(request.getUrl().toString());
            }

            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri url = request.getUrl();
                String path = url.getPath();
                if (!"https".equals(url.getScheme()) || !HOST.equals(url.getHost())
                    || path == null || path.length() < 2) {
                    return blocked();
                }
                String asset = path.substring(1);
                boolean photo = EXERCISE_IMAGE.matcher(asset).matches();
                if (!photo && !ASSETS.contains(asset)) return blocked();
                String mime = photo ? "image/jpeg" : asset.endsWith(".html") ? "text/html" :
                    asset.endsWith(".css") ? "text/css" :
                    asset.endsWith(".woff2") ? "font/woff2" : "application/javascript";
                try {
                    return new WebResourceResponse(mime, photo || asset.endsWith(".woff2") ? null : "UTF-8",
                        getAssets().open(asset));
                } catch (IOException ignored) {
                    return blocked();
                }
            }
        });
        web.addJavascriptInterface(new ReactorBridge(), "NativeReactor");
        setContentView(web);
        web.loadUrl(ROOT + "index.html");
    }

    @Override public void onConfigurationChanged(Configuration config) {
        super.onConfigurationChanged(config);
        callback("onNativeSystemTheme", Boolean.toString(UiAppearance.systemDark(config)));
    }

    @Override protected void onSaveInstanceState(Bundle bundle) {
        super.onSaveInstanceState(bundle);
        if (exportContent != null && exportContent.length() < 100_000) {
            bundle.putString("exportContent", exportContent);
        }
    }

    private static WebResourceResponse blocked() {
        return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found",
            java.util.Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
    }

    @Override public void onBackPressed() {
        web.evaluateJavascript("typeof reactorBack === 'function' && reactorBack()", result -> {
            if (!"true".equals(result)) finish();
        });
    }

    @Override protected void onResume() {
        super.onResume();
        if (wear != null) wear.refresh();
    }

    private void receiveWatch(String payload) {
        try {
            watchPayload = new JSONObject(payload).toString();
            if (webReady) callback("onWearData", watchPayload);
        } catch (org.json.JSONException ignored) {
            // Ignore invalid payloads before passing anything to the WebView.
        }
    }

    @Override protected void onDestroy() {
        super.onDestroy();
        if (wear != null) wear.close();
        files.shutdown();
        if (web != null) {
            web.removeJavascriptInterface("NativeReactor");
            web.destroy();
            web = null;
        }
    }

    private void callback(String function, String argument) {
        runOnUiThread(() -> {
            if (web != null) web.evaluateJavascript("window." + function + "?.(" + argument + ")", null);
        });
    }

    private void message(String text) {
        callback("onNativeFileResult", JSONObject.quote(text));
    }

    public final class ReactorBridge {
        @JavascriptInterface public void publishWear(String payload) {
            runOnUiThread(() -> {
                if (wear != null) wear.publish(payload);
            });
        }

        @JavascriptInterface public boolean systemDark() {
            return UiAppearance.systemDark(getResources().getConfiguration());
        }

        @JavascriptInterface public void setAppearance(boolean dark, String language) {
            runOnUiThread(() -> {
                String selected = "pt-BR".equals(language) ? "pt-BR" : "en";
                var prefs = UiAppearance.settings(MainActivity.this);
                if (prefs.getBoolean("dark", true) != dark || !selected.equals(prefs.getString("language", "en"))) {
                    prefs.edit().putBoolean("dark", dark).putString("language", selected).apply();
                }
                UiAppearance.systemBars(MainActivity.this, dark);
                if (web != null) web.setBackgroundColor(UiAppearance.background(dark));
            });
        }

        @JavascriptInterface public void openCredit(String id) {
            String address = switch (id) {
                case "dataset" -> "https://github.com/yuhonas/free-exercise-db";
                case "bird-author" -> "https://www.ptpioneer.com/";
                case "bird-photo" -> "https://commons.wikimedia.org/wiki/File:Bird_dog_exercise.jpg";
                case "bird-license" -> "https://creativecommons.org/licenses/by/2.0/";
                default -> null;
            };
            if (address == null) return;
            runOnUiThread(() -> {
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(address)));
                } catch (ActivityNotFoundException ignored) {
                    message("No browser is available.");
                }
            });
        }

        @JavascriptInterface public String healthStatus() {
            if (Build.VERSION.SDK_INT >= 34) return HealthReader.status(MainActivity.this);
            return "{\"available\":false,\"permissions\":[]}";
        }

        @JavascriptInterface public void requestHealth(String types) {
            runOnUiThread(() -> {
                if (Build.VERSION.SDK_INT >= 34) {
                    String[] permissions = HealthReader.permissionsFor(types);
                    if (permissions.length > 0) requestPermissions(permissions, HEALTH);
                }
            });
        }

        @JavascriptInterface public void syncHealth(String workoutEnds) {
            runOnUiThread(() -> {
                if (Build.VERSION.SDK_INT >= 34) {
                    HealthReader.read(MainActivity.this, workoutEnds, result -> callback("onNativeHealthData", result.toString()));
                }
            });
        }

        @JavascriptInterface public void openHealthSettings() {
            runOnUiThread(() -> {
                if (Build.VERSION.SDK_INT >= 34) {
                    try {
                        startActivity(new Intent(android.health.connect.HealthConnectManager.ACTION_MANAGE_HEALTH_PERMISSIONS));
                    } catch (ActivityNotFoundException ignored) {
                        message("Open Health Connect from your phone settings.");
                    }
                }
            });
        }

        @JavascriptInterface public void saveFile(String name, String mime, String content) {
            runOnUiThread(() -> {
                if (exportContent != null) return;
                exportContent = content;
                Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT)
                    .addCategory(Intent.CATEGORY_OPENABLE)
                    .setType(mime)
                    .putExtra(Intent.EXTRA_TITLE, name);
                try {
                    startActivityForResult(intent, SAVE_FILE);
                } catch (ActivityNotFoundException ignored) {
                    exportContent = null;
                    message("No document picker is available.");
                }
            });
        }

        @JavascriptInterface public void restoreFile() {
            runOnUiThread(() -> {
                Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT)
                    .addCategory(Intent.CATEGORY_OPENABLE)
                    .setType("*/*");
                try {
                    startActivityForResult(intent, RESTORE_FILE);
                } catch (ActivityNotFoundException ignored) {
                    message("No document picker is available.");
                }
            });
        }
    }

    @Override public void onRequestPermissionsResult(int request, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(request, permissions, results);
        if (request == HEALTH) callback("onNativeHealthPermission", "null");
    }

    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        Uri uri = result == RESULT_OK && data != null ? data.getData() : null;
        if (request == SAVE_FILE) {
            String content = exportContent;
            exportContent = null;
            if (uri == null) return;
            if (content == null) {
                message("Export was interrupted. Please try again.");
                return;
            }
            files.execute(() -> {
                try (OutputStream stream = getContentResolver().openOutputStream(uri, "wt")) {
                    if (stream == null) throw new IOException("No output stream");
                    stream.write(content.getBytes(StandardCharsets.UTF_8));
                    message("Export saved.");
                } catch (IOException | SecurityException error) {
                    message("Could not save the export.");
                }
            });
        } else if (request == RESTORE_FILE && uri != null) {
            files.execute(() -> {
                try (InputStream stream = getContentResolver().openInputStream(uri)) {
                    if (stream == null) throw new IOException("No input stream");
                    ByteArrayOutputStream content = new ByteArrayOutputStream();
                    byte[] buffer = new byte[8192];
                    int count;
                    while ((count = stream.read(buffer)) != -1) {
                        if (content.size() + count > MAX_FILE_BYTES) {
                            message("This backup is too large to restore.");
                            return;
                        }
                        content.write(buffer, 0, count);
                    }
                    callback("onNativeRestore", JSONObject.quote(new String(content.toByteArray(), StandardCharsets.UTF_8)));
                } catch (IOException | SecurityException error) {
                    message("Could not read the backup.");
                }
            });
        }
    }
}
