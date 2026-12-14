package com.repreactor.watchinstaller;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;
import android.widget.*;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;

public final class InstallerActivity extends Activity {
    private static final int SAVE_APK=10;
    private boolean portuguese;
    private WatchTransfer transfer;
    private String address;
    private TextView status;
    private Button pair,install;
    private EditText ip,pairPort,code,port;

    private EditText field(LinearLayout layout,String hint,int type) {
        EditText input=new EditText(this);
        input.setHint(hint);
        input.setInputType(type);
        input.setSingleLine();
        input.setSaveEnabled(false);
        layout.addView(input);
        return input;
    }

    private void runStep(boolean pairing) {
        String host=pairing?ip.getText().toString().trim():address;
        String pin=code.getText().toString().trim();
        int number;
        try {
            number=Integer.parseInt((pairing?pairPort:port).getText().toString().trim());
            if(number<=0||number>65535||host==null||!android.util.Patterns.IP_ADDRESS.matcher(host).matches()
                ||!java.net.InetAddress.getByName(host).isSiteLocalAddress()||pairing&&!pin.matches("[0-9]{6}"))
                throw new IllegalArgumentException();
        } catch(Exception e) {
            status.setText(local("Check the local watch IP, port and pairing code.","Confira o IP local, a porta e o código."));
            return;
        }
        pair.setEnabled(false);
        install.setEnabled(false);
        code.setText("");
        status.setText(pairing?local("Pairing…","Pareando…"):local("Installing on watch…","Instalando no relógio…"));
        new Thread(()->{
            boolean success=false;
            try {
                if(pairing){
                    if(transfer!=null)transfer.close();
                    transfer=new WatchTransfer();
                    success=transfer.pair(host,number,pin);
                    if(success)address=host;
                }else{
                    if(!transfer.connect(host,number))throw new IOException();
                    try(InputStream input=getAssets().open("rep-reactor-wear.apk")){
                        java.io.ByteArrayOutputStream bytes=new java.io.ByteArrayOutputStream();
                        byte[] block=new byte[32768];
                        int n;
                        while((n=input.read(block))>0)bytes.write(block,0,n);
                        transfer.install(bytes.toByteArray());
                        success=true;
                    }
                }
            } catch(Exception|LinkageError ignored) {
                success=false;
            } finally {
                if(!pairing&&transfer!=null)try{transfer.disconnect();}catch(IOException ignored){}
            }
            boolean ok=success;
            runOnUiThread(()->{
                if(isDestroyed())return;
                pair.setEnabled(true);
                install.setEnabled(pairing?ok:!ok);
                status.setText(pairing?
                    (ok?local("Paired. Enter the main wireless debugging port below.","Pareado. Digite a porta principal da depuração sem fio abaixo."):
                        local("Pairing failed. Open a fresh code on the watch and retry.","Falha no pareamento. Gere outro código e tente novamente.")):
                    (ok?local("Installed. Turn off wireless debugging and open Rep Reactor Watch.","Instalado. Desative a depuração sem fio e abra o Rep Reactor Watch."):
                        local("Check the connection port and watch confirmation. You can also export the APK.","Verifique a porta de conexão e a confirmação no relógio. Você também pode exportar o APK.")));
            });
        }).start();
    }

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
        help.setText(local("Connect both devices to the same trusted Wi-Fi. On your watch open Developer options → Wireless debugging → Pair with code. Use that IP, pairing port and code here. After pairing, use the different port on the main debugging screen. Turn debugging off when done.",
            "Use a mesma rede Wi-Fi confiável. No relógio, abra Opções do desenvolvedor → Depuração sem fio → Parear com código. Digite o IP, a porta de pareamento e o código. Depois use a outra porta da tela principal. Desative a depuração ao terminar."));
        help.setTextColor(0xfffbf0ff);
        help.setPadding(0,pad,0,pad);
        layout.addView(help);
        ip=field(layout,local("Watch IP","IP do relógio"),17);
        pairPort=field(layout,local("Pairing port","Porta de pareamento"),2);
        code=field(layout,local("Six-digit code","Código de seis dígitos"),18);
        pair=new Button(this);
        pair.setText(local("1 · Pair watch","1 · Parear relógio"));
        pair.setOnClickListener(v->runStep(true));
        layout.addView(pair);
        status=new TextView(this);
        status.setTextColor(0xff72e7ec);
        layout.addView(status);
        port=field(layout,local("Connection port","Porta de conexão"),2);
        install=new Button(this);
        install.setText(local("2 · Install on paired watch","2 · Instalar no relógio pareado"));
        install.setEnabled(false);
        install.setOnClickListener(v->runStep(false));
        layout.addView(install);
        Button save=new Button(this);
        save.setText(local("Save watch APK","Salvar APK do relógio"));
        save.setOnClickListener(view->startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT)
            .addCategory(Intent.CATEGORY_OPENABLE).setType("application/vnd.android.package-archive")
            .putExtra(Intent.EXTRA_TITLE,"rep-reactor-wear.apk"),SAVE_APK));
        layout.addView(save);
        ScrollView scroll=new ScrollView(this);
        scroll.addView(layout);
        setContentView(scroll);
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
