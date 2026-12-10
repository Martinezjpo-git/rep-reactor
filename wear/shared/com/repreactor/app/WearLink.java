package com.repreactor.app;

import android.content.Context;
import com.google.android.gms.wearable.DataClient;
import com.google.android.gms.wearable.DataEvent;
import com.google.android.gms.wearable.DataEventBuffer;
import com.google.android.gms.wearable.DataItem;
import com.google.android.gms.wearable.DataMapItem;
import com.google.android.gms.wearable.PutDataMapRequest;
import com.google.android.gms.wearable.Wearable;
import java.util.function.Consumer;

/** Replicated, app-scoped Data Layer state, with one writer for each path. */
final class WearLink implements DataClient.OnDataChangedListener {
    static final String PHONE = "/rep-reactor/v1/phone";
    static final String WATCH = "/rep-reactor/v1/watch";
    private static final int MAX_PAYLOAD = 14_000;
    private final DataClient client;
    private final String incoming;
    private final String outgoing;
    private final Consumer<String> received;
    private boolean open;
    private boolean sending;
    private String desired;
    private String published;

    WearLink(Context context, boolean watch, Consumer<String> received) {
        client = Wearable.getDataClient(context);
        incoming = watch ? PHONE : WATCH;
        outgoing = watch ? WATCH : PHONE;
        this.received = received;
    }

    void open() {
        if (open) return;
        open = true;
        client.addListener(this);
        refresh();
    }

    void refresh() {
        if (!open) return;
        client.getDataItems().addOnSuccessListener(items -> {
            try {
                for (DataItem item : items) receive(item);
            } finally {
                items.release();
            }
        });
        flush();
    }

    void close() {
        open = false;
        client.removeListener(this);
    }

    void publish(String value) {
        if (value == null || value.length() > MAX_PAYLOAD) return;
        desired = value;
        flush();
    }

    private void flush() {
        if (!open || sending || desired == null || desired.equals(published)) return;
        String payload = desired;
        PutDataMapRequest request = PutDataMapRequest.create(outgoing);
        request.getDataMap().putString("payload", payload);
        sending = true;
        client.putDataItem(request.asPutDataRequest().setUrgent()).addOnCompleteListener(task -> {
            sending = false;
            if (task.isSuccessful()) {
                published = payload;
                flush();
            }
        });
    }

    @Override public void onDataChanged(DataEventBuffer events) {
        for (DataEvent event : events) {
            if (event.getType() == DataEvent.TYPE_CHANGED) receive(event.getDataItem());
        }
    }

    private void receive(DataItem item) {
        if (!open || !incoming.equals(item.getUri().getPath())) return;
        try {
            String payload = DataMapItem.fromDataItem(item).getDataMap().getString("payload");
            if (payload != null && payload.length() <= MAX_PAYLOAD) received.accept(payload);
        } catch (IllegalArgumentException ignored) {
            // The current protocol only accepts DataMap items on its own path.
        }
    }
}
