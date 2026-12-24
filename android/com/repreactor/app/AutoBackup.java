package com.repreactor.app;

import android.app.*;
import android.content.*;
import android.net.Uri;
import android.provider.DocumentsContract;
import android.security.keystore.*;
import android.text.InputType;
import android.util.Base64;
import android.view.*;
import android.widget.*;
import java.io.*;
import java.security.KeyStore;
import java.time.LocalDate;
import java.util.concurrent.ExecutorService;
import java.util.function.Consumer;
import javax.crypto.*;
import javax.crypto.spec.*;
import org.json.*;

/**
 * Writes an encrypted backup to a folder the user picked. The passphrase is typed into a native dialog and
 * never stored. The key made from it is stored, encrypted by Android Keystore, so later backups need no typing.
 */
final class AutoBackup {
    static final int FOLDER = 16;
    private static final String ALIAS = "rep-reactor-backup";
    private static final int KEEP = 4, MIN_LENGTH = 10;
    private final Activity activity;
    private final ExecutorService files;
    private final Consumer<String> result;
    private final SharedPreferences prefs;
    private char[] pending;

    AutoBackup(Activity activity, ExecutorService files, Consumer<String> result) {
        this.activity = activity; this.files = files; this.result = result;
        prefs = activity.getSharedPreferences("backup", Context.MODE_PRIVATE);
    }
    private String local(String en, String pt) { return "pt-BR".equals(UiAppearance.settings(activity).getString("language", "en")) ? pt : en; }

    String status() {
        try {
            return new JSONObject().put("on", prefs.contains("folder") && prefs.contains("key"))
                .put("last", prefs.getLong("last", 0)).put("error", prefs.getBoolean("error", false)).toString();
        } catch (JSONException impossible) { return "null"; }
    }

