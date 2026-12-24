package com.repreactor.app;

import java.util.UUID;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * The running workout as the phone published it, plus the taps that the phone's workout screen
 * has not confirmed yet. The notification and the watch share this class, so both can log a
 * whole workout while the main screen is closed or out of reach. applyCommand in
 * web/wear-bridge.js follows the same rules and has the final say.
 */
final class LiveSession {
    static final int DONE = 1, WARM = 2, FAILED = 4, CUSTOM = 8;
    private static final int ID = 0, KG = 1, REPS = 2, FLAGS = 3, RIR = 4, STARTED = 5;
    private final JSONObject data;

    LiveSession(JSONObject data) { this.data = data; }

    static LiveSession parse(String text) {
        if (text != null && !text.isEmpty()) {
            try { return new LiveSession(new JSONObject(text)); }
            catch (JSONException ignored) { /* Treated as no workout. */ }
        }
        return new LiveSession(new JSONObject());
    }

    /** The set that a tap on "log" refers to. */
    static final class Target {
        final JSONObject entry;
        final JSONArray set;
        final int index;
        Target(JSONObject entry, JSONArray set, int index) { this.entry = entry; this.set = set; this.index = index; }
        String entryId() { return entry.optString("id"); }
        String setId() { return set.optString(ID); }
        String name() { return entry.optString("name"); }
        String mode() { return entry.optString("mode"); }
        String last() { return entry.optString("last"); }
        boolean timed() { return "timed".equals(mode()); }
        boolean loaded() { return LiveSession.loaded(entry); }
        /** Negative while the load is unknown. */
        double kg() { return set.isNull(KG) ? -1 : set.optDouble(KG, -1); }
        int reps() { return set.optInt(REPS); }
        boolean warm() { return (set.optInt(FLAGS) & WARM) != 0; }
        long started() { return set.optLong(STARTED); }
        double step() { double step = entry.optDouble("step", 2.5); return step > 0 ? step : 2.5; }
        int total() { return sets(entry).length(); }
        boolean wrist() { return entry.optBoolean("wrist", true); }
    }

    String raw() { return data.toString(); }
    JSONObject json() { return data; }
    String id() { return data.optString("session"); }
    boolean active() { return !id().isEmpty(); }
    long started() { return data.optLong("started"); }
    long rest() { return data.optLong("rest"); }
    long restTotalMs() { return Math.max(1, data.optInt("restTotal", data.optInt("restSeconds", 90))) * 1000L; }
    int restSeconds() { return Math.max(1, data.optInt("restSeconds", 90)); }
    boolean portuguese() { return "pt-BR".equals(data.optString("language")); }
    boolean hasPlan() { return data.optJSONArray("entries") != null; }
    boolean resting(long now) { return rest() > now; }

    private JSONArray entries() {
        JSONArray list = data.optJSONArray("entries");
        return list == null ? new JSONArray() : list;
    }
    static JSONArray sets(JSONObject entry) {
        JSONArray list = entry.optJSONArray("sets");
        return list == null ? new JSONArray() : list;
    }
    private static boolean loaded(JSONObject entry) {
        String mode = entry.optString("mode");
        return "weighted".equals(mode) || "side".equals(mode) || "paired".equals(mode) || "assisted".equals(mode);
    }
    private static boolean done(JSONArray set) { return (set.optInt(FLAGS) & DONE) != 0; }

    private static Target open(JSONObject entry, boolean running) {
        JSONArray sets = sets(entry);
        for (int i = 0; i < sets.length(); i++) {
            JSONArray set = sets.optJSONArray(i);
            if (set != null && !done(set) && (!running || set.optLong(STARTED) > 0)) return new Target(entry, set, i);
        }
        return null;
    }

    /** The chosen exercise, then the next one with sets left. A set that is being timed comes first within its exercise. */
    Target current() {
        JSONArray list = entries();
        int start = Math.max(0, indexOf(data.optString("focus")));
        for (int i = 0; i < list.length(); i++) {
            JSONObject entry = list.optJSONObject((start + i) % list.length());
            Target running = open(entry, true), next = running != null ? running : open(entry, false);
            if (next != null) return next;
        }
        return null;
    }

    private boolean hasOpen(JSONObject entry) { return open(entry, false) != null; }

