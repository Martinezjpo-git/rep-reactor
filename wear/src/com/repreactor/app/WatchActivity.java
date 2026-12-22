package com.repreactor.app;

import android.Manifest;
import android.app.Activity;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.text.TextUtils;
import android.view.Gravity;
import android.view.HapticFeedbackConstants;
import android.view.View;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;
import java.util.Locale;
import java.util.UUID;

public final class WatchActivity extends Activity implements SensorEventListener {
    private static final int PULSE_PERMISSION = 7;
    private static final int BG = 0xff100c16;
    private static final int CARD = 0xff1b1326;
    private static final int PANEL = 0xff281c38;
    private static final int BORDER = 0xff3d2a54;
    private static final int WHITE = 0xfffbf0ff;
    private static final int MUTED = 0xffb9a7c7;
    private static final int PINK = 0xffff77d6;
    private static final int CYAN = 0xff72e7ec;
    private static final int GREEN = 0xff92f2c3;
    private static final int ORANGE = 0xffffbf93;
    private static final int RED = 0xffff7b9c;

    private final Handler handler = new Handler(Looper.getMainLooper());
    private final TrainingSensors.RepCounter detector = new TrainingSensors.RepCounter();
    private WearLink link;
    private SharedPreferences preferences;
    private SensorManager sensors;
    private Sensor accelerometer;
    private Sensor heartSensor;
    private boolean visible;
    private boolean heartRegistered;
    private JSONObject workout = new JSONObject();
    private JSONObject pending;
    private String statsSession = "";
    private int effortSamples, effortSum, effortPeak;
    private long firstSample, lastSample;
    private double selectedKg = -1;
    private int selectedRir = -1; // -1: none, 0..2: RIR, -2: failed
    private TextView weight;
    private LinearLayout loadRow;
    private LinearLayout dotsRow;
    private LinearLayout restRow;
    private LinearLayout exerciseNav;
    private View ring;
    private int samples;
    private double bpmTotal;
    private int bpm = -1;
    private long pulseAt;
    private long lastSent;
    private int count;
    private boolean counting;
    private long effortAt;
    private long localRestEnd;
    private long lastRestTotalMs;
    private boolean restAlerted;
    private long phoneEffortSeen;
    private long timedAt;
    private int timedBase;
    private String feedback = "";
    private LinearLayout root;
    private LinearLayout setPanel;
    private TextView label;
    private TextView timer;
    private TextView currentName;
    private TextView prevExBtn;
    private TextView nextExBtn;
    private TextView nextName;
    private TextView setLabel;
    private TextView countLabel;
    private TextView rirBtn;
    private TextView pulseLabel;
    private TextView calorieLabel;
    private TextView restLabel;
    private TextView connection;
    private TextView capture;
    private TextView submit;
    private TextView pulsePermission;

    private final Runnable tick = new Runnable() {
        @Override public void run() {
            if (!visible) return;
            long now = System.currentTimeMillis();
            refreshReadings(now);
            if (now - lastSent >= 12_000) {
                if (hasWorkout() || pending != null) publish();
                else lastSent = now;
                link.refresh();
            }
            handler.postDelayed(this, 500);
        }
    };

