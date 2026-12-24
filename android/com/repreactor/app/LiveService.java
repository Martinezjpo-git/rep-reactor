package com.repreactor.app;

import android.app.*;
import android.content.*;
import android.os.IBinder;

/** Keeps the process alive during a workout, so rest ends on time and taps are never lost. */
public final class LiveService extends Service {
    private static boolean running;

    static void update(Context c) {
        LiveSession session = LiveWorkout.get(c).session();
        if (!session.active()) {
            c.stopService(new Intent(c, LiveService.class));
            LiveNotification.cancel(c);
            return;
        }
        if (!running) {
            try {
                c.startForegroundService(new Intent(c, LiveService.class));
                return;
            } catch (IllegalStateException | SecurityException ignored) {
                // Android refuses a service start from the background. The notification still works.
            }
        }
        LiveNotification.show(c, session);
    }

    @Override public int onStartCommand(Intent intent, int flags, int id) {
        LiveSession session = LiveWorkout.get(this).session();
        try {
            startForeground(LiveNotification.LIVE, LiveNotification.build(this, session));
            running = true;
        } catch (RuntimeException refused) {
            if (session.active()) LiveNotification.show(this, session);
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

    @Override public void onDestroy() {
        running = false;
        super.onDestroy();
    }

    @Override public IBinder onBind(Intent intent) { return null; }
}
