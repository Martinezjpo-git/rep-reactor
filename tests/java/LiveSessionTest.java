package com.repreactor.app;

import java.nio.file.*;
import java.util.*;
import org.json.*;

/**
 * Drives LiveSession with random taps. "plan" writes the commands and its own final state,
 * which tests/live.py replays in the web app to prove both sides agree.
 */
public final class LiveSessionTest {
    static void check(boolean ok, String what) { if (!ok) throw new AssertionError(what); }

    public static void main(String[] args) throws Exception {
        LiveSession session = LiveSession.parse(Files.readString(Path.of(args[0])));
        Random random = new Random(Long.parseLong(args[1]));
        String base = session.raw();
        JSONArray all = new JSONArray(), queue = new JSONArray();
        for (int i = 0; i < 60; i++) {
            LiveSession.Target set = session.current();
            JSONObject command = null;
            int pick = random.nextInt(14);
            if (pick < 5 && set != null) {
                double kg = set.kg() < 0 ? 40 : set.kg() + (random.nextInt(4) == 0 ? 2.5 : 0);
                command = session.forSet("log", set, kg, Math.max(1, set.reps() + random.nextInt(3) - 1));
                if (random.nextBoolean()) command.put("rir", random.nextInt(5));
            } else if (pick < 8 && set != null) command = session.forSet("edit", set, random.nextInt(40) * 2.5, 5 + random.nextInt(10));
            else if (pick == 8) command = session.undo();
            else if (pick >= 12) command = session.rate(session.lastUnrated(), random.nextInt(6) - 1);
            else if (pick < 11) {
                LiveSession.Target next = session.neighbour(random.nextBoolean() ? 1 : -1);
                if (next != null) command = session.focus(next);
            } else command = session.restUntil(0, 1);
            if (command == null) continue;
            check(session.apply(command), "applies " + command);
            if ("log".equals(command.optString("type"))) check(!session.apply(new JSONObject(command.toString())), "a repeated log is refused");
            all.put(command);
            queue = LiveSession.enqueue(queue, command);
        }
        // The chosen exercise is shown even while a set is being timed in another one.
        JSONObject timed = new JSONObject(base);
        JSONArray entries = timed.getJSONArray("entries"), other = entries.getJSONObject(1).getJSONArray("sets").getJSONArray(0);
        other.put(other.length() - 1, System.currentTimeMillis());
        check(new LiveSession(timed).current().entryId().equals(entries.getJSONObject(0).getString("id")), "a timer elsewhere does not take over");
        timed.put("focus", entries.getJSONObject(1).getString("id"));
        check(new LiveSession(timed).current().started() > 0, "the timed set shows in its own exercise");
        // Replaying the shortened queue on the original snapshot gives the same plan.
        LiveSession replay = LiveSession.parse(base);
        for (int i = 0; i < queue.length(); i++) replay.apply(queue.getJSONObject(i));
        check(replay.json().getJSONArray("entries").toString().equals(session.json().getJSONArray("entries").toString()), "queue replay");
        LiveSession.Target end = session.current();
        JSONObject acked = new JSONObject(base);
        acked.put("acks", new JSONArray().put(new JSONObject().put("id", queue.getJSONObject(0).getString("id"))));
        check(new LiveSession(acked).outstanding(queue).length() == queue.length() - 1, "acknowledged commands leave the queue");
        check(LiveSession.parse("{}").outstanding(queue).length() == 0, "a finished workout clears the queue");
        check(LiveSession.parse("not json").current() == null && !LiveSession.parse(null).active(), "bad payloads are no workout");
        System.out.println(new JSONObject().put("commands", all).put("queue", queue).put("state", session.json())
            .put("at", end == null ? "" : end.setId()));
    }
}
