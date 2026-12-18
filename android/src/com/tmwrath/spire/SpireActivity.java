package com.tmwrath.spire;

import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.webkit.*;
import android.widget.FrameLayout;
import java.util.ArrayList;
import java.util.Arrays;

public final class SpireActivity extends Activity {
    private static final int PICK = 10, MIC = 11, EXPORT = 12;
    private WebView web;
    private ValueCallback<Uri[]> picker;
    private PermissionRequest microphone;
    private ExportDocument export;
    private AndroidUi updates;
    private int pageGeneration;
    private boolean foreground, rendered;
    private final Runnable checkUi = new Runnable() {
        @Override public void run() {
            if (!foreground) return;
            updates.check();
            web.postDelayed(this, 5 * 60_000L);
        }
    };

    @Override protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(0xff101010);
        web = new WebView(this);
        web.setBackgroundColor(0xff101010);
        root.addView(web, ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT);
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            root.setOnApplyWindowInsetsListener((view, insets) -> {
                Insets bounds = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.ime() | WindowInsets.Type.displayCutout());
                view.setPadding(bounds.left, bounds.top, bounds.right, bounds.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        setContentView(root);
        WebSettings settings = web.getSettings();
        try {
            android.content.pm.PackageInfo self=getPackageManager().getPackageInfo(getPackageName(),0);
            long build=android.os.Build.VERSION.SDK_INT>=28 ? self.getLongVersionCode() : self.versionCode;
            settings.setUserAgentString(settings.getUserAgentString()+" SpireAndroid/"+build);
        } catch (android.content.pm.PackageManager.NameNotFoundException impossible) {
            throw new IllegalStateException(impossible);
        }
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setTextZoom(100);
        settings.setUseWideViewPort(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, false);
        updates = AndroidUi.forProcess(getApplicationContext());
        Portal portal = new Portal(getApplicationContext(), updates);
        ServiceWorkerController workers = ServiceWorkerController.getInstance();
        workers.getServiceWorkerWebSettings().setAllowContentAccess(false);
        workers.getServiceWorkerWebSettings().setAllowFileAccess(false);
        workers.setServiceWorkerClient(new ServiceWorkerClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebResourceRequest request) {
                return portal.intercept(request);
            }
        });
        web.setWebViewClient(new WebViewClient() {
            @Override public void onPageStarted(WebView view, String url, android.graphics.Bitmap icon) {
                pageGeneration++;
                rendered = false;
                if (export != null) { export.close(); export = null; }
            }
            @Override public void onPageFinished(WebView view, String url) {
                Uri uri = Uri.parse(url);
                if (export == null && Portal.trusted(uri) && ("/".equals(uri.getPath()) || "/index.html".equals(uri.getPath()))) {
                    export = new ExportDocument(view, SpireActivity.this::chooseDestination);
                    if (updates != null && foreground) probeUi(pageGeneration, 10);
                }
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                return portal.intercept(request);
            }
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                Uri url = req.getUrl();
                if ("spire-install".equals(url.getScheme())) {
                    if (req.isForMainFrame() && req.hasGesture() && view.getUrl()!=null && Portal.trusted(Uri.parse(view.getUrl()))
                            && url.toString().matches("spire-install://(app|download)/[0-9a-f]{64}"))
                        AppUpdate.review(SpireActivity.this,url.getLastPathSegment(),"download".equals(url.getHost()));
                    return true;
                }
                if (Portal.trusted(url)) {
                    if ("/api/attachment".equals(url.getPath()) && req.isForMainFrame()) {
                        download(url.toString(), url.getQueryParameter("path"));
                        return true;
                    }
                    return url.getPath() == null || !("/".equals(url.getPath()) || "/index.html".equals(url.getPath()));
                }
                if (req.isForMainFrame() && req.hasGesture() && ("https".equals(url.getScheme()) || "http".equals(url.getScheme()))) {
                    try { startActivity(new Intent(Intent.ACTION_VIEW, url).addCategory(Intent.CATEGORY_BROWSABLE)); }
                    catch (ActivityNotFoundException ignored) { }
                }
                return true;
            }
            @Override public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                if (!isFinishing()) recreate();
                return true;
            }
        });
        web.setDownloadListener((url,agent,disposition,type,length) -> download(url, URLUtil.guessFileName(url,disposition,type)));
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (picker != null || view.getUrl() == null || !Portal.trusted(Uri.parse(view.getUrl()))) return false;
                Intent pick = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE);
                ArrayList<String> types = new ArrayList<>();
                for (String accept : params.getAcceptTypes()) for (String type : accept.split(",")) {
                    String resolved = type.trim();
                    if (resolved.startsWith(".")) resolved = MimeTypeMap.getSingleton().getMimeTypeFromExtension(resolved.substring(1));
                    if (resolved != null && resolved.contains("/")) types.add(resolved);
                }
                pick.setType(types.size() == 1 ? types.get(0) : "*/*");
                if (types.size() > 1) pick.putExtra(Intent.EXTRA_MIME_TYPES, types.toArray(new String[0]));
                pick.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, params.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE);
                picker = callback;
                try { startActivityForResult(pick, PICK); }
                catch (ActivityNotFoundException missing) { picker = null; callback.onReceiveValue(null); }
                return true;
            }
            @Override public void onPermissionRequest(PermissionRequest req) {
                if (!Portal.trusted(req.getOrigin()) || microphone != null || !Arrays.asList(req.getResources()).contains(PermissionRequest.RESOURCE_AUDIO_CAPTURE)) {
                    req.deny(); return;
                }
                microphone = req;
                if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) finishMicrophone();
                else requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, MIC);
            }
            @Override public void onPermissionRequestCanceled(PermissionRequest req) { if (req == microphone) microphone = null; }
        });
        web.loadUrl(Portal.ORIGIN + "/");
    }

    // onPageFinished alone also fires for a blank shell or failed JS entry.
    // A failed probe never reloads a live WebView or touches editor storage.
    private void probeUi(int generation, int attempts) {
        web.postDelayed(() -> {
            if (!foreground || isDestroyed() || generation != pageGeneration || export == null) return;
            web.evaluateJavascript("document.readyState==='complete' && !!document.querySelector('#root > *')" +
                " && !(navigator.serviceWorker && navigator.serviceWorker.controller)", value -> {
                if (!foreground || isDestroyed() || generation != pageGeneration) return;
                if ("true".equals(value)) {
                    rendered = true;
                    updates.rendered();
                } else if (attempts > 1) probeUi(generation, attempts - 1);
            });
        }, 2000);
    }

    private void download(String url, String name) {
        if (export == null || web.getUrl() == null || !Portal.trusted(Uri.parse(web.getUrl()))) return;
        Uri uri = Uri.parse(url);
        if (!(url.startsWith("blob:" + Portal.ORIGIN + "/") || (Portal.trusted(uri) && "/api/attachment".equals(uri.getPath())))) return;
        String title = name == null ? "Spire" : name.substring(name.lastIndexOf('/') + 1);
        export.download(url, title);
    }
    private void chooseDestination(String title, String mime) {
        Intent save = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                .setType(mime).putExtra(Intent.EXTRA_TITLE, title);
        try { startActivityForResult(save, EXPORT); }
        catch (ActivityNotFoundException missing) {
            export.finish(null);
            android.widget.Toast.makeText(this, "No document picker available", android.widget.Toast.LENGTH_SHORT).show();
        }
    }

    private void finishMicrophone() {
        if (microphone == null) return;
        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED)
            microphone.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});
        else microphone.deny();
        microphone = null;
    }
    @Override public void onRequestPermissionsResult(int code, String[] permissions, int[] result) {
        if (code == MIC) finishMicrophone();
    }
    @Override protected void onActivityResult(int code, int result, Intent data) {
        super.onActivityResult(code, result, data);
        if (code == EXPORT) {
            Uri dest = result == RESULT_OK && data != null ? data.getData() : null;
            if (export != null) export.finish(dest != null && "content".equals(dest.getScheme()) ? dest : null);
            else if (dest != null) android.widget.Toast.makeText(this, "Download interrupted. Export again.", android.widget.Toast.LENGTH_LONG).show();
            return;
        }
        if (code != PICK || picker == null) return;
        ArrayList<Uri> uris = new ArrayList<>();
        if (result == RESULT_OK && data != null) {
            if (data.getClipData() != null) {
                for (int i=0; i<data.getClipData().getItemCount(); i++) uris.add(data.getClipData().getItemAt(i).getUri());
            } else uris.add(data.getData());
        }
        uris.removeIf(u -> u == null || !"content".equals(u.getScheme()));
        picker.onReceiveValue(uris.isEmpty() ? null : uris.toArray(new Uri[0]));
        picker = null;
    }
    @Override public void onBackPressed() {
        if (web.canGoBack()) web.goBack(); else moveTaskToBack(true);
    }
    @Override protected void onPause() {
        foreground = false;
        pageGeneration++;
        web.removeCallbacks(checkUi);
        web.onPause(); CookieManager.getInstance().flush(); super.onPause();
    }
    @Override protected void onResume() {
        super.onResume(); web.onResume();
        // Also wake a suspended WebView that did not deliver visibilitychange.
        web.evaluateJavascript("window.dispatchEvent(new Event('spire-resume'))", null);
        foreground = true;
        if (updates != null) {
            if (export != null && !rendered) probeUi(pageGeneration, 10);
            web.postDelayed(checkUi, 5000);
        }
    }
    @Override protected void onDestroy() {
        pageGeneration++;
        web.removeCallbacks(checkUi);
        if (picker != null) picker.onReceiveValue(null);
        if (microphone != null) microphone.deny();
        if (export != null) export.close();
        ((ViewGroup) web.getParent()).removeView(web);
        web.destroy(); super.onDestroy();
    }
}
