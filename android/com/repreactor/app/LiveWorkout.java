package com.repreactor.app;

import android.content.*;
import android.net.Uri;
import android.os.*;
import com.google.android.gms.wearable.*;
import org.json.*;

/**
 * Keeps the running workout usable without the workout screen: it feeds the notification,
 * talks to the watch and times the rest. Taps are applied here at once and queued until the
 * WebView, which owns the saved data, confirms them. Main thread only.
 */
final class LiveWorkout {
    interface Screen {
        void commands(String list);
        void watch(String payload);
        boolean visible();
    }

    private static LiveWorkout instance;
    private final Context app;
    private final SharedPreferences store;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final WearLink link;
    private final PowerManager.WakeLock restLock;
    private LiveSession confirmed;
    private LiveSession view;
    private JSONArray queue;
    private Screen screen;
    private long restScheduled;
    private long lastLogAt;
    private final Runnable restOver = this::restOver;

    static LiveWorkout get(Context context) {
        if (instance == null) instance = new LiveWorkout(context.getApplicationContext());
        return instance;
    }

    private LiveWorkout(Context context) {
        app = context;
        store = context.getSharedPreferences("live", Context.MODE_PRIVATE);
        restLock = context.getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "RepReactor:rest");
        restLock.setReferenceCounted(false);
        confirmed = LiveSession.parse(store.getString("confirmed", ""));
        queue = list(store.getString("queue", ""));
        rebuild();
        link = new WearLink(context, false, this::fromWatch);
        link.open();
        scheduleRest();
    }

    LiveSession session() { return view; }

    void attach(Screen target) {
        screen = target;
        deliver();
        String watch = store.getString("watch", "");
        if (!watch.isEmpty()) {
            screen.watch(watch);
            store.edit().remove("watch").apply();
        }
        link.refresh();
    }
    void detach(Screen target) { if (screen == target) screen = null; }
    void refresh() { link.refresh(); }

    /** The workout screen saved something. */
    void publish(String payload) {
        confirmed = LiveSession.parse(payload);
        queue = confirmed.outstanding(queue);
        changed();
    }

    /** A tap on the notification. */
    void act(JSONObject command) {
        if (command == null) return;
        if ("log".equals(command.optString("type"))) lastLogAt = SystemClock.elapsedRealtime();
        queue = LiveSession.enqueue(queue, command);
        changed();
        deliver();
    }

    /** Guards against a double tap logging the following set as well. */
    boolean justLogged() { return SystemClock.elapsedRealtime() - lastLogAt < 900; }

    private void fromWatch(String payload) {
        if (screen != null) {
            screen.watch(payload);
            return;
        }
        JSONObject data;
        try { data = new JSONObject(payload); } catch (JSONException ignored) { return; }
        store.edit().putString("watch", payload).apply();
        JSONArray commands = data.optJSONArray("commands");
        boolean added = false;
        for (int i = 0; commands != null && i < commands.length(); i++) {
            JSONObject command = commands.optJSONObject(i);
            if (command == null || view.acknowledged(command.optString("id")) || !view.id().equals(command.optString("session"))) continue;
            queue.put(command);
            view.acknowledge(command.optString("id"));
            added = true;
        }
        if (added) changed();
    }

    private void deliver() {
        if (screen != null && queue.length() > 0) screen.commands(queue.toString());
    }

    private void rebuild() {
        view = LiveSession.parse(confirmed.raw());
        for (int i = 0; i < queue.length(); i++) {
            JSONObject command = queue.optJSONObject(i);
            view.apply(command);
            view.acknowledge(command.optString("id"));
        }
    }

    private void changed() {
        rebuild();
        store.edit().putString("confirmed", confirmed.raw()).putString("queue", queue.toString()).apply();
        link.publish(view.raw());
        scheduleRest();
        LiveService.update(app);
    }

    /* Rest */

    private void scheduleRest() {
        long now = System.currentTimeMillis(), end = view.active() ? view.rest() : 0;
        if (end == restScheduled) return;
        restScheduled = end;
        handler.removeCallbacks(restOver);
        LiveNotification.cancelRest(app);
        if (end <= now) {
            if (restLock.isHeld()) restLock.release();
            return;
        }
        handler.postDelayed(restOver, end - now);
        restLock.acquire(end - now + 5_000);
    }

    private void restOver() {
        if (!view.active() || view.rest() > System.currentTimeMillis() + 250) return;
        LiveService.update(app);
        if (view.current() != null && view.json().optBoolean("restAlert", true)) {
            if (screen != null && screen.visible()) LiveNotification.buzz(app);
            else LiveNotification.restOver(app, view);
        }
        handler.postDelayed(() -> { if (restLock.isHeld()) restLock.release(); }, 2_000);
    }

    /* Watch */

    /** Opens the watch app on every connected watch. Watches without the app ignore the request. */
    static void openWatch(Context context) {
        try {
            NodeClient nodes = Wearable.getNodeClient(context);
            nodes.getConnectedNodes().addOnSuccessListener(found -> {
                for (Node node : found) nodes.getCompanionPackageForNode(node.getId())
                    .addOnCompleteListener(task -> launch(context, node.getId(),
                        task.isSuccessful() && task.getResult() != null && !task.getResult().isEmpty()
                            ? task.getResult() : "com.google.android.wearable.app"));
            });
        } catch (RuntimeException ignored) { /* No Google Play services, so no watch. */ }
    }

    // The request that androidx.wear.remote.interactions.RemoteActivityHelper sends.
    private static void launch(Context context, String node, String companion) {
        context.sendBroadcast(new Intent("com.google.android.wearable.intent.action.REMOTE_INTENT")
            .setPackage(companion)
            .putExtra("com.google.android.wearable.intent.extra.INTENT",
                new Intent(Intent.ACTION_VIEW, Uri.parse("repreactor://workout")).addCategory(Intent.CATEGORY_BROWSABLE))
            .putExtra("com.google.android.wearable.intent.extra.NODE_ID", node));
    }

    private static JSONArray list(String text) {
        try { return new JSONArray(text); } catch (JSONException ignored) { return new JSONArray(); }
    }
}
