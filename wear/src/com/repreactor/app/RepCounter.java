package com.repreactor.app;

/**
 * Counts repetitions from wrist acceleration. The movement is reduced to its main direction, the
 * time per repetition comes from its autocorrelation, and repetitions are the peaks that keep that rhythm.
 */
final class RepCounter {
    static final int RATE = 25;
    private static final int KEEP = RATE * 240;
    private static final double SHORTEST = 1.1, LONGEST = 6, FIRST_GOOD = .78, APART = .52, SMALL = .21, SHAKE = .39, DRIFT = 4, STILL = .37;

    private final float[][] buffer = new float[3][KEEP];
    private int size;              // samples stored since reset, up to KEEP
    int moved;                     // samples dropped from the front since the owner last looked
    private long bucket = -1;
    private final float[] sum = new float[3];
    private int summed;

    /** What a stretch of movement looks like: its rhythm, how alike the peaks are, and where they point. */
    static final class Result {
        final int reps;
        final double period, rhythm, alike;
        double strength, height;
        double[] axis;
        int sign;
        Result(int reps, double period, double rhythm, double alike) { this.reps = reps; this.period = period; this.rhythm = rhythm; this.alike = alike; }
    }
    static final Result NONE = new Result(0, 0, 0, 0);

    void reset() { size = 0; bucket = -1; summed = 0; moved = 0; }
    int size() { return size; }

    /** Averages the sensor's readings into 40 ms steps. True when a step was completed. */
    boolean add(float[] v, long ms) {
        long at = ms / (1000 / RATE);
        boolean stored = false;
        if (bucket >= 0 && at != bucket && summed > 0) {
            // Repeat a step if the sensor paused briefly, so time stays true.
            long steps = Math.max(1, Math.min(RATE, at - bucket));
            for (long i = 0; i < steps; i++) push(sum[0] / summed, sum[1] / summed, sum[2] / summed);
            sum[0] = sum[1] = sum[2] = 0; summed = 0; stored = true;
        }
        bucket = at;
        for (int i = 0; i < 3; i++) sum[i] += v[i];
        summed++;
        return stored;
    }
    private void push(float x, float y, float z) {
        if (size == KEEP) {
            for (float[] axis : buffer) System.arraycopy(axis, RATE * 60, axis, 0, KEEP - RATE * 60);
            size -= RATE * 60;
            moved += RATE * 60;
        }
        buffer[0][size] = x; buffer[1][size] = y; buffer[2][size] = z;
        size++;
    }

    Result count(int from, int to) { return count(buffer, from, to, SHORTEST, LONGEST); }
    Result count(int from, int to, double shortest, double longest) { return count(buffer, from, to, Math.max(SHORTEST, shortest), Math.min(LONGEST, longest)); }

    static Result count(float[][] data, int from, int to, double shortest, double longest) {
        int n = to - from;
        if (n < RATE * 2) return NONE;
        double[][] axes = new double[3][];
        for (int a = 0; a < 3; a++) axes[a] = band(data[a], from, n);
        double[] w = principal(axes, n), s = project(axes, w, n);
        double power = 0;
        for (double v : s) power += v * v;
        double rms = Math.sqrt(power / n);
        if (rms < STILL) return NONE;
        int lo = (int) (shortest * RATE), hi = Math.min((int) (longest * RATE), (int) (n * .55));
        if (hi <= lo + 2) return NONE;
        double[] r = new double[hi + 2];
        for (int lag = lo - 1; lag <= hi + 1 && lag < n; lag++) {
            double c = 0, p = 0, q = 0;
            for (int i = 0; i + lag < n; i++) { c += s[i] * s[i + lag]; p += s[i] * s[i]; q += s[i + lag] * s[i + lag]; }
            r[lag] = c / Math.sqrt(p * q + 1e-9);
        }
        double best = -1;
        for (int lag = lo; lag <= hi; lag++) if (r[lag] >= r[lag - 1] && r[lag] >= r[lag + 1]) best = Math.max(best, r[lag]);
        if (best < .1) return NONE;
        int period = 0;
        for (int lag = lo; lag <= hi && period == 0; lag++)
            if (r[lag] >= r[lag - 1] && r[lag] >= r[lag + 1] && r[lag] >= FIRST_GOOD * best) period = lag;
        // Count the direction whose peaks are more alike.
        Result up = peaks(s, n, period, r[period], rms, 1), down = peaks(s, n, period, r[period], rms, -1);
        Result out = up.alike >= down.alike ? up : down;
        out.strength = rms; out.axis = w; out.sign = out == up ? 1 : -1;
        return out;
    }

