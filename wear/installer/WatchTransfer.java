package com.repreactor.watchinstaller;

import io.github.muntashirakon.adb.AbsAdbConnectionManager;
import io.github.muntashirakon.adb.AdbStream;
import java.io.*;
import java.security.*;
import java.security.cert.Certificate;
import java.math.BigInteger;
import java.util.Date;
import java.util.concurrent.TimeUnit;
import javax.security.auth.x500.X500Principal;
import org.bouncycastle.x509.X509V3CertificateGenerator;

/** An ephemeral identity for a single user-approved watch installation. */
final class WatchTransfer extends AbsAdbConnectionManager {
    private final PrivateKey key;
    private final Certificate certificate;

    WatchTransfer() throws Exception {
        KeyPairGenerator generator=KeyPairGenerator.getInstance("RSA");
        generator.initialize(2048);
        KeyPair pair=generator.generateKeyPair();
        key=pair.getPrivate();
        X509V3CertificateGenerator cert=new X509V3CertificateGenerator();
        X500Principal owner=new X500Principal("CN=Rep Reactor Watch Installer");
        cert.setSerialNumber(BigInteger.valueOf(System.currentTimeMillis()));
        cert.setIssuerDN(owner);
        cert.setSubjectDN(owner);
        cert.setNotBefore(new Date(System.currentTimeMillis()-86400000L));
        cert.setNotAfter(new Date(System.currentTimeMillis()+86400000L));
        cert.setPublicKey(pair.getPublic());
        cert.setSignatureAlgorithm("SHA256WithRSA");
        certificate=cert.generate(key);
        setApi(35);
        setTimeout(20,TimeUnit.SECONDS);
    }

    protected PrivateKey getPrivateKey(){return key;}
    protected Certificate getCertificate(){return certificate;}
    protected String getDeviceName(){return "RepReactorInstaller";}

    private String result(AdbStream stream) throws IOException {
        byte[] buffer=new byte[1024];
        int n=stream.read(buffer,0,buffer.length);
        return n>0?new String(buffer,0,n,java.nio.charset.StandardCharsets.UTF_8).trim():"";
    }

    void install(byte[] apk) throws Exception {
        try(AdbStream check=openStream("shell:pm has-feature android.hardware.type.watch")){
            if(!"true".equals(result(check)))throw new IOException("Wear OS required");
        }
        try(AdbStream stream=openStream("exec:cmd package install -r -S "+apk.length)){
            for(int offset=0;offset<apk.length;offset+=32768)
                stream.write(apk,offset,Math.min(32768,apk.length-offset));
            stream.flush();
            if(!result(stream).startsWith("Success"))throw new IOException("Package manager declined");
        }
    }
}
