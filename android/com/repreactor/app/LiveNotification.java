package com.repreactor.app;

import android.app.*;
import android.content.*;
import android.media.AudioAttributes;
import android.os.*;
import android.view.View;
import android.widget.RemoteViews;

/** The workout in the notification shade: change the load and reps, log the set, run the rest. */
final class LiveNotification {
    static final int LIVE = 41, REST = 45;
    private static final String CHANNEL = "workout-live", ALERTS = "workout-rest";

    private LiveNotification() {}

    private static void channels(Context c, boolean pt) {
        NotificationManager manager = c.getSystemService(NotificationManager.class);
        manager.deleteNotificationChannel("workout"); // Silent section, used up to 2.1.1.
        NotificationChannel live = new NotificationChannel(CHANNEL, pt ? "Treino atual" : "Current workout", NotificationManager.IMPORTANCE_DEFAULT);
        live.setSound(null, null);
        live.enableVibration(false);
        live.setShowBadge(false);
        live.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        NotificationChannel rest = new NotificationChannel(ALERTS, pt ? "Fim do descanso" : "Rest over", NotificationManager.IMPORTANCE_HIGH);
        rest.setSound(null, (AudioAttributes) null);
        rest.enableVibration(true);
        rest.setVibrationPattern(new long[]{0, 220, 120, 220, 120, 320});
        rest.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        manager.createNotificationChannel(live);
        manager.createNotificationChannel(rest);
    }

    /** Private hides the workout on a locked screen and keeps the notice that one is running. */
    private static int visibility(LiveSession session) {
        return session.json().optBoolean("lockScreen", true) ? Notification.VISIBILITY_PUBLIC : Notification.VISIBILITY_PRIVATE;
    }

    static void show(Context c, LiveSession session) {
        c.getSystemService(NotificationManager.class).notify(LIVE, build(c, session));
    }
    static void cancel(Context c) {
        c.getSystemService(NotificationManager.class).cancel(LIVE);
        cancelRest(c);
    }
    static void cancelRest(Context c) { c.getSystemService(NotificationManager.class).cancel(REST); }

