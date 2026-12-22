package com.repreactor.app;

import static android.health.connect.datatypes.ExerciseSessionType.*;

import android.content.Context;
import android.content.pm.PackageManager;
import android.health.connect.HealthConnectException;
import android.health.connect.HealthConnectManager;
import android.health.connect.ReadRecordsRequestUsingFilters;
import android.health.connect.ReadRecordsResponse;
import android.health.connect.TimeInstantRangeFilter;
import android.health.connect.datatypes.ActiveCaloriesBurnedRecord;
import android.health.connect.datatypes.BasalMetabolicRateRecord;
import android.health.connect.datatypes.BodyFatRecord;
import android.health.connect.datatypes.LeanBodyMassRecord;
import android.health.connect.datatypes.BodyWaterMassRecord;
import android.health.connect.datatypes.BoneMassRecord;
import android.health.connect.datatypes.DistanceRecord;
import android.health.connect.datatypes.ElevationGainedRecord;
import android.health.connect.datatypes.FloorsClimbedRecord;
import android.health.connect.datatypes.HeartRateVariabilityRmssdRecord;
import android.health.connect.datatypes.HydrationRecord;
import android.health.connect.datatypes.NutritionRecord;
import android.health.connect.datatypes.OxygenSaturationRecord;
import android.health.connect.datatypes.RespiratoryRateRecord;
import android.health.connect.datatypes.SkinTemperatureRecord;
import android.health.connect.datatypes.TotalCaloriesBurnedRecord;
import android.health.connect.datatypes.Vo2MaxRecord;
import android.health.connect.datatypes.units.Energy;
import android.health.connect.datatypes.WeightRecord;
import android.health.connect.datatypes.HeightRecord;
import android.health.connect.datatypes.ExerciseSessionRecord;
import android.health.connect.datatypes.HeartRateRecord;
import android.health.connect.datatypes.Metadata;
import android.health.connect.datatypes.Record;
import android.health.connect.datatypes.RestingHeartRateRecord;
import android.health.connect.datatypes.SleepSessionRecord;
import android.health.connect.datatypes.StepsRecord;
import android.os.OutcomeReceiver;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Consumer;
import java.util.concurrent.Executor;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

final class HealthReader {
    private static final int LOOKBACK_DAYS = 29;
    static final String HISTORY="android.permission.health.READ_HEALTH_DATA_HISTORY";
    static final String BACKGROUND="android.permission.health.READ_HEALTH_DATA_IN_BACKGROUND";
    private static final int PAGE_SIZE = 500;
    private static final String PREFIX = "android.permission.health.READ_";
    static final String WRITE_EXERCISE = "android.permission.health.WRITE_EXERCISE";
    static final String WRITE_ACTIVE = "android.permission.health.WRITE_ACTIVE_CALORIES_BURNED";
    private static final List<Source<?>> SOURCES = buildSources();

