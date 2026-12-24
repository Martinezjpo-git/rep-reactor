package com.repreactor.app;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.bluetooth.*;
import android.bluetooth.le.*;
import android.content.pm.PackageManager;
import android.os.*;
import android.util.SparseArray;
import java.util.*;
import java.util.function.Consumer;
import org.json.*;

/**
 * Listens to a Renpho smart tape while the measuring screen is open. It only reads: nothing is
 * paired, written or stored on the tape. Permissions are checked before every start.
 */
@SuppressLint("MissingPermission")
final class TapeReader {
    static final int PERMISSION = 14;
    private static final UUID SERVICE = UUID.fromString("0783b03e-8535-b5a0-7140-a304d2495cb7"),
        READINGS = UUID.fromString("0783b03e-8535-b5a0-7140-a304d2495cb8"),
        SWITCH = UUID.fromString("00002902-0000-1000-8000-00805f9b34fb");
    private static final int RENPHO = 0x1A10;
    private final Activity activity;
    private final Consumer<String> events;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private BluetoothLeScanner scanner;
    private BluetoothGatt gatt;
    private boolean active;
    private TapeFrame.Presses presses = new TapeFrame.Presses();
    private final Runnable giveUp = () -> { stopScan(); state("missing"); };

    TapeReader(Activity activity, Consumer<String> events) {
        this.activity = activity;
        this.events = events;
    }

    private static String[] permissions() {
        return Build.VERSION.SDK_INT >= 31
            ? new String[]{"android.permission.BLUETOOTH_SCAN", "android.permission.BLUETOOTH_CONNECT"}
            : new String[]{"android.permission.ACCESS_FINE_LOCATION"};
    }
    private boolean allowed() {
        for (String permission : permissions())
            if (activity.checkSelfPermission(permission) != PackageManager.PERMISSION_GRANTED) return false;
        return true;
    }

    void start() {
        stop();
        if (!allowed()) {
            activity.requestPermissions(permissions(), PERMISSION);
            return;
        }
        active = true;
        scan();
    }
    /** The answer to the permission request. */
    void answered() {
        if (allowed()) start();
        else state("denied");
    }
    void stop() {
        active = false;
        stopScan();
        if (gatt != null) {
            gatt.disconnect();
            gatt.close();
            gatt = null;
        }
    }

    private void scan() {
        BluetoothManager manager = activity.getSystemService(BluetoothManager.class);
        BluetoothAdapter adapter = manager == null ? null : manager.getAdapter();
        if (adapter == null || !adapter.isEnabled() || adapter.getBluetoothLeScanner() == null) {
            state("off");
            return;
        }
        scanner = adapter.getBluetoothLeScanner();
        scanner.startScan(null, new ScanSettings.Builder().setScanMode(ScanSettings.SCAN_MODE_LOW_LATENCY).build(), found);
        state("searching");
        handler.postDelayed(giveUp, 25_000);
    }
    private void stopScan() {
        handler.removeCallbacks(giveUp);
        if (scanner == null) return;
        try { scanner.stopScan(found); } catch (IllegalStateException bluetoothOff) { /* Already stopped. */ }
        scanner = null;
    }

    static boolean isTape(String name, byte[] maker) {
        if (name != null && name.toLowerCase(Locale.ROOT).matches("es[-_ ]?tape.*")) return true;
        return maker != null && maker.length >= 2 && maker[0] == 0 && maker[1] == 8;
    }

    private final ScanCallback found = new ScanCallback() {
        @Override public void onScanResult(int type, ScanResult result) {
            ScanRecord record = result.getScanRecord();
            if (record == null || !isTape(record.getDeviceName(), record.getManufacturerSpecificData(RENPHO))) return;
            handler.post(() -> {
                if (!active || scanner == null) return;
                stopScan();
                state("connecting");
                presses = new TapeFrame.Presses();
                gatt = result.getDevice().connectGatt(activity, false, link, BluetoothDevice.TRANSPORT_LE);
            });
        }
        @Override public void onScanFailed(int error) { handler.post(giveUp); }
    };

    private final BluetoothGattCallback link = new BluetoothGattCallback() {
        @Override public void onConnectionStateChange(BluetoothGatt from, int status, int now) {
            if (now == BluetoothProfile.STATE_CONNECTED) from.discoverServices();
            else if (now == BluetoothProfile.STATE_DISCONNECTED) handler.post(() -> {
                from.close();
                if (gatt == from) gatt = null;
                if (!active) return;
                state("lost");
                handler.postDelayed(() -> { if (active && gatt == null && scanner == null) scan(); }, 1_500);
            });
        }
        @SuppressWarnings("deprecation")
        @Override public void onServicesDiscovered(BluetoothGatt from, int status) {
            BluetoothGattService service = from.getService(SERVICE);
            BluetoothGattCharacteristic readings = service == null ? null : service.getCharacteristic(READINGS);
            BluetoothGattDescriptor descriptor = readings == null ? null : readings.getDescriptor(SWITCH);
            if (descriptor == null) {
                from.disconnect();
                return;
            }
            from.setCharacteristicNotification(readings, true);
            descriptor.setValue(BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE);
            from.writeDescriptor(descriptor);
        }
        @Override public void onDescriptorWrite(BluetoothGatt from, BluetoothGattDescriptor descriptor, int status) {
            handler.post(() -> { if (active) state("connected"); });
        }
        // Android 13 and later still deliver to this one unless the newer overload is replaced.
        @SuppressWarnings("deprecation")
        @Override public void onCharacteristicChanged(BluetoothGatt from, BluetoothGattCharacteristic characteristic) {
            TapeFrame frame = TapeFrame.parse(characteristic.getValue());
            if (frame != null) handler.post(() -> reading(frame));
        }
    };

    private void reading(TapeFrame frame) {
        if (!active) return;
        boolean saved = presses.isNew(frame);
        if (frame.saved && !saved) return;
        try {
            events.accept(new JSONObject().put("mm", frame.millimetres).put("saved", saved)
                .put("mode", frame.circumference ? "circumference" : "length").toString());
        } catch (JSONException impossible) { throw new IllegalStateException(impossible); }
    }
    private void state(String name) { events.accept("{\"state\":\"" + name + "\"}"); }
}