    private static PendingIntent open(Context c) {
        return PendingIntent.getActivity(c, LIVE, new Intent(c, MainActivity.class).setAction(WorkoutAlerts.RESUME)
            .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP), PendingIntent.FLAG_IMMUTABLE);
    }
    private static PendingIntent tap(Context c, String kind) {
        return PendingIntent.getBroadcast(c, 0, new Intent(c, LiveActions.class).setAction(kind),
            PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }
    private static Notification.Action action(Context c, String kind, String label) {
        return new Notification.Action.Builder(null, label, tap(c, kind)).build();
    }

    static Notification build(Context c, LiveSession session) {
        boolean pt = session.portuguese();
        channels(c, pt);
        long now = System.currentTimeMillis();
        LiveSession.Target set_ = session.current();
        Notification.Builder builder = new Notification.Builder(c, CHANNEL)
            .setSmallIcon(R.drawable.notification_bolt).setColor(0xffd643a8)
            .setVisibility(visibility(session)).setOngoing(true).setOnlyAlertOnce(true)
            .setLocalOnly(true).setCategory("workout").setContentIntent(open(c))
            .setSubText(session.json().optString("label"));
        if (session.started() > 0) builder.setWhen(session.started()).setShowWhen(true).setUsesChronometer(true);
        if (Build.VERSION.SDK_INT >= 31) builder.setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE);
        if (set_ == null) {
            int[] progress = session.progress();
            return builder.setContentTitle(progress[1] == 0 ? (pt ? "Treino em andamento" : "Workout in progress") : (pt ? "Todas as séries registradas" : "Every set is logged"))
                .setContentText(progress[1] == 0 ? (pt ? "Toque para adicionar exercícios" : "Tap to add exercises") : (pt ? "Toque para concluir" : "Tap to finish")).build();
        }

        boolean resting = session.resting(now);
        String detail = (set_.warm() ? (pt ? "Aquecimento" : "Warm-up") : (pt ? "Série " : "Set ") + (set_.index + 1) + (pt ? " de " : " of ") + set_.total())
            + (set_.last().isEmpty() ? "" : (pt ? " · última " : " · last ") + set_.last());
        String set = LiveSession.describe(set_, set_.kg(), set_.reps(), pt);

        RemoteViews small = new RemoteViews(c.getPackageName(), R.layout.live_small);
        small.setTextViewText(R.id.live_name, set_.name());
        small.setTextViewText(R.id.live_detail, (set_.index + 1) + "/" + set_.total() + " · " + set);
        clock(small, resting, session.rest() - now);
        log(c, small, set_, pt ? "Registrar" : "Log");

        RemoteViews big = new RemoteViews(c.getPackageName(), R.layout.live_big);
        big.setTextViewText(R.id.live_name, set_.name());
        big.setTextViewText(R.id.live_detail, detail);
        clock(big, resting, session.rest() - now);
        big.setViewVisibility(R.id.live_load, set_.loaded() ? View.VISIBLE : View.GONE);
        big.setTextViewText(R.id.live_kg, set_.kg() < 0 ? "— kg" : LiveSession.number(set_.kg(), pt) + " kg");
        big.setTextViewText(R.id.live_reps, set_.reps() + (set_.timed() ? " s" : " reps"));
        String[] kinds = {LiveActions.KG_DOWN, LiveActions.KG_UP, LiveActions.REPS_DOWN, LiveActions.REPS_UP};
        int[] ids = {R.id.live_kg_down, R.id.live_kg_up, R.id.live_reps_down, R.id.live_reps_up};
        String[] labels = pt ? new String[]{"Menos carga", "Mais carga", "Menos repetições", "Mais repetições"}
            : new String[]{"Less weight", "More weight", "Fewer reps", "More reps"};
        for (int i = 0; i < ids.length; i++) {
            big.setOnClickPendingIntent(ids[i], tap(c, kinds[i]));
            big.setContentDescription(ids[i], labels[i]);
        }
        // Rated sets show the numbers instead of one button, so a set still takes a single tap.
        boolean rate = session.asksRir(set_) && (!set_.loaded() || set_.kg() >= 0);
        big.setViewVisibility(R.id.live_log, rate ? View.GONE : View.VISIBLE);
        big.setViewVisibility(R.id.live_rate, rate ? View.VISIBLE : View.GONE);
        if (rate) {
            big.setTextViewText(R.id.live_rate_label, pt ? "Registrar com repetições sobrando:" : "Log with reps left:");
            int[] chips = {R.id.live_rir0, R.id.live_rir1, R.id.live_rir2, R.id.live_rir3, R.id.live_rir4, R.id.live_fail};
            String[] marks = {"0", "1", "2", "3", "4", "F"};
            big.setTextViewText(R.id.live_fail, pt ? "Falha" : "Fail");
            for (int i = 0; i < chips.length; i++) {
                big.setOnClickPendingIntent(chips[i], tap(c, LiveActions.RATE + marks[i]));
                big.setContentDescription(chips[i], (pt ? "Registrar " : "Log ") + set + (i == 5 ? (pt ? ", falha" : ", failed") : ", " + marks[i] + " RIR"));
            }
        } else log(c, big, set_, (pt ? "Registrar " : "Log ") + set);

        if (resting) {
            builder.addAction(action(c, LiveActions.REST_ADD, "+30 s"));
            builder.addAction(action(c, LiveActions.REST_SKIP, pt ? "Pular descanso" : "Skip rest"));
        } else {
            builder.addAction(session.canUndo() ? action(c, LiveActions.UNDO, pt ? "Desfazer" : "Undo")
                : action(c, LiveActions.REST_START, pt ? "Descansar" : "Start rest"));
            if (session.neighbour(1) != null) builder.addAction(action(c, LiveActions.NEXT, pt ? "Próximo exercício" : "Next exercise"));
        }
        RemoteInput typed = new RemoteInput.Builder(LiveActions.TYPED)
            .setLabel(set_.loaded() ? "52.5 x 10" : set_.timed() ? (pt ? "Segundos" : "Seconds") : "Reps").build();
        builder.addAction(new Notification.Action.Builder(null, pt ? "Digitar" : "Type",
            PendingIntent.getBroadcast(c, 0, new Intent(c, LiveActions.class).setAction(LiveActions.TYPE),
                PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0)))
            .addRemoteInput(typed).setAllowGeneratedReplies(false).build());

        return builder.setContentTitle(set_.name()).setContentText(set)
            .setCustomContentView(small).setCustomBigContentView(big)
            .setStyle(new Notification.DecoratedCustomViewStyle()).build();
    }

    private static void clock(RemoteViews views, boolean resting, long left) {
        views.setViewVisibility(R.id.live_rest, resting ? View.VISIBLE : View.GONE);
        views.setChronometerCountDown(R.id.live_rest, true);
        views.setChronometer(R.id.live_rest, SystemClock.elapsedRealtime() + Math.max(0, left), null, resting);
    }
    private static void log(Context c, RemoteViews views, LiveSession.Target target, String label) {
        boolean ready = !target.loaded() || target.kg() >= 0;
        views.setTextViewText(R.id.live_log, ready ? "✓ " + label : "kg?");
        views.setOnClickPendingIntent(R.id.live_log, ready ? tap(c, LiveActions.LOG) : open(c));
    }

    static void restOver(Context c, LiveSession session) {
        LiveSession.Target next = session.current();
        if (next == null) return;
        boolean pt = session.portuguese();
        channels(c, pt);
        c.getSystemService(NotificationManager.class).notify(REST, new Notification.Builder(c, ALERTS)
            .setSmallIcon(R.drawable.notification_bolt).setColor(0xffd643a8)
            .setContentTitle((pt ? "Descanso encerrado · " : "Rest over · ") + next.name())
            .setContentText((pt ? "Série " : "Set ") + (next.index + 1) + "/" + next.total() + " · " + LiveSession.describe(next, next.kg(), next.reps(), pt))
            .setCategory(Notification.CATEGORY_REMINDER).setVisibility(visibility(session))
            .setAutoCancel(true).setTimeoutAfter(20_000).setContentIntent(open(c))
            .addAction(action(c, LiveActions.REST_ADD, "+30 s")).build());
    }

    static void buzz(Context c) { vibrate(c, VibrationEffect.createWaveform(new long[]{0, 220, 120, 220, 120, 320}, -1)); }
    static void tick(Context c, boolean strong) { vibrate(c, VibrationEffect.createOneShot(strong ? 35 : 12, strong ? 210 : 120)); }

    private static void vibrate(Context c, VibrationEffect effect) {
        try {
            Vibrator vibrator = Build.VERSION.SDK_INT >= 31
                ? c.getSystemService(VibratorManager.class).getDefaultVibrator() : c.getSystemService(Vibrator.class);
            if (vibrator != null) vibrator.vibrate(effect);
        } catch (RuntimeException ignored) { /* Feedback only. */ }
    }
}
