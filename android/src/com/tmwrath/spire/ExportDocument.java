package com.tmwrath.spire;

import android.net.Uri;
import android.util.Base64;
import android.webkit.WebMessage;
import android.webkit.WebMessagePort;
import android.webkit.WebView;
import android.widget.Toast;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONException;
import org.json.JSONObject;

/** One user-selected document at a time. Never expose a filesystem or cookie bridge. */
final class ExportDocument {
    interface Picker { void choose(String name, String mime); }
    private final WebView web;
    private final Picker picker;
    private final ExecutorService io = Executors.newSingleThreadExecutor();
    private WebMessagePort port;
    private boolean choosing, writing, closed;
    private long remaining;
    private OutputStream out; // accessed only by the serial IO worker

    ExportDocument(WebView web, Picker picker) {
        this.web = web;
        this.picker = picker;
        try (InputStream in = web.getContext().getAssets().open("export-adapter.js")) {
            ByteArrayOutputStream js = new ByteArrayOutputStream();
            byte[] bytes = new byte[4096];
            for (int n; (n = in.read(bytes)) != -1;) js.write(bytes, 0, n);
            web.evaluateJavascript(new String(js.toByteArray(), StandardCharsets.UTF_8), ignored -> {
                if (closed || !trusted()) return;
                WebMessagePort[] pair = web.createWebMessageChannel();
                port = pair[0];
                port.setWebMessageCallback(new WebMessagePort.WebMessageCallback() {
                    @Override public void onMessage(WebMessagePort sender, WebMessage message) {
                        // The provider may wrap the same underlying port in a new
                        // Java object. This callback belongs only to this channel.
                        if (!closed && trusted()) receive(message.getData());
                    }
                });
                web.postWebMessage(new WebMessage("spire-export", new WebMessagePort[]{pair[1]}), Uri.parse(Portal.ORIGIN));
            });
        } catch (IOException e) { failure(); }
    }
    private boolean trusted() { return web.getUrl() != null && Portal.trusted(Uri.parse(web.getUrl())); }
    private void send(String json) {
        if (!closed && port != null) port.postMessage(new WebMessage(json));
    }
    void download(String url, String name) {
        if (port == null || !trusted()) { failure(); return; }
        send("{\"type\":\"download\",\"url\":" + JSONObject.quote(url) + ",\"name\":" + JSONObject.quote(name) + "}");
    }
    private void receive(String message) {
        try {
            if (message == null || message.length() > 66000) { cancel(true); return; }
            JSONObject data = new JSONObject(message);
            switch (data.getString("type")) {
                case "choose":
                    if (writing || choosing) { failure(); return; }
                    remaining = data.getLong("size");
                    if (remaining < 0 || remaining > 512L * 1024 * 1024) { cancel(true); return; }
                    String name = data.getString("name").replaceAll("[\\\\/\\p{Cntrl}]", "_");
                    String mime = data.getString("mime").split(";", 2)[0];
                    choosing = true;
                    picker.choose(name.isEmpty() ? "Spire" : name, mime.matches("[A-Za-z0-9.+_-]+/[A-Za-z0-9.+_-]+") ? mime : "application/octet-stream");
                    return;
                case "chunk":
                    if (!writing) return;
                    byte[] bytes = Base64.decode(data.getString("bytes"), Base64.DEFAULT);
                    if (bytes.length == 0 || bytes.length > remaining) { cancel(true); return; }
                    remaining -= bytes.length;
                    io.execute(() -> {
                        try { out.write(bytes); web.post(this::read); }
                        catch (Exception e) { web.post(() -> cancel(true)); }
                    });
                    return;
                case "end":
                    if (!writing || remaining != 0) { cancel(true); return; }
                    writing = false; io.execute(this::closeFile); return;
                case "busy": failure(); return;
                default: cancel(true);
            }
        } catch (JSONException | IllegalArgumentException e) { cancel(true); }
    }
    void finish(Uri destination) {
        if (!choosing) {
            if (destination != null) Toast.makeText(web.getContext(), "Download interrupted. Export again.", Toast.LENGTH_LONG).show();
            return;
        }
        choosing = false;
        if (destination == null || !trusted()) { cancel(false); return; }
        writing = true;
        io.execute(() -> {
            try {
                out = web.getContext().getContentResolver().openOutputStream(destination, "wt");
                if (out == null) throw new IOException();
                web.post(this::read);
            } catch (Exception e) { web.post(() -> cancel(true)); }
        });
    }
    private void read() { if (writing) send("{\"type\":\"read\"}"); }
    private void closeFile() {
        try { if (out != null) out.close(); }
        catch (IOException e) { web.post(this::failure); }
        finally { out = null; }
    }
    private void cancel(boolean failed) {
        if (closed) return;
        choosing = writing = false;
        send("{\"type\":\"cancel\"}"); io.execute(this::closeFile);
        if (failed) failure();
    }
    void close() {
        closed = true; writing = choosing = false;
        if (port != null) port.close();
        io.execute(this::closeFile); io.shutdown();
    }
    private void failure() { Toast.makeText(web.getContext(),"Download failed",Toast.LENGTH_SHORT).show(); }
}
