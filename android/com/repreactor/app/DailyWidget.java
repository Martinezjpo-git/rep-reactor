package com.repreactor.app;

import android.app.PendingIntent;
import android.appwidget.*;
import android.content.*;
import android.widget.RemoteViews;
import java.time.LocalDate;
import org.json.*;

public final class DailyWidget extends AppWidgetProvider {
    static final String OPEN="com.repreactor.app.DAILY";
    static void publish(Context c,String data) {
        SharedPreferences prefs=c.getSharedPreferences("widget",0);
        if(data.length()>8192 || data.equals(prefs.getString("snapshot","")))return;
        prefs.edit().putString("snapshot",data).apply();
        AppWidgetManager manager=AppWidgetManager.getInstance(c);
        new DailyWidget().onUpdate(c,manager,manager.getAppWidgetIds(new ComponentName(c,DailyWidget.class)));
    }
    @Override public void onUpdate(Context c,AppWidgetManager manager,int[] ids){
        if(ids.length==0)return;
        JSONObject data;
        try{data=new JSONObject(c.getSharedPreferences("widget",0).getString("snapshot","{}"));}
        catch(JSONException ex){data=new JSONObject();}
        String day=LocalDate.now().toString();
        boolean today=day.equals(data.optString("date"));
        boolean pt="pt-BR".equals(UiAppearance.settings(c).getString("language","en"));
        RemoteViews views=new RemoteViews(c.getPackageName(),R.layout.daily_widget);
        views.setTextViewText(R.id.brand,"⚡ REP REACTOR    ·    "+day);
        views.setTextViewText(R.id.plan,data.optString(day,pt?"Abrir painel":"Open dashboard"));
        views.setTextViewText(R.id.vitals,today?data.optString("vitals"):pt?"Abra o app para atualizar":"Open app to refresh");
        views.setTextViewText(R.id.load,today?data.optString("load"):"");
        Intent open=new Intent(c,MainActivity.class).setAction(today&&data.optBoolean("live")?WorkoutAlerts.RESUME:OPEN)
            .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP|Intent.FLAG_ACTIVITY_SINGLE_TOP);
        views.setOnClickPendingIntent(R.id.dashboard,PendingIntent.getActivity(c,65,open,PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT));
        boolean live=today&&data.optBoolean("live");
        views.setTextViewText(R.id.go,live?(pt?"Continuar":"Resume"):(pt?"Treinar":"Start"));
        Intent go=new Intent(c,MainActivity.class).setAction(live?WorkoutAlerts.RESUME:WorkoutAlerts.START)
            .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP|Intent.FLAG_ACTIVITY_SINGLE_TOP);
        views.setOnClickPendingIntent(R.id.go,PendingIntent.getActivity(c,66,go,PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT));
        manager.updateAppWidget(ids,views);
    }
}
