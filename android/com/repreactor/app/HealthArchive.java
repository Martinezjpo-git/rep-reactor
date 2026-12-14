package com.repreactor.app;

import android.content.Context;
import android.util.AtomicFile;
import java.io.*;
import java.nio.charset.StandardCharsets;

/** Health history is separate from the much smaller WebView workout draft. */
final class HealthArchive {
    static synchronized String read(Context c,String name){
        AtomicFile file=new AtomicFile(new File(c.getFilesDir(),name));
        try{return new String(file.readFully(),StandardCharsets.UTF_8);}
        catch(FileNotFoundException e){return "";}
        catch(IOException e){return "error";}
    }
    static synchronized boolean write(Context c,String name,String text){
        AtomicFile file=new AtomicFile(new File(c.getFilesDir(),name));
        FileOutputStream stream=null;
        try{
            stream=file.startWrite();
            stream.write(text.getBytes(StandardCharsets.UTF_8));
            file.finishWrite(stream);
            return true;
        }catch(IOException e){file.failWrite(stream);return false;}
    }
}
