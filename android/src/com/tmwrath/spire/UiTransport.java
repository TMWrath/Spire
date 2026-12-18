package com.tmwrath.spire;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.URL;
import java.util.concurrent.TimeUnit;
import javax.net.ssl.HttpsURLConnection;
import static com.tmwrath.spire.UiManifest.require;

/** Owner-only GETs. No feed, redirect, URL from a manifest, TLS override,
 * cookie persistence, client-side bearer key or web-accessible native bridge. */
final class UiTransport implements UiStore.Source {
    interface Session { String cookies(); }
    interface Connector { HttpsURLConnection open(URL url) throws Exception; }
    private final UiManifest.Pin pin;
    private final Session session;
    private final Connector connector;
    UiTransport(UiManifest.Pin pin, Session session, Connector connector) {
        this.pin = pin; this.session = session; this.connector = connector;
    }
    private String owner() throws Exception {
        String cookies = session.cookies(), found = null;
        if (cookies != null) for (String part : cookies.split(";")) {
            String value = part.trim();
            if (value.matches("spire_session=" + UiManifest.HEX)) {
                require(found == null);
                found = value;
            }
        }
        require(found != null);
        return found;
    }
    @Override public UiManifest current() throws Exception {
        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        return fetch(null,bytes);
    }
    @Override public void download(UiManifest manifest, OutputStream out) throws Exception {
        fetch(manifest,out);
    }
    private UiManifest fetch(UiManifest target, OutputStream out) throws Exception {
        boolean meta = target == null;
        String path = UiManifest.ORIGIN + "/api/android-ui/" + (meta ? "manifest" : "payload");
        String cookie = owner();
        HttpsURLConnection c = connector.open(new URL(path));
        try {
            require(path.equals(c.getURL().toExternalForm()));
            c.setInstanceFollowRedirects(false);
            c.setUseCaches(false);
            c.setConnectTimeout(meta ? 2500 : 6000);
            c.setReadTimeout(meta ? 3000 : 12000);
            c.setRequestProperty("Cookie",cookie);
            c.setRequestProperty("Accept-Encoding","identity");
            c.setRequestProperty("Cache-Control","no-store");
            c.setRequestProperty("X-Spire-Native-Api",Integer.toString(UiManifest.API));
            if (!meta) c.setRequestProperty("X-Spire-Installed",target.installed);
            long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(meta ? 8 : 180);
            require(c.getResponseCode() == 200 && path.equals(c.getURL().toExternalForm()));
            require("application/octet-stream".equals(c.getContentType()));
            require(c.getContentEncoding() == null || "identity".equalsIgnoreCase(c.getContentEncoding()));
            String installed = c.getHeaderField("X-Spire-Installed"), version = c.getHeaderField("X-Spire-Version");
            long remaining = c.getContentLengthLong();
            require(meta ? remaining > 0 && remaining <= UiManifest.LIMIT : remaining == target.total);
            if (!meta) require(target.installed.equals(installed) && target.version.equals(version));
            try (InputStream in = c.getInputStream()) {
                byte[] buffer = new byte[32768];
                for (int n; (n = in.read(buffer)) != -1;) {
                    require(n > 0 && n <= remaining && System.nanoTime() - deadline < 0 && !Thread.currentThread().isInterrupted());
                    out.write(buffer,0,n);
                    remaining -= n;
                }
                require(remaining == 0);
            }
            if (meta) {
                target = new UiManifest(((ByteArrayOutputStream)out).toByteArray(),pin);
                require(target.installed.equals(installed) && target.version.equals(version));
            }
            return target;
        } finally { c.disconnect(); }
    }
}