    void setup() {
        EditText first = secret(local("Passphrase", "Senha")), again = secret(local("Type it again", "Digite de novo"));
        AlertDialog dialog = dialog(local("Automatic backup", "Backup automático"),
            local("Choose a passphrase of at least " + MIN_LENGTH + " characters, then a folder. Without the passphrase the backup cannot be opened by anyone, so keep it somewhere safe.",
                "Escolha uma senha com pelo menos " + MIN_LENGTH + " caracteres e depois uma pasta. Sem a senha ninguém consegue abrir o backup, então guarde-a bem."),
            local("Choose folder", "Escolher pasta"), first, again);
        dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(v -> {
            char[] a = text(first), b = text(again);
            if (a.length < MIN_LENGTH) { first.setError(local("At least " + MIN_LENGTH + " characters", "Pelo menos " + MIN_LENGTH + " caracteres")); return; }
            if (!java.util.Arrays.equals(a, b)) { again.setError(local("They do not match", "Não coincidem")); return; }
            pending = a;
            dialog.dismiss();
            try {
                activity.startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE)
                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION), FOLDER);
            } catch (ActivityNotFoundException none) { pending = null; result.accept("failed"); }
        });
    }

    void folder(Uri tree) {
        char[] passphrase = pending;
        pending = null;
        if (tree == null || passphrase == null) return;
        files.execute(() -> {
            try {
                activity.getContentResolver().takePersistableUriPermission(tree, Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
                byte[] salt = BackupVault.random(BackupVault.SALT);
                byte[] key = BackupVault.key(passphrase, salt, BackupVault.ROUNDS).getEncoded();
                Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
                cipher.init(Cipher.ENCRYPT_MODE, guard());
                byte[] wrapped = cipher.doFinal(key);
                java.util.Arrays.fill(key, (byte) 0);
                String old = prefs.getString("folder", "");
                prefs.edit().clear().putString("folder", tree.toString()).putString("salt", encode(salt))
                    .putString("iv", encode(cipher.getIV())).putString("key", encode(wrapped)).commit();
                if (!old.isEmpty() && !old.equals(tree.toString())) release(old);
                result.accept("ready");
            } catch (Exception error) { result.accept("failed"); }
            finally { java.util.Arrays.fill(passphrase, ' '); }
        });
    }
    private void release(String tree) {
        try {
            activity.getContentResolver().releasePersistableUriPermission(Uri.parse(tree), Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
        } catch (SecurityException gone) { /* Already released. */ }
    }
    void off() {
        String tree = prefs.getString("folder", "");
        prefs.edit().clear().apply();
        if (!tree.isEmpty()) release(tree);
        result.accept("off");
    }

    void write(String backup) {
        if (!prefs.contains("key") || !prefs.contains("folder")) return;
        files.execute(() -> {
            try {
                Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
                cipher.init(Cipher.DECRYPT_MODE, guard(), new GCMParameterSpec(128, decode("iv")));
                SecretKey key = new SecretKeySpec(cipher.doFinal(decode("key")), "AES");
                byte[] file = BackupVault.seal(key, decode("salt"), BackupVault.ROUNDS, backup);
                Uri tree = Uri.parse(prefs.getString("folder", ""));
                Uri parent = DocumentsContract.buildDocumentUriUsingTree(tree, DocumentsContract.getTreeDocumentId(tree));
                Uri made = DocumentsContract.createDocument(activity.getContentResolver(), parent, "application/octet-stream", "rep-reactor-" + LocalDate.now() + ".rrbackup");
                if (made == null) throw new IOException("No file");
                try (OutputStream out = activity.getContentResolver().openOutputStream(made, "w")) {
                    if (out == null) throw new IOException("No stream");
                    out.write(file);
                }
                // Older copies go only after the new one is complete, and only files this app made.
                JSONArray made_ = new JSONArray(prefs.getString("files", "[]"));
                made_.put(made.toString());
                while (made_.length() > KEEP) {
                    try { DocumentsContract.deleteDocument(activity.getContentResolver(), Uri.parse(made_.getString(0))); }
                    catch (Exception gone) { /* Moved or deleted by hand. */ }
                    made_.remove(0);
                }
                prefs.edit().putLong("last", System.currentTimeMillis()).putBoolean("error", false).putString("files", made_.toString()).apply();
                result.accept("done");
            } catch (Exception error) {
                prefs.edit().putBoolean("error", true).apply();
                result.accept("failed");
            }
        });
    }

    /** Asks for the passphrase of an encrypted backup and hands over its text. */
    void open(byte[] file, Consumer<String> opened) {
        EditText field = secret(local("Passphrase", "Senha"));
        AlertDialog dialog = dialog(local("Encrypted backup", "Backup criptografado"), local("Enter the passphrase you chose for it.", "Digite a senha escolhida para ele."), local("Open", "Abrir"), field);
        Button button = dialog.getButton(AlertDialog.BUTTON_POSITIVE);
        button.setOnClickListener(v -> {
            char[] passphrase = text(field);
            button.setEnabled(false);
            files.execute(() -> {
                String text = null;
                try { text = BackupVault.open(passphrase, file); }
                catch (Exception wrong) { /* Reported below. */ }
                String found = text;
                activity.runOnUiThread(() -> {
                    button.setEnabled(true);
                    if (found == null) { field.setError(local("Wrong passphrase, or the file was changed", "Senha errada, ou o arquivo foi alterado")); return; }
                    dialog.dismiss();
                    opened.accept(found);
                });
            });
        });
    }

    private AlertDialog dialog(String title, String message, String action, EditText... inputs) {
        LinearLayout box = new LinearLayout(activity);
        box.setOrientation(LinearLayout.VERTICAL);
        int pad = Math.round(20 * activity.getResources().getDisplayMetrics().density);
        box.setPadding(pad, 0, pad, 0);
        for (EditText input : inputs) box.addView(input);
        AlertDialog dialog = new AlertDialog.Builder(activity).setTitle(title).setMessage(message).setView(box)
            .setNegativeButton(android.R.string.cancel, null).setPositiveButton(action, null).create();
        dialog.getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        dialog.show();
        return dialog;
    }
    private EditText secret(String hint) {
        EditText input = new EditText(activity);
        input.setHint(hint);
        input.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_PASSWORD);
        input.setSaveEnabled(false);
        return input;
    }
    private static char[] text(EditText input) {
        char[] out = new char[input.length()];
        input.getText().getChars(0, out.length, out, 0);
        return out;
    }
    private static SecretKey guard() throws Exception {
        KeyStore store = KeyStore.getInstance("AndroidKeyStore");
        store.load(null);
        if (store.containsAlias(ALIAS)) return (SecretKey) store.getKey(ALIAS, null);
        KeyGenerator generator = KeyGenerator.getInstance("AES", "AndroidKeyStore");
        generator.init(new KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build());
        return generator.generateKey();
    }
    private static String encode(byte[] data) { return Base64.encodeToString(data, Base64.NO_WRAP); }
    private byte[] decode(String key) { return Base64.decode(prefs.getString(key, ""), Base64.NO_WRAP); }
}
