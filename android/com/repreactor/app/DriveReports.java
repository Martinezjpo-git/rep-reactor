package com.repreactor.app;

import android.app.Activity;
import android.content.Intent;
import android.util.Base64;
import com.google.android.gms.auth.api.identity.*;
import com.google.android.gms.common.api.Scope;
import java.io.*;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.concurrent.Executor;
import java.util.function.Consumer;
import javax.net.ssl.HttpsURLConnection;
import org.json.JSONObject;

/** User-initiated Drive import of a workbook. No mailbox or existing-file access. */
final class DriveReports {
    static final int AUTHORIZE=52;
    static final String XLSX="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
    private final Activity activity;
    private final Executor worker;
    private final Consumer<String> status;
    private String pending,title;

    DriveReports(Activity activity, Executor worker, Consumer<String> status) {
        this.activity=activity;
        this.worker=worker;
        this.status=status;
    }

    void start(String title,String workbook) {
        if(pending!=null)return;
        this.title=title;
        pending=workbook;
        try {
            AuthorizationRequest request=AuthorizationRequest.builder()
                .setRequestedScopes(Collections.singletonList(new Scope("https://www.googleapis.com/auth/drive.file"))).build();
            Identity.getAuthorizationClient(activity).authorize(request)
                .addOnSuccessListener(activity,result->{
                    if(!result.hasResolution()){upload(result);return;}
                    try {
                        activity.startIntentSenderForResult(result.getPendingIntent().getIntentSender(),AUTHORIZE,null,0,0,0);
                    }catch(Exception error){failed();}
                }).addOnFailureListener(activity,error->failed());
        }catch(RuntimeException|LinkageError e){failed();}
    }

    void finish(Intent data){
        if(pending==null||data==null){failed();return;}
        try{upload(Identity.getAuthorizationClient(activity).getAuthorizationResultFromIntent(data));}
        catch(Exception error){failed();}
    }
    private void failed(){pending=null;status.accept("auth");}

    private void upload(AuthorizationResult result){
        String token=result.getAccessToken(),file=pending,name=title;
        if(token==null||file==null){failed();return;}
        pending=null;
        worker.execute(()->{
            HttpsURLConnection api=null;
            try {
                api=(HttpsURLConnection)new URL("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id").openConnection();
                api.setRequestMethod("POST");
                api.setDoOutput(true);
                api.setInstanceFollowRedirects(false);
                api.setConnectTimeout(15000);
                api.setReadTimeout(90000);
                api.setRequestProperty("Authorization","Bearer "+token);
                String boundary=java.util.UUID.randomUUID().toString();
                api.setRequestProperty("Content-Type","multipart/related; boundary="+boundary);
                JSONObject metadata=new JSONObject().put("name",name).put("mimeType","application/vnd.google-apps.spreadsheet");
                byte[] start=("--"+boundary+"\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n"+metadata+
                    "\r\n--"+boundary+"\r\nContent-Type: "+XLSX+"\r\n\r\n").getBytes(StandardCharsets.UTF_8);
                byte[] end=("\r\n--"+boundary+"--\r\n").getBytes(StandardCharsets.US_ASCII);
                byte[] bytes=Base64.decode(file,Base64.DEFAULT);
                api.setFixedLengthStreamingMode(start.length+bytes.length+end.length);
                try(OutputStream out=api.getOutputStream()){out.write(start);out.write(bytes);out.write(end);}
                if(api.getResponseCode()/100!=2){status.accept("upload");return;}
                try(BufferedReader in=new BufferedReader(new InputStreamReader(api.getInputStream(),StandardCharsets.UTF_8))){
                    StringBuilder body=new StringBuilder();String line;
                    while((line=in.readLine())!=null)body.append(line);
                    status.accept(new JSONObject(body.toString()).getString("id"));
                }
            }catch(Exception error){status.accept("upload");}
            finally{if(api!=null)api.disconnect();}
        });
    }
}
