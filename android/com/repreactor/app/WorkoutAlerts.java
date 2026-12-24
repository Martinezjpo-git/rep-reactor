package com.repreactor.app;

import android.app.*;
import android.content.*;
import java.time.*;
import org.json.*;

public final class WorkoutAlerts extends BroadcastReceiver {
    static final String RESUME = "com.repreactor.app.RESUME";
    static final String START = "com.repreactor.app.START";
    private static final String DAILY = "daily";
    private static final int PLAN = 42;

    private static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences("alerts", Context.MODE_PRIVATE);
    }

    /** The daily reminder. An empty title removes it. */
    private static void remind(Context c, String title, String text) {
        NotificationManager manager = c.getSystemService(NotificationManager.class);
        if (title.isEmpty()) {
            manager.cancel(PLAN);
            return;
        }
        if (!manager.areNotificationsEnabled()) return;
        boolean pt = "pt-BR".equals(UiAppearance.settings(c).getString("language","en"));
        manager.createNotificationChannel(new NotificationChannel(DAILY, pt ? "Lembretes" : "Reminders", NotificationManager.IMPORTANCE_DEFAULT));
        manager.notify(PLAN, new Notification.Builder(c, DAILY)
            .setSmallIcon(R.drawable.notification_bolt).setContentTitle(title).setContentText(text)
            .setVisibility(Notification.VISIBILITY_PRIVATE).setAutoCancel(true).setContentIntent(open(c, Intent.ACTION_MAIN))
            .addAction(new Notification.Action.Builder(null, pt ? "Iniciar treino" : "Start workout", open(c, START)).build()).build());
    }

    private static PendingIntent open(Context c, String action) {
        return PendingIntent.getActivity(c, PLAN, new Intent(c, MainActivity.class).setAction(action)
            .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP), PendingIntent.FLAG_IMMUTABLE);
    }

    static void update(Context c, String raw) {
        try {
            JSONObject data = new JSONObject(raw);
            String plan = data.getJSONObject("plan").toString();
            if (!plan.equals(prefs(c).getString("plan",""))) {
                prefs(c).edit().putString("plan",plan).apply();
                schedule(c);
            }
            if (data.optBoolean("live") || !data.getJSONObject("plan").has("time")) remind(c,"","");
        } catch (JSONException ignored) {}
    }

    private static JSONObject plan(Context c) {
        try { return new JSONObject(prefs(c).getString("plan","{}")); }
        catch (JSONException ignored) { return new JSONObject(); }
    }

    private static void schedule(Context c) {
        AlarmManager alarms = c.getSystemService(AlarmManager.class);
        PendingIntent alarm = PendingIntent.getBroadcast(c,PLAN,
            new Intent(c,WorkoutAlerts.class).setAction(DAILY),PendingIntent.FLAG_IMMUTABLE);
        alarms.cancel(alarm);
        String time = plan(c).optString("time");
        if (!time.matches("([01][0-9]|2[0-3]):[0-5][0-9]")) return;
        ZonedDateTime now = ZonedDateTime.now();
        ZonedDateTime next = now.with(LocalTime.parse(time));
        if (!next.isAfter(now)) next = next.plusDays(1);
        alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,next.toInstant().toEpochMilli(),alarm);
    }

    @Override public void onReceive(Context c, Intent intent) {
        schedule(c);
        if (!DAILY.equals(intent.getAction())) return;
        JSONObject data = plan(c);
        LocalDate day = LocalDate.now();
        String label = data.optString(day.toString(),data.optString("day"+day.getDayOfWeek().getValue()));
        if (!label.isEmpty()) remind(c,label,data.optString("tip"));
    }
}
