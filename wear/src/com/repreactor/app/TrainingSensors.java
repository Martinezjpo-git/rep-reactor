package com.repreactor.app;

final class TrainingSensors {
    private TrainingSensors() {}

    // A wrist-motion guess for one bilateral set. The user confirms the final count.
    static final class RepCounter {
        private final float[] baseline = new float[3];
        private boolean primed;
        private int axis = -1;
        private int direction;
        private boolean reversed;
        private long firstPeak;
        private long lastRep = -10_000;

        void reset() {
            primed = false;
            axis = -1;
            lastRep = -10_000;
        }

        boolean update(float[] sample, long ms) {
            if (!primed) {
                System.arraycopy(sample, 0, baseline, 0, 3);
                primed = true;
                return false;
            }
            int dominant = 0;
            float peak = 0;
            float tracked = 0;
            for (int i = 0; i < 3; i++) {
                baseline[i] += 0.10f * (sample[i] - baseline[i]);
                float movement = sample[i] - baseline[i];
                if (Math.abs(movement) > Math.abs(peak)) {
                    dominant = i;
                    peak = movement;
                }
                if (axis == i) tracked = movement;
            }
            if (Math.abs(peak) > 12) {
                axis = -1;
                return false;
            }
            if (axis >= 0 && ms - firstPeak > 6_000) axis = -1;
            if (axis < 0) {
                if (ms - lastRep > 420 && Math.abs(peak) > 1.3f) {
                    axis = dominant;
                    firstPeak = ms;
                    direction = peak > 0 ? 1 : -1;
                    reversed = false;
                }
                return false;
            }
            long elapsed = ms - firstPeak;
            if (elapsed > 140 && direction * tracked < -1.1f) reversed = true;
            if (reversed && elapsed >= 360 && Math.abs(tracked) < 0.42f) {
                axis = -1;
                lastRep = ms;
                return true;
            }
            return false;
        }
    }

    /**
     * Gross MET estimate. Moderate and vigorous resistance training provide the bounds.
     * Logged repetition/load density and resting-to-active pulse evidence are heuristic inputs.
     */
    static int estimateKcal(double kg, double seconds, double bpm, int reps, double volume) {
        if (!Double.isFinite(kg) || kg < 25 || kg > 400 || !Double.isFinite(seconds) || seconds < 30) return -1;
        double minutes = Math.min(seconds, 8 * 3600) / 60.0;
        double repDensity = cap(reps / (minutes * 12));
        double loadDensity = cap(volume / (minutes * kg * 8));
        double pulse = bpm >= 40 && bpm <= 220 ? cap((bpm - 90) / 70) : (repDensity + loadDensity) / 2;
        double mix = .35 * repDensity + .25 * loadDensity + .40 * pulse;
        double met = 3.5 + 2.5 * mix;
        return (int) Math.round(met * 3.5 * kg / 200 * minutes);
    }

    private static double cap(double value) {
        return Double.isFinite(value) ? Math.max(0, Math.min(value, 1)) : 0;
    }
}
