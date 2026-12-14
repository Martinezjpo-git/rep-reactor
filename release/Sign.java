import java.io.*;
import java.nio.file.*;
import java.util.*;

class Sign {
    public static void main(String[] args) throws Exception {
        boolean windows=File.separatorChar=='\\';
        String home=System.getProperty("user.home");
        var roots=Arrays.asList(System.getenv("ANDROID_BUILD_TOOLS"),System.getenv("ANDROID_SDK_ROOT"),
            System.getenv("ANDROID_HOME"),System.getenv("LOCALAPPDATA")+"/Android/Sdk",
            home+"/Library/Android/sdk",home+"/Android/Sdk",home+"/Android/sdk");
        Path tools=null;
        for(String root:roots) {
            if(root==null||root.isBlank())continue;
            tools=find(Path.of(root));
            if(tools!=null)break;
        }
        if(tools==null){
            System.out.print("Android SDK folder or Build Tools 35+ folder: ");
            String line=new BufferedReader(new InputStreamReader(System.in)).readLine();
            tools=find(Path.of(line.trim().replace("\"","")));
        }
        if(tools==null)throw new IOException("Install Android SDK Build Tools 35.0.0 in Android Studio SDK Manager.");
        System.out.println("Using "+tools);
        var command=new ProcessBuilder(Path.of(System.getProperty("java.home"),"bin",windows?"java.exe":"java").toString(),
            "-cp",tools.resolve("lib/apksigner.jar").toString(),"SignApks.java",tools.toString(),args.length==1?args[0]:"");
        System.exit(command.inheritIO().start().waitFor());
    }
    static Path find(Path path)throws IOException{
        if(Files.isRegularFile(path.resolve("lib/apksigner.jar")))return path;
        Path dir=path.resolve("build-tools");
        if(!Files.isDirectory(dir))return null;
        try(var paths=Files.list(dir)){
            return paths.filter(p->p.getFileName().toString().matches("[0-9]+[.][0-9]+[.][0-9]+"))
                .filter(p->Integer.parseInt(p.getFileName().toString().split("[.]")[0])>=35)
                .filter(p->Files.exists(p.resolve("lib/apksigner.jar"))).max(Comparator.naturalOrder()).orElse(null);
        }
    }
}