    private static Result peaks(double[] s, int n, int period, double rhythm, double rms, int sign) {
        int gap = Math.max(1, (int) (APART * period));
        int[] found = new int[n / gap + 2];
        int k = 0;
        for (int i = 0; i < n; i++) {
            double v = sign * s[i];
            if (v <= 0) continue;
            boolean top = true;
            for (int j = Math.max(0, i - gap); j <= Math.min(n - 1, i + gap) && top; j++)
                if (sign * s[j] > v || sign * s[j] == v && j < i) top = false;
            if (top && k < found.length) found[k++] = i;
        }
        if (k == 0) return NONE;
        double[] heights = new double[k];
        for (int i = 0; i < k; i++) heights[i] = sign * s[found[i]];
        double[] sorted = heights.clone();
        java.util.Arrays.sort(sorted);
        double typical = sorted[(int) Math.min(k - 1, k * .6)];
        int m = 0;
        double mean = 0, var = 0;
        for (int i = 0; i < k; i++) if (heights[i] >= SMALL * typical) { heights[m++] = heights[i]; mean += heights[i]; }
        mean /= m;
        for (int i = 0; i < m; i++) var += (heights[i] - mean) * (heights[i] - mean);
        double alike = mean / (Math.sqrt(var / m) + .15 * mean);
        Result out = new Result(m, period / (double) RATE, rhythm, alike);
        double[] h = java.util.Arrays.copyOf(heights, m);
        java.util.Arrays.sort(h);
        out.height = h[m / 2];
        return out;
    }

    /** Removes the slow part (gravity, posture) and the fast part (shaking). */
    static double[] band(float[] v, int from, int n) {
        double[] a = new double[n];
        for (int i = 0; i < n; i++) a[i] = v[from + i];
        double[] slow = smooth(smooth(a, (int) (DRIFT * RATE)), (int) (DRIFT * RATE));
        for (int i = 0; i < n; i++) a[i] -= slow[i];
        return smooth(smooth(a, (int) (SHAKE * RATE)), (int) (SHAKE * RATE));
    }
    private static double[] smooth(double[] a, int width) {
        int n = a.length, h = Math.max(1, width / 2);
        double[] sum = new double[n + 1], out = new double[n];
        for (int i = 0; i < n; i++) sum[i + 1] = sum[i] + a[i];
        for (int i = 0; i < n; i++) { int x = Math.max(0, i - h), y = Math.min(n, i + h + 1); out[i] = (sum[y] - sum[x]) / (y - x); }
        return out;
    }
    private static double[] principal(double[][] a, int n) {
        double[][] c = new double[3][3];
        for (int i = 0; i < 3; i++) for (int j = i; j < 3; j++) { double t = 0; for (int k = 0; k < n; k++) t += a[i][k] * a[j][k]; c[i][j] = c[j][i] = t; }
        double[] w = {1, .9, .8};
        for (int it = 0; it < 30; it++) {
            double[] u = new double[3];
            for (int i = 0; i < 3; i++) for (int j = 0; j < 3; j++) u[i] += c[i][j] * w[j];
            double len = Math.sqrt(u[0] * u[0] + u[1] * u[1] + u[2] * u[2]) + 1e-12;
            for (int i = 0; i < 3; i++) w[i] = u[i] / len;
        }
        return w;
    }
    private static double[] project(double[][] a, double[] w, int n) {
        double[] s = new double[n];
        for (int k = 0; k < n; k++) s[k] = w[0] * a[0][k] + w[1] * a[1][k] + w[2] * a[2][k];
        return s;
    }
    /** The readings along a movement that is already known, with its peaks pointing up. */
    double[] along(Result movement, int from, int to) {
        double[][] a = new double[3][];
        for (int i = 0; i < 3; i++) a[i] = band(buffer[i], from, to - from);
        double[] s = project(a, movement.axis, to - from);
        if (movement.sign < 0) for (int i = 0; i < s.length; i++) s[i] = -s[i];
        return s;
    }
}
