package com.repreactor.app;

/** Small native rules that need no device. */
public final class NativeTest {
    static void check(boolean ok, String what) { if (!ok) throw new AssertionError(what); }
    static TapeFrame frame(String text) { return TapeFrame.parse(text.getBytes(java.nio.charset.StandardCharsets.US_ASCII)); }
    /** Feeds a recording and returns the counts of the sets that were noticed. */
    static java.util.List<Integer> listen(float[][] data) {
        java.util.List<Integer> out = new java.util.ArrayList<>();
        SetWatcher watcher = new SetWatcher();
        for (int i = 0; i < data.length; i++) {
            watcher.add(data[i], i * 40L);
            if (watcher.state == SetWatcher.State.ENDED) { out.add(watcher.reps); watcher = new SetWatcher(); }
        }
        return out;
    }
    /** Quiet, then n repetitions of the given length that tilt the wrist, then quiet. */
    static float[][] lift(int n, double seconds, double tilt, double lead, double tail) {
        java.util.Random random = new java.util.Random(4);
        int from = (int) (lead * 25), length = (int) (n * seconds * 25), total = from + length + (int) (tail * 25);
        float[][] out = new float[total][];
        for (int i = 0; i < total; i++) {
            double t = i < from || i >= from + length ? 0 : (1 - Math.cos((i - from) / (seconds * 25) * 2 * Math.PI)) / 2 * tilt;
            out[i] = new float[]{(float) (9.81 * Math.sin(t) + random.nextGaussian() * .1), (float) (random.nextGaussian() * .1), (float) (9.81 * Math.cos(t) + random.nextGaussian() * .1)};
        }
        return out;
    }
    static void counting(String file) throws Exception {
        for (double seconds : new double[]{1.5, 2.5, 3.5, 4.5}) for (int n : new int[]{6, 10, 15}) {
            java.util.List<Integer> heard = listen(lift(n, seconds, 1.0, 20, 25));
            check(heard.size() == 1 && Math.abs(heard.get(0) - n) <= 1, n + " reps of " + seconds + " s: " + heard);
        }
        check(listen(lift(0, 1, 1, 120, 60)).isEmpty(), "standing still is no set");
        check(SetWatcher.plausible(9, 10) && !SetWatcher.plausible(5, 10) && !SetWatcher.plausible(2, 3), "a count far from the plan is not believed");
        // Holding keeps a set open across a long breath.
        SetWatcher watcher = new SetWatcher();
        float[][] set = lift(8, 2, 1, 5, 30);
        int warned = -1;
        for (int i = 0; i < set.length && watcher.state != SetWatcher.State.ENDED; i++) {
            watcher.add(set[i], i * 40L);
            if (watcher.left() >= 0 && warned < 0) { warned = i; watcher.hold(); check(watcher.left() == -1, "not yet"); }
        }
        check(warned > 21 * 25 && warned < 27 * 25 && watcher.state == SetWatcher.State.ENDED, "the countdown starts after the last repetition: " + warned);
        int sets = 0, close = 0, missed = 0;
        try (java.io.DataInputStream in = new java.io.DataInputStream(new java.util.zip.GZIPInputStream(new java.io.FileInputStream(file)))) {
            for (String name; !(name = in.readUTF()).isEmpty(); ) {
                int truth = in.readInt(), n = in.readInt();
                float[][] data = new float[n][3];
                for (float[] row : data) for (int j = 0; j < 3; j++) row[j] = in.readShort() / 200f;
                java.util.List<Integer> heard = listen(data);
                sets++;
                if (heard.isEmpty()) missed++;
                else if (Math.abs(heard.get(heard.size() - 1) - truth) <= 1) close++;
            }
        }
        System.out.println(sets + " recorded sets: " + close + " within one repetition, " + missed + " missed");
        check(close >= sets * .55 && missed <= sets * .1, "real recordings");
    }
    static void backup() throws Exception {
        byte[] salt = BackupVault.random(BackupVault.SALT);
        String text = "{\"note\":\"ação 💪\"}".repeat(500);
        byte[] file = BackupVault.seal(BackupVault.key("correct horse battery".toCharArray(), salt, 2000), salt, 2000, text);
        check(BackupVault.sealed(file) && file.length < 1000 && BackupVault.open("correct horse battery".toCharArray(), file).equals(text), "backup round trip");
        check(!new String(file, java.nio.charset.StandardCharsets.ISO_8859_1).contains("note"), "nothing readable inside");
        for (int at : new int[]{5, 12, 30, 40, file.length - 1}) {
            byte[] changed = file.clone();
            changed[at] ^= 1;
            boolean refused = false;
            try { BackupVault.open("correct horse battery".toCharArray(), changed); } catch (java.security.GeneralSecurityException | java.io.IOException expected) { refused = true; }
            check(refused, "a changed byte is refused: " + at);
        }
        boolean refused = false;
        try { BackupVault.open("wrong".toCharArray(), file); } catch (java.security.GeneralSecurityException expected) { refused = true; }
        check(refused, "wrong passphrase");
        byte[] slow = file.clone();
        slow[4] = 0x7f;
        try { BackupVault.open("x".toCharArray(), slow); check(false, "endless key derivation"); } catch (java.io.IOException expected) { /* Refused at once. */ }
        check(!BackupVault.sealed("{\"version\":1}                                       ".getBytes()), "a plain backup is not encrypted");
    }

    public static void main(String[] args) throws Exception {
        counting(args[0]);
        backup();
        // Frames captured from a real tape (see TapeFrame).
        check(frame("*03880;00000;0000PM\n").millimetres == 388 && !frame("*03880;00000;0000PM\n").saved, "live");
        check(frame("*03880;00000;0000SM\n").saved && !frame("*03880;00000;0000SM\n").circumference, "saved in length mode");
        check(frame("*03000;00000;0001PM\n").circumference, "circumference");
        check(frame("*03190;00000;0000PI\n").millimetres == 319, "the inch display still sends millimetres");
        check(TapeFrame.parse(new byte[20]) == null && TapeFrame.parse(null) == null && frame("*0388;00000;0000PM\n") == null && frame("*03x80;00000;0000PM\n") == null, "filler and broken frames");
        TapeFrame.Presses presses = new TapeFrame.Presses();
        int saved = 0;
        for (String f : new String[]{"P 0388", "S 0388", "S 0388", "S 0388", "S 0388", "P 0388", "S 0000", "S 0000", "P 0100", "S 0410", "S 0410"})
            if (presses.isNew(frame("*" + f.substring(2) + "0;00000;0001" + f.charAt(0) + "M\n"))) saved++;
        check(saved == 2, "one event per press, none for zeroing: " + saved);
        // Watch energy: the phone's figure plus 3.5 METs above resting since.
        check(TrainingSensors.activeKcal(120, 80, 1.25, 10) == Math.round(120 + (3.5 * 80 / 60 - 1.25) * 10), "watch energy");
        check(TrainingSensors.activeKcal(120, Double.NaN, 1.2, 10) == -1, "no weight, no energy");
        System.out.println("Tape, watch energy, rep counting and encrypted backup checks passed.");
    }
}
