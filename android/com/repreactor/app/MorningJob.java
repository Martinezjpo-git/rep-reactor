package com.repreactor.app;

import android.app.*;
import android.app.job.*;
import android.content.*;
import android.os.Build;
import java.time.*;
import java.util.*;
import java.util.concurrent.*;
import org.json.*;

public final class MorningJob extends JobService {
    private static final int DAILY=1701, REFRESH=1702;
    static SharedPreferences prefs(Context c){return c.getSharedPreferences("briefing",0);}
    static void configure(Context c,String time,boolean refresh,boolean ai){
        if(!time.matches("([01][0-9]|2[0-3]):[0-5][0-9]"))time="";
        prefs(c).edit().putString("time",time).putBoolean("refresh",refresh).putBoolean("ai",ai&&!time.isEmpty())
            .putLong("generation",System.currentTimeMillis()).apply();
        JobScheduler jobs=c.getSystemService(JobScheduler.class);
        jobs.cancel(DAILY);
        jobs.cancel(REFRESH);
        if(refresh)jobs.schedule(builder(c,REFRESH).setPeriodic(3*3600000L).build());
        schedule(c);
    }
    private static JobInfo.Builder builder(Context c,int id){
        return new JobInfo.Builder(id,new ComponentName(c,MorningJob.class)).setPersisted(true);
    }
    private static void schedule(Context c){
        String time=prefs(c).getString("time","");
        if(time.isEmpty())return;
        ZonedDateTime now=ZonedDateTime.now(),next=now.with(LocalTime.parse(time));
        if(!next.isAfter(now))next=next.plusDays(1);
        long delay=Duration.between(now,next).toMillis();
        c.getSystemService(JobScheduler.class).schedule(builder(c,DAILY).setMinimumLatency(delay)
            .setOverrideDeadline(delay+1800000).build());
    }
    private final ExecutorService worker=Executors.newSingleThreadExecutor();
    private final Set<JobParameters> running=ConcurrentHashMap.newKeySet();
    @Override public boolean onStartJob(JobParameters job){
        running.add(job);
        long gen=prefs(this).getLong("generation",0);
        worker.execute(()->{
            if(Build.VERSION.SDK_INT>=34&&checkSelfPermission(HealthReader.BACKGROUND)==0){
                HealthReader.read(this,"[]",ForkJoinPool.commonPool(),data->complete(job,gen,data),2);
            }else complete(job,gen,new JSONObject());
        });
        return true;
    }
    @Override public boolean onStopJob(JobParameters job){
        running.remove(job);
        return true;
    }
    @Override public void onDestroy(){worker.shutdown();super.onDestroy();}
    private boolean current(JobParameters job,long generation){
        return running.contains(job)&&generation==prefs(this).getLong("generation",0);
    }
    private void complete(JobParameters job,long gen,JSONObject data){
        if(!current(job,gen))return;
        boolean daily=job.getJobId()==DAILY;
        SharedPreferences store=prefs(this);
        boolean pt="pt-BR".equals(UiAppearance.settings(this).getString("language","en"));
        try{
            String today=LocalDate.now().toString();
            JSONArray items=data.optJSONArray("items");
            JSONObject summary=new JSONObject();
            if(data.optBoolean("ok")&&items!=null){
                HealthArchive.write(this,"recent",data.put("readAt",System.currentTimeMillis()).toString());
                summary=summarise(items);
                updateWidget(summary.optJSONObject(today),today,pt);
            }
            int hour=LocalTime.now().getHour();
            long nowMs=System.currentTimeMillis();
            long lastAi=store.getLong("replyTime",0);
            boolean daytimeAi=!daily&&store.getBoolean("ai",false)&&store.getBoolean("refresh",false)&&hour>=6&&hour<=22&&(nowMs-lastAi)>=2*3600000L;
            if(daily||daytimeAi){
                String reply="";
                boolean shouldCall=store.getBoolean("ai",false)&&(daytimeAi||!today.equals(store.getString("sent","")))&&current(job,gen);
                if(shouldCall){
                    JSONObject context=new JSONObject(store.getString("context","{}"));
                    if(summary.length()>0||context.length()>0){
                        context.put("today",today).put("localHour",hour).put("recentHealth",summary);
                        if(daily)store.edit().putString("sent",today).apply();
                        try{reply=GeminiCoach.scheduled(this,context.toString(),pt);}
                        catch(Exception ignored){reply="";}
                    }
                }
                if(!current(job,gen))return;
                if(!reply.isEmpty()&&!reply.startsWith("Gemini HTTP")){
                    store.edit().putString("date",today).putString("reply",reply).putLong("replyTime",nowMs).apply();
                    try{
                        JSONObject parsed=new JSONObject(reply);
                        if(parsed.has("battery")){
                            JSONObject snap=new JSONObject(getSharedPreferences("widget",0).getString("snapshot","{}"));
                            snap.put("date",today).put("battery",parsed.optInt("battery",-1));
                            String vitals=snap.optString("vitals","");
                            String badge="⚡ "+parsed.optInt("battery")+"%";
                            if(!vitals.startsWith("⚡ "))snap.put("vitals",vitals.isEmpty()?badge:badge+"  ·  "+vitals);
                            DailyWidget.publish(this,snap.toString());
                        }
                    }catch(Exception ignored){}
                }else if(daily){
                    store.edit().putString("date",today).apply();
                }
                if(daily)notifyReady(pt);
            }
        }catch(Exception ignored){
            if(daily&&current(job,gen))notifyReady(pt);
        }finally{
            if(current(job,gen)){
                running.remove(job);
                jobFinished(job,false);
                if(daily)schedule(this);
            }
        }
    }
    private static JSONObject summarise(JSONArray items)throws JSONException{
        JSONObject days=new JSONObject();
        Map<String,String> origins=new HashMap<>();
        for(int i=0;i<items.length();i++){
            JSONObject r=items.getJSONObject(i);
            String date=r.getString("date"),type=r.getString("type"),origin=r.getString("source");
            String key;
            switch(type){
                case "sleep":key="sleepMin";break;
                case "steps":key="steps";break;
                case "weight":key="weightKg";break;
                case "resting":key="restingBpm";break;
                case "hrv":key="hrvMs";break;
                case "active":key="activeKcal";break;
                case "meal":if(!r.has("kcal"))continue;key="foodKcal";break;
                default:continue;
            }
            if(!days.has(date))days.put(date,new JSONObject());
            JSONObject day=days.getJSONObject(date);
            String old=origins.get(date+key);
            if(old!=null&&!old.equals(origin)){
                if(!origin.equals("com.sec.android.app.shealth"))continue;
                day.remove(key);
            }
            origins.put(date+key,origin);
            if(type.equals("weight")&&day.has(key))continue;
            day.put(key,day.optDouble(key,0)+r.getDouble("value"));
        }
        return days;
    }
    private void updateWidget(JSONObject day,String today,boolean pt)throws JSONException{
        if(day==null)return;
        JSONObject snapshot=new JSONObject(getSharedPreferences("widget",0).getString("snapshot","{}"));
        if(!today.equals(snapshot.optString("date")))snapshot.put("load","").put("live",false);
        String sleep=day.has("sleepMin")?String.format(Locale.getDefault(),"%.1f h",day.getDouble("sleepMin")/60):"—";
        snapshot.put("date",today).put("vitals",sleep+"  ·  "+day.optString("steps","—")+(pt?" passos":" steps")+"  ·  "+day.optString("restingBpm","—")+" bpm");
        DailyWidget.publish(this,snapshot.toString());
    }
    private void notifyReady(boolean pt){
        NotificationManager manager=getSystemService(NotificationManager.class);
        if(!manager.areNotificationsEnabled())return;
        String title=pt?"Resumo da manhã":"Morning review";
        manager.createNotificationChannel(new NotificationChannel("morning",title,NotificationManager.IMPORTANCE_DEFAULT));
        Intent intent=new Intent(this,MainActivity.class).setAction(DailyWidget.OPEN).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP|Intent.FLAG_ACTIVITY_CLEAR_TOP);
        manager.notify(DAILY,new Notification.Builder(this,"morning").setSmallIcon(R.drawable.notification_bolt)
            .setContentTitle(title).setContentText(pt?"Abra seu painel de saúde.":"Open your daily health dashboard.")
            .setContentIntent(PendingIntent.getActivity(this,DAILY,intent,PendingIntent.FLAG_IMMUTABLE)).setAutoCancel(true).build());
    }
}
