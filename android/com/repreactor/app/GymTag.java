package com.repreactor.app;

import android.app.Activity;
import android.nfc.*;
import android.nfc.tech.*;
import java.nio.charset.StandardCharsets;
import java.util.function.Consumer;

/** Writes the NFC tag that starts today's workout. The tag holds no personal data, only the app's name. */
final class GymTag implements NfcAdapter.ReaderCallback {
    static final String TYPE = "application/vnd.com.repreactor.start";
    private final Activity activity;
    private final Consumer<String> state;
    private NfcAdapter nfc;
    GymTag(Activity activity, Consumer<String> state) { this.activity = activity; this.state = state; }

    void write() {
        nfc = NfcAdapter.getDefaultAdapter(activity);
        if (nfc == null) { state.accept("missing"); return; }
        if (!nfc.isEnabled()) { state.accept("off"); return; }
        nfc.enableReaderMode(activity, this, NfcAdapter.FLAG_READER_NFC_A | NfcAdapter.FLAG_READER_NFC_B | NfcAdapter.FLAG_READER_NFC_F | NfcAdapter.FLAG_READER_NFC_V, null);
        state.accept("hold");
    }
    void stop() {
        if (nfc != null && !activity.isDestroyed()) nfc.disableReaderMode(activity);
        nfc = null;
    }
    static NdefMessage message(String app) {
        return new NdefMessage(NdefRecord.createMime(TYPE, "1".getBytes(StandardCharsets.US_ASCII)), NdefRecord.createApplicationRecord(app));
    }

    // Runs on a thread of its own.
    @Override public void onTagDiscovered(Tag tag) {
        boolean ok = false;
        NdefMessage message = message(activity.getPackageName());
        try {
            Ndef ndef = Ndef.get(tag);
            if (ndef != null) {
                try (Ndef open = ndef) {
                    open.connect();
                    if (open.isWritable() && open.getMaxSize() >= message.toByteArray().length) { open.writeNdefMessage(message); ok = true; }
                }
            } else {
                NdefFormatable blank = NdefFormatable.get(tag);
                if (blank != null) try (NdefFormatable open = blank) { open.connect(); open.format(message); ok = true; }
            }
        } catch (java.io.IOException | FormatException | RuntimeException moved) { /* Reported below. */ }
        boolean written = ok;
        activity.runOnUiThread(() -> { state.accept(written ? "done" : "failed"); if (written) stop(); });
    }
}
