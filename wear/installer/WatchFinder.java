package com.repreactor.watchinstaller;

import android.content.Context;
import android.net.nsd.*;
import android.os.*;
import java.net.*;
import java.util.*;

/**
 * Finds a watch with wireless debugging on. The watch announces its address and both ports on the
 * local network, the same way Android Studio finds it, so nobody has to type them.
 */
final class WatchFinder {
    private static final String PAIRING="_adb-tls-pairing._tcp",CONNECT="_adb-tls-connect._tcp";
    /** One device. A port of 0 has not been announced. */
    static final class Found{
        final String host;
        int pairPort,port;
        Found(String host){this.host=host;}
    }
    private final NsdManager manager;
    private final Runnable changed;
    private final Handler handler=new Handler(Looper.getMainLooper());
    private final Map<String,Found> devices=new LinkedHashMap<>();
    private final Map<String,String> names=new HashMap<>();
    private final ArrayDeque<NsdServiceInfo> waiting=new ArrayDeque<>();
    private final List<NsdManager.DiscoveryListener> listeners=new ArrayList<>();
    private boolean resolving;

    WatchFinder(Context context,Runnable changed){
        manager=context.getSystemService(NsdManager.class);
        this.changed=changed;
    }

    void start(){
        if(!listeners.isEmpty()||manager==null)return;
        for(String type:new String[]{PAIRING,CONNECT}){
            NsdManager.DiscoveryListener listener=new NsdManager.DiscoveryListener(){
                @Override public void onDiscoveryStarted(String t){}
                @Override public void onDiscoveryStopped(String t){}
                @Override public void onStartDiscoveryFailed(String t,int error){handler.post(()->listeners.remove(this));}
                @Override public void onStopDiscoveryFailed(String t,int error){}
                @Override public void onServiceFound(NsdServiceInfo info){handler.post(()->{waiting.add(info);resolve();});}
                @Override public void onServiceLost(NsdServiceInfo info){handler.post(()->lost(info));}
            };
            listeners.add(listener);
            manager.discoverServices(type,NsdManager.PROTOCOL_DNS_SD,listener);
        }
    }
    void stop(){
        for(NsdManager.DiscoveryListener listener:listeners)
            try{manager.stopServiceDiscovery(listener);}catch(IllegalArgumentException alreadyStopped){/* Nothing to stop. */}
        listeners.clear();
        waiting.clear();
        devices.clear();
        names.clear();
        resolving=false;
    }

    /** A watch that shows a pairing code comes first, because the user is looking at it. */
    Found best(){
        Found best=null;
        for(Found found:devices.values())if(best==null||found.pairPort>0&&best.pairPort==0)best=found;
        return best;
    }
    Found get(String host){return devices.get(host);}
    List<Found> all(){return new ArrayList<>(devices.values());}

    // Android resolves one service at a time and refuses the rest.
    @SuppressWarnings("deprecation")
    private void resolve(){
        if(resolving||waiting.isEmpty())return;
        resolving=true;
        manager.resolveService(waiting.poll(),new NsdManager.ResolveListener(){
            @Override public void onResolveFailed(NsdServiceInfo info,int error){done(null);}
            @Override public void onServiceResolved(NsdServiceInfo info){done(info);}
            private void done(NsdServiceInfo info){
                handler.post(()->{
                    resolving=false;
                    if(info!=null&&!listeners.isEmpty())found(info);
                    resolve();
                });
            }
        });
    }
    private void found(NsdServiceInfo info){
        InetAddress address=info.getHost();
        if(Build.VERSION.SDK_INT>=34)for(InetAddress option:info.getHostAddresses())if(option instanceof Inet4Address){address=option;break;}
        // The phone announces itself too when its own wireless debugging is on.
        if(address==null||own(address))return;
        String host=address.getHostAddress();
        Found device=devices.computeIfAbsent(host,Found::new);
        boolean pairing=info.getServiceType().contains("pairing");
        if(pairing)device.pairPort=info.getPort();else device.port=info.getPort();
        names.put((pairing?"p:":"c:")+info.getServiceName(),host);
        changed.run();
    }
    private void lost(NsdServiceInfo info){
        boolean pairing=info.getServiceType().contains("pairing");
        String host=names.remove((pairing?"p:":"c:")+info.getServiceName());
        Found device=host==null?null:devices.get(host);
        if(device==null)return;
        if(pairing)device.pairPort=0;else device.port=0;
        if(device.port==0&&device.pairPort==0)devices.remove(host);
        changed.run();
    }
    private static boolean own(InetAddress address){
        try{return NetworkInterface.getByInetAddress(address)!=null;}catch(SocketException e){return false;}
    }
}
