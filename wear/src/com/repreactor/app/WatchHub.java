package com.repreactor.app;

import android.Manifest;
import android.content.*;
import android.content.pm.PackageManager;
import android.hardware.*;
import android.os.*;
import org.json.*;

/**
 * The workout on the wrist. It lives outside the activity, so pulse, rep counting and the rest
 * alert keep going when the screen turns off. Logged sets wait in a stored queue until the phone
 * confirms them, which lets a whole workout run while the phone is out of range. Main thread only.
 */
final class WatchHub implements SensorEventListener {
    static final String VERSION = "2.4.0";
    private static WatchHub instance;

    final Handler handler = new Handler(Looper.getMainLooper());
    private final Context app;
    private final SharedPreferences store;
    private final SensorManager sensors;
    private final Sensor accelerometer, heart;
    private final PowerManager.WakeLock restLock, countLock;
    private final WearLink link;
    private LiveSession confirmed;
    private LiveSession view;
    private JSONArray queue;
    private Runnable screen;

    // The open set
    private String openSet = "";
    double kg = -1;
    int reps;
    int rir = -1;
    boolean failed;
    private boolean edited;
    private long effortAt, timedAt;
    private boolean counting;

    // Counting on the wrist
    private SetWatcher watcher;    // listening for the open set, or null
    private boolean listening, asking, warned;
    private long listeningSince;
    private int countedReps;

    // Pulse
    private String statsSession;
    private boolean heartOn;
    private int samples, bpm = -1;
    private double bpmTotal;
    private long pulseAt;
    private int effortSamples, effortSum, effortPeak;
    private long firstSample, lastSample;

    private long restScheduled, lastSent, lastLogAt;
    private final Runnable restOver = this::restOver;
    private final Runnable beat = this::beat;

    static WatchHub get(Context context) {
        if (instance == null) instance = new WatchHub(context.getApplicationContext());
        return instance;
    }

