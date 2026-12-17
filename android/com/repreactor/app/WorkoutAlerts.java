package com.repreactor.app;

import android.app.*;
import android.content.*;
import java.time.*;
import org.json.*;

public final class WorkoutAlerts extends BroadcastReceiver {
    static final String RESUME = "com.repreactor.app.RESUME";
    static final String LOG_SET = "com.repreactor.app.LOG_SET";
    static final String REST = "com.repreactor.app.REST";
    private static final String DAILY = "daily";
    private static final int LIVE = 41, PLAN = 42, ACT_LOG = 43, ACT_REST = 44;

    private static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences("alerts", Context.MODE_PRIVATE);
    }

    private static void post(Context c, boolean live, String title, String text, long start) {
        NotificationManager manager = c.getSystemService(NotificationManager.class);
        int id = live ? LIVE : PLAN;
        if (title.isEmpty()) {
            manager.cancel(id);
            return;
        }
        if (!manager.areNotificationsEnabled()) return;
        String channel = live ? "workout" : DAILY;
        boolean pt = "pt-BR".equals(UiAppearance.settings(c).getString("language","en"));
        manager.createNotificationChannel(new NotificationChannel(channel,
            live ? (pt ? "Treino atual" : "Current workout") : (pt ? "Lembretes" : "Reminders"),
            live ? NotificationManager.IMPORTANCE_LOW : NotificationManager.IMPORTANCE_DEFAULT));
        Intent open = new Intent(c, MainActivity.class).setAction(live ? RESUME : Intent.ACTION_MAIN)
            .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        Notification.Builder builder = new Notification.Builder(c, channel)
            .setSmallIcon(R.drawable.notification_bolt).setContentTitle(title).setContentText(text)
            .setVisibility(Notification.VISIBILITY_PRIVATE).setOngoing(live).setOnlyAlertOnce(live)
            .setAutoCancel(!live).setContentIntent(PendingIntent.getActivity(c,id,open,PendingIntent.FLAG_IMMUTABLE));
        if (live) {
            builder.setWhen(start).setUsesChronometer(true);
            Intent logIntent = new Intent(c, MainActivity.class).setAction(LOG_SET)
                .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
            Intent restIntent = new Intent(c, MainActivity.class).setAction(REST)
                .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
            builder.addAction(new Notification.Action.Builder(null, pt ? "+ Série" : "+ Log set",
                PendingIntent.getActivity(c, ACT_LOG, logIntent, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT)).build());
            builder.addAction(new Notification.Action.Builder(null, pt ? "Descanso" : "Start rest",
                PendingIntent.getActivity(c, ACT_REST, restIntent, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT)).build());
        }
        manager.notify(id, builder.build());
    }

    static void update(Context c, String raw) {
        try {
            JSONObject data = new JSONObject(raw);
            String plan = data.getJSONObject("plan").toString();
            if (!plan.equals(prefs(c).getString("plan",""))) {
                prefs(c).edit().putString("plan",plan).apply();
                schedule(c);
            }
            post(c,true,data.optString("title"),data.optString("text"),data.optLong("start"));
            if (!data.optString("title").isEmpty() || !data.getJSONObject("plan").has("time"))
                post(c,false,"","",0);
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
        if (!label.isEmpty()) post(c,false,label,data.optString("tip"),0);
    }
}