    /** Members of the superset that this exercise belongs to, in order. Just itself when there is none. */
    private java.util.List<JSONObject> group(JSONObject entry) {
        java.util.List<JSONObject> out = new java.util.ArrayList<>();
        String mark = entry.optString("superset");
        JSONArray list = entries();
        if (!mark.isEmpty()) for (int i = 0; i < list.length(); i++) if (mark.equals(list.optJSONObject(i).optString("superset"))) out.add(list.optJSONObject(i));
        if (out.isEmpty()) out.add(entry);
        return out;
    }
    /** Seconds of rest after this exercise. A superset rests as long as its most demanding exercise. */
    private int restAfter(JSONObject entry) {
        int most = 0;
        for (JSONObject member : group(entry)) most = Math.max(most, member.optInt("rest", restSeconds()));
        return Math.max(1, most);
    }
    int restSecondsNow() {
        Target now = current();
        return now == null ? restSeconds() : restAfter(now.entry);
    }
    /** Which sets ask for a rating: every working set, the last one of the exercise, or none. */
    boolean asksRir(Target target) {
        String mode = data.optString("askRir", "all");
        if (target.warm() || target.timed() || "off".equals(mode)) return false;
        if (!"last".equals(mode)) return true;
        JSONArray sets = sets(target.entry);
        for (int i = 0; i < sets.length(); i++) {
            JSONArray other = sets.optJSONArray(i);
            if (i != target.index && !done(other) && (other.optInt(FLAGS) & WARM) == 0) return false;
        }
        return true;
    }

    /** The set that was logged last, if it still needs a rating. */
    Target lastUnrated() {
        JSONObject last = data.optJSONObject("lastLog");
        if (last == null || !canUndo()) return null;
        JSONObject entry = entries().optJSONObject(indexOf(last.optString("entry")));
        JSONArray sets = sets(entry);
        for (int i = 0; i < sets.length(); i++) {
            JSONArray set = sets.optJSONArray(i);
            if (!last.optString("set").equals(set.optString(ID))) continue;
            Target target = new Target(entry, set, i);
            return set.optInt(RIR, -1) < 0 && (set.optInt(FLAGS) & FAILED) == 0 && asksRir(target) ? target : null;
        }
        return null;
    }

    /** The next exercise with sets left, in either direction, or null. */
    Target neighbour(int direction) {
        Target now = current();
        JSONArray list = entries();
        if (now == null) return null;
        int start = indexOf(now.entryId());
        for (int i = 1; i < list.length(); i++) {
            Target next = open(list.optJSONObject(Math.floorMod(start + direction * i, list.length())), false);
            if (next != null) return next;
        }
        return null;
    }

    private int indexOf(String id) {
        JSONArray list = entries();
        for (int i = 0; i < list.length(); i++) if (id.equals(list.optJSONObject(i).optString("id"))) return i;
        return -1;
    }

    private JSONArray findSet(String entry, String set) {
        int at = indexOf(entry);
        if (at < 0) return null;
        JSONArray sets = sets(entries().optJSONObject(at));
        for (int i = 0; i < sets.length(); i++) if (set.equals(sets.optJSONArray(i).optString(ID))) return sets.optJSONArray(i);
        return null;
    }

    /** One letter per set: d done, c current, w warm-up, u upcoming. */
    static String dots(Target target) {
        StringBuilder out = new StringBuilder();
        JSONArray sets = sets(target.entry);
        for (int i = 0; i < sets.length(); i++) {
            int flags = sets.optJSONArray(i).optInt(FLAGS);
            out.append((flags & DONE) != 0 ? 'd' : i == target.index ? 'c' : (flags & WARM) != 0 ? 'w' : 'u');
        }
        return out.toString();
    }

    int[] progress() {
        int done = 0, total = 0;
        JSONArray list = entries();
        for (int i = 0; i < list.length(); i++) {
            JSONArray sets = sets(list.optJSONObject(i));
            total += sets.length();
            for (int j = 0; j < sets.length(); j++) if (done(sets.optJSONArray(j))) done++;
        }
        return new int[]{done, total};
    }

    /** Training minutes logged here since the phone's last calculation. A long pause counts as five. */
    double unsentMinutes() { return data.optDouble("unsentMinutes", 0); }

    boolean canUndo() {
        JSONObject last = data.optJSONObject("lastLog");
        if (last == null) return false;
        JSONArray set = findSet(last.optString("entry"), last.optString("set"));
        return set != null && done(set);
    }

    /* Commands. Each has its own ID, so sending one again is harmless. */

