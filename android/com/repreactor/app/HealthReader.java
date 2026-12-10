package com.repreactor.app;

import static android.health.connect.datatypes.ExerciseSessionType.*;

import android.content.Context;
import android.content.pm.PackageManager;
import android.health.connect.HealthConnectException;
import android.health.connect.HealthConnectManager;
import android.health.connect.ReadRecordsRequestUsingFilters;
import android.health.connect.ReadRecordsResponse;
import android.health.connect.TimeInstantRangeFilter;
import android.health.connect.datatypes.DistanceRecord;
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
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

final class HealthReader {
    private static final int LOOKBACK_DAYS = 29;
    private static final int PAGE_LIMIT = 30;
    private static final int PAGE_SIZE = 500;
    private static final String PREFIX = "android.permission.health.READ_";
    private static final List<Source<?>> SOURCES = java.util.Arrays.asList(
        new Source<>("sleep", "SLEEP", SleepSessionRecord.class, (result, record) ->
            result.add("sleep", record.getMetadata(), record.getEndTime(), sleepMinutes(record), "min", null)),
        new Source<>("exercise", "EXERCISE", ExerciseSessionRecord.class, (result, record) ->
            result.add("exercise", record.getMetadata(), record.getStartTime(), minutes(record.getStartTime(), record.getEndTime()), "min", exerciseLabel(record))),
        new Source<>("steps", "STEPS", StepsRecord.class, (result, record) ->
            result.aggregate("steps", record.getMetadata(), record.getStartTime(), record.getCount(), "steps")),
        new Source<>("distance", "DISTANCE", DistanceRecord.class, (result, record) ->
            result.aggregate("distance", record.getMetadata(), record.getStartTime(), record.getDistance().getInMeters() / 1000, "km")),
        new Source<>("heart", "HEART_RATE", HeartRateRecord.class, (result, record) -> {
            for (HeartRateRecord.HeartRateSample sample : record.getSamples()) {
                result.recoveryPulse(record.getMetadata(), sample.getTime(), sample.getBeatsPerMinute());
            }
        }),
        new Source<>("resting", "RESTING_HEART_RATE", RestingHeartRateRecord.class, (result, record) ->
            result.aggregate("resting", record.getMetadata(), record.getTime(), record.getBeatsPerMinute(), "bpm"))
    );

    static String status(Context context) {
        JSONArray permissions = new JSONArray();
        boolean available = context.getSystemService(HealthConnectManager.class) != null;
        if (available) for (Source<?> source : SOURCES) {
            if (source.allowed(context)) permissions.put(source.key);
        }
        return json("available", available, "permissions", permissions).toString();
    }

    static String[] permissionsFor(String types) {
        List<String> result = new ArrayList<>();
        try {
            JSONArray requested = new JSONArray(types);
            for (int i = 0; i < requested.length(); i++) {
                String key = requested.optString(i);
                for (Source<?> source : SOURCES) {
                    if (source.key.equals(key) && !result.contains(source.permission)) result.add(source.permission);
                }
            }
        } catch (JSONException ignored) {}
        return result.toArray(new String[0]);
    }

    static void read(Context context, String workoutEnds, Consumer<JSONObject> done) {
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
        Instant start = now.minus(Duration.ofDays(LOOKBACK_DAYS));
        TimeInstantRangeFilter filter = new TimeInstantRangeFilter.Builder().setStartTime(start).setEndTime(now).build();
        Import job = new Import(context, manager, filter, granted, workoutEnds, done);
        job.next();
    }

    private static String exerciseLabel(ExerciseSessionRecord record) {
        CharSequence title = record.getTitle();
        if (title != null && title.toString().trim().length() > 0) return title.toString();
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
        final Context context;
        final HealthConnectManager manager;
        final TimeInstantRangeFilter filter;
        final List<Source<?>> sources;
        final Consumer<JSONObject> done;
        final JSONArray output = new JSONArray();
        final JSONArray errors = new JSONArray();
        int index;
        final java.util.NavigableSet<Long> ends = new java.util.TreeSet<>();

        Import(Context context, HealthConnectManager manager, TimeInstantRangeFilter filter,
            List<Source<?>> sources, String workoutEnds, Consumer<JSONObject> done) {
            this.context = context;
            this.manager = manager;
            this.filter = filter;
            this.sources = sources;
            this.done = done;
            try {
                JSONArray supplied = new JSONArray(workoutEnds);
                long now = System.currentTimeMillis();
                for (int i = 0; i < Math.min(supplied.length(), 150); i++) {
                    long end = supplied.optLong(i, 0);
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
            readPage(sources.get(index++), -1, 0, new Records(ends));
        }

        <T extends Record> void readPage(Source<T> source, long token, int page, Records records) {
            var request = new ReadRecordsRequestUsingFilters.Builder<>(source.type)
                .setTimeRangeFilter(filter).setPageSize(PAGE_SIZE);
            if (token != -1) request.setPageToken(token);
            try {
                manager.readRecords(request.build(), context.getMainExecutor(),
                    new OutcomeReceiver<ReadRecordsResponse<T>, HealthConnectException>() {
                        @Override public void onResult(ReadRecordsResponse<T> result) {
                            for (T record : result.getRecords()) source.convert.accept(records, record);
                            long nextToken = result.getNextPageToken();
                            if (nextToken != -1 && page + 1 < PAGE_LIMIT) {
                                readPage(source, nextToken, page + 1, records);
                                return;
                            }
                            if (source.key.equals("exercise")) {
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

        Records(java.util.NavigableSet<Long> ends) { this.ends = ends; }

        void recoveryPulse(Metadata metadata, Instant time, long bpm) {
            if (bpm < 35 || bpm > 240) return;
            long sample = time.toEpochMilli();
            Long end = ends.ceiling(sample - 185000);
            if (end == null || end > sample + 15000) return;
            long bucket = Math.floorDiv(sample,5000)*5000;
            String source = metadata.getDataOrigin().getPackageName();
            String key = "heart-window:" + source + ":" + bucket;
            Daily row = daily.computeIfAbsent(key, ignored -> new Daily("heart-window", source, Instant.ofEpochMilli(bucket), "bpm"));
            row.sum += bpm;
            row.count++;
        }

        void add(String type, Metadata metadata, Instant time, double value, String unit, String label) {
            String source = metadata.getDataOrigin().getPackageName();
            sessions.add(item(type + ":" + metadata.getId(), type, source, time, value, unit, label));
        }

        void aggregate(String type, Metadata metadata, Instant time, double value, String unit) {
            String source = metadata.getDataOrigin().getPackageName();
            String day = time.atZone(zone).toLocalDate().toString();
            String key = type + ":" + source + ":" + day;
            Daily row = daily.computeIfAbsent(key, ignored -> new Daily(type, source, time, unit));
            row.sum += value;
            row.count++;
        }

        void output(JSONArray items) {
            for (JSONObject session : sessions) items.put(session);
            for (Map.Entry<String, Daily> entry : daily.entrySet()) {
                Daily row = entry.getValue();
                double value = row.unit.equals("bpm") ? row.sum / row.count : row.sum;
                items.put(item(entry.getKey(), row.type, row.source, row.time, value, row.unit, null));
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
