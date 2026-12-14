import com.android.apksig.*;
import java.io.*;
import java.nio.file.*;
import java.security.*;
import java.security.cert.X509Certificate;
import java.util.*;
import java.util.zip.*;

class SignApks {
    static final String ORIGINAL="ccc684cb6f9859a93ba00f5893fb429ab0410e4a0543b89d44c188ed99aa7e49";
    static final String ASSET="assets/rep-reactor-wear.apk";
    static String digest(X509Certificate cert,String algorithm)throws Exception{
        return HexFormat.of().formatHex(MessageDigest.getInstance(algorithm).digest(cert.getEncoded()));
    }
    static void sign(Path input,Path output,ApkSigner.SignerConfig signer,X509Certificate cert)throws Exception{
        new ApkSigner.Builder(List.of(signer)).setInputApk(input.toFile()).setOutputApk(output.toFile())
            .setV1SigningEnabled(false).setV2SigningEnabled(true).setV3SigningEnabled(true).setV4SigningEnabled(false).build().sign();
        var result=new ApkVerifier.Builder(output.toFile()).build().verify();
        if(!result.isVerified()||!result.getSignerCertificates().equals(List.of(cert)))
            throw new GeneralSecurityException("Signature verification failed for "+output);
        System.out.println("Verified "+output);
    }
    static void bundle(String name, Path folder, PrivateKey key, X509Certificate cert)throws Exception{
        var chain=java.security.cert.CertificateFactory.getInstance("X.509").generateCertPath(List.of(cert));
        var signer=new jdk.security.jarsigner.JarSigner.Builder(key,chain)
            .digestAlgorithm("SHA-256").signatureAlgorithm("SHA256withRSA").build();
        Path target=folder.resolve("rep-reactor-"+name+".aab");
        try(var input=new ZipFile(name+".aab");var out=Files.newOutputStream(target,StandardOpenOption.CREATE_NEW)){
            signer.sign(input,out);
        }
        try(var jar=new java.util.jar.JarFile(target.toFile(),true)){
            for(var entry:Collections.list(jar.entries())){
                if(entry.isDirectory()||entry.getName().startsWith("META-INF/"))continue;
                try(var in=jar.getInputStream(entry)){in.transferTo(OutputStream.nullOutputStream());}
                if(!Arrays.equals(entry.getCertificates(),new java.security.cert.Certificate[]{cert}))
                    throw new GeneralSecurityException("Unverified bundle entry "+entry.getName());
            }
        }
        System.out.println("Verified "+target);
    }
    static void pack(Path watch,Path dest)throws Exception{
        try(var base=new ZipFile("installer-base.zip");var out=new ZipOutputStream(Files.newOutputStream(dest))){
            for(var entry:Collections.list(base.entries())){
                var copy=new ZipEntry(entry.getName());
                if(entry.getMethod()==ZipEntry.STORED){
                    copy.setMethod(ZipEntry.STORED);
                    copy.setSize(entry.getSize());
                    copy.setCrc(entry.getCrc());
                }
                out.putNextEntry(copy);
                try(var in=base.getInputStream(entry)){in.transferTo(out);}
                out.closeEntry();
            }
            out.putNextEntry(new ZipEntry(ASSET));
            Files.copy(watch,out);
            out.closeEntry();
        }
    }
    public static void main(String[] args)throws Exception{
        Console c=System.console();
        if(c==null)throw new IOException("Open a terminal in the extracted folder and run java Sign.java");
        for(String line:Files.readAllLines(Path.of("SHA256SUMS"))){
            String[] parts=line.split("  ",2);
            byte[] bytes=Files.readAllBytes(Path.of(parts[1]));
            String hash=HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes));
            if(!hash.equals(parts[0]))throw new IOException("Changed file: "+parts[1]);
        }
        boolean play=args.length>1 && "play".equals(args[1]);
        String path=c.readLine("Keystore file (.jks, .p12 or .keystore): ").trim().replace("\"","");
        char[] password=c.readPassword("Keystore password: ");
        try{
            KeyStore store=KeyStore.getInstance(new File(path),password);
            var aliases=new ArrayList<String>();
            for(String name:Collections.list(store.aliases()))if(store.entryInstanceOf(name,KeyStore.PrivateKeyEntry.class))aliases.add(name);
            if(aliases.isEmpty())throw new IOException("No private signing keys found.");
            String alias=aliases.size()==1?aliases.get(0):c.readLine("Choose key alias %s: ",aliases);
            if(!aliases.contains(alias))throw new IOException("Unknown alias.");
            X509Certificate cert=(X509Certificate)store.getCertificate(alias);
            String actual=digest(cert,"SHA-256");
            c.printf("Alias %s%nCertificate SHA-256 %s%n",alias,actual);
            boolean matches=ORIGINAL.equals(actual);
            if(play){
                cert.checkValidity();
                if(!(cert.getPublicKey() instanceof java.security.interfaces.RSAPublicKey rsa)||rsa.getModulus().bitLength()<2048)throw new GeneralSecurityException("Use an RSA upload key of at least 2048 bits.");
            }else if(!matches){
                c.printf("Different signing key. These APKs cannot update the archived production installation. Back up before changing installations.%n");
                if(!"NEW KEY".equals(c.readLine("Press Enter to stop or type NEW KEY to sign for a fresh installation: ")))return;
            }else c.printf("Matches the archived Rep Reactor 1.0.1 and 1.5.0 signing key.%n");
            PrivateKey key;
            try{key=(PrivateKey)store.getKey(alias,password);}
            catch(UnrecoverableKeyException ex){
                char[] separate=c.readPassword("Separate key password: ");
                try{key=(PrivateKey)store.getKey(alias,separate);}finally{Arrays.fill(separate,'\0');}
            }
            if(play){
                var dest=Files.createTempDirectory(Path.of("."),"play-upload-");
                bundle("phone",dest,key,cert);
                bundle("watch",dest,key,cert);
                Files.writeString(dest.resolve("upload.pem"),"-----BEGIN CERTIFICATE-----\n"+Base64.getMimeEncoder(64,new byte[]{10}).encodeToString(cert.getEncoded())+"\n-----END CERTIFICATE-----\n");
                c.printf("Use the Play app signing certificate for OAuth. Upload folder %s%n",dest.toAbsolutePath());
                return;
            }
            var signer=new ApkSigner.SignerConfig.Builder("REACTOR",key,List.of(cert)).build();
            var folder=Files.createTempDirectory(Path.of("."),matches?"signed-update-":"signed-new-key-");
            var watch=folder.resolve("rep-reactor-watch.apk");
            var installer=folder.resolve("rep-reactor-installer.apk");
            sign(Path.of("phone.apk"),folder.resolve("rep-reactor-phone.apk"),signer,cert);
            sign(Path.of("watch.apk"),watch,signer,cert);
            Path raw=folder.resolve("installer.tmp"),aligned=folder.resolve("aligned.tmp");
            try{
                pack(watch,raw);
                Path tool=Path.of(args[0],File.separatorChar=='\\'?"zipalign.exe":"zipalign");
                if(new ProcessBuilder(tool.toString(),"-p","4",raw.toString(),aligned.toString()).inheritIO().start().waitFor()!=0)
                    throw new IOException("zipalign failed");
                sign(aligned,installer,signer,cert);
            }finally{Files.deleteIfExists(raw);Files.deleteIfExists(aligned);}
            try(var apk=new ZipFile(installer.toFile());var in=apk.getInputStream(apk.getEntry(ASSET))){
                if(!Arrays.equals(in.readAllBytes(),Files.readAllBytes(watch)))throw new IOException("Embedded watch mismatch");
            }
            String sha1=HexFormat.ofDelimiter(":").withUpperCase().formatHex(MessageDigest.getInstance("SHA-1").digest(cert.getEncoded()));
            String details="Android OAuth package: com.repreactor.app\nSHA-1: "+sha1+"\nSHA-256: "+actual+"\n";
            Files.writeString(folder.resolve("certificate.txt"),details);
            c.printf("Verified embedded watch. Finished in %s%n%s",folder.toAbsolutePath(),details);
        }finally{Arrays.fill(password,'\0');}
    }
}