    JSONObject command(String type) {
        JSONObject command = new JSONObject();
        put(command, "id", UUID.randomUUID().toString());
        put(command, "session", id());
        put(command, "type", type);
        return command;
    }
    JSONObject forSet(String type, Target target, double kg, int reps) {
        JSONObject command = command(type);
        put(command, "entry", target.entryId());
        put(command, "set", target.setId());
        if (target.loaded() && kg >= 0) put(command, "kg", kg);
        put(command, "reps", reps);
        return command;
    }
    JSONObject focus(Target target) {
        JSONObject command = command("focus");
        put(command, "entry", target.entryId());
        put(command, "switchEntry", target.entryId());
        return command;
    }
    JSONObject restUntil(long until, long now) {
        JSONObject command = command("rest");
        put(command, "until", until);
        put(command, "total", until > now ? Math.max(restTotalMs(), until - now) / 1000 : 0);
        return command;
    }
    JSONObject undo() {
        JSONObject last = data.optJSONObject("lastLog");
        if (!canUndo()) return null;
        JSONObject command = command("undo");
        put(command, "entry", last.optString("entry"));
        put(command, "set", last.optString("set"));
        return command;
    }

    JSONObject rate(Target target, int left) {
        if (target == null) return null;
        JSONObject command = command("rate");
        put(command, "entry", target.entryId());
        put(command, "set", target.setId());
        if (left < 0) put(command, "failed", true);
        else put(command, "rir", Math.min(4, left));
        return command;
    }

    /** Applies a command locally. False means the plan has moved on and nothing changed. */
    boolean apply(JSONObject command) {
        if (!active() || !id().equals(command.optString("session"))) return false;
        String type = command.optString("type", "log"), entryId = command.optString("entry");
        if ("rest".equals(type)) {
            put(data, "rest", command.optLong("until"));
            if (command.optLong("total") > 0) put(data, "restTotal", command.optLong("total"));
            return true;
        }
        int at = indexOf(entryId);
        if (at < 0) return false;
        JSONObject entry = entries().optJSONObject(at);
        if ("focus".equals(type)) {
            if (open(entry, false) == null) return false;
            put(data, "focus", entryId);
            return true;
        }
        JSONArray set = findSet(entryId, command.optString("set"));
        if (set == null) return false;
        int flags = set.optInt(FLAGS);
        if ("undo".equals(type)) {
            if ((flags & DONE) == 0) return false;
            count(entry, set, -1);
            put(set, FLAGS, flags & ~DONE);
            put(set, STARTED, 0L);
            put(data, "focus", entryId);
            put(data, "rest", 0L);
            data.remove("lastLog");
            return true;
        }
        if ("rate".equals(type)) {
            if ((flags & DONE) == 0) return false;
            boolean missed = command.optBoolean("failed");
            put(set, FLAGS, missed ? flags | FAILED : flags & ~FAILED);
            put(set, RIR, missed ? -1 : Math.max(0, Math.min(4, command.optInt("rir"))));
            return true;
        }
        if ((flags & DONE) != 0) return false;
        int reps = command.optInt("reps", set.optInt(REPS));
        double kg = command.optDouble("kg", -1);
        boolean failed = command.has("failed") ? command.optBoolean("failed") : !command.has("rir") && (flags & FAILED) != 0;
        if (loaded(entry) && kg >= 0) {
            if (set.isNull(KG) || set.optDouble(KG) != kg || command.optBoolean("custom")) flags |= CUSTOM;
            put(set, KG, kg);
        }
        put(set, REPS, reps);
        if ("edit".equals(type)) {
            put(set, FLAGS, flags);
            return true;
        }
        if (reps < (failed ? 0 : 1) || loaded(entry) && set.isNull(KG)) return false;
        put(set, FLAGS, flags & ~FAILED | DONE | (failed ? FAILED : 0));
        if (failed) put(set, RIR, -1);
        else if (command.has("rir")) put(set, RIR, command.optInt("rir"));
        put(set, STARTED, 0L);
        count(entry, set, 1);
        carry(entry, set);
        long ended = command.optLong("ended", System.currentTimeMillis()), previous = data.optLong("lastLogAt", ended);
        put(data, "unsentMinutes", unsentMinutes() + Math.max(0, Math.min(5, (ended - previous) / 60_000.0)));
        put(data, "lastLogAt", Math.max(ended, previous));
        JSONObject last = new JSONObject();
        put(last, "entry", entryId);
        put(last, "set", command.optString("set"));
        put(data, "lastLog", last);
        // In a superset the next exercise of the round follows without rest.
        java.util.List<JSONObject> group = group(entry);
        boolean round = true;
        for (int k = 1, from = group.indexOf(entry); group.size() > 1 && k <= group.size(); k++) {
            JSONObject member = group.get((from + k) % group.size());
            if (!hasOpen(member)) continue;
            round = from + k >= group.size();
            put(data, "focus", member.optString("id"));
            break;
        }
        Target next = current();
        if (next != null && round && data.optBoolean("autoRest", true)) {
            put(data, "rest", command.optLong("ended", System.currentTimeMillis()) + restAfter(entry) * 1000L);
            put(data, "restTotal", restAfter(entry));
        } else put(data, "rest", 0L);
        if (next != null) put(data, "focus", next.entryId());
        return true;
    }