    private static List<Source<?>> buildSources() {
        List<Source<?>> list = new ArrayList<>(java.util.Arrays.asList(
        new Source<>("lean","LEAN_BODY_MASS",LeanBodyMassRecord.class,(result,r)->
            result.add("lean",r.getMetadata(),r.getTime(),r.getMass().getInGrams()/1000,"kg",null)),
        new Source<>("bone","BONE_MASS",BoneMassRecord.class,(result,r)->
            result.add("bone",r.getMetadata(),r.getTime(),r.getMass().getInGrams()/1000,"kg",null)),
        new Source<>("bodyWater","BODY_WATER_MASS",BodyWaterMassRecord.class,(result,r)->
            result.add("bodyWater",r.getMetadata(),r.getTime(),r.getBodyWaterMass().getInGrams()/1000,"kg",null)),
        new Source<>("weight", "WEIGHT", WeightRecord.class, (result, record) ->
            result.add("weight", record.getMetadata(), record.getTime(), record.getWeight().getInGrams()/1000, "kg", null)),
        new Source<>("height", "HEIGHT", HeightRecord.class, (result, record) ->
            result.add("height", record.getMetadata(), record.getTime(), record.getHeight().getInMeters()*100, "cm", null)),
        new Source<>("sleep", "SLEEP", SleepSessionRecord.class, (result, record) ->
            result.sleep(record)),
        new Source<>("exercise", "EXERCISE", ExerciseSessionRecord.class, (result, record) ->
            result.exercise(record)),
        new Source<>("active", "ACTIVE_CALORIES_BURNED", ActiveCaloriesBurnedRecord.class, (result,r) ->
            result.activityMetric("active",r.getMetadata(),r.getStartTime(),r.getEndTime(),r.getEnergy().getInCalories()/1000,"kcal")),
        new Source<>("totalCalories", "TOTAL_CALORIES_BURNED", TotalCaloriesBurnedRecord.class, (result,r) ->
            result.activityMetric("totalCalories",r.getMetadata(),r.getStartTime(),r.getEndTime(),r.getEnergy().getInCalories()/1000,"kcal")),
        new Source<>("bmr", "BASAL_METABOLIC_RATE", BasalMetabolicRateRecord.class, (result,r) ->
            result.aggregate("bmr",r.getMetadata(),r.getTime(),r.getBasalMetabolicRate().getInWatts()*86.4/4.184,"kcal/d")),
        new Source<>("hrv", "HEART_RATE_VARIABILITY", HeartRateVariabilityRmssdRecord.class, (result,r) ->
            result.hrvSample(r.getMetadata(),r.getTime(),r.getHeartRateVariabilityMillis())),
        new Source<>("respiratory", "RESPIRATORY_RATE", RespiratoryRateRecord.class, (result,r) ->
            result.aggregate("respiratory",r.getMetadata(),r.getTime(),r.getRate(),"brpm")),
        new Source<>("oxygen", "OXYGEN_SATURATION", OxygenSaturationRecord.class, (result,r) ->
            result.aggregate("oxygen",r.getMetadata(),r.getTime(),r.getPercentage().getValue(),"%")),
        new Source<>("vo2", "VO2_MAX", Vo2MaxRecord.class, (result,r) ->
            result.aggregate("vo2",r.getMetadata(),r.getTime(),r.getVo2MillilitersPerMinuteKilogram(),"ml/kg/min")),
        new Source<>("fat", "BODY_FAT", BodyFatRecord.class, (result,r) ->
            result.add("fatReading",r.getMetadata(),r.getTime(),r.getPercentage().getValue(),"%",null)),
        new Source<>("water", "HYDRATION", HydrationRecord.class, (result,r) ->
            result.aggregate("water",r.getMetadata(),r.getStartTime(),r.getVolume().getInLiters(),"L")),
        new Source<>("nutrition", "NUTRITION", NutritionRecord.class, (result,r) -> {
            String mealLabel=r.getMealName();
            if(mealLabel==null||mealLabel.trim().isEmpty()){
                mealLabel=switch(r.getMealType()){
                    case 1 -> "Breakfast";
                    case 2 -> "Lunch";
                    case 3 -> "Dinner";
                    case 4 -> "Snack";
                    default -> "Meal";
                };
            }
            double kcal=r.getEnergy()==null?0:r.getEnergy().getInCalories()/1000.0;
            JSONObject meal=result.add("meal",r.getMetadata(),r.getStartTime(),kcal,"kcal",mealLabel);
            try {
                meal.put("mealType",r.getMealType());
                if(r.getEnergy()!=null)meal.put("kcal",kcal);
                if(r.getProtein()!=null)meal.put("protein",r.getProtein().getInGrams());
                if(r.getTotalCarbohydrate()!=null)meal.put("carbs",r.getTotalCarbohydrate().getInGrams());
                if(r.getTotalFat()!=null)meal.put("fatGrams",r.getTotalFat().getInGrams());
                if(r.getDietaryFiber()!=null)meal.put("fiber",r.getDietaryFiber().getInGrams());
                if(r.getSugar()!=null)meal.put("sugar",r.getSugar().getInGrams());
                if(r.getSodium()!=null)meal.put("sodiumMg",r.getSodium().getInGrams()*1000);
            }catch(JSONException ignored){}
        }),
        new Source<>("floors", "FLOORS_CLIMBED", FloorsClimbedRecord.class, (result,r) ->
            result.aggregate("floors",r.getMetadata(),r.getStartTime(),r.getFloors(),"floors")),
        new Source<>("elevation", "ELEVATION_GAINED", ElevationGainedRecord.class, (result,r) ->
            result.activityMetric("elevation",r.getMetadata(),r.getStartTime(),r.getEndTime(),r.getElevation().getInMeters(),"m")),
        new Source<>("steps", "STEPS", StepsRecord.class, (result, record) ->
            result.steps(record)),
        new Source<>("distance", "DISTANCE", DistanceRecord.class, (result, record) ->
            result.activityMetric("distance", record.getMetadata(), record.getStartTime(), record.getEndTime(), record.getDistance().getInMeters() / 1000, "km")),
        new Source<>("heart", "HEART_RATE", HeartRateRecord.class, (result, record) -> {
            for (HeartRateRecord.HeartRateSample sample : record.getSamples()) {
                result.recoveryPulse(record.getMetadata(), sample.getTime(), sample.getBeatsPerMinute());
            }
        }),
        new Source<>("resting", "RESTING_HEART_RATE", RestingHeartRateRecord.class, (result, record) ->
            result.aggregate("resting", record.getMetadata(), record.getTime(), record.getBeatsPerMinute(), "bpm"))
        ));
        if (android.os.Build.VERSION.SDK_INT >= 35) {
            list.add(new Source<>("skinTemp", "SKIN_TEMPERATURE", SkinTemperatureRecord.class, (result, r) -> {
                var deltas = r.getDeltas();
                if (!deltas.isEmpty()) {
                    double sum = 0;
                    for (var d : deltas) sum += d.getDelta().getInCelsius();
                    result.aggregate("skinTemp", r.getMetadata(), r.getStartTime(), sum / deltas.size(), "°C");
                }
            }));
        }
        return list;
    }

