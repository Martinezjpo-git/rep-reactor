package com.repreactor.app;

import java.nio.charset.StandardCharsets;

/**
 * One reading from a Renpho RF-BMF01 tape: 20 ASCII bytes such as "*03000;00000;0001SM\n".
 * Layout confirmed on a real tape in github.com/lapelotanodobla/ha-renpho-smart-tape (PROTOCOL.md).
 */
final class TapeFrame {
    final double millimetres;
    /** The tick button was pressed. The tape repeats this frame about four times per press. */
    final boolean saved;
    /** False in length mode, where the 22 mm locking pin is not counted. */
    final boolean circumference;

    private TapeFrame(double millimetres, boolean saved, boolean circumference) {
        this.millimetres = millimetres;
        this.saved = saved;
        this.circumference = circumference;
    }

    /** Null for filler frames and anything that does not match exactly. */
    static TapeFrame parse(byte[] data) {
        if (data == null || data.length != 20) return null;
        String text = new String(data, StandardCharsets.US_ASCII);
        if (!text.matches("\\*[0-9]{5};.{5};.{3}[01][PS][MI]\n")) return null;
        return new TapeFrame(Integer.parseInt(text.substring(1, 6)) / 10.0, text.charAt(17) == 'S', text.charAt(16) == '1');
    }

    /** Turns the repeated frames of one press into a single event, and drops the burst at 0 that zeroing sends. */
    static final class Presses {
        private boolean pressed;
        /** True exactly once per press. */
        boolean isNew(TapeFrame frame) {
            boolean first = frame.saved && !pressed;
            pressed = frame.saved;
            return first && frame.millimetres > 0;
        }
    }
}