    private WatchHub(Context context) {
        app = context;
        store = context.getSharedPreferences("wear-session", Context.MODE_PRIVATE);
        sensors = context.getSystemService(SensorManager.class);
        accelerometer = sensors.getDefaultSensor(Sensor.TYPE_ACCELEROMETER);
        heart = sensors.getDefaultSensor(Sensor.TYPE_HEART_RATE);
        restLock = context.getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "RepReactor:rest");
        restLock.setReferenceCounted(false);
        countLock = context.getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "RepReactor:count");
        countLock.setReferenceCounted(false);
        confirmed = LiveSession.parse(store.getString("confirmed", ""));
        queue = list(store.getString("queue", "[]"));
        statsSession = store.getString("session", "");
        bpmTotal = store.getFloat("bpm-total", 0);
        samples = store.getInt("samples", 0);
        rebuild();
        link = new WearLink(context, true, this::receive);
        link.open();
        settle();
        handler.post(beat);
    }

    LiveSession session() { return view; }
    LiveSession.Target target() { return view.current(); }
    int waiting() { return queue.length(); }
    void screen(Runnable listener) { screen = listener; settle(); if (listener != null) link.refresh(); }

    /* Phone → watch */

    private void receive(String payload) {
        confirmed = LiveSession.parse(payload);
        JSONArray left = confirmed.outstanding(queue);
        boolean confirmedSome = left.length() != queue.length();
        queue = left;
        store.edit().putString("confirmed", confirmed.raw()).putString("queue", queue.toString()).apply();
        rebuild();
        settle();
        if (confirmedSome) publish();
    }

    private void rebuild() {
        view = LiveSession.parse(confirmed.raw());
        for (int i = 0; i < queue.length(); i++) view.apply(queue.optJSONObject(i));
    }

    /** Brings sensors, rest timer, service and screen in line with the workout. */
    private void settle() {
        if (!view.id().equals(statsSession)) {
            statsSession = view.id();
            samples = 0;
            bpmTotal = 0;
            bpm = -1;
            pulseAt = 0;
        }
        LiveSession.Target set = target();
        String id = set == null ? "" : set.setId();
        if (!id.equals(openSet)) {
            stopCounting();
            deaf();
            openSet = id;
            edited = failed = asking = false;
            rir = -1;
            effortAt = 0;
            effortSamples = effortSum = effortPeak = 0;
            firstSample = lastSample = 0;
        }
        if (set != null && !edited && !asking && effortAt == 0) {
            kg = set.kg();
            reps = set.reps();
        }
        if (set != null && set.started() > 0 && effortAt == 0) begin(set.started());
        sensing();
        scheduleRest();
        listen();
        WatchService.update(app, view.active());
        draw();
    }
    private void draw() { if (screen != null) screen.run(); }

    /* Watch → phone */

    private void send(JSONObject command) {
        if (command == null) return;
        queue = LiveSession.enqueue(queue, command);
        view.apply(command);
        // Written before anything else, so a set survives a crash or an empty battery.
        store.edit().putString("queue", queue.toString()).commit();
        publish();
        settle();
    }

    private void publish() {
        lastSent = System.currentTimeMillis();
        store.edit().putString("session", statsSession).putInt("samples", samples).putFloat("bpm-total", (float) bpmTotal).apply();
        JSONObject payload = new JSONObject();
        try {
            payload.put("app", VERSION).put("session", view.id()).put("sent", lastSent);
            if (samples > 0) payload.put("bpm", Math.round(bpmTotal / samples));
            int estimate = calories();
            if (estimate >= 0) payload.put("kcal", estimate);
            if (queue.length() > 0) payload.put("commands", queue);
        } catch (JSONException impossible) { throw new IllegalStateException(impossible); }
        link.publish(payload.toString());
    }

    private void beat() {
        long now = System.currentTimeMillis();
        listen();
        long wait = view.active() || queue.length() > 0 ? 15_000 : 3_600_000;
        if (now - lastSent >= wait) publish();
        if (view.active() || screen != null) link.refresh();
        handler.postDelayed(beat, 15_000);
    }

    /* Actions */

    boolean log() { return log(0); }
    private boolean log(long ended) {
        LiveSession.Target set = target();
        if (set == null || SystemClock.elapsedRealtime() - lastLogAt < 900) return false;
        if (counting) stopCounting();
        if (set.loaded() && kg < 0 || reps < (failed ? 0 : 1)) return false;
        lastLogAt = SystemClock.elapsedRealtime();
        JSONObject command = view.forSet("log", set, kg, reps);
        try {
            if (failed) command.put("failed", true);
            else if (rir >= 0) command.put("rir", rir);
            if (effortAt > 0) command.put("started", effortAt);
            command.put("ended", ended > effortAt && ended > 0 ? ended : System.currentTimeMillis());
            if (effortSamples >= 2) command.put("pulse", new JSONObject()
                .put("mean", Math.round((double) effortSum / effortSamples)).put("peak", effortPeak)
                .put("n", effortSamples).put("first", firstSample).put("last", lastSample));
        } catch (JSONException impossible) { throw new IllegalStateException(impossible); }
        effortAt = 0;
        asking = false;
        send(command);
        return true;
    }
    void undo() { send(view.undo()); }
    /** Rates the set that was just logged. Four means four or more, minus one means it failed. */
    void rate(int left) { send(view.rate(view.lastUnrated(), left)); }
    void next(int direction) {
        LiveSession.Target to = view.neighbour(direction);
        if (to != null) send(view.focus(to));
    }
    void addRest(int seconds) {
        long now = System.currentTimeMillis();
        send(view.restUntil(Math.max(now, view.rest()) + seconds * 1000L, now));
    }
    void skipRest() { send(view.restUntil(0, System.currentTimeMillis())); }

    void changeLoad(double steps) {
        LiveSession.Target set = target();
        if (set == null || !set.loaded()) return;
        edited = true;
        kg = Math.max(0, Math.min(3000, Math.round((Math.max(0, kg) + steps * set.step()) * 1000) / 1000.0));
        draw();
    }
    void changeReps(int delta) {
        LiveSession.Target set = target();
        if (set == null) return;
        if (timedAt > 0) stopCounting();
        deaf(); // The number set by hand is the one that counts.
        edited = true;
        reps = Math.max(0, Math.min(set.timed() ? 86_400 : 3600, reps + delta * (set.timed() ? 5 : 1)));
        draw();
    }
    /** RIR — → 2 → 1 → 0 → fail. */
    void cycleRir() {
        if (failed) { failed = false; rir = -1; }
        else if (rir == 0) { failed = true; rir = -1; }
        else rir = rir < 0 ? 2 : rir - 1;
        draw();
    }

    /* Timed effort */

    boolean canCount() {
        LiveSession.Target set = target();
        return set != null && (set.timed() || countable(set));
    }
    private boolean countable(LiveSession.Target set) { return accelerometer != null && !set.timed() && set.wrist(); }
    boolean counting() { return counting; }
    long effortAt() { return effortAt; }

    void toggleEffort() {
        LiveSession.Target set = target();
        if (set == null) return;
        if (!set.timed()) { automatic(!automatic()); return; }
        if (counting) stopCounting();
        else begin(effortAt > 0 ? effortAt : System.currentTimeMillis());
        if (view.resting(System.currentTimeMillis())) skipRest();
        draw();
    }
    private void begin(long at) {
        LiveSession.Target set = target();
        effortAt = at;
        if (set == null || !set.timed()) return;
        edited = true;
        reps = 0;
        counting = true;
        timedAt = SystemClock.elapsedRealtime() - Math.max(0, System.currentTimeMillis() - at);
    }
    private void stopCounting() {
        if (timedAt > 0) reps = elapsedEffort();
        timedAt = 0;
        counting = false;
    }
    private int elapsedEffort() { return (int) Math.min(86_400, (SystemClock.elapsedRealtime() - timedAt) / 1000); }
    int shownReps() { return timedAt > 0 ? elapsedEffort() : reps; }

    /* Counting on the wrist. It listens from ten seconds before rest ends, notices the set, counts it and logs it. */

    private static final long EARLY = 10_000, GIVE_UP = 6 * 60_000;

    boolean automatic() { return store.getBoolean("automatic", true); }
    void automatic(boolean on) {
        store.edit().putBoolean("automatic", on).apply();
        deaf();
        listeningSince = 0;
        listen();
        draw();
    }
    boolean listening() { return watcher != null; }
    boolean lifting() { return watcher != null && watcher.state == SetWatcher.State.LIFTING; }
    /** The count looked wrong, so the user has to confirm it. */
    boolean asking() { return asking; }
    /** Seconds until the set logs itself, or -1. */
    int logsIn() { return lifting() ? watcher.left() : -1; }
    /** "Not yet": the lifter is resting between two repetitions. */
    void notYet() { if (watcher != null) watcher.hold(); warned = false; draw(); }

    private void listen() {
        LiveSession.Target set = target();
        long now = System.currentTimeMillis();
        boolean want = view.active() && automatic() && set != null && countable(set) && !edited && !asking && view.rest() < now + EARLY;
        if (!want) {
            if (watcher != null && !lifting()) deaf();
            if (view.active() && automatic() && set != null && view.rest() > now + EARLY) {
                handler.removeCallbacks(later);
                handler.postDelayed(later, view.rest() - EARLY - now);
                countLock.acquire(view.rest() - now + 5_000);
            }
            return;
        }
        if (watcher != null) {
            // Nobody lifts for six minutes. Save the battery until the screen is used again.
            if (!lifting() && SystemClock.elapsedRealtime() - listeningSince > GIVE_UP) deaf();
            return;
        }
        if (listeningSince > 0 && SystemClock.elapsedRealtime() - listeningSince > GIVE_UP && screen == null) return;
        watcher = new SetWatcher();
        warned = false;
        countedReps = 0;
        listeningSince = SystemClock.elapsedRealtime();
        listening = sensors.registerListener(this, accelerometer, SensorManager.SENSOR_DELAY_GAME);
        if (!listening) { watcher = null; return; }
        countLock.acquire(GIVE_UP + 60_000);
    }
    private final Runnable later = this::listen;
    private void deaf() {
        if (listening) sensors.unregisterListener(this, accelerometer);
        listening = false;
        watcher = null;
        if (countLock.isHeld()) countLock.release();
    }

    private void moved(SensorEvent event) {
        long ms = event.timestamp / 1_000_000;
        if (watcher == null) return;
        boolean changed = watcher.add(event.values, ms);
        if (!lifting() && watcher.state != SetWatcher.State.ENDED) return;
        long wall = System.currentTimeMillis() - Math.max(0, SystemClock.elapsedRealtime() - ms);
        if (watcher.reps >= 3) {
            if (effortAt == 0) {
                effortAt = Math.max(view.started(), wall - watcher.sinceStart());
                if (view.resting(System.currentTimeMillis())) skipRest();
                if (watcher == null) return;
            }
            if (watcher.reps > countedReps) vibrate(VibrationEffect.createOneShot(12, 90));
            countedReps = reps = watcher.reps;
        }
        if (watcher.state == SetWatcher.State.ENDED) { finished(wall - watcher.sinceEnd()); return; }
        if (watcher.left() >= 0 && !warned) {
            warned = true;
            vibrate(VibrationEffect.createWaveform(new long[]{0, 60, 90, 60}, -1));
            changed = true;
        } else if (watcher.left() < 0) warned = false;
        if (changed) draw();
    }
    private void finished(long ended) {
        LiveSession.Target set = target();
        deaf();
        // A count far from the plan is more likely a wrong count than a surprise, so it is never logged unseen.
        if (set == null || set.loaded() && kg < 0 || !SetWatcher.plausible(reps, set.reps())) {
            asking = true;
            vibrate(VibrationEffect.createWaveform(new long[]{0, 180, 120, 180}, -1));
            draw();
            return;
        }
        if (log(ended)) vibrate(VibrationEffect.createOneShot(260, 200));
    }

    /* Rest */

    private void scheduleRest() {
        long now = System.currentTimeMillis(), end = view.active() ? view.rest() : 0;
        if (end == restScheduled) return;
        restScheduled = end;
        handler.removeCallbacks(restOver);
        if (end <= now) {
            if (restLock.isHeld()) restLock.release();
            return;
        }
        handler.postDelayed(restOver, end - now);
        restLock.acquire(end - now + 5_000);
    }
    private void restOver() {
        if (!view.active() || view.rest() > System.currentTimeMillis() + 250) return;
        if (target() != null) vibrate(VibrationEffect.createWaveform(new long[]{0, 250, 130, 250, 130, 350}, -1));
        draw();
    }
    void vibrate(VibrationEffect effect) {
        Vibrator vibrator = app.getSystemService(Vibrator.class);
        if (vibrator != null) vibrator.vibrate(effect);
    }

    /* Sensors */

    static String heartPermission() {
        return Build.VERSION.SDK_INT >= 36 ? "android.permission.health.READ_HEART_RATE" : Manifest.permission.BODY_SENSORS;
    }
    boolean hasHeart() { return heart != null; }
    boolean mayReadHeart() { return app.checkSelfPermission(heartPermission()) == PackageManager.PERMISSION_GRANTED; }

    void sensing() {
        boolean want = view.active() && heart != null && mayReadHeart();
        if (want && !heartOn) heartOn = sensors.registerListener(this, heart, SensorManager.SENSOR_DELAY_NORMAL);
        if (!want && heartOn) {
            sensors.unregisterListener(this, heart);
            heartOn = false;
        }
    }

    @Override public void onSensorChanged(SensorEvent event) {
        if (!view.active()) return;
        if (event.sensor.getType() == Sensor.TYPE_ACCELEROMETER) {
            moved(event);
            return;
        }
        float value = event.values[0];
        long now = SystemClock.elapsedRealtime();
        if (event.accuracy == SensorManager.SENSOR_STATUS_UNRELIABLE || value < 40 || value > 220) return;
        bpm = Math.round(value);
        if (pulseAt > 0 && now - pulseAt < 1000) return;
        pulseAt = now;
        samples++;
        bpmTotal += value;
        long time = System.currentTimeMillis() - Math.max(0, now - event.timestamp / 1_000_000L);
        if (effortAt > 0 && time >= effortAt && time > lastSample) {
            if (effortSamples == 0) firstSample = time;
            lastSample = time;
            effortSamples++;
            effortSum += bpm;
            effortPeak = Math.max(effortPeak, bpm);
        }
    }
    @Override public void onAccuracyChanged(Sensor sensor, int accuracy) {}

    /** The latest pulse, or -1 when there is no recent reading. */
    int pulse() { return bpm > 0 && SystemClock.elapsedRealtime() - pulseAt < 15_000 ? bpm : -1; }

    /** Energy above resting, or -1 until there is a set and a body weight. */
    int calories() {
        JSONObject data = view.json();
        if (!view.active() || data.optInt("completedSets") < 1) return -1;
        return TrainingSensors.activeKcal(data.optDouble("activeKcal", Double.NaN), data.optDouble("mass", Double.NaN),
            data.optDouble("resting", Double.NaN), view.unsentMinutes());
    }

    private static JSONArray list(String text) {
        try { return new JSONArray(text); } catch (JSONException ignored) { return new JSONArray(); }
    }
}
