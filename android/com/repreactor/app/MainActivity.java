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

public final class MainActivity extends Activity implements LiveWorkout.Screen {
    private static final String HOST = "app.repreactor.invalid";
    private static final String ROOT = "https://" + HOST + "/";
    private static final int SAVE_FILE = 10;
    private static final int RESTORE_FILE = 11;
    private static final int HEALTH = 12;
    private static final int IMPORT_CSV = 15;
    private static final int MAX_CSV_BYTES = 4_000_000;
    private static final int MAX_FILE_BYTES = 100_000_000;
    private static final Set<String> ASSETS = new java.util.HashSet<>(
        java.util.Arrays.asList("index.html", "style.css", "model.js", "visuals.js", "planner.js", "workout.js", "goals.js", "extras.js", "body.js", "wear-bridge.js", "recovery.js", "training.js", "wellness.js", "dashboard.js", "fflate.js", "reports.js", "workbook.js", "app.js", "i18n.js", "gym-catalog.js", "exercise-images.js", "inter.woff2", "space.woff2"));
    private static final Pattern EXERCISE_IMAGE = Pattern.compile("exercises/[a-z0-9]+(?:-[a-z0-9]+)*-(0|1|thumb)\\.jpg");
    private final ExecutorService files = Executors.newSingleThreadExecutor();
    private TapeReader tape;
    private AutoBackup backup;
    private ProgressPhotos photos;
    private GymTag gymTag;
    private boolean volumeLogs, volumeHeld;
    private DriveReports drive;
    private GeminiCoach coach;
    private final ExecutorService coaching = Executors.newSingleThreadExecutor();
    private WebView web;
    private String exportContent;
    private boolean webReady;
    private boolean visible;
    private boolean webLost;
    private long lastBackAt;

    @Override public void onCreate(Bundle saved) {
        super.onCreate(saved);
        if (saved != null) exportContent = saved.getString("exportContent");
        drive=new DriveReports(this,files,reply->callback("onDriveReport",JSONObject.quote(reply)));
        coach=new GeminiCoach(this,coaching,text->callback("onCoach",text==null?"null":JSONObject.quote(text)));
        tape=new TapeReader(this,event->callback("onTape",event));
        backup=new AutoBackup(this,files,state->callback("onBackup",JSONObject.quote(state)));
        photos=new ProgressPhotos(this,files,()->callback("onPhotos","null"),this::message);
        gymTag=new GymTag(this,state->callback("onGymTag",JSONObject.quote(state)));
        if(saved!=null)photos.state(saved.getString("photo"));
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
        android.widget.FrameLayout container = new android.widget.FrameLayout(this);
        container.addView(web);
        container.setOnApplyWindowInsetsListener((view, insets) -> {
            view.setPadding(insets.getSystemWindowInsetLeft(), insets.getSystemWindowInsetTop(),
                insets.getSystemWindowInsetRight(), insets.getSystemWindowInsetBottom());
            return insets;
        });
        web.setWebViewClient(new WebViewClient() {
            @Override public void onPageFinished(WebView view, String url) {
                webReady = true;
                LiveWorkout.get(MainActivity.this).attach(MainActivity.this);
                callback("onWearReady","null");
                resumeDraft();
            }

            // Android can stop the page to free memory. Everything is saved, so start a new one.
            @Override public boolean onRenderProcessGone(WebView view, android.webkit.RenderProcessGoneDetail detail) {
                webReady = false;
                LiveWorkout.get(MainActivity.this).detach(MainActivity.this);
                if (web != null) {
                    container.removeView(web);
                    web.destroy();
                    web = null;
                }
                if (visible) recreate();
                else webLost = true;
                return true;
            }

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
                if (asset.startsWith("photos/")) {
                    try {
                        InputStream picture = ProgressPhotos.read(MainActivity.this, asset.substring(7));
                        return picture == null ? blocked() : new WebResourceResponse("image/jpeg", null, picture);
                    } catch (IOException gone) { return blocked(); }
                }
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
        setContentView(container);
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::handleBack);
        }
        web.loadUrl(ROOT + "index.html");
    }

