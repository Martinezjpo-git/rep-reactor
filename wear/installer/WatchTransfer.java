package com.repreactor.watchinstaller;

import android.content.Context;
import android.content.SharedPreferences;
import android.util.Base64;
import io.github.muntashirakon.adb.AbsAdbConnectionManager;
import io.github.muntashirakon.adb.AdbStream;
import java.io.*;
import java.math.BigInteger;
import java.nio.charset.StandardCharsets;
import java.security.*;
import java.security.cert.Certificate;
import java.security.cert.CertificateFactory;
import java.security.spec.PKCS8EncodedKeySpec;
import java.util.Date;
import java.util.concurrent.TimeUnit;
import java.util.function.IntConsumer;
import javax.security.auth.x500.X500Principal;
import org.bouncycastle.x509.X509V3CertificateGenerator;

/** Talks to the watch. The key is kept, so a watch that was paired once only needs its code again if it forgets this phone. */
final class WatchTransfer extends AbsAdbConnectionManager {
    static final String PACKAGE="com.repreactor.app";
    /** Why the watch refused the app, as Android names it. */
    static final class Refused extends IOException{
        Refused(String reason){super(reason);}
        boolean otherKey(){return getMessage().contains("UPDATE_INCOMPATIBLE");}
        boolean newer(){return getMessage().contains("VERSION_DOWNGRADE");}
        boolean space(){return getMessage().contains("INSUFFICIENT_STORAGE");}
    }
    private final PrivateKey key;
    private final Certificate certificate;

    WatchTransfer(Context context) throws Exception {
        SharedPreferences store=context.getSharedPreferences("identity",Context.MODE_PRIVATE);
        String savedKey=store.getString("key",""),savedCert=store.getString("certificate","");
        if(savedKey.isEmpty()||savedCert.isEmpty()){
            KeyPairGenerator generator=KeyPairGenerator.getInstance("RSA");
            generator.initialize(2048);
            KeyPair pair=generator.generateKeyPair();
            key=pair.getPrivate();
            certificate=certify(pair);
            store.edit().putString("key",Base64.encodeToString(key.getEncoded(),Base64.NO_WRAP))
                .putString("certificate",Base64.encodeToString(certificate.getEncoded(),Base64.NO_WRAP)).commit();
        }else{
            key=KeyFactory.getInstance("RSA").generatePrivate(new PKCS8EncodedKeySpec(Base64.decode(savedKey,Base64.NO_WRAP)));
            certificate=CertificateFactory.getInstance("X.509").generateCertificate(new ByteArrayInputStream(Base64.decode(savedCert,Base64.NO_WRAP)));
        }
        setApi(35);
        setTimeout(20,TimeUnit.SECONDS);
    }
    @SuppressWarnings("deprecation")
    private static Certificate certify(KeyPair pair) throws Exception {
        X509V3CertificateGenerator cert=new X509V3CertificateGenerator();
        X500Principal owner=new X500Principal("CN=Rep Reactor Watch Installer");
        long now=System.currentTimeMillis(),day=86400000L;
        cert.setSerialNumber(BigInteger.valueOf(now));
        cert.setIssuerDN(owner);
        cert.setSubjectDN(owner);
        cert.setNotBefore(new Date(now-day));
        cert.setNotAfter(new Date(now+3650*day));
        cert.setPublicKey(pair.getPublic());
        cert.setSignatureAlgorithm("SHA256WithRSA");
        return cert.generate(pair.getPrivate());
    }

    @Override protected PrivateKey getPrivateKey(){return key;}
    @Override protected Certificate getCertificate(){return certificate;}
    @Override protected String getDeviceName(){return "RepReactorInstaller";}

    private static String result(AdbStream stream) throws IOException {
        byte[] buffer=new byte[1024];
        int n=stream.read(buffer,0,buffer.length);
        return n>0?new String(buffer,0,n,StandardCharsets.UTF_8).trim():"";
    }
    private String shell(String command) throws Exception {
        try(AdbStream stream=openStream("shell:"+command)){return result(stream);}
    }

    boolean isWatch() throws Exception {return "true".equals(shell("pm has-feature android.hardware.type.watch"));}
    void remove() throws Exception {shell("pm uninstall "+PACKAGE);}

    void install(byte[] apk,IntConsumer percent) throws Exception {
        try(AdbStream stream=openStream("exec:cmd package install -r -S "+apk.length)){
            for(int offset=0;offset<apk.length;offset+=32768){
                stream.write(apk,offset,Math.min(32768,apk.length-offset));
                percent.accept((int)(100L*Math.min(apk.length,offset+32768)/apk.length));
            }
            stream.flush();
            String answer=result(stream);
            if(!answer.startsWith("Success"))throw new Refused(answer);
        }
    }
    /** Grants what the watch app would ask for, then opens it. Each line may fail on some versions of Wear OS. */
    void finish(boolean grant) throws Exception {
        StringBuilder script=new StringBuilder();
        if(grant)for(String permission:new String[]{"android.permission.BODY_SENSORS","android.permission.health.READ_HEART_RATE","android.permission.POST_NOTIFICATIONS"})
            script.append("pm grant ").append(PACKAGE).append(' ').append(permission).append(" >/dev/null 2>&1; ");
        shell(script+"am start -n "+PACKAGE+"/.WatchActivity >/dev/null 2>&1; echo done");
    }
}
