package com.tmwrath.spire;
import android.app.*;
import android.content.*;
import android.content.pm.*;
import android.net.Uri;
import android.provider.Settings;
import android.webkit.CookieManager;
import android.widget.Toast;
import java.io.*;
import java.net.*;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.concurrent.atomic.AtomicBoolean;
final class AppUpdate {
    private static final AtomicBoolean busy=new AtomicBoolean();
    private static volatile String active="",phase="missing";
    private static volatile long done,total;
    static android.webkit.WebResourceResponse status(Context context,String hash){
        String state="missing";
        if(busy.get())state=hash.equals(active)?phase:"busy";
        else if(hash.equals(active)&&phase.equals("failed"))state="failed";
        else try{checked(context,UpdateFile.apk(context),hash);state="ready";}catch(Exception ignored){}
        String json=String.format(java.util.Locale.ROOT,"{\"phase\":\"%s\",\"done\":%d,\"total\":%d}",state,done,total);
        return new android.webkit.WebResourceResponse("application/json","UTF-8",200,"OK",java.util.Collections.singletonMap("Cache-Control","no-store"),new ByteArrayInputStream(json.getBytes(java.nio.charset.StandardCharsets.UTF_8)));
    }
    static void review(Activity a,String hash,boolean download){
        String url=Portal.ORIGIN+"/api/android-app/apk?hash="+hash;
        String session=CookieManager.getInstance().getCookie(url);
        if(!Portal.boundSession(session)){notice(a,"Sign in again to update Spire.");return;}
        if(!busy.compareAndSet(false,true))return;
        done=total=0;phase="checking";active=hash;
        new Thread(()->{
            try{
                String version;
                try{version=checked(a,UpdateFile.apk(a),hash);}
                catch(Exception missing){
                    if(!download)throw missing;
                    phase="downloading";verify(a,url,session,hash);phase="ready";busy.set(false);return;
                }
                phase="ready";
                if(download){busy.set(false);return;}
                final String label=version;
                a.runOnUiThread(()->{
                    if(a.isFinishing()||a.isDestroyed()){busy.set(false);return;}
                    new AlertDialog.Builder(a).setTitle("Install Spire "+label+"?")
                      .setMessage("Signature verified. Save your edits before installing. Only the Android app will restart.")
                      .setNegativeButton("Cancel",null).setPositiveButton("Install",(d,w)->install(a))
                      .setOnDismissListener(d->busy.set(false)).show();
                });
            }catch(Exception e){phase="failed";busy.set(false);a.runOnUiThread(()->notice(a,"Download or verification failed. Check for updates again."));}
        },"spire-app-review").start();
    }
    static void notice(Activity a,String text){Toast.makeText(a,text,Toast.LENGTH_LONG).show();}
    static void install(Activity a){
        try{
            if(!a.getPackageManager().canRequestPackageInstalls()){
                notice(a,"Allow installs from Spire, then tap Install again.");
                a.startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,Uri.parse("package:"+a.getPackageName())));return;
            }
            a.startActivity(new Intent(Intent.ACTION_VIEW).setDataAndType(UpdateFile.URI,UpdateFile.MIME).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION));
        }catch(RuntimeException e){notice(a,"Android could not open the installer.");}
    }
    static void verify(Activity a,String url,String cookies,String expected)throws Exception{
        HttpURLConnection c=(HttpURLConnection)new URL(url).openConnection();
        c.setInstanceFollowRedirects(false);c.setUseCaches(false);c.setReadTimeout(30000);c.setConnectTimeout(15000);
        c.setRequestProperty("Cookie",cookies);c.setRequestProperty("Accept-Encoding","identity");
        File tmp=new File(a.getCacheDir(),"spire-download.apk");
        try{
            if(c.getResponseCode()!=200)throw new IOException();
            total=c.getContentLengthLong();
            try(InputStream in=c.getInputStream();OutputStream out=new FileOutputStream(tmp)){
                byte[] buf=new byte[65536];int n;
                while((n=in.read(buf))!=-1){if(done+n>134217728)throw new IOException();out.write(buf,0,n);done+=n;}
            }
            phase="checking";
            checked(a,tmp,expected);
            if(!tmp.renameTo(UpdateFile.apk(a)))throw new IOException();
        }finally{c.disconnect();tmp.delete();}
    }
    static String checked(Context a,File tmp,String expected)throws Exception{
            if(!tmp.isFile()||tmp.length()>134217728)throw new IOException();
            MessageDigest digest=MessageDigest.getInstance("SHA-256");
            try(InputStream in=new FileInputStream(tmp)){
                byte[] buf=new byte[65536];int n;
                while((n=in.read(buf))!=-1)digest.update(buf,0,n);
            }
            StringBuilder hex=new StringBuilder();for(byte b:digest.digest())hex.append(String.format("%02x",b&255));
            if(!expected.equals(hex.toString()))throw new IOException();
            PackageManager pm=a.getPackageManager();
            PackageInfo old=pm.getPackageInfo(a.getPackageName(),PackageManager.GET_SIGNATURES);
            PackageInfo next=pm.getPackageArchiveInfo(tmp.getAbsolutePath(),PackageManager.GET_SIGNATURES);
            if(next==null||!old.packageName.equals(next.packageName)||next.versionCode<=old.versionCode||old.signatures==null||old.signatures.length!=1||!Arrays.equals(old.signatures,next.signatures))throw new IOException();
            return next.versionName;
    }
}
