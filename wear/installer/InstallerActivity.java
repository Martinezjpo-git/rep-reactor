package com.repreactor.watchinstaller;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;

public final class InstallerActivity extends Activity {
    private static final int SAVE_APK=10;
    private boolean portuguese;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        portuguese=getResources().getConfiguration().getLocales().get(0).getLanguage().equals("pt");
        LinearLayout layout=new LinearLayout(this);
        layout.setOrientation(LinearLayout.VERTICAL);
        layout.setGravity(android.view.Gravity.CENTER);
        int pad=Math.round(28*getResources().getDisplayMetrics().density);
        layout.setPadding(pad,pad,pad,pad);
        layout.setBackgroundColor(0xff100c16);
        TextView title=new TextView(this);
        title.setText("Rep Reactor Watch Installer");
        title.setTextSize(24);
        title.setTextColor(0xfffa79d6);
        layout.addView(title);
        TextView help=new TextView(this);
        help.setText(local("Save the enclosed APK, then use your Wear OS installer or wireless ADB to install it on the watch.",
            "Salve o APK incluído e use seu instalador Wear OS ou o ADB sem fio para instalá-lo no relógio."));
        help.setTextColor(0xfffbf0ff);
        help.setPadding(0,pad,0,pad);
        layout.addView(help);
        Button save=new Button(this);
        save.setText(local("Save watch APK","Salvar APK do relógio"));
        save.setOnClickListener(view->startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT)
            .addCategory(Intent.CATEGORY_OPENABLE).setType("application/vnd.android.package-archive")
            .putExtra(Intent.EXTRA_TITLE,"rep-reactor-wear.apk"),SAVE_APK));
        layout.addView(save);
        setContentView(layout);
    }

    @Override protected void onActivityResult(int request,int result,Intent data) {
        super.onActivityResult(request,result,data);
        if(request!=SAVE_APK||result!=RESULT_OK||data==null||data.getData()==null)return;
        new Thread(()->{
            boolean success=false;
            try(InputStream in=getAssets().open("rep-reactor-wear.apk");
                OutputStream out=getContentResolver().openOutputStream(data.getData(),"wt")){
                if(out==null)throw new IOException("No selected output");
                byte[] buffer=new byte[8192];
                int count;
                while((count=in.read(buffer))!=-1)out.write(buffer,0,count);
                success=true;
            }catch(IOException|SecurityException ignored){}
            boolean saved=success;
            runOnUiThread(()->Toast.makeText(this,saved?local("Watch APK saved","APK do relógio salvo"):
                local("Could not save APK","Não foi possível salvar o APK"),Toast.LENGTH_SHORT).show());
        }).start();
    }

    private String local(String en,String pt){return portuguese?pt:en;}
}