    static String status(Context context) {
        JSONArray permissions = new JSONArray();
        boolean available = context.getSystemService(HealthConnectManager.class) != null;
        if (available) for (Source<?> source : SOURCES) {
            if (source.allowed(context)) permissions.put(source.key);
        }
        return json("history",context.checkSelfPermission(HISTORY)==0,"background",context.checkSelfPermission(BACKGROUND)==0,
            "writeExercise",context.checkSelfPermission(WRITE_EXERCISE)==0&&context.checkSelfPermission(WRITE_ACTIVE)==0,
            "available", available, "permissions", permissions).toString();
    }

    static String[] permissionsFor(String types) {
        List<String> result = new ArrayList<>();
        try {
            JSONArray requested = new JSONArray(types);
            for (int i = 0; i < requested.length(); i++) {
                String key = requested.optString(i);
                if("history".equals(key))result.add(HISTORY);
                if("background".equals(key))result.add(BACKGROUND);
                if("writeExercise".equals(key)){
                    if(!result.contains(WRITE_EXERCISE))result.add(WRITE_EXERCISE);
                    if(!result.contains(WRITE_ACTIVE))result.add(WRITE_ACTIVE);
                }
                for (Source<?> source : SOURCES) {
                    if (source.key.equals(key) && !result.contains(source.permission)) result.add(source.permission);
                }
            }
        } catch (JSONException ignored) {}
        return result.toArray(new String[0]);
    }

