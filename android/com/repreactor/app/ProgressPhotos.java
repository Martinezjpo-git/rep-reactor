package com.repreactor.app;

import android.app.Activity;
import android.content.*;
import android.graphics.*;
import android.net.Uri;
import android.os.Build;
import android.provider.MediaStore;
import java.io.*;
import java.time.LocalDate;
import java.util.concurrent.ExecutorService;
import java.util.regex.Pattern;
import org.json.JSONArray;

/**
 * Progress photos in the app's private storage. Each picture is drawn again at a smaller size, which also
 * drops its location and other hidden details. Names are checked before any file is touched.
 */
final class ProgressPhotos {
    static final int TAKE = 17, PICK = 18, SAVE = 19;
    static final Pattern NAME = Pattern.compile("\\d{4}-\\d\\d-\\d\\d-(front|side|back)-[a-z0-9]{6,12}\\.jpg");
    private static final int LONG_SIDE = 1600;
    private final Activity activity;
    private final ExecutorService files;
    private final Runnable changed;
    private final java.util.function.Consumer<String> message;
    private String pose = "front", saving = "";

    ProgressPhotos(Activity activity, ExecutorService files, Runnable changed, java.util.function.Consumer<String> message) {
        this.activity = activity; this.files = files; this.changed = changed; this.message = message;
    }
    private static File folder(Context c) { return new File(c.getFilesDir(), "photos"); }
    private File shot() { return new File(new File(activity.getCacheDir(), "camera"), "shot.jpg"); }

    String state() { return pose + "|" + saving; }
    void state(String text) {
        String[] parts = text == null ? new String[0] : text.split("\\|", -1);
        if (parts.length == 2) { pose = pose(parts[0]); saving = NAME.matcher(parts[1]).matches() ? parts[1] : ""; }
    }
    private static String pose(String value) { return "side".equals(value) || "back".equals(value) ? value : "front"; }

    /** The picture for the page, or null. */
    static InputStream read(Context c, String name) throws IOException {
        return NAME.matcher(name).matches() ? new FileInputStream(new File(folder(c), name)) : null;
    }
    String list() {
        JSONArray out = new JSONArray();
        String[] names = folder(activity).list();
        if (names != null) for (String name : names) if (NAME.matcher(name).matches()) out.put(name);
        return out.toString();
    }
    void delete(String name) { if (name != null && NAME.matcher(name).matches()) new File(folder(activity), name).delete(); }

    void add(String wanted, boolean camera) {
        pose = pose(wanted);
        try {
            if (camera) {
                File target = shot();
                target.getParentFile().mkdirs();
                Uri uri = androidx.core.content.FileProvider.getUriForFile(activity, activity.getPackageName() + ".fileprovider", target);
                activity.startActivityForResult(new Intent(MediaStore.ACTION_IMAGE_CAPTURE).putExtra(MediaStore.EXTRA_OUTPUT, uri)
                    .addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION), TAKE);
            } else activity.startActivityForResult(Build.VERSION.SDK_INT >= 33 ? new Intent(MediaStore.ACTION_PICK_IMAGES)
                : new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("image/*"), PICK);
        } catch (ActivityNotFoundException | SecurityException none) { message.accept("No app can do that on this phone."); }
    }
    void taken(boolean ok) {
        File shot = shot();
        if (ok && shot.length() > 0) keep(Uri.fromFile(shot), shot);
        else shot.delete();
    }
    void picked(Uri uri) { if (uri != null && "content".equals(uri.getScheme())) keep(uri, null); }

    private void keep(Uri source, File temporary) {
        String name = LocalDate.now() + "-" + pose + "-" + Long.toString(System.currentTimeMillis(), 36) + ".jpg";
        files.execute(() -> {
            File target = new File(folder(activity), name);
            try {
                Bitmap picture = decode(source, temporary);
                target.getParentFile().mkdirs();
                try (OutputStream out = new FileOutputStream(target)) {
                    if (!picture.compress(Bitmap.CompressFormat.JPEG, 86, out)) throw new IOException("Not written");
                }
                changed.run();
            } catch (IOException | RuntimeException | OutOfMemoryError error) {
                target.delete();
                message.accept("Could not read that picture.");
            } finally { if (temporary != null) temporary.delete(); }
        });
    }
    private InputStream stream(Uri source, File file) throws IOException {
        InputStream in = file != null ? new FileInputStream(file) : activity.getContentResolver().openInputStream(source);
        if (in == null) throw new IOException("No picture");
        return in;
    }
    private Bitmap decode(Uri source, File file) throws IOException {
        if (Build.VERSION.SDK_INT >= 28) {
            ImageDecoder.Source from = file != null ? ImageDecoder.createSource(file) : ImageDecoder.createSource(activity.getContentResolver(), source);
            return ImageDecoder.decodeBitmap(from, (decoder, info, ignored) -> {
                int w = info.getSize().getWidth(), h = info.getSize().getHeight();
                float scale = Math.min(1, LONG_SIDE / (float) Math.max(w, h));
                decoder.setTargetSize(Math.max(1, Math.round(w * scale)), Math.max(1, Math.round(h * scale)));
                decoder.setAllocator(ImageDecoder.ALLOCATOR_SOFTWARE);
            });
        }
        BitmapFactory.Options size = new BitmapFactory.Options();
        size.inJustDecodeBounds = true;
        try (InputStream in = stream(source, file)) { BitmapFactory.decodeStream(in, null, size); }
        BitmapFactory.Options options = new BitmapFactory.Options();
        options.inSampleSize = Math.max(1, Integer.highestOneBit(Math.max(1, Math.max(size.outWidth, size.outHeight) / LONG_SIDE)));
        Bitmap picture;
        int turn;
        try (InputStream in = stream(source, file)) { picture = BitmapFactory.decodeStream(in, null, options); }
        if (picture == null) throw new IOException("Not a picture");
        try (InputStream in = stream(source, file)) {
            int way = new android.media.ExifInterface(in).getAttributeInt(android.media.ExifInterface.TAG_ORIENTATION, 1);
            turn = way == 6 ? 90 : way == 3 ? 180 : way == 8 ? 270 : 0;
        }
        if (turn == 0) return picture;
        Matrix matrix = new Matrix();
        matrix.postRotate(turn);
        return Bitmap.createBitmap(picture, 0, 0, picture.getWidth(), picture.getHeight(), matrix, true);
    }

    void save(String name) {
        if (name == null || !NAME.matcher(name).matches()) return;
        saving = name;
        try {
            activity.startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                .setType("image/jpeg").putExtra(Intent.EXTRA_TITLE, "rep-reactor-" + name), SAVE);
        } catch (ActivityNotFoundException none) { message.accept("No document picker is available."); }
    }
    void saved(Uri target) {
        String name = saving;
        saving = "";
        if (target == null || !NAME.matcher(name).matches()) return;
        files.execute(() -> {
            try (InputStream in = read(activity, name); OutputStream out = activity.getContentResolver().openOutputStream(target, "w")) {
                if (in == null || out == null) throw new IOException("No stream");
                byte[] buffer = new byte[8192];
                for (int count; (count = in.read(buffer)) != -1; ) out.write(buffer, 0, count);
                message.accept("Export saved.");
            } catch (IOException | SecurityException error) { message.accept("Could not save the export."); }
        });
    }
}
