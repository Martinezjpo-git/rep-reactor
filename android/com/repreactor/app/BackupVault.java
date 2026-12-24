package com.repreactor.app;

import java.io.*;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.SecureRandom;
import java.util.Arrays;
import java.util.zip.*;
import javax.crypto.*;
import javax.crypto.spec.*;

/**
 * The encrypted backup file: "RRB1", key-derivation rounds, salt, nonce, then the compressed backup
 * under AES-256-GCM. The header is authenticated too, so a changed file is refused as a whole.
 */
final class BackupVault {
    private static final byte[] MAGIC = "RRB1".getBytes(StandardCharsets.US_ASCII);
    static final int ROUNDS = 600_000, SALT = 16;
    private static final int NONCE = 12, HEADER = 4 + 4 + SALT + NONCE, MAX = 100_000_000;
    private BackupVault() {}

    static byte[] random(int length) {
        byte[] out = new byte[length];
        new SecureRandom().nextBytes(out);
        return out;
    }
    static SecretKey key(char[] passphrase, byte[] salt, int rounds) throws GeneralSecurityException {
        PBEKeySpec spec = new PBEKeySpec(passphrase, salt, rounds, 256);
        try { return new SecretKeySpec(SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).getEncoded(), "AES"); }
        finally { spec.clearPassword(); }
    }

    static byte[] seal(SecretKey key, byte[] salt, int rounds, String text) throws GeneralSecurityException, IOException {
        ByteArrayOutputStream packed = new ByteArrayOutputStream();
        try (GZIPOutputStream zip = new GZIPOutputStream(packed)) { zip.write(text.getBytes(StandardCharsets.UTF_8)); }
        byte[] nonce = random(NONCE);
        byte[] header = ByteBuffer.allocate(HEADER).put(MAGIC).putInt(rounds).put(salt).put(nonce).array();
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.ENCRYPT_MODE, key, new GCMParameterSpec(128, nonce));
        cipher.updateAAD(header);
        byte[] body = cipher.doFinal(packed.toByteArray());
        return ByteBuffer.allocate(HEADER + body.length).put(header).put(body).array();
    }

    static boolean sealed(byte[] file) { return file.length > HEADER && Arrays.equals(Arrays.copyOf(file, 4), MAGIC); }

    /** Throws GeneralSecurityException for a wrong passphrase or a changed file. */
    static String open(char[] passphrase, byte[] file) throws GeneralSecurityException, IOException {
        if (!sealed(file)) throw new IOException("Not an encrypted backup");
        ByteBuffer in = ByteBuffer.wrap(file, 4, HEADER - 4);
        int rounds = in.getInt();
        // A made-up header must not keep the phone busy for hours.
        if (rounds < 1000 || rounds > 5_000_000) throw new IOException("Unknown format");
        byte[] salt = new byte[SALT], nonce = new byte[NONCE];
        in.get(salt).get(nonce);
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.DECRYPT_MODE, key(passphrase, salt, rounds), new GCMParameterSpec(128, nonce));
        cipher.updateAAD(file, 0, HEADER);
        byte[] packed = cipher.doFinal(file, HEADER, file.length - HEADER);
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        try (GZIPInputStream zip = new GZIPInputStream(new ByteArrayInputStream(packed))) {
            byte[] buffer = new byte[8192];
            for (int count; (count = zip.read(buffer)) != -1; ) {
                if (out.size() + count > MAX) throw new IOException("Too large");
                out.write(buffer, 0, count);
            }
        }
        return new String(out.toByteArray(), StandardCharsets.UTF_8);
    }
}
