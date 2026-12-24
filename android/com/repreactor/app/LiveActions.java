package com.repreactor.app;

import android.app.RemoteInput;
import android.content.*;
import android.os.Bundle;
import java.util.regex.*;
import org.json.JSONObject;

/** Taps on the workout notification. None of them opens the app. */
public final class LiveActions extends BroadcastReceiver {
    private static final String P = "com.repreactor.app.live.";
    static final String KG_DOWN = P + "KG_DOWN", KG_UP = P + "KG_UP", REPS_DOWN = P + "REPS_DOWN", REPS_UP = P + "REPS_UP",
        LOG = P + "LOG", UNDO = P + "UNDO", NEXT = P + "NEXT", REST_START = P + "REST_START", REST_ADD = P + "REST_ADD",
        REST_SKIP = P + "REST_SKIP", RATE = P + "RATE_", TYPE = P + "TYPE", TYPED = "typed";
    private static final Pattern NUMBERS = Pattern.compile("\\s*(\\d+(?:[.,]\\d+)?)\\s*(?:kg)?(?:\\s*[x×*/ ]\\s*(\\d+))?\\s*", Pattern.CASE_INSENSITIVE);

    @Override public void onReceive(Context c, Intent intent) {
        LiveWorkout live = LiveWorkout.get(c);
        LiveSession session = live.session();
        LiveSession.Target set = session.current();
        String kind = intent.getAction();
        if (!session.active() || kind == null) {
            LiveNotification.cancel(c);
            return;
        }
        LiveNotification.tick(c, LOG.equals(kind) || kind.startsWith(RATE));
        long now = System.currentTimeMillis();
        JSONObject command = null;
        switch (kind) {
            case REST_START -> command = session.restUntil(now + session.restSecondsNow() * 1000L, now);
            case REST_ADD -> command = session.restUntil(Math.max(now, session.rest()) + 30_000, now);
            case REST_SKIP -> command = session.restUntil(0, now);
            case UNDO -> command = session.undo();
            case NEXT -> {
                LiveSession.Target next = session.neighbour(1);
                if (next != null) command = session.focus(next);
            }
            default -> { if (set != null) command = forSet(live, session, set, kind, intent, now); }
        }
        if (command != null) live.act(command);
        else LiveService.update(c); // Also clears the spinner of a reply that could not be read.
    }

    private static JSONObject forSet(LiveWorkout live, LiveSession session, LiveSession.Target set, String kind, Intent intent, long now) {
        double kg = set.kg();
        int reps = set.reps(), repStep = set.timed() ? 5 : 1;
        // "RATE_2" logs the set with two reps in reserve, "RATE_F" as a failed one.
        String rating = kind.startsWith(RATE) ? kind.substring(RATE.length()) : "";
        if (!rating.isEmpty()) kind = LOG;
        switch (kind) {
            case KG_DOWN -> kg = Math.max(0, kg - set.step());
            case KG_UP -> kg = Math.max(0, kg) + set.step();
            case REPS_DOWN -> reps = Math.max(0, reps - repStep);
            case REPS_UP -> reps = reps + repStep;
            case TYPE -> {
                double[] typed = parse(intent, set.loaded());
                if (typed == null) return null;
                if (typed[0] >= 0) kg = typed[0];
                if (typed[1] >= 0) reps = (int) typed[1];
            }
            case LOG -> {
                if (live.justLogged() || reps < 1 || set.loaded() && kg < 0) return null;
                return ended(rated(session.forSet("log", set, kg, reps), rating), now);
            }
            default -> { return null; }
        }
        if (kg > 3000 || reps > 86_400) return null;
        return session.forSet("edit", set, Math.round(kg * 1000) / 1000.0, reps);
    }

    private static JSONObject rated(JSONObject command, String rating) {
        try {
            if (rating.equals("F")) return command.put("failed", true);
            return rating.matches("[0-4]") ? command.put("rir", Integer.parseInt(rating)) : command;
        } catch (org.json.JSONException impossible) { return command; }
    }
    private static JSONObject ended(JSONObject command, long now) {
        try { return command.put("ended", now); } catch (org.json.JSONException impossible) { return command; }
    }

    /** "55 x 8" is load and reps. A single number is reps, unless it has a decimal or says kg. */
    static double[] numbers(String text, boolean loaded) {
        Matcher match = NUMBERS.matcher(text);
        if (!match.matches()) return null;
        double first = Double.parseDouble(match.group(1).replace(',', '.'));
        if (match.group(2) != null) return loaded ? new double[]{first, Double.parseDouble(match.group(2))} : null;
        boolean weight = loaded && (match.group(1).matches(".*[.,].*") || text.toLowerCase(java.util.Locale.ROOT).contains("kg"));
        if (weight) return new double[]{first, -1};
        return first == Math.rint(first) ? new double[]{-1, first} : null;
    }
    private static double[] parse(Intent intent, boolean loaded) {
        Bundle results = RemoteInput.getResultsFromIntent(intent);
        CharSequence text = results == null ? null : results.getCharSequence(TYPED);
        return text == null ? null : numbers(text.toString(), loaded);
    }
}
