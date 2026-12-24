package com.repreactor.watchinstaller;

import android.app.Activity;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.text.*;
import android.view.*;
import android.view.inputmethod.InputMethodManager;
import android.widget.*;
import io.github.muntashirakon.adb.AdbPairingRequiredException;
import java.io.*;
import java.util.concurrent.*;

/** Finds the watch, asks for its six-digit code once, then installs and opens the watch app. */
public final class InstallerActivity extends Activity {
    private static final int SAVE_APK=10;
    private static final int BG=0xff100c16,CARD=0xff1f162b,LINE=0xff3d2a54,WHITE=0xfffbf0ff,MUTED=0xffb9a7c7,PINK=0xffff77d6,CYAN=0xff72e7ec,GREEN=0xff92f2c3,RED=0xffff9aaf,INK=0xff210c27;
    private final ExecutorService worker=Executors.newSingleThreadExecutor();
    private boolean portuguese,busy,installed,needsCode,replace;
    private WatchFinder finder;
    private WatchTransfer transfer;
    private SharedPreferences store;
    private TextView found,status;
    private LinearLayout codeCard,manual;
    private EditText code,ip,pairPort,port;
    private CheckBox grant;
    private ProgressBar progress;
    private Button install;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        portuguese=getResources().getConfiguration().getLocales().get(0).getLanguage().equals("pt");
        store=getSharedPreferences("installer",MODE_PRIVATE);
        needsCode=!store.getBoolean("paired",false);
        finder=new WatchFinder(this,this::render);
        build();
        render();
    }
    @Override protected void onStart(){super.onStart();finder.start();render();}
    @Override protected void onStop(){if(!busy)finder.stop();super.onStop();}
    @Override protected void onDestroy(){finder.stop();worker.shutdown();super.onDestroy();}

    private void build(){
        int pad=dp(20);
        LinearLayout page=new LinearLayout(this);
        page.setOrientation(LinearLayout.VERTICAL);
        page.setPadding(pad,pad,pad,pad);
        text(page,local("Rep Reactor on your watch","Rep Reactor no relógio"),26,WHITE,true);
        text(page,local("Watch app ","App do relógio ")+version(),14,MUTED,false).setPadding(0,0,0,dp(16));

        LinearLayout first=card(page);
        text(first,local("1 · Turn on Wireless debugging","1 · Ative a Depuração sem fio"),18,WHITE,true);
        text(first,local("On the watch: Settings → Developer options → Wireless debugging. Use the same Wi-Fi as this phone.\n\nNo Developer options? Settings → About watch → Software information, then tap Software version five times.",
            "No relógio: Configurações → Opções do desenvolvedor → Depuração sem fio. Use o mesmo Wi-Fi do celular.\n\nSem Opções do desenvolvedor? Configurações → Sobre o relógio → Informações do software e toque cinco vezes em Versão do software."),14,MUTED,false);
        found=text(first,"",15,CYAN,true);

        codeCard=card(page);
        text(codeCard,local("2 · Type the code from the watch","2 · Digite o código do relógio"),18,WHITE,true);
        text(codeCard,local("In Wireless debugging tap Pair new device. This is only needed once.","Em Depuração sem fio toque em Parear novo dispositivo. Só é preciso uma vez."),14,MUTED,false);
        code=field(codeCard,"000000",InputType.TYPE_CLASS_NUMBER);
        code.setFilters(new InputFilter[]{new InputFilter.LengthFilter(6)});
        code.setTextSize(30);
        code.setLetterSpacing(.3f);
        code.setGravity(Gravity.CENTER);
        code.addTextChangedListener(new TextWatcher(){
            @Override public void beforeTextChanged(CharSequence s,int a,int b,int c){}
            @Override public void onTextChanged(CharSequence s,int a,int b,int c){}
            @Override public void afterTextChanged(Editable s){if(s.length()==6&&!busy)start();}
        });

        grant=new CheckBox(this);
        grant.setChecked(true);
        grant.setTextColor(MUTED);
        grant.setText(local("Also allow heart rate and notifications on the watch","Permitir também frequência cardíaca e notificações no relógio"));
        page.addView(grant);
        install=button(page,"",PINK,INK);
        install.setOnClickListener(v->{if(installed)finish();else start();});
        progress=new ProgressBar(this,null,android.R.attr.progressBarStyleHorizontal);
        progress.setMax(100);
        page.addView(progress);
        status=text(page,"",15,CYAN,true);
        status.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);

        TextView more=text(page,local("Watch not found? Enter the address by hand","Relógio não encontrado? Digite o endereço"),14,PINK,true);
        more.setMinHeight(dp(48));
        more.setGravity(Gravity.CENTER_VERTICAL);
        manual=card(page);
        manual.setVisibility(View.GONE);
        more.setOnClickListener(v->manual.setVisibility(manual.getVisibility()==View.GONE?View.VISIBLE:View.GONE));
        ip=field(manual,local("IP address","Endereço IP"),InputType.TYPE_CLASS_PHONE);
        port=field(manual,local("Port on the Wireless debugging screen","Porta na tela Depuração sem fio"),InputType.TYPE_CLASS_NUMBER);
        pairPort=field(manual,local("Port next to the pairing code","Porta ao lado do código"),InputType.TYPE_CLASS_NUMBER);
        Button save=button(manual,local("Save the watch APK instead","Salvar o APK do relógio"),LINE,WHITE);
        save.setOnClickListener(view->startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT)
            .addCategory(Intent.CATEGORY_OPENABLE).setType("application/vnd.android.package-archive")
            .putExtra(Intent.EXTRA_TITLE,"rep-reactor-wear.apk"),SAVE_APK));

        ScrollView scroll=new ScrollView(this);
        scroll.setBackgroundColor(BG);
        scroll.setFillViewport(true);
        scroll.addView(page);
        scroll.setOnApplyWindowInsetsListener((v,i)->{
            v.setPadding(i.getSystemWindowInsetLeft(),i.getSystemWindowInsetTop(),i.getSystemWindowInsetRight(),i.getSystemWindowInsetBottom());
            return i;
        });
        setContentView(scroll);
    }

    /** A hand-typed address wins over one that was found. Null until there is something to talk to. */
    private WatchFinder.Found watch(){
        String host=ip.getText().toString().trim();
        if(manual.getVisibility()!=View.VISIBLE||host.isEmpty())return finder.best();
        if(!local(host))return null;
        WatchFinder.Found typed=new WatchFinder.Found(host);
        typed.port=number(port);
        typed.pairPort=number(pairPort);
        return typed;
    }

    private void render(){
        if(isDestroyed())return;
        WatchFinder.Found watch=finder.best();
        found.setText(watch==null?local("Looking for your watch…","Procurando o relógio…"):local("✓ Watch found at ","✓ Relógio encontrado em ")+watch.host);
        found.setTextColor(watch==null?CYAN:GREEN);
        codeCard.setVisibility(needsCode&&!installed?View.VISIBLE:View.GONE);
        code.setEnabled(!busy);
        progress.setVisibility(busy?View.VISIBLE:View.GONE);
        install.setEnabled(!busy);
        install.setAlpha(busy?.5f:1);
        grant.setVisibility(installed?View.GONE:View.VISIBLE);
        install.setText(installed?local("Done","Pronto"):replace?local("Remove the old version and install","Remover a versão antiga e instalar"):local("Install on watch","Instalar no relógio"));
    }

    private void start(){
        if(busy)return;
        String pin=code.getText().toString().trim();
        WatchFinder.Found watch=watch();
        if(watch==null){say(local("No watch yet. Check that Wireless debugging is on and that both use the same Wi-Fi.","Relógio não encontrado. Confira a Depuração sem fio e se ambos usam o mesmo Wi-Fi."),RED);return;}
        boolean pairing=needsCode;
        if(pairing&&!pin.matches("[0-9]{6}")){say(local("Type the six digits from the watch.","Digite os seis dígitos do relógio."),RED);code.requestFocus();return;}
        if(pairing&&watch.pairPort==0){say(local("Keep the pairing code open on the watch.","Mantenha o código de pareamento aberto no relógio."),RED);return;}
        getSystemService(InputMethodManager.class).hideSoftInputFromWindow(code.getWindowToken(),0);
        busy=true;
        boolean removing=replace,granting=grant.isChecked();
        progress.setIndeterminate(true);
        say(pairing?local("Pairing…","Pareando…"):local("Connecting…","Conectando…"),CYAN);
        render();
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        worker.execute(()->run(watch,pairing?pin:null,removing,granting));
    }

    private void run(WatchFinder.Found watch,String pin,boolean removing,boolean granting){
        String problem=null;
        boolean ask=false,old=false;
        try{
            if(transfer==null)transfer=new WatchTransfer(this);
            if(pin!=null){
                try{transfer.pair(watch.host,watch.pairPort,pin);}
                catch(Exception|LinkageError wrong){
                    throw new Problem(local("The code did not match. Open a new code on the watch and type it.","O código não confere. Gere outro código no relógio e digite."));
                }
                store.edit().putBoolean("paired",true).apply();
                runOnUiThread(()->{needsCode=false;code.setText("");say(local("Connecting…","Conectando…"),CYAN);render();});
            }
            connect(watch);
            if(!transfer.isWatch())throw new Problem(local("That device is not a watch.","Esse aparelho não é um relógio."));
            byte[] apk=apk();
            if(removing)transfer.remove();
            runOnUiThread(()->{progress.setIndeterminate(false);say(local("Copying to the watch…","Copiando para o relógio…"),CYAN);});
            transfer.install(apk,percent->runOnUiThread(()->{
                progress.setProgress(percent);
                if(percent==100)say(local("Installing. This can take a minute…","Instalando. Pode levar um minuto…"),CYAN);
            }));
            transfer.finish(granting);
        }catch(AdbPairingRequiredException forgotten){
            ask=true;
            problem=local("The watch needs a new code. Tap Pair new device on it.","O relógio pede um novo código. Toque em Parear novo dispositivo.");
        }catch(WatchTransfer.Refused refused){
            old=refused.otherKey();
            problem=old?local("The watch has a version signed with a different key. It must be removed first. Sets it has not synced yet will be lost.","O relógio tem uma versão com outra assinatura. Ela precisa ser removida. Séries não sincronizadas serão perdidas.")
                :refused.newer()?local("The watch already has a newer version.","O relógio já tem uma versão mais nova.")
                :refused.space()?local("The watch is out of storage.","O relógio está sem espaço.")
                :local("The watch refused the app: ","O relógio recusou o app: ")+refused.getMessage();
        }catch(Problem known){
            problem=known.getMessage();
        }catch(Exception|LinkageError lost){
            problem=local("Lost the connection. Keep the watch awake on the Wireless debugging screen and try again.","A conexão caiu. Mantenha o relógio ligado na tela Depuração sem fio e tente de novo.");
        }finally{
            if(transfer!=null)try{transfer.disconnect();}catch(IOException ignored){/* Already closed. */}
        }
        String message=problem;
        boolean again=ask,conflict=old;
        runOnUiThread(()->{
            if(isDestroyed())return;
            busy=false;
            replace=conflict;
            installed=message==null;
            if(again){needsCode=true;store.edit().putBoolean("paired",false).apply();}
            getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            say(message==null?local("Installed and opened on your watch. You can turn Wireless debugging off now.","Instalado e aberto no relógio. Já pode desativar a Depuração sem fio."):message,message==null?GREEN:RED);
            render();
        });
    }

    /** The connection port is announced separately and can lag a few seconds behind the pairing. */
    private void connect(WatchFinder.Found watch) throws Exception {
        for(int attempt=0;;attempt++){
            WatchFinder.Found latest=onUi(()->finder.get(watch.host));
            int target=latest!=null&&latest.port>0?latest.port:watch.port;
            try{
                if(target>0&&(transfer.isConnected()||transfer.connect(watch.host,target)))return;
            }catch(IOException refused){
                if(attempt>=9)throw refused;
            }
            if(attempt>=9)throw new Problem(target>0?local("The watch did not answer. Keep it awake and try again.","O relógio não respondeu. Mantenha-o ligado e tente de novo.")
                :local("Paired. Go back to the main Wireless debugging screen on the watch, then tap Install.","Pareado. Volte à tela principal da Depuração sem fio e toque em Instalar."));
            Thread.sleep(1000);
        }
    }
    private <T> T onUi(Callable<T> task) throws Exception {
        FutureTask<T> future=new FutureTask<>(task);
        runOnUiThread(future);
        return future.get();
    }
    private byte[] apk() throws IOException {
        try(InputStream input=getAssets().open("rep-reactor-wear.apk")){
            ByteArrayOutputStream bytes=new ByteArrayOutputStream();
            byte[] block=new byte[32768];
            int n;
            while((n=input.read(block))>0)bytes.write(block,0,n);
            return bytes.toByteArray();
        }
    }
    private static final class Problem extends Exception{Problem(String message){super(message);}}

    @Override protected void onActivityResult(int request,int result,Intent data) {
        super.onActivityResult(request,result,data);
        if(request!=SAVE_APK||result!=RESULT_OK||data==null||data.getData()==null)return;
        worker.execute(()->{
            boolean success=false;
            try(OutputStream out=getContentResolver().openOutputStream(data.getData(),"wt")){
                if(out==null)throw new IOException("No selected output");
                out.write(apk());
                success=true;
            }catch(IOException|SecurityException ignored){/* Reported below. */}
            boolean saved=success;
            runOnUiThread(()->say(saved?local("Watch APK saved","APK do relógio salvo"):local("Could not save the APK","Não foi possível salvar o APK"),saved?GREEN:RED));
        });
    }

    /* Small helpers */

    private String version(){
        try{return getPackageManager().getPackageInfo(getPackageName(),0).versionName;}
        catch(android.content.pm.PackageManager.NameNotFoundException impossible){return "";}
    }
    private void say(String text,int color){status.setText(text);status.setTextColor(color);}
    /** Only private addresses, so a typing mistake cannot send the app to a stranger. */
    private static boolean local(String host){
        try{return host.matches("[0-9.]{7,15}")&&android.util.Patterns.IP_ADDRESS.matcher(host).matches()&&java.net.InetAddress.getByName(host).isSiteLocalAddress();}
        catch(java.net.UnknownHostException e){return false;}
    }
    private static int number(EditText field){
        try{int n=Integer.parseInt(field.getText().toString().trim());return n>0&&n<65536?n:0;}
        catch(NumberFormatException e){return 0;}
    }
    private LinearLayout card(LinearLayout page){
        LinearLayout card=new LinearLayout(this);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setPadding(dp(16),dp(14),dp(16),dp(14));
        card.setBackground(shape(CARD,LINE));
        LinearLayout.LayoutParams params=new LinearLayout.LayoutParams(-1,-2);
        params.setMargins(0,0,0,dp(12));
        page.addView(card,params);
        return card;
    }
    private TextView text(LinearLayout box,String value,int size,int color,boolean strong){
        TextView view=new TextView(this);
        view.setText(value);
        view.setTextSize(size);
        view.setTextColor(color);
        view.setPadding(0,dp(3),0,dp(5));
        if(strong)view.setTypeface(Typeface.DEFAULT,Typeface.BOLD);
        box.addView(view,new LinearLayout.LayoutParams(-1,-2));
        return view;
    }
    private EditText field(LinearLayout box,String hint,int type){
        EditText input=new EditText(this);
        input.setHint(hint);
        input.setInputType(type);
        input.setSingleLine();
        input.setSaveEnabled(false);
        input.setTextColor(WHITE);
        input.setHintTextColor(0xff8a7899);
        box.addView(input,new LinearLayout.LayoutParams(-1,-2));
        return input;
    }
    private Button button(LinearLayout box,String title,int color,int ink){
        Button view=new Button(this);
        view.setText(title);
        view.setAllCaps(false);
        view.setTextSize(17);
        view.setTextColor(ink);
        view.setMinHeight(dp(56));
        view.setBackground(shape(color,0));
        LinearLayout.LayoutParams params=new LinearLayout.LayoutParams(-1,-2);
        params.setMargins(0,dp(10),0,dp(10));
        box.addView(view,params);
        return view;
    }
    private GradientDrawable shape(int color,int stroke){
        GradientDrawable shape=new GradientDrawable();
        shape.setColor(color);
        shape.setCornerRadius(dp(16));
        if(stroke!=0)shape.setStroke(dp(1),stroke);
        return shape;
    }
    private int dp(int value){return Math.round(value*getResources().getDisplayMetrics().density);}
    private String local(String en,String pt){return portuguese?pt:en;}
}