    static void writeWorkout(Context context, String payload, Executor executor, Consumer<JSONObject> done) {
        HealthConnectManager manager = context.getSystemService(HealthConnectManager.class);
        if (manager == null) {
            done.accept(json("ok", false, "error", "Health Connect is unavailable."));
            return;
        }
        if (context.checkSelfPermission(WRITE_EXERCISE) != PackageManager.PERMISSION_GRANTED) {
            done.accept(json("ok", false, "error", "Allow workout write permission in Health Connect first."));
            return;
        }
        try {
            JSONObject obj = new JSONObject(payload);
            String id = obj.optString("id", "session");
            String title = obj.optString("title", "Strength training");
            long startMs = obj.optLong("started");
            long endMs = obj.optLong("ended");
            double kcal = obj.optDouble("kcal", 0);
            if (startMs <= 0 || endMs <= startMs) {
                done.accept(json("ok", false, "error", "Invalid workout time range."));
                return;
            }
            Instant start = Instant.ofEpochMilli(startMs);
            Instant end = Instant.ofEpochMilli(endMs);
            Metadata meta = new Metadata.Builder().setClientRecordId("rep-reactor-ex-" + id).build();
            List<Record> records = new ArrayList<>();
            records.add(new ExerciseSessionRecord.Builder(meta, start, end, EXERCISE_SESSION_TYPE_STRENGTH_TRAINING)
                .setTitle(title).build());
            if (kcal > 0 && context.checkSelfPermission(WRITE_ACTIVE) == PackageManager.PERMISSION_GRANTED) {
                Metadata calMeta = new Metadata.Builder().setClientRecordId("rep-reactor-cal-" + id).build();
                records.add(new ActiveCaloriesBurnedRecord.Builder(calMeta, start, end, Energy.fromCalories(kcal * 1000.0)).build());
            }
            manager.insertRecords(records, executor, new OutcomeReceiver<>() {
                @Override public void onResult(android.health.connect.InsertRecordsResponse result) {
                    done.accept(json("ok", true, "id", id));
                }
                @Override public void onError(HealthConnectException error) {
                    done.accept(json("ok", false, "error", "Could not write workout to Health Connect."));
                }
            });
        } catch (Exception e) {
            done.accept(json("ok", false, "error", "Could not write workout to Health Connect."));
        }
    }

    static void read(Context context, String workoutEnds, Executor executor, Consumer<JSONObject> done) {
        read(context,workoutEnds,executor,done,LOOKBACK_DAYS);
    }
    static void read(Context context,String workoutEnds,Executor executor,Consumer<JSONObject> done,int days){
        HealthConnectManager manager = context.getSystemService(HealthConnectManager.class);
        if (manager == null) {
            done.accept(json("ok", false, "error", "Health Connect is unavailable."));
            return;
        }
        List<Source<?>> granted = new ArrayList<>();
        for (Source<?> source : SOURCES) if (source.allowed(context)) granted.add(source);
        if (granted.isEmpty()) {
            done.accept(json("ok", false, "error", "Allow at least one record type first."));
            return;
        }
        Instant now = Instant.now();
        boolean history=days==0&&context.checkSelfPermission(HISTORY)==PackageManager.PERMISSION_GRANTED;
        Instant start=history?Instant.EPOCH:java.time.LocalDate.now().minusDays(days>0?days:LOOKBACK_DAYS)
            .atStartOfDay(ZoneId.systemDefault()).toInstant();
        TimeInstantRangeFilter filter = new TimeInstantRangeFilter.Builder().setStartTime(start).setEndTime(now).build();
        Import job = new Import(manager, filter, granted, workoutEnds, executor, done);
        job.next();
    }

    private static String exerciseLabel(ExerciseSessionRecord record) {
        return switch (record.getExerciseType()) {
            case EXERCISE_SESSION_TYPE_RUNNING, EXERCISE_SESSION_TYPE_RUNNING_TREADMILL -> "Run";
            case EXERCISE_SESSION_TYPE_BIKING, EXERCISE_SESSION_TYPE_BIKING_STATIONARY -> "Bike";
            case EXERCISE_SESSION_TYPE_WALKING -> "Walk";
            case EXERCISE_SESSION_TYPE_HIKING -> "Hike";
            case EXERCISE_SESSION_TYPE_ROWING, EXERCISE_SESSION_TYPE_ROWING_MACHINE -> "Rowing";
            case EXERCISE_SESSION_TYPE_SWIMMING_POOL, EXERCISE_SESSION_TYPE_SWIMMING_OPEN_WATER -> "Swimming";
            case EXERCISE_SESSION_TYPE_ELLIPTICAL -> "Elliptical";
            case EXERCISE_SESSION_TYPE_STAIR_CLIMBING, EXERCISE_SESSION_TYPE_STAIR_CLIMBING_MACHINE -> "Stair climbing";
            case EXERCISE_SESSION_TYPE_STRENGTH_TRAINING, EXERCISE_SESSION_TYPE_WEIGHTLIFTING -> "Strength training";
            default -> "Exercise session";
        };
    }

