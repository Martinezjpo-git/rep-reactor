package com.repreactor.app;

/**
 * Notices when a set starts and ends, and keeps the running count. Every half second it asks how well the
 * last few seconds repeat themselves. A run of repeating windows is a set, and the count is taken inside it.
 * The constants were fitted to half of the people in Microsoft's RecoFit recordings and checked on the other half.
 */
final class SetWatcher {
    enum State { WAITING, LIFTING, ENDED }
    static final int GRACE = 7;    // seconds between "it looks finished" and the end of the set
    private static final double STEADY = 0.767, BEGIN = 0.852, SAME = 0.343, FULL = 0.694, HUGE = 1.648, RHYTHM = 1.363, APART = 0.542,
        ALIKE = 2.193, HOPS = 3.055, STRONG = 0.274, LAST = 0.516, LAST_GAP = 1.432, FIRST = 0.741, FIRST_GAP = 1.827;
    private static final int RATE = RepCounter.RATE, HOP = RATE / 2;
    private static final int[] WINDOWS = {6 * RATE, 12 * RATE};
    private final RepCounter counter = new RepCounter();
    State state = State.WAITING;
    int reps;
    private int start, end;        // sample positions of the set
    private double period;
    // Up to eight stretches of steady movement, separated by short pauses.
    private final int[] from = new int[8], to = new int[8];
    private int stretches, hops, steps, held;
    private double rhythm;         // seconds per repetition of the set being followed

    /** Only counts near the plan are believed without a look. */
    static boolean plausible(int reps, int plan) { return reps >= 3 && Math.abs(reps - plan) <= 2; }

    long sinceStart() { return (counter.size() - start) * 1000L / RATE; }
    long sinceEnd() { return (counter.size() - end) * 1000L / RATE; }
    /** Seconds until the set counts as finished, or -1 while it is going on. */
    int left() {
        if (state != State.LIFTING || reps < 3) return -1;
        double over = quiet() - pause();
        return over <= 0 ? -1 : Math.max(0, (int) Math.ceil(GRACE - over));
    }
    /** The lifter says there is more to come. */
    void hold() { held = counter.size(); }

    private double pause() { return Math.max(2.5, 1.6 * period); }
    private double quiet() { return (counter.size() - Math.max(held, Math.max(end, to[stretches - 1] - 2 * RATE))) / (double) RATE; }

    /** Feed it every reading. True when the state or the count changed. */
    boolean add(float[] v, long ms) {
        if (state == State.ENDED || !counter.add(v, ms) || ++steps % HOP != 0) return false;
        if (counter.moved > 0) {
            for (int i = 0; i < stretches; i++) { from[i] = Math.max(0, from[i] - counter.moved); to[i] = Math.max(0, to[i] - counter.moved); }
            held = Math.max(0, held - counter.moved);
            counter.moved = 0;
        }
        look(counter.size());
        if (state == State.WAITING) return false;
        int before = reps;
        total(counter.size());
        if (quiet() > pause() + GRACE) {
            if (reps >= 3) state = State.ENDED;
            else { state = State.WAITING; stretches = 0; reps = 0; }
        }
        return state == State.ENDED || reps != before;
    }

    /** Is the movement of the last window regular, and is it the same one as before? */
    private void look(int now) {
        RepCounter.Result best = null;
        int width = 0;
        for (int w : WINDOWS) {
            if (w > now) break;
            RepCounter.Result r = counter.count(now - w, now);
            if (r.reps >= 2 && r.rhythm >= STEADY && r.alike >= ALIKE && (best == null || r.rhythm > best.rhythm + .12)) { best = r; width = w; }
        }
        if (best == null) {
            if (state == State.WAITING) { stretches = 0; hops = 0; }
            return;
        }
        boolean same = rhythm > 0 && Math.abs(best.period / rhythm - 1) < SAME;
        if (state == State.WAITING) {
            if (stretches == 0 || !same) { stretches = 1; hops = 0; from[0] = now - width; rhythm = best.period; }
            to[0] = now;
            if (++hops >= HOPS && best.rhythm >= BEGIN && best.strength >= STRONG) { state = State.LIFTING; end = now; held = 0; }
            return;
        }
        if (!same) return;
        int i = stretches - 1;
        if (now - width <= to[i] + RATE) to[i] = now;
        else if (stretches < from.length) { from[stretches] = now - width; to[stretches++] = now; }
    }

    /** Learns the movement from the longest stretch, then counts every stretch with it. */
    private void total(int now) {
        int core = 0;
        for (int i = 1; i < stretches; i++) if (to[i] - from[i] > to[core] - from[core]) core = i;
        RepCounter.Result r = counter.count(from[core], Math.min(now, to[core]), rhythm * .62, rhythm * 1.6);
        if (r.reps < 2) return;
        period = r.period;
        int base = Math.max(0, from[0] - 8 * RATE), gap = Math.max(1, (int) (APART * period * RATE));
        double beat = period * RATE;
        double[] s = counter.along(r, base, now);
        int[] peaks = new int[s.length / gap + 2];
        int n = 0;
        for (int i = 0; i < s.length; i++) {
            if (s[i] < Math.min(LAST, FIRST) * r.height || s[i] > HUGE * r.height) continue;
            boolean top = true;
            for (int j = Math.max(0, i - gap); j <= Math.min(s.length - 1, i + gap) && top; j++) if (s[j] > s[i] || s[j] == s[i] && j < i) top = false;
            if (top && n < peaks.length) peaks[n++] = i;
        }
        int count = 0, first = -1, last = -1, done = -1;
        for (int i = 0; i < n; ) {
            if (s[peaks[i]] < FULL * r.height) { i++; continue; }
            // Full-size peaks in rhythm that touch a steady stretch.
            int j = i, k = i, run = 1;
            while (++k < n && peaks[k] - peaks[j] <= RHYTHM * beat) if (s[peaks[k]] >= FULL * r.height) { j = k; run++; }
            boolean inside = false;
            for (int q = 0; q < stretches; q++) if (base + peaks[j] >= from[q] + RATE && base + peaks[i] <= to[q] - RATE) inside = true;
            if (inside && run > 1) {
                // The first repetition can be small, and the last ones slow and small.
                int a = i, z = j;
                while (a - 1 > done && i - a < 2 && s[peaks[a - 1]] >= FIRST * r.height && peaks[a] - peaks[a - 1] <= FIRST_GAP * beat) { a--; run++; }
                while (z + 1 < n && z - j < 4 && s[peaks[z + 1]] >= LAST * r.height && peaks[z + 1] - peaks[z] <= LAST_GAP * beat) { z++; run++; }
                count += run;
                if (first < 0) first = peaks[a];
                last = peaks[z];
                done = z;
                j = z;
            }
            i = j + 1;
        }
        if (last < 0) return;
        reps = count;
        start = base + Math.max(0, first - (int) (.7 * beat));
        end = base + last;
    }
}