    @Override protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        preferences = getSharedPreferences("wear-session", MODE_PRIVATE);
        pending = parse(preferences.getString("pending", ""));
        statsSession = preferences.getString("session", "");
        bpmTotal = preferences.getFloat("bpm-total", 0);
        samples = preferences.getInt("samples", 0);
        sensors = getSystemService(SensorManager.class);
        accelerometer = sensors.getDefaultSensor(Sensor.TYPE_ACCELEROMETER);
        heartSensor = sensors.getDefaultSensor(Sensor.TYPE_HEART_RATE);
        link = new WearLink(this, true, this::receive);
        buildScreen();
        render();
    }

    @Override protected void onStart() {
        super.onStart();
        visible = true;
        link.open();
        updateSensors();
        handler.post(tick);
    }

    @Override protected void onStop() {
        if (counting && !isTimed()) stopCounting();
        if (hasWorkout()) publish();
        visible = false;
        handler.removeCallbacks(tick);
        sensors.unregisterListener(this);
        heartRegistered = false;
        link.close();
        super.onStop();
    }

    private void receive(String payload) {
        JSONObject value = parse(payload);
        if (value == null) return;
        String oldSession = sessionId();
        String oldSet = current().optString("set");
        workout = value;
        if (!oldSession.equals(sessionId()) || !oldSet.equals(current().optString("set"))) {
            stopCounting();
            if (pending == null) feedback = "";
            selectedKg = -1;
            selectedRir = -1;
            effortSamples = effortSum = effortPeak = 0;
            firstSample = lastSample = 0;
            count = 0;
            effortAt = 0;
            phoneEffortSeen = 0;
        }
        if (!sessionId().equals(statsSession)) {
            statsSession = sessionId();
            samples = 0;
            bpmTotal = 0;
            bpm = -1;
            pulseAt = 0;
        }
        if (pending != null) checkAck(value.optJSONArray("acks"));
        long phoneStart = current().optLong("started");
        if (phoneStart > 0 && phoneStart != phoneEffortSeen && pending == null) {
            phoneEffortSeen = phoneStart;
            if (effortAt == 0) {
                effortAt = phoneStart;
                startCapture();
            }
        }
        long phoneRest = workout.optLong("rest");
        if (phoneRest > System.currentTimeMillis()) {
            restAlerted = false;
            lastRestTotalMs = Math.max(1000L, workout.optInt("restSeconds", 90) * 1000L);
        }

        updateSensors();
        render();
    }

    private void checkAck(JSONArray acks) {
        if (acks == null) return;
        String id = pending.optString("id");
        for (int i = 0; i < acks.length(); i++) {
            JSONObject ack = acks.optJSONObject(i);
            if (ack == null || !id.equals(ack.optString("id"))) continue;
            feedback = ack.optString("result", "stale");
            pending = null;
            if ("switched".equals(feedback)) feedback = "";
            preferences.edit().remove("pending").apply();
            publish();
            return;
        }
    }

    private void publish() {
        lastSent = System.currentTimeMillis();
        preferences.edit().putString("session", statsSession).putInt("samples", samples).putFloat("bpm-total", (float) bpmTotal).apply();
        JSONObject payload = new JSONObject();
        try {
            payload.put("session", pending == null ? sessionId() : pending.optString("session"));
            payload.put("sent", lastSent);
            if (samples > 0 && (pending == null || statsSession.equals(pending.optString("session")))) {
                payload.put("bpm", Math.round(bpmTotal / samples));
            }
            int estimate = calories(lastSent);
            if (estimate >= 0 && (pending == null || statsSession.equals(pending.optString("session")))) payload.put("kcal", estimate);
            if (pending != null) payload.put("command", pending);
        } catch (JSONException error) {
            throw new IllegalStateException(error);
        }
        link.publish(payload.toString());
    }

    private void switchExercise(int delta) {
        if (pending != null || !hasWorkout()) return;
        JSONArray list = current().optJSONArray("exercises");
        if (list == null || list.length() < 2) return;
        String curId = current().optString("entry");
        int idx = 0;
        for (int i = 0; i < list.length(); i++) {
            if (curId.equals(list.optJSONObject(i).optString("id"))) { idx = i; break; }
        }
        int nextIdx = (idx + delta + list.length()) % list.length();
        String targetId = list.optJSONObject(nextIdx).optString("id");
        if (targetId.isEmpty() || targetId.equals(curId)) return;
        JSONObject command = new JSONObject();
        try {
            command.put("id", UUID.randomUUID().toString());
            command.put("session", sessionId());
            command.put("switchEntry", targetId);
        } catch (JSONException e) { return; }
        pending = command;
        preferences.edit().putString("pending", command.toString()).apply();
        publish();
        render();
    }

    private void submit() {
        if (pending != null || !hasSet() || current().optBoolean("needsLoad") && selectedKg < 0) return;
        stopCounting();
        boolean failed = selectedRir == -2;
        if (count < (failed ? 0 : 1)) {
            feedback = "count";
            render();
            return;
        }
        JSONObject command = new JSONObject();
        try {
            command.put("id", UUID.randomUUID().toString());
            command.put("session", sessionId());
            command.put("entry", current().optString("entry"));
            command.put("set", current().optString("set"));
            command.put("reps", count);
            if (selectedKg >= 0) command.put("kg", selectedKg);
            if (selectedRir >= 0) command.put("rir", selectedRir);
            if (failed) command.put("failed", true);
            if (effortSamples >= 2) {
                JSONObject pulse = new JSONObject();
                pulse.put("mean", Math.round((double) effortSum / effortSamples));
                pulse.put("peak", effortPeak);
                pulse.put("n", effortSamples);
                pulse.put("first", firstSample);
                pulse.put("last", lastSample);
                command.put("pulse", pulse);
            }
            command.put("started", effortAt);
            command.put("ended", System.currentTimeMillis());
        } catch (JSONException error) {
            throw new IllegalStateException(error);
        }
        if (!preferences.edit().putString("pending", command.toString()).commit()) {
            feedback = "storage";
            render();
            return;
        }
        pending = command;
        lastRestTotalMs = Math.max(1000L, workout.optInt("restSeconds", 90) * 1000L);
        localRestEnd = command.optLong("ended") + lastRestTotalMs;
        restAlerted = false;
        publish();
        render();
    }

    private void updateSensors() {
        boolean enabled = visible && hasWorkout() && heartSensor != null && hasPulsePermission();
        if (enabled && !heartRegistered) heartRegistered = sensors.registerListener(this, heartSensor, SensorManager.SENSOR_DELAY_NORMAL);
        if (!enabled && heartRegistered) {
            sensors.unregisterListener(this, heartSensor);
            heartRegistered = false;
        }
    }

    private static String heartPermission() {
        return android.os.Build.VERSION.SDK_INT >= 36 ? "android.permission.health.READ_HEART_RATE" : Manifest.permission.BODY_SENSORS;
    }

    private boolean hasPulsePermission() {
        return checkSelfPermission(heartPermission()) == PackageManager.PERMISSION_GRANTED;
    }

    @Override public void onRequestPermissionsResult(int code, String[] names, int[] results) {
        super.onRequestPermissionsResult(code, names, results);
        if (code == PULSE_PERMISSION) {
            updateSensors();
            render();
        }
    }

    private void toggleCounting() {
        if (!hasSet() || pending != null) return;
        if (effortAt == 0) {
            effortAt = System.currentTimeMillis();
            localRestEnd = 0;
            startCapture();
        } else if (counting) stopCounting();
        else startCapture();
        render();
    }

    private void startCapture() {
        if (counting) return;
        feedback = "";
        if (isTimed()) {
            counting = true;
            timedAt = SystemClock.elapsedRealtime();
            timedBase = count;
        } else if (supportsAuto()) {
            detector.reset();
            counting = sensors.registerListener(this, accelerometer, SensorManager.SENSOR_DELAY_GAME);
        }
    }

    private void stopCounting() {
        if (counting && timedAt > 0) count = timedValue();
        timedAt = 0;
        if (counting && accelerometer != null) sensors.unregisterListener(this, accelerometer);
        counting = false;
    }

    private int timedValue() {
        return timedAt > 0 ? (int) Math.min(Integer.MAX_VALUE, timedBase + (SystemClock.elapsedRealtime() - timedAt) / 1000) : count;
    }

    private void adjust(int delta) {
        if (pending != null || !hasSet()) return;
        if (timedAt > 0) stopCounting();
        count = (int) Math.max(0, Math.min(isTimed() ? Integer.MAX_VALUE : 3600, (long) count + delta));
        feedback = "";
        render();
    }

    private void cycleRir() {
        if (pending != null || !hasSet()) return;
        selectedRir = switch (selectedRir) {
            case -1 -> 2;
            case 2 -> 1;
            case 1 -> 0;
            case 0 -> -2;
            default -> -1;
        };
        render();
    }

    private void adjustRest(long deltaMs) {
        long now = System.currentTimeMillis();
        if (deltaMs == 0) {
            localRestEnd = 0;
            restAlerted = true;
        } else {
            long base = Math.max(now, Math.max(localRestEnd, workout.optLong("rest")));
            localRestEnd = base + deltaMs;
            lastRestTotalMs = Math.max(lastRestTotalMs, localRestEnd - now);
            restAlerted = false;
        }
        refreshReadings(now);
    }

    @Override public void onSensorChanged(SensorEvent event) {
        if (!visible || !hasWorkout()) return;
        if (event.sensor.getType() == Sensor.TYPE_HEART_RATE) {
            float value = event.values[0];
            long now = SystemClock.elapsedRealtime();
            if (event.accuracy != SensorManager.SENSOR_STATUS_UNRELIABLE && value >= 40 && value <= 220) {
                bpm = Math.round(value);
                if (now - pulseAt >= 1000 || pulseAt == 0) {
                    samples++;
                    bpmTotal += value;
                    long time = System.currentTimeMillis() - Math.max(0, now - event.timestamp / 1000000L);
                    if (effortAt > 0 && pending == null && time >= effortAt && time > lastSample) {
                        if (effortSamples == 0) firstSample = time;
                        lastSample = time;
                        effortSamples++;
                        effortSum += bpm;
                        effortPeak = Math.max(effortPeak, bpm);
                    }
                    pulseAt = now;
                }
            }
        } else if (counting && event.sensor.getType() == Sensor.TYPE_ACCELEROMETER &&
                   detector.update(event.values, event.timestamp / 1_000_000)) {
            count = Math.min(3600, count + 1);
            countLabel.performHapticFeedback(HapticFeedbackConstants.CLOCK_TICK);
            refreshReadings(System.currentTimeMillis());
        }
    }

    @Override public void onAccuracyChanged(Sensor sensor, int accuracy) {}

    private JSONObject current() {
        JSONObject value = workout.optJSONObject("current");
        return value == null ? new JSONObject() : value;
    }

    private boolean hasSet() { return !current().optString("set").isEmpty(); }
    private boolean hasWorkout() { return !sessionId().isEmpty(); }
    private String sessionId() { return workout.optString("session"); }
    private boolean isTimed() { return "timed".equals(current().optString("mode")); }

    private boolean supportsAuto() {
        String mode = current().optString("mode");
        return accelerometer != null && hasSet() && !isTimed() && !"side".equals(mode) && !"bodySide".equals(mode);
    }

    private long elapsed(long now) {
        return hasWorkout() ? Math.max(0, (now - workout.optLong("started", now)) / 1000) : 0;
    }

    private int calories(long now) {
        if (!hasWorkout() || workout.optInt("completedSets") < 1) return -1;
        return TrainingSensors.estimateKcal(workout.optDouble("mass", Double.NaN), elapsed(now),
            samples == 0 ? Double.NaN : bpmTotal / samples,
            workout.optInt("reps"), workout.optDouble("volume", 0));
    }

    private void buildScreen() {
        ScrollView view = new ScrollView(this);
        view.setFillViewport(true);
        view.setBackgroundColor(BG);
        view.setVerticalScrollBarEnabled(false);
        root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER_HORIZONTAL);
        int side = dp(getResources().getConfiguration().isScreenRound() ? 22 : 12);
        int rim = getResources().getConfiguration().isScreenRound()
            ? Math.max(dp(26), getResources().getDisplayMetrics().heightPixels / 7) : dp(14);
        root.setPadding(side, rim, side, rim);
        view.setFocusableInTouchMode(true);
        view.setOnGenericMotionListener((v, event) -> {
            if (event.getAction() != android.view.MotionEvent.ACTION_SCROLL) return false;
            float ticks = event.getAxisValue(android.view.MotionEvent.AXIS_SCROLL);
            if (ticks == 0) return false;
            view.smoothScrollBy(0, Math.round(-ticks * dp(44)));
            return true;
        });
        view.requestFocus();
        view.addView(root);
        android.widget.FrameLayout frame = new android.widget.FrameLayout(this);
        frame.addView(view);
        ring = new View(this) {
            final android.graphics.Paint paint = new android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG);
            @Override protected void onDraw(android.graphics.Canvas canvas) {
                if (!hasWorkout()) return;
                long now = System.currentTimeMillis();
                float inset = dp(4), radius = Math.min(getWidth(), getHeight()) / 2f - inset;
                float x = getWidth() / 2f, y = getHeight() / 2f;
                paint.setStyle(android.graphics.Paint.Style.STROKE);
                paint.setStrokeWidth(dp(3.5f));
                paint.setStrokeCap(android.graphics.Paint.Cap.ROUND);
                paint.setColor(PANEL);
                canvas.drawArc(x - radius, y - radius, x + radius, y + radius, 140, 260, false, paint);
                float ratio = elapsed(now) / (60f * Math.max(1, workout.optInt("goalMinutes", 60)));
                paint.setColor(ratio >= 1 ? GREEN : PINK);
                canvas.drawArc(x - radius, y - radius, x + radius, y + radius, 140, 260 * Math.min(1, ratio), false, paint);

                long restEnd = Math.max(localRestEnd, workout.optLong("rest"));
                long restMs = pending == null && effortAt > 0 ? 0 : Math.max(0, restEnd - now);
                if (restMs > 0 && lastRestTotalMs > 0) {
                    float r2 = radius - dp(6);
                    paint.setStrokeWidth(dp(2.5f));
                    paint.setColor(CYAN);
                    float restRatio = Math.min(1f, restMs / (float) lastRestTotalMs);
                    canvas.drawArc(x - r2, y - r2, x + r2, y + r2, 140, 260 * restRatio, false, paint);
                }
            }
        };
        if (getResources().getConfiguration().isScreenRound()) frame.addView(ring);
        setContentView(frame);

        label = text(root, 10, PINK, true);
        label.setLetterSpacing(0.12f);
        timer = text(root, 24, WHITE, true);

        restRow = row(root);
        restRow.setPadding(0, dp(2), 0, dp(4));
        restLabel = text(restRow, 12, CYAN, true);
        TextView plus30 = smallChip(restRow, "+30s", () -> adjustRest(30_000));
        plus30.setContentDescription(local("Add 30 seconds", "Mais 30 segundos"));
        TextView skipRest = smallChip(restRow, local("Skip", "Pular"), () -> adjustRest(0));
        skipRest.setContentDescription(local("Skip rest", "Pular descanso"));

        exerciseNav = row(root);
        prevExBtn = smallChip(exerciseNav, "‹", () -> switchExercise(-1));
        prevExBtn.setContentDescription(local("Previous exercise", "Exercício anterior"));
        currentName = text(exerciseNav, 15, WHITE, true);
        currentName.setMaxLines(2);
        currentName.setEllipsize(TextUtils.TruncateAt.END);
        currentName.setLayoutParams(new LinearLayout.LayoutParams(0, -2, 1));
        nextExBtn = smallChip(exerciseNav, "›", () -> switchExercise(1));
        nextExBtn.setContentDescription(local("Next exercise", "Próximo exercício"));

        setLabel = text(root, 11, CYAN, true);
        dotsRow = row(root);
        dotsRow.setPadding(0, dp(3), 0, dp(5));

        LinearLayout metrics = row(root);
        metrics.setPadding(0, dp(2), 0, dp(6));
        pulseLabel = text(metrics, 12, CYAN, true);
        calorieLabel = text(metrics, 12, PINK, true);
        pulseLabel.setLayoutParams(new LinearLayout.LayoutParams(0, -2, 1));
        calorieLabel.setLayoutParams(new LinearLayout.LayoutParams(0, -2, 1));

        setPanel = new LinearLayout(this);
        setPanel.setOrientation(LinearLayout.VERTICAL);
        setPanel.setGravity(Gravity.CENTER_HORIZONTAL);
        setPanel.setPadding(dp(8), dp(8), dp(8), dp(8));
        GradientDrawable cardBg = new GradientDrawable();
        cardBg.setColor(CARD);
        cardBg.setCornerRadius(dp(18));
        cardBg.setStroke(dp(1), BORDER);
        setPanel.setBackground(cardBg);
        LinearLayout.LayoutParams cardParams = new LinearLayout.LayoutParams(-1, -2);
        cardParams.setMargins(0, dp(2), 0, dp(6));
        root.addView(setPanel, cardParams);

        LinearLayout countRow = row(setPanel);
        TextView minus = action(countRow, "−", () -> adjust(-1), false);
        minus.setContentDescription(local("Remove one", "Remover um"));
        countLabel = text(countRow, 24, WHITE, true);
        countLabel.setMinimumWidth(dp(50));
        TextView plus = action(countRow, "+", () -> adjust(1), false);
        plus.setContentDescription(local("Add one", "Adicionar um"));

        loadRow = row(setPanel);
        action(loadRow, "−", () -> adjustLoad(-2.5), false).setContentDescription(local("Less weight", "Menos carga"));
        weight = text(loadRow, 13, PINK, true);
        weight.setMinimumWidth(dp(58));
        action(loadRow, "+", () -> adjustLoad(2.5), false).setContentDescription(local("More weight", "Mais carga"));

        rirBtn = smallChip(setPanel, "RIR —", this::cycleRir);
        rirBtn.setPadding(dp(12), dp(6), dp(12), dp(6));
        capture = action(setPanel, "", this::toggleCounting, false);
        submit = action(setPanel, "", this::submit, true);

        pulsePermission = action(root, "", () -> requestPermissions(new String[]{heartPermission()}, PULSE_PERMISSION), false);
        connection = text(root, 11, MUTED, false);
        nextName = text(root, 11, MUTED, false);
        nextName.setMaxLines(2);
        nextName.setEllipsize(TextUtils.TruncateAt.END);
    }

    private void adjustLoad(double delta) {
        if (pending != null || !hasSet()) return;
        double base = selectedKg >= 0 ? selectedKg : current().optDouble("kg", 0);
        selectedKg = Math.max(0, Math.min(3000, Math.round((base + delta) * 1000) / 1000.0));
        render();
    }

    private void renderSetDots(String states) {
        dotsRow.removeAllViews();
        if (states == null || states.isEmpty()) {
            dotsRow.setVisibility(View.GONE);
            return;
        }
        dotsRow.setVisibility(View.VISIBLE);
        int len = Math.min(states.length(), 10);
        for (int i = 0; i < len; i++) {
            char c = states.charAt(i);
            View dot = new View(this);
            GradientDrawable d = new GradientDrawable();
            d.setCornerRadius(dp(4));
            int color = switch (c) {
                case 'd' -> GREEN;
                case 'c' -> PINK;
                case 'w' -> ORANGE;
                default -> BORDER;
            };
            d.setColor(color);
            dot.setBackground(d);
            LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(dp(c == 'c' ? 14 : 7), dp(6));
            p.setMargins(dp(2), 0, dp(2), 0);
            dotsRow.addView(dot, p);
        }
    }

    private void render() {
        boolean active = hasWorkout();
        root.setKeepScreenOn(active && effortAt > 0 && pending == null);
        JSONObject item = current();
        label.setText(active ? workout.optString("workout", "Rep Reactor").toUpperCase(Locale.ROOT) : "REP REACTOR");
        currentName.setText(!active ? local("Start a workout on your phone", "Inicie um treino no celular") :
            hasSet() ? item.optString("name") : local("Sets complete", "Séries concluídas"));
        JSONArray exList = item.optJSONArray("exercises");
        boolean multiEx = active && hasSet() && exList != null && exList.length() > 1;
        prevExBtn.setVisibility(multiEx ? View.VISIBLE : View.GONE);
        nextExBtn.setVisibility(multiEx ? View.VISIBLE : View.GONE);
        nextName.setText(hasSet() && !item.optString("next").isEmpty()
            ? local("Next · ", "Próximo · ") + item.optString("next") : "");
        nextName.setVisibility(nextName.getText().length() > 0 ? View.VISIBLE : View.GONE);
        setLabel.setVisibility(hasSet() ? View.VISIBLE : View.GONE);
        setPanel.setVisibility(hasSet() ? View.VISIBLE : View.GONE);
        renderSetDots(hasSet() ? item.optString("setStates") : "");
        if (hasSet()) {
            String target = item.optInt("target") + (isTimed() ? " s" : local(" reps", " reps"));
            boolean weighted = item.optBoolean("needsLoad") || !item.isNull("kg");
            loadRow.setVisibility(weighted ? View.VISIBLE : View.GONE);
            String kg = selectedKg >= 0 ? decimal(selectedKg) : item.isNull("kg") ? "—" : decimal(item.optDouble("kg"));
            weight.setText(kg + " kg");
            String load = weighted ? " · " + kg + " kg" : "";
            setLabel.setText(local("Set ", "Série ") + item.optInt("number") + "/" + item.optInt("sets") + " · " + target + load);
            rirBtn.setVisibility(!isTimed() ? View.VISIBLE : View.GONE);
            if (selectedRir == -2) {
                rirBtn.setText(local("Fail", "Falha"));
                rirBtn.setTextColor(RED);
            } else if (selectedRir >= 0) {
                rirBtn.setText("RIR " + selectedRir);
                rirBtn.setTextColor(CYAN);
            } else {
                rirBtn.setText("RIR —");
                rirBtn.setTextColor(MUTED);
            }
            capture.setVisibility(effortAt == 0 || isTimed() || supportsAuto() ? View.VISIBLE : View.GONE);
            capture.setText(effortAt == 0 ? local("Start set", "Iniciar série") : counting ? local("Stop counting", "Parar contagem") :
                isTimed() ? local("Start timer", "Cronometrar") : local("Count with wrist", "Contar pelo pulso"));
            submit.setText(local("End set", "Encerrar série"));
            submit.setEnabled(pending == null && (!item.optBoolean("needsLoad") || selectedKg >= 0));
            submit.setAlpha(submit.isEnabled() ? 1f : .5f);
            capture.setEnabled(pending == null);
        }
        pulsePermission.setVisibility(active && heartSensor != null && !hasPulsePermission() ? View.VISIBLE : View.GONE);
        pulsePermission.setText(local("Allow heart rate", "Permitir frequência"));
        String message = pending != null ? local("Syncing…", "Sincronizando…") :
            item.optBoolean("needsLoad") && selectedKg < 0 ? local("Choose kg in the controls", "Escolha a carga nos controles") :
            switch (feedback) {
                case "logged" -> local("Set synced ✓", "Série sincronizada ✓");
                case "invalid" -> local("Check the set on the phone", "Confira a série no celular");
                case "stale" -> local("The phone already changed sets", "A série mudou no celular");
                case "count" -> local("Add completed reps first", "Informe as repetições concluídas");
                case "storage" -> local("Could not save the set", "Não foi possível salvar a série");
                default -> active ? "" : local("Waiting for the paired phone", "Aguardando o celular pareado");
            };
        connection.setText(message);
        refreshReadings(System.currentTimeMillis());
    }

    private void refreshReadings(long now) {
        ring.invalidate();
        timer.setTextColor(hasWorkout() && elapsed(now) >= workout.optInt("goalMinutes", 60) * 60L ? GREEN : WHITE);
        timer.setText(hasWorkout() ? clock(elapsed(now)) : "—");
        countLabel.setText(Integer.toString(isTimed() && counting ? timedValue() : count) + (isTimed() ? " s" : ""));
        long restEnd = Math.max(localRestEnd, workout.optLong("rest"));
        long rest = pending == null && effortAt > 0 ? 0 : Math.max(0, (restEnd - now + 999) / 1000);
        if (restEnd > 0 && rest == 0 && !restAlerted && hasWorkout() && effortAt == 0) {
            restAlerted = true;
            root.performHapticFeedback(HapticFeedbackConstants.LONG_PRESS);
        }
        restRow.setVisibility(rest > 0 || effortAt > 0 ? View.VISIBLE : View.GONE);
        for (int i = 1; i < restRow.getChildCount(); i++) {
            restRow.getChildAt(i).setVisibility(rest > 0 ? View.VISIBLE : View.GONE);
        }
        restLabel.setText(rest > 0 ? local("Rest ", "Descanso ") + clock(rest) : local("Effort ", "Esforço ") + clock(Math.max(0, (now - effortAt) / 1000)));
        restLabel.setTextColor(rest > 0 ? CYAN : PINK);

        int live = bpm > 0 && SystemClock.elapsedRealtime() - pulseAt < 15_000 ? bpm : -1;
        if (live > 0) {
            int hrMax = Math.max(140, workout.optInt("hrMax", 190));
            double pct = live / (double) hrMax;
            int z = pct >= 0.90 ? 5 : pct >= 0.80 ? 4 : pct >= 0.70 ? 3 : pct >= 0.60 ? 2 : 1;
            int zColor = switch (z) {
                case 5 -> PINK;
                case 4 -> ORANGE;
                case 3 -> CYAN;
                case 2 -> GREEN;
                default -> MUTED;
            };
            pulseLabel.setTextColor(zColor);
            pulseLabel.setText("♥ " + live + " · Z" + z);
        } else {
            pulseLabel.setTextColor(MUTED);
            pulseLabel.setText("♥ —");
        }
        int kcal = calories(now);
        double vol = workout.optDouble("volume", 0);
        calorieLabel.setText(kcal >= 0 ? "~" + kcal + " kcal" : (vol > 0 ? decimal(Math.round(vol)) + " kg" : "— kcal"));
    }

    private TextView text(LinearLayout box, int size, int color, boolean strong) {
        TextView text = new TextView(this);
        text.setTextSize(size);
        text.setTextColor(color);
        text.setGravity(Gravity.CENTER);
        if (strong) text.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        text.setPadding(dp(2), dp(2), dp(2), dp(2));
        box.addView(text, new LinearLayout.LayoutParams(-2, -2));
        return text;
    }

    private LinearLayout row(LinearLayout box) {
        LinearLayout line = new LinearLayout(this);
        line.setGravity(Gravity.CENTER);
        box.addView(line, new LinearLayout.LayoutParams(-1, -2));
        return line;
    }

    private TextView smallChip(LinearLayout box, String title, Runnable clicked) {
        TextView chip = text(box, 11, CYAN, true);
        chip.setText(title);
        chip.setMinimumHeight(dp(34));
        chip.setMinimumWidth(dp(34));
        chip.setPadding(dp(8), dp(4), dp(8), dp(4));
        GradientDrawable shape = new GradientDrawable();
        shape.setColor(PANEL);
        shape.setCornerRadius(dp(12));
        shape.setStroke(dp(1), BORDER);
        chip.setBackground(shape);
        LinearLayout.LayoutParams params = (LinearLayout.LayoutParams) chip.getLayoutParams();
        params.setMargins(dp(3), dp(2), dp(3), dp(2));
        chip.setLayoutParams(params);
        chip.setOnClickListener(v -> {
            v.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY);
            clicked.run();
        });
        return chip;
    }

    private TextView action(LinearLayout box, String title, Runnable clicked, boolean primary) {
        TextView button = text(box, 12, primary ? BG : WHITE, true);
        button.setText(title);
        button.setMinimumHeight(dp(46));
        button.setMinWidth(dp(46));
        button.setPadding(dp(10), dp(4), dp(10), dp(4));
        GradientDrawable shape = new GradientDrawable();
        shape.setColor(primary ? PINK : PANEL);
        shape.setCornerRadius(dp(16));
        if (!primary) shape.setStroke(dp(1), BORDER);
        button.setBackground(shape);
        LinearLayout.LayoutParams params = (LinearLayout.LayoutParams) button.getLayoutParams();
        params.setMargins(dp(3), dp(3), dp(3), dp(3));
        button.setLayoutParams(params);
        button.setOnClickListener(v -> {
            v.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY);
            clicked.run();
        });
        button.setFocusable(true);
        button.setAccessibilityDelegate(new View.AccessibilityDelegate() {
            @Override public void onInitializeAccessibilityNodeInfo(View view, android.view.accessibility.AccessibilityNodeInfo info) {
                super.onInitializeAccessibilityNodeInfo(view, info);
                info.setClassName(android.widget.Button.class.getName());
            }
        });
        return button;
    }

    private String decimal(double number) {
        return String.format(portuguese() ? Locale.forLanguageTag("pt-BR") : Locale.ENGLISH, "%s",
            java.text.NumberFormat.getNumberInstance(portuguese() ? Locale.forLanguageTag("pt-BR") : Locale.ENGLISH).format(number));
    }

    private static String clock(long seconds) {
        long hours = seconds / 3600;
        return hours > 0 ? String.format(Locale.ROOT, "%d:%02d:%02d", hours, seconds / 60 % 60, seconds % 60) :
            String.format(Locale.ROOT, "%02d:%02d", seconds / 60, seconds % 60);
    }

    private boolean portuguese() {
        String select = workout.optString("language");
        return select.isEmpty() ? getResources().getConfiguration().getLocales().get(0).getLanguage().equals("pt") : select.equals("pt-BR");
    }

    private static JSONObject parse(String payload) {
        if (payload == null || payload.isEmpty()) return null;
        try {
            return new JSONObject(payload);
        } catch (JSONException ignored) {
            return null;
        }
    }

    private String local(String english, String portuguese) {
        return portuguese() ? portuguese : english;
    }

    private int dp(float value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }
}