    @Override protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        resumeDraft();
    }

    private void resumeDraft() {
        String action = getIntent().getAction();
        if(webReady && DailyWidget.OPEN.equals(action)){
            getIntent().setAction(Intent.ACTION_MAIN);
            callback("openDashboard","null");
        }
        if (webReady && WorkoutAlerts.RESUME.equals(action)) {
            getIntent().setAction(Intent.ACTION_MAIN);
            callback("resumeDraft","null");
        }
        if (webReady && Intent.ACTION_SEND.equals(action)) {
            Uri shared = Build.VERSION.SDK_INT >= 33 ? getIntent().getParcelableExtra(Intent.EXTRA_STREAM, Uri.class)
                : (Uri) getIntent().getParcelableExtra(Intent.EXTRA_STREAM);
            getIntent().setAction(Intent.ACTION_MAIN).removeExtra(Intent.EXTRA_STREAM);
            importCsv(shared);
        }
        if (webReady && (WorkoutAlerts.START.equals(action)
            || android.nfc.NfcAdapter.ACTION_NDEF_DISCOVERED.equals(action) && GymTag.TYPE.equals(getIntent().getType()))) {
            getIntent().setAction(Intent.ACTION_MAIN);
            callback("startPlanned","null");
        }
    }

    @Override public void onConfigurationChanged(Configuration config) {
        super.onConfigurationChanged(config);
        callback("onNativeSystemTheme", Boolean.toString(UiAppearance.systemDark(config)));
    }

    @Override protected void onSaveInstanceState(Bundle bundle) {
        super.onSaveInstanceState(bundle);
        bundle.putString("photo", photos.state());
        if (exportContent != null && exportContent.length() < 100_000) {
            bundle.putString("exportContent", exportContent);
        }
    }

    private static WebResourceResponse blocked() {
        return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found",
            java.util.Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
    }

    private void triggerHaptic(String kind) {
        try {
            android.os.Vibrator vib = Build.VERSION.SDK_INT >= 31
                ? getSystemService(android.os.VibratorManager.class).getDefaultVibrator()
                : getSystemService(android.os.Vibrator.class);
            if (vib == null || !vib.hasVibrator()) return;
            if ("finish".equals(kind)) {
                vib.vibrate(android.os.VibrationEffect.createWaveform(
                    new long[]{0, 35, 65, 45, 75, 95}, new int[]{0, 150, 0, 195, 0, 255}, -1));
            } else if ("heavy".equals(kind)) {
                vib.vibrate(Build.VERSION.SDK_INT >= 29
                    ? android.os.VibrationEffect.createPredefined(android.os.VibrationEffect.EFFECT_HEAVY_CLICK)
                    : android.os.VibrationEffect.createOneShot(28, 200));
            } else if ("tick".equals(kind)) {
                vib.vibrate(Build.VERSION.SDK_INT >= 29
                    ? android.os.VibrationEffect.createPredefined(android.os.VibrationEffect.EFFECT_TICK)
                    : android.os.VibrationEffect.createOneShot(10, 110));
            } else {
                vib.vibrate(Build.VERSION.SDK_INT >= 29
                    ? android.os.VibrationEffect.createPredefined(android.os.VibrationEffect.EFFECT_CLICK)
                    : android.os.VibrationEffect.createOneShot(16, 150));
            }
        } catch (Exception ignored) {}
    }

    /**
     * Shows measurements from a file that another app shared or the user picked. The page lists what it
     * found and saves nothing until the user agrees. Only content: addresses are read, because a file:
     * address could point at this app's own private files.
     */
    private void importCsv(Uri uri) {
        if (uri == null || !"content".equals(uri.getScheme()) || (getPackageName() + ".fileprovider").equals(uri.getAuthority())) return;
        files.execute(() -> {
            try (InputStream stream = getContentResolver().openInputStream(uri)) {
                if (stream == null) throw new IOException("No input stream");
                ByteArrayOutputStream content = new ByteArrayOutputStream();
                byte[] buffer = new byte[8192];
                int count;
                while ((count = stream.read(buffer)) != -1) {
                    if (content.size() + count > MAX_CSV_BYTES) { callback("onImportText", "null"); return; }
                    content.write(buffer, 0, count);
                }
                callback("onImportText", JSONObject.quote(new String(content.toByteArray(), StandardCharsets.UTF_8)));
            } catch (IOException | RuntimeException error) {
                message("Could not read that file.");
            }
        });
    }

    /** With the setting on, a short press of volume up logs the set. Holding it still raises the volume. */
    @Override public boolean dispatchKeyEvent(android.view.KeyEvent event) {
        if (!volumeLogs || web == null || event.getKeyCode() != android.view.KeyEvent.KEYCODE_VOLUME_UP) return super.dispatchKeyEvent(event);
        if (event.getAction() == android.view.KeyEvent.ACTION_DOWN) {
            volumeHeld = event.getRepeatCount() > 0;
            if (volumeHeld) louder();
        } else if (event.getAction() == android.view.KeyEvent.ACTION_UP) {
            if (!volumeHeld && !event.isCanceled()) web.evaluateJavascript("window.onVolumeKey?.()===true", used -> { if (!"true".equals(used)) louder(); });
            volumeHeld = false;
        }
        return true;
    }
    private void louder() {
        getSystemService(android.media.AudioManager.class).adjustSuggestedStreamVolume(android.media.AudioManager.ADJUST_RAISE,
            android.media.AudioManager.USE_DEFAULT_STREAM_TYPE, android.media.AudioManager.FLAG_SHOW_UI);
    }

    private void handleBack() {
        if (web == null) { finish(); return; }
        web.evaluateJavascript("typeof reactorBack === 'function' && reactorBack()", result -> {
            if (!"true".equals(result)) {
                // During a workout, back simply returns to the phone. The notification leads back here.
                if (LiveWorkout.get(this).session().active()) { moveTaskToBack(true); return; }
                long now = System.currentTimeMillis();
                boolean pt = "pt-BR".equals(UiAppearance.settings(this).getString("language","en"));
                if (now - lastBackAt > 2500) {
                    lastBackAt = now;
                    triggerHaptic("tick");
                    android.widget.Toast.makeText(this,
                        pt ? "Volte novamente para sair" : "Swipe back again to exit",
                        android.widget.Toast.LENGTH_SHORT).show();
                    return;
                }
                lastBackAt = 0;
                triggerHaptic("heavy");
                new android.app.AlertDialog.Builder(this)
                    .setTitle(pt ? "Fechar Rep Reactor?" : "Close Rep Reactor?")
                    .setMessage(pt ? "Tem certeza de que deseja sair do aplicativo?" : "Are you sure you want to exit the app?")
                    .setNegativeButton(pt ? "Ficar" : "Stay", null)
                    .setPositiveButton(pt ? "Sair" : "Exit", (d, w) -> finish())
                    .show();
            }
        });
    }

    @Override public void onBackPressed() {
        handleBack();
    }

    @Override protected void onResume() {
        super.onResume();
        visible = true;
        if (webLost) { webLost = false; recreate(); return; }
        LiveWorkout.get(this).refresh();
        LiveNotification.cancelRest(this);
        if(webReady)callback("receiveMorning","null");
    }

    @Override protected void onPause() {
        visible = false;
        tape.stop();
        gymTag.stop();
        super.onPause();
    }

    @Override public boolean visible() { return visible; }
    @Override public void commands(String list) { callback("onLiveCommands", list); }
    @Override public void watch(String payload) {
        try { callback("onWearData", new JSONObject(payload).toString()); }
        catch (org.json.JSONException ignored) { /* Nothing malformed reaches the page. */ }
    }

    @Override protected void onDestroy() {
        super.onDestroy();
        LiveWorkout.get(this).detach(this);
        files.shutdown();
        coaching.shutdownNow();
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
        @JavascriptInterface public String coachModel(){return coach.model();}
        @JavascriptInterface public void haptic(String kind){runOnUiThread(()->triggerHaptic(kind));}
        @JavascriptInterface public void coachSettings(){runOnUiThread(coach::settings);}
        @JavascriptInterface public void askCoach(String data){runOnUiThread(()->coach.confirm(data));}
        @JavascriptInterface public void askCoachDirect(String data){runOnUiThread(()->coach.direct(data));}
        @JavascriptInterface public void widget(String data){DailyWidget.publish(MainActivity.this,data);}

        @JavascriptInterface public void alerts(String payload) {
            runOnUiThread(() -> WorkoutAlerts.update(MainActivity.this,payload));
        }

        @JavascriptInterface public void allowAlerts() {
            runOnUiThread(() -> {
                if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission("android.permission.POST_NOTIFICATIONS") != PackageManager.PERMISSION_GRANTED)
                    requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"},13);
            });
        }

        /** The running workout, for the notification and the watch. */
        @JavascriptInterface public void live(String payload) {
            runOnUiThread(() -> LiveWorkout.get(MainActivity.this).publish(payload));
        }
        @JavascriptInterface public void volumeKeys(boolean on) { runOnUiThread(() -> volumeLogs = on); }
        @JavascriptInterface public void gymTag() { runOnUiThread(gymTag::write); }
        @JavascriptInterface public String backupStatus() { return backup.status(); }
        @JavascriptInterface public void backupSetup() { runOnUiThread(backup::setup); }
        @JavascriptInterface public void backupWrite(String content) { if (content != null && content.length() < MAX_FILE_BYTES) backup.write(content); }
        @JavascriptInterface public void backupOff() { runOnUiThread(backup::off); }
        @JavascriptInterface public String photoList() { return photos.list(); }
        @JavascriptInterface public void photoAdd(String pose, boolean camera) { runOnUiThread(() -> photos.add(pose, camera)); }
        @JavascriptInterface public void photoDelete(String name) { photos.delete(name); }
        @JavascriptInterface public void photoSave(String name) { runOnUiThread(() -> photos.save(name)); }
        @JavascriptInterface public void tapeStart() { runOnUiThread(tape::start); }
        @JavascriptInterface public void tapeStop() { runOnUiThread(tape::stop); }
        @JavascriptInterface public void importCsv() {
            runOnUiThread(() -> {
                try {
                    startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*")
                        .putExtra(Intent.EXTRA_MIME_TYPES, new String[]{"text/csv", "text/comma-separated-values", "text/plain", "application/csv", "application/vnd.ms-excel"}), IMPORT_CSV);
                } catch (ActivityNotFoundException ignored) {
                    message("No document picker is available.");
                }
            });
        }
        @JavascriptInterface public void openWatch() {
            runOnUiThread(() -> LiveWorkout.openWatch(getApplicationContext()));
        }
        @JavascriptInterface public void keepAwake(boolean on) {
            runOnUiThread(() -> {
                int flag = android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON;
                if (on) getWindow().addFlags(flag); else getWindow().clearFlags(flag);
            });
        }
        /** Opens the installer app, or the page to download it from. */
        @JavascriptInterface public void watchInstaller() {
            runOnUiThread(() -> {
                Intent installer = getPackageManager().getLaunchIntentForPackage("com.repreactor.watchinstaller");
                try {
                    startActivity(installer != null ? installer : new Intent(Intent.ACTION_VIEW,
                        Uri.parse("https://github.com/Martinezjpo-git/rep-reactor/releases/latest")));
                } catch (ActivityNotFoundException ignored) {
                    message("No browser is available.");
                }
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

        @JavascriptInterface public String historyData(){return HealthArchive.read(MainActivity.this,"archive");}
        @JavascriptInterface public boolean storeHistory(String content){return HealthArchive.write(MainActivity.this,"archive",content);}
        @JavascriptInterface public String morningData(){return HealthArchive.read(MainActivity.this,"recent");}
        @JavascriptInterface public void resetMorning(){
            HealthArchive.write(MainActivity.this,"recent","");
            MorningJob.configure(MainActivity.this,"",false,false);
            MorningJob.prefs(MainActivity.this).edit().remove("reply").remove("context").remove("date").apply();
        }
        @JavascriptInterface public void morningContext(String context){
            if(context.length()<90000)MorningJob.prefs(MainActivity.this).edit().putString("context",context).apply();
        }
        @JavascriptInterface public String morningStatus(){
            var p=MorningJob.prefs(MainActivity.this);
            try{return new JSONObject().put("time",p.getString("time","")).put("refresh",p.getBoolean("refresh",false))
                .put("ai",p.getBoolean("ai",false)).put("reply",p.getString("reply","")).put("date",p.getString("date",""))
                .put("replyTime",p.getLong("replyTime",0)).toString();}
            catch(Exception e){return "{}";}
        }
        @JavascriptInterface public void scheduleMorning(String time,boolean refresh,boolean ai){
            MorningJob.configure(MainActivity.this,time,refresh,ai);
        }
        @JavascriptInterface public void googleSheet(String title,String base64){
            runOnUiThread(()->drive.start(title,base64));
        }
        @JavascriptInterface public void openSheet(String id){
            if(id.matches("[A-Za-z0-9_-]{10,180}"))runOnUiThread(()->{
                try{startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse("https://docs.google.com/spreadsheets/d/"+id+"/edit")));}
                catch(ActivityNotFoundException ignored){}
            });
        }
        @JavascriptInterface public void syncHealth(String workoutEnds) {
            runOnUiThread(() -> {
                if (Build.VERSION.SDK_INT >= 34) {
                    boolean history=workoutEnds.startsWith("history:");
                    HealthReader.read(MainActivity.this,history?workoutEnds.substring(8):workoutEnds,
                        java.util.concurrent.ForkJoinPool.commonPool(), result -> callback("onNativeHealthData", result.toString()),history?0:29);
                }
            });
        }

        @JavascriptInterface public void writeHealthWorkout(String payload) {
            runOnUiThread(() -> {
                if (Build.VERSION.SDK_INT >= 34) {
                    HealthReader.writeWorkout(MainActivity.this, payload,
                        java.util.concurrent.ForkJoinPool.commonPool(), result -> callback("onNativeHealthWrite", result.toString()));
                }
            });
        }

        @JavascriptInterface public void privacy(){runOnUiThread(()->startActivity(new Intent(MainActivity.this,PrivacyActivity.class)));}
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
                exportContent = DriveReports.XLSX.equals(mime)?"xlsx:"+content:content;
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

        @JavascriptInterface public void shareImage(String dataUrl, String filename) {
            if (dataUrl == null || !dataUrl.startsWith("data:image/png;base64,")) return;
            String cleanName = (filename == null || filename.isEmpty() ? "rep-reactor.png" : filename).replaceAll("[^a-zA-Z0-9._-]", "_");
            files.execute(() -> {
                try {
                    byte[] bytes = android.util.Base64.decode(dataUrl.substring("data:image/png;base64,".length()), android.util.Base64.DEFAULT);
                    java.io.File dir = new java.io.File(getCacheDir(), "share");
                    if (!dir.exists()) dir.mkdirs();
                    java.io.File file = new java.io.File(dir, cleanName);
                    try (java.io.FileOutputStream out = new java.io.FileOutputStream(file)) { out.write(bytes); }
                    Uri uri = androidx.core.content.FileProvider.getUriForFile(MainActivity.this, "com.repreactor.app.fileprovider", file);
                    runOnUiThread(() -> {
                        Intent share = new Intent(Intent.ACTION_SEND)
                            .setType("image/png")
                            .putExtra(Intent.EXTRA_STREAM, uri)
                            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                        try {
                            startActivity(Intent.createChooser(share, "Share workout"));
                        } catch (ActivityNotFoundException ignored) {
                            message("No app available to share images.");
                        }
                    });
                } catch (Exception ignored) {
                    message("Could not prepare image to share.");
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
        if (request == TapeReader.PERMISSION) tape.answered();
        if (request == 13) callback("refreshAlerts","null");
        if (request == HEALTH) callback("onNativeHealthPermission", "null");
    }

    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        Uri uri = result == RESULT_OK && data != null ? data.getData() : null;
        if(request==DriveReports.AUTHORIZE){drive.finish(result==RESULT_OK?data:null);return;}
        if (request == IMPORT_CSV) { importCsv(uri); return; }
        if (request == AutoBackup.FOLDER) { backup.folder(uri); return; }
        if (request == ProgressPhotos.TAKE) { photos.taken(result == RESULT_OK); return; }
        if (request == ProgressPhotos.PICK) { photos.picked(uri); return; }
        if (request == ProgressPhotos.SAVE) { photos.saved(uri); return; }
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
                    if(content.startsWith("xlsx:"))stream.write(android.util.Base64.decode(content.substring(5),android.util.Base64.DEFAULT));
                    else if(content.startsWith("base64:"))stream.write(android.util.Base64.decode(content.substring(7),android.util.Base64.DEFAULT));
                    else stream.write(content.getBytes(StandardCharsets.UTF_8));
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
                    byte[] file = content.toByteArray();
                    if (BackupVault.sealed(file)) runOnUiThread(() -> backup.open(file, text -> callback("onNativeRestore", JSONObject.quote(text))));
                    else callback("onNativeRestore", JSONObject.quote(new String(file, StandardCharsets.UTF_8)));
                } catch (IOException | SecurityException error) {
                    message("Could not read the backup.");
                }
            });
        }
    }
}