    private static Double sleepInterval(SleepSessionRecord record) {
        double total = minutes(record.getStartTime(),record.getEndTime());
        double covered = 0;
        for (SleepSessionRecord.Stage stage : record.getStages()) {
            if (stage.getType() != SleepSessionRecord.StageType.STAGE_TYPE_UNKNOWN)
                covered += minutes(stage.getStartTime(),stage.getEndTime());
        }
        return covered >= total * 0.95 ? total : null;
    }

    private static double sleepMinutes(SleepSessionRecord record) {
        double total=minutes(record.getStartTime(),record.getEndTime());
        double awake=0;
        for (SleepSessionRecord.Stage stage:record.getStages()) {
            int type=stage.getType();
            if(type==SleepSessionRecord.StageType.STAGE_TYPE_AWAKE||
                type==SleepSessionRecord.StageType.STAGE_TYPE_AWAKE_IN_BED||
                type==SleepSessionRecord.StageType.STAGE_TYPE_AWAKE_OUT_OF_BED) {
                Instant start=stage.getStartTime().isBefore(record.getStartTime())?record.getStartTime():stage.getStartTime();
                Instant end=stage.getEndTime().isAfter(record.getEndTime())?record.getEndTime():stage.getEndTime();
                if(end.isAfter(start))awake+=minutes(start,end);
            }
        }
        return Math.max(0,total-awake);
    }

    private static double minutes(Instant start, Instant end) {
        return Duration.between(start, end).toMillis() / 60000.0;
    }

    private static JSONObject json(Object... fields) {
        JSONObject result = new JSONObject();
        for (int i = 0; i < fields.length; i += 2) {
            if (fields[i + 1] == null) continue;
            try { result.put((String) fields[i], fields[i + 1]); }
            catch (JSONException error) { throw new IllegalArgumentException(error); }
        }
        return result;
    }

    private interface Converter<T extends Record> {
        void accept(Records result, T record);
    }

    private static final class Source<T extends Record> {
        final String key;
        final String permission;
        final Class<T> type;
        final Converter<T> convert;

        Source(String key, String permission, Class<T> type, Converter<T> convert) {
            this.key = key;
            this.permission = PREFIX + permission;
            this.type = type;
            this.convert = convert;
        }

        boolean allowed(Context context) {
            return context.checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED;
        }
    }

    private static final class Import {
        final Executor executor;
        final HealthConnectManager manager;
        final TimeInstantRangeFilter filter;
        final List<Source<?>> sources;
        final Consumer<JSONObject> done;
        final JSONArray output = new JSONArray();
        final List<JSONObject> activities = new ArrayList<>();
        final List<long[]> sleepWindows = new ArrayList<>();
        final JSONArray errors = new JSONArray();
        int index;
        final java.util.NavigableMap<Long,Long> lifts = new java.util.TreeMap<>();
        final java.util.NavigableSet<Long> ends = new java.util.TreeSet<>();

        Import(HealthConnectManager manager, TimeInstantRangeFilter filter,
            List<Source<?>> sources, String workoutEnds, Executor executor, Consumer<JSONObject> done) {
            this.executor = executor;
            this.manager = manager;
            this.filter = filter;
            this.sources = sources;
            this.done = done;
            try {
                JSONArray supplied = new JSONArray(workoutEnds);
                long now = System.currentTimeMillis();
                for (int i = 0; i < Math.min(supplied.length(), 150); i++) {
                    JSONObject event = supplied.optJSONObject(i);
                    long end = event == null ? supplied.optLong(i,0) : event.optLong("end");
                    if (event != null) {
                        long start = event.optLong("start");
                        if (start > 0 && end > start && end-start <= 6*3600000 && end <= now)
                            lifts.merge(start,end,Math::max);
                    }
                    if (end >= now - Duration.ofDays(LOOKBACK_DAYS).toMillis() && end <= now) ends.add(end);
                }
            } catch (JSONException ignored) {}
        }

        void next() {
            if (index == sources.size()) {
                done.accept(json("ok", errors.length() < sources.size(), "items", output, "errors", errors,
                    "error", "Health Connect couldn't read the selected records. Check the allowed types and try again."));
                return;
            }
            readPage(sources.get(index++), -1, 0, new Records(ends,lifts,activities,sleepWindows));
        }