    /** The load just used becomes the plan for the sets that follow, up to one set by hand. */
    private static void carry(JSONObject entry, JSONArray from) {
        if (!loaded(entry)) return;
        JSONArray sets = sets(entry);
        boolean after = false;
        for (int i = 0; i < sets.length(); i++) {
            JSONArray set = sets.optJSONArray(i);
            if (set == from) { after = true; continue; }
            if (!after || (set.optInt(FLAGS) & WARM) != (from.optInt(FLAGS) & WARM)) continue;
            if ((set.optInt(FLAGS) & (DONE | CUSTOM)) != 0 || set.optLong(STARTED) > 0) break;
            put(set, KG, from.optDouble(KG));
        }
    }

    private void count(JSONObject entry, JSONArray set, int sign) {
        String mode = entry.optString("mode");
        int reps = set.optInt(REPS);
        if ((set.optInt(FLAGS) & WARM) == 0) put(data, "completedSets", data.optInt("completedSets") + sign);
        if (!"timed".equals(mode)) put(data, "reps", data.optInt("reps") + sign * reps);
        if (loaded(entry) && !"assisted".equals(mode)) {
            double sides = "side".equals(mode) || "paired".equals(mode) ? 2 : 1;
            put(data, "volume", data.optDouble("volume", 0) + sign * sides * reps * set.optDouble(KG, 0));
        }
    }

    boolean acknowledged(String id) {
        JSONArray acks = data.optJSONArray("acks");
        for (int i = 0; acks != null && i < acks.length(); i++) {
            JSONObject ack = acks.optJSONObject(i);
            if (ack != null && id.equals(ack.optString("id"))) return true;
        }
        return false;
    }
    void acknowledge(String id) {
        JSONArray acks = data.optJSONArray("acks");
        if (acks == null) put(data, "acks", acks = new JSONArray());
        JSONObject ack = new JSONObject();
        put(ack, "id", id);
        put(ack, "result", "logged");
        acks.put(ack);
    }

    /** Adds a command and drops the ones it replaces: ten taps on "+" are one change. */
    static JSONArray enqueue(JSONArray queue, JSONObject command) {
        String type = command.optString("type");
        boolean edit = "edit".equals(type), rest = "rest".equals(type);
        JSONArray out = new JSONArray();
        for (int i = 0; i < queue.length(); i++) {
            JSONObject old = queue.optJSONObject(i);
            boolean replaced = old == null || (edit || rest) && type.equals(old.optString("type"))
                && (rest || command.optString("set").equals(old.optString("set")));
            if (!replaced) out.put(old);
            // A weight that was changed and changed back was still set by hand.
            else if (old != null && edit && (old.optBoolean("custom") || old.optDouble("kg", -1) != command.optDouble("kg", -1))) put(command, "custom", true);
        }
        return out.put(command);
    }

    /** Commands still waiting for the phone's workout screen, with confirmed and foreign ones dropped. */
    JSONArray outstanding(JSONArray queue) {
        JSONArray left = new JSONArray();
        for (int i = 0; i < queue.length(); i++) {
            JSONObject command = queue.optJSONObject(i);
            if (command != null && id().equals(command.optString("session")) && !acknowledged(command.optString("id"))) left.put(command);
        }
        return left;
    }

    static String number(double value, boolean portuguese) {
        java.text.NumberFormat format = java.text.NumberFormat.getNumberInstance(
            portuguese ? java.util.Locale.forLanguageTag("pt-BR") : java.util.Locale.ENGLISH);
        format.setMaximumFractionDigits(2);
        return format.format(value);
    }
    /** "52.5 kg × 10", "12 reps" or "45 s". */
    static String describe(Target target, double kg, int reps, boolean portuguese) {
        if (target.timed()) return reps + " s";
        if (!target.loaded()) return reps + " reps";
        return (kg < 0 ? "—" : number(kg, portuguese)) + " kg × " + reps;
    }

    private static void put(JSONObject object, String key, Object value) {
        try { object.put(key, value); } catch (JSONException error) { throw new IllegalStateException(error); }
    }
    private static void put(JSONArray array, int index, Object value) {
        try { array.put(index, value); } catch (JSONException error) { throw new IllegalStateException(error); }
    }
}
