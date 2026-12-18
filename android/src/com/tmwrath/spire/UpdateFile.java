package com.tmwrath.spire;
import android.content.*;
import android.database.Cursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import java.io.*;
public final class UpdateFile extends ContentProvider {
    static final String MIME="application/vnd.android.package-archive";
    static final Uri URI=Uri.parse("content://com.tmwrath.spire.update/Spire.apk");
    static File apk(Context c){return new File(c.getCacheDir(),"reviewed-spire.apk");}
    public boolean onCreate(){return true;}
    public String getType(Uri u){return URI.equals(u)?MIME:null;}
    public ParcelFileDescriptor openFile(Uri u,String mode)throws FileNotFoundException {
        if(!URI.equals(u)||!"r".equals(mode))throw new FileNotFoundException();
        return ParcelFileDescriptor.open(apk(getContext()),ParcelFileDescriptor.MODE_READ_ONLY);
    }
    public Cursor query(Uri u,String[] p,String s,String[] a,String o){return null;}
    public Uri insert(Uri u,ContentValues v){throw new UnsupportedOperationException();}
    public int delete(Uri u,String s,String[] a){throw new UnsupportedOperationException();}
    public int update(Uri u,ContentValues v,String s,String[] a){throw new UnsupportedOperationException();}
}