        <T extends Record> void readPage(Source<T> source, long token, int page, Records records) {
            var request = new ReadRecordsRequestUsingFilters.Builder<>(source.type)
                .setTimeRangeFilter(filter).setPageSize(PAGE_SIZE);
            if (token != -1) request.setPageToken(token);
            else request.setAscending(false);
            try {
                manager.readRecords(request.build(), executor,
                    new OutcomeReceiver<ReadRecordsResponse<T>, HealthConnectException>() {
                        @Override public void onResult(ReadRecordsResponse<T> result) {
                            for (T record : result.getRecords()) source.convert.accept(records, record);
                            long nextToken = result.getNextPageToken();
                            if (nextToken != -1 && nextToken != token) {
                                readPage(source, nextToken, page + 1, records);
                                return;
                            }
                            if (nextToken != -1) errors.put(source.key);
                            if (source.key.equals("sleep")) {
                                for (JSONObject row : records.sessions) {
                                    long sStart = row.optLong("start");
                                    long sEnd = row.optLong("time");
                                    if (sStart > 0 && sEnd > sStart) sleepWindows.add(new long[]{sStart, sEnd});
                                }
                            }
                            if (source.key.equals("exercise")) {
                                activities.addAll(records.sessions);
                                records.sessions.stream().map(item -> item.optLong("time") + Math.round(item.optDouble("value") * 60000))
                                    .sorted(java.util.Comparator.reverseOrder()).limit(100).forEach(ends::add);
                            }
                            records.output(output);
                            next();
                        }

                        @Override public void onError(HealthConnectException error) {
                            errors.put(source.key);
                            next();
                        }
                    });
            } catch (SecurityException | IllegalArgumentException error) {
                errors.put(source.key);
                next();
            }
        }
    }

    private static final class Records {
        final List<JSONObject> sessions = new ArrayList<>();
        final Map<String, Daily> daily = new LinkedHashMap<>();
        final ZoneId zone = ZoneId.systemDefault();
        final java.util.NavigableSet<Long> ends;

        final java.util.NavigableMap<Long,Long> lifts;
        final List<JSONObject> activities;
        final List<long[]> sleepWindows;
        final Map<String, List<Long>> sleepHrByDay = new LinkedHashMap<>();
        final Map<String, Long> minHrByDay = new LinkedHashMap<>();
        Records(java.util.NavigableSet<Long> ends, java.util.NavigableMap<Long,Long> lifts, List<JSONObject> activities, List<long[]> sleepWindows) {
            this.activities=activities;
            this.sleepWindows=sleepWindows;
            indexActivities();
            this.ends = ends;
            this.lifts = lifts;
        }

        private boolean inSleep(long sampleMs) {
            for (long[] w : sleepWindows) {
                if (sampleMs >= w[0] && sampleMs <= w[1]) return true;
            }
            return false;
        }

        void sleep(SleepSessionRecord record) {
            double total = minutes(record.getStartTime(), record.getEndTime());
            double deep = 0, rem = 0, light = 0, awake = 0;
            for (SleepSessionRecord.Stage stage : record.getStages()) {
                Instant s = stage.getStartTime().isBefore(record.getStartTime()) ? record.getStartTime() : stage.getStartTime();
                Instant e = stage.getEndTime().isAfter(record.getEndTime()) ? record.getEndTime() : stage.getEndTime();
                if (!e.isAfter(s)) continue;
                double m = minutes(s, e);
                switch (stage.getType()) {
                    case SleepSessionRecord.StageType.STAGE_TYPE_SLEEPING_DEEP -> deep += m;
                    case SleepSessionRecord.StageType.STAGE_TYPE_SLEEPING_REM -> rem += m;
                    case SleepSessionRecord.StageType.STAGE_TYPE_SLEEPING_LIGHT, SleepSessionRecord.StageType.STAGE_TYPE_SLEEPING -> light += m;
                    case SleepSessionRecord.StageType.STAGE_TYPE_AWAKE, SleepSessionRecord.StageType.STAGE_TYPE_AWAKE_IN_BED, SleepSessionRecord.StageType.STAGE_TYPE_AWAKE_OUT_OF_BED -> awake += m;
                    default -> {}
                }
            }
            JSONObject row = add("sleep", record.getMetadata(), record.getEndTime(), Math.max(0, total - awake), "min", null, sleepInterval(record));
            try {
                row.put("start", record.getStartTime().toEpochMilli());
                row.put("deepMin", Math.round(deep));
                row.put("remMin", Math.round(rem));
                row.put("lightMin", Math.round(light));
                row.put("awakeMin", Math.round(awake));
            } catch (JSONException ignored) {}
        }

