package com.repreactor.app;

final class TrainingSensors {
    private TrainingSensors() {}

    /**
     * Energy above resting for the minutes trained. The phone works out everything up to the last set
     * it knows (estimateSessionCalories in web/wellness.js), and this adds the minutes since at 3.5 METs.
     */
    static int activeKcal(double known, double kg, double restingPerMinute, double extraMinutes) {
        if (!Double.isFinite(kg) || kg < 25 || kg > 400) return -1;
        double resting = Double.isFinite(restingPerMinute) && restingPerMinute > 0 ? restingPerMinute : kg / 60;
        double rate = Math.max(0, 3.5 * kg / 60 - resting);
        return (int) Math.round((Double.isFinite(known) ? known : 0) + rate * Math.max(0, extraMinutes));
    }
}
