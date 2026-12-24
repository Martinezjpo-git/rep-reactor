package com.repreactor.app;

import android.app.*;
import android.content.*;
import android.os.IBinder;

/** Holds the workout open while the wrist is down. */
public final class WatchService extends Service {
    private static final int ID = 1;
    private static boolean running;

    static void update(Context c, boolean active) {
        if (active == running) return;
        Intent service = new Intent(c, WatchService.class);
        if (!active) {
            running = false;
            c.stopService(service);
            return;
        }
        try { c.startForegroundService(service); }
        catch (IllegalStateException | SecurityException ignored) { /* Only allowed while the app is open. It retries then. */ }
    }

    @Override public int onStartCommand(Intent intent, int flags, int id) {
        LiveSession session = WatchHub.get(this).session();
        boolean pt = session.portuguese();
        NotificationManager manager = getSystemService(NotificationManager.class);
        NotificationChannel channel = new NotificationChannel("workout", pt ? "Treino atual" : "Current workout", NotificationManager.IMPORTANCE_LOW);
        manager.createNotificationChannel(channel);
        Notification notice = new Notification.Builder(this, "workout").setSmallIcon(R.drawable.reactor_icon)
            .setContentTitle(session.json().optString("label", "Rep Reactor")).setContentText(pt ? "Toque para voltar ao treino" : "Tap to return to your workout")
            .setOngoing(true).setCategory("workout").setLocalOnly(true).setVisibility(Notification.VISIBILITY_PUBLIC)
            .setContentIntent(PendingIntent.getActivity(this, 0, new Intent(this, WatchActivity.class)
                .addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP), PendingIntent.FLAG_IMMUTABLE)).build();
        try {
            startForeground(ID, notice);
            running = true;
        } catch (RuntimeException refused) {
            stopSelf();
            return START_NOT_STICKY;
        }
        if (!session.active()) {
            stopForeground(STOP_FOREGROUND_REMOVE);
            stopSelf();
            return START_NOT_STICKY;
        }
        return START_STICKY;
    }

    @Override public void onDestroy() { running = false; super.onDestroy(); }
    @Override public IBinder onBind(Intent intent) { return null; }
}