        void hrvSample(Metadata metadata, Instant time, double ms) {
            aggregate("hrv", metadata, time, ms, "ms");
            if (inSleep(time.toEpochMilli())) {
                aggregate("sleepHrv", metadata, time, ms, "ms");
            }
        }

        final long recent=System.currentTimeMillis()-Duration.ofDays(30).toMillis();
        final Map<Long,List<JSONObject>> byDay=new java.util.HashMap<>();
        private void indexActivities(){
            for(JSONObject row:activities){
                long start=row.optLong("time")/86400000;
                long end=(long)((row.optLong("time")+row.optDouble("value")*60000)/86400000);
                for(long day=start;day<=end;day++)byDay.computeIfAbsent(day,k->new ArrayList<>()).add(row);
            }
        }

        // Attribute only fully contained records from the same app. Never split a daily total across exercises.
        JSONObject containing(Metadata metadata,long start,long end) {
            String source=metadata.getDataOrigin().getPackageName();
            JSONObject found=null;
            for(JSONObject row:byDay.getOrDefault(start/86400000,java.util.Collections.emptyList())) {
                long from=row.optLong("time");
                if(start<from||start>=from+row.optDouble("value")*60000||end>from+row.optDouble("value")*60000||
                    !source.equals(row.optString("source")))continue;
                if(found!=null)return null;
                found=row;
            }
            return found;
        }

        void activityMetric(String key,Metadata metadata,Instant start,Instant end,double value,String unit) {
            aggregate(key,metadata,start,value,unit);
            JSONObject row=containing(metadata,start.toEpochMilli(),end.toEpochMilli());
            if(row!=null)try {row.put(key,row.optDouble(key,0)+value);} catch(JSONException ignored){}
        }

        void recoveryPulse(Metadata metadata, Instant time, long bpm) {
            if (bpm < 35 || bpm > 240) return;
            long sample = time.toEpochMilli();
            if(sample<recent){aggregate("pulseDay",metadata,time,bpm,"bpm");return;}
            Instant hour=time.atZone(zone).withMinute(0).withSecond(0).withNano(0).toInstant();
            aggregate("pulseHour",metadata,hour,bpm,"bpm");
            String source = metadata.getDataOrigin().getPackageName();
            String day = time.atZone(zone).toLocalDate().toString();
            String rKey = source + "|" + day;
            if (inSleep(sample)) {
                sleepHrByDay.computeIfAbsent(rKey, k -> new ArrayList<>()).add(bpm);
            } else if (bpm <= 90) {
                minHrByDay.merge(rKey, bpm, Math::min);
            }
            JSONObject activity=containing(metadata,sample,sample);
            if(activity!=null)try {
                int n=activity.optInt("pulseCount");
                activity.put("avgBpm",(activity.optDouble("avgBpm",0)*n+bpm)/(n+1));
                activity.put("maxBpm",Math.max(activity.optLong("maxBpm"),bpm));
                activity.put("pulseCount",n+1);
            } catch(JSONException ignored){}
            Long end = ends.ceiling(sample - 185000);
            boolean recovery = end != null && end <= sample + 15000;
            Map.Entry<Long,Long> lift = lifts.floorEntry(sample);
            if (!recovery && (lift == null || sample > lift.getValue())) return;
            long resolution = recovery ? 5000 : 10000;
            long bucket = Math.floorDiv(sample,resolution)*resolution;
            String key = "heart-window:" + source + ":" + bucket;
            Daily row = daily.computeIfAbsent(key, ignored -> new Daily("heart-window", source, Instant.ofEpochMilli(bucket), "bpm"));
            row.sum += bpm;
            row.count++;
        }

        void exercise(ExerciseSessionRecord record) {
            String category = exerciseLabel(record);
            CharSequence title = record.getTitle();
            String label = title == null || title.toString().trim().isEmpty() ? category : title.toString();
            JSONObject row = add("exercise", record.getMetadata(), record.getStartTime(),
                minutes(record.getStartTime(),record.getEndTime()), "min", label);
            try { row.put("category", category); } catch (JSONException ignored) {}
        }

        JSONObject add(String type, Metadata metadata, Instant time, double value, String unit, String label, Double... interval) {
            String source = metadata.getDataOrigin().getPackageName();
            JSONObject row = item(type + ":" + metadata.getId(), type, source, time, value, unit, label);
            if (interval.length > 0) {
                try { row.put("interval",interval[0]); } catch (JSONException ignored) {}
            }
            sessions.add(row);
            return row;
        }

        void steps(StepsRecord record) {
            Instant start = record.getStartTime();
            activityMetric("steps",record.getMetadata(),start,record.getEndTime(),record.getCount(),"steps");
            if (start.toEpochMilli()>=recent&&Duration.between(start,record.getEndTime()).toMinutes() <= 60)
                aggregate("hour",record.getMetadata(),start.truncatedTo(java.time.temporal.ChronoUnit.MINUTES)
                    .atZone(zone).withMinute(0).toInstant(),record.getCount(),"steps");
        }

        void aggregate(String type, Metadata metadata, Instant time, double value, String unit) {
            String source = metadata.getDataOrigin().getPackageName();
            String day = time.atZone(zone).toLocalDate().toString();
            String key = type + ":" + source + ":" + day + (type.equals("hour") || type.equals("pulseHour") ? ":" + time.toEpochMilli() : "");
            Daily row = daily.computeIfAbsent(key, ignored -> new Daily(type, source, time, unit));
            row.sum += value;
            row.count++;
        }

        void output(JSONArray items) {
            for (JSONObject session : sessions) items.put(session);
            for (Map.Entry<String, Daily> entry : daily.entrySet()) {
                Daily row = entry.getValue();
                boolean average = row.unit.equals("bpm") || row.unit.equals("%") || row.type.equals("hrv") || row.type.equals("sleepHrv") || row.type.equals("vo2");
                double value = average ? row.sum / row.count : row.sum;
                items.put(item(entry.getKey(), row.type, row.source, row.time, value, row.unit, null));
            }
            for (Map.Entry<String, List<Long>> e : sleepHrByDay.entrySet()) {
                List<Long> vals = e.getValue();
                if (vals.isEmpty()) continue;
                java.util.Collections.sort(vals);
                long rhr = vals.get(Math.min(vals.size() - 1, Math.max(0, (int) Math.floor(vals.size() * 0.1))));
                String[] parts = e.getKey().split("\\|", 2);
                Instant t = java.time.LocalDate.parse(parts[1]).atStartOfDay(zone).plusHours(6).toInstant();
                items.put(item("resting-hr:" + parts[0] + ":" + parts[1], "restingDerived", parts[0], t, rhr, "bpm", "Sleep HR"));
            }
            for (Map.Entry<String, Long> e : minHrByDay.entrySet()) {
                if (sleepHrByDay.containsKey(e.getKey())) continue;
                String[] parts = e.getKey().split("\\|", 2);
                Instant t = java.time.LocalDate.parse(parts[1]).atStartOfDay(zone).plusHours(6).toInstant();
                items.put(item("resting-hr:" + parts[0] + ":" + parts[1], "restingDerived", parts[0], t, e.getValue(), "bpm", "Lowest HR"));
            }
        }

        JSONObject item(String id, String type, String source, Instant time, double value, String unit, String label) {
            return json("id", id, "type", type, "source", source, "time", time.toEpochMilli(),
                "date", time.atZone(zone).toLocalDate().toString(), "value", value, "unit", unit, "label", label);
        }
    }

    private static final class Daily {
        final String type;
        final String source;
        final Instant time;
        final String unit;
        double sum;
        int count;

        Daily(String type, String source, Instant time, String unit) {
            this.type = type;
            this.source = source;
            this.time = time;
            this.unit = unit;
        }
    }
}
