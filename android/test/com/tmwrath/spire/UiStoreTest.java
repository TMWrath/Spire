package com.tmwrath.spire;

import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.net.URL;
import java.nio.channels.FileChannel;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.security.cert.Certificate;
import java.util.Arrays;
import javax.net.ssl.HttpsURLConnection;

/** Run via SPIRE_JVM_UI_TEST=1 in tests/server-android-ui.test.mjs. Never opens a socket. */
public final class UiStoreTest {
    private static Path root;
    private static UiManifest.Pin pin;
    private static File dir;
    private static final String SESSION = "spire_session=" + String.join("", java.util.Collections.nCopies(64,"b"));
    private static byte[] data(String path) throws IOException { return Files.readAllBytes(root.resolve(path)); }
    private static void check(boolean ok) { if (!ok) throw new AssertionError(); }
    interface Attempt { void run() throws Exception; }
    private static void reject(Attempt action) throws Exception {
        try { action.run(); throw new AssertionError("accepted invalid input"); }
        catch (IOException | IllegalArgumentException | java.security.GeneralSecurityException expected) { }
    }
    private static UiStore store() throws Exception {
        return new UiStore(dir,pin,directory -> {
            try (FileChannel channel = FileChannel.open(directory.toPath())) { channel.force(true); }
        });
    }
    private static void running(UiStore.Bundle bundle, int sequence) throws Exception {
        if (sequence == 0) { check(bundle == null); return; } // Portal selects APK assets
        check(bundle.manifest.sequence == sequence);
        try (InputStream in = bundle.open("assets/main.js")) {
            check(new String(UiManifest.read(in,100),StandardCharsets.UTF_8).equals("render("+sequence+")"));
        }
        check(bundle.open("index.html").read() == '<');
        reject(()->bundle.open("assets/missing.js"));
        reject(()->bundle.open("../state"));
    }
    private static final class Fixture implements UiTransport.Connector {
        final UiTransport transport = new UiTransport(pin,()->"unrelated=never; "+SESSION,this);
        final UiManifest release;
        final byte[] payload;
        String fault = "";
        int manifests, downloads;
        Fixture(int version) throws Exception {
            release = new UiManifest(data(version+"/manifest"),pin);
            payload = data(version+"/payload");
        }
        @Override public HttpsURLConnection open(URL url) throws Exception {
            if (fault.equals("offline")) throw new IOException();
            final boolean meta = url.getPath().endsWith("/manifest");
            check(url.toString().equals(UiManifest.ORIGIN+"/api/android-ui/"+(meta ? "manifest" : "payload")));
            if (meta) manifests++; else downloads++;
            final byte[] bytes = (meta ? release.encoded : payload).clone();
            if (fault.equals(meta ? "signature" : "asset")) bytes[bytes.length-2] ^= 1;
            return new HttpsURLConnection(fault.equals("host") ? new URL("https://example.invalid/") : url) {
                public void connect() { throw new AssertionError("network forbidden"); }
                public String getCipherSuite() { return null; }
                public Certificate[] getServerCertificates() { return null; }
                public Certificate[] getLocalCertificates() { return null; }
                public void disconnect() { }
                public boolean usingProxy() { return false; }
                public int getResponseCode() {
                    check(!getInstanceFollowRedirects() && !getUseCaches());
                    check(getReadTimeout() > 0 && getConnectTimeout() > 0);
                    check(SESSION.equals(getRequestProperty("Cookie")));
                    check("1".equals(getRequestProperty("X-Spire-Native-Api")));
                    if (!meta) check(release.installed.equals(getRequestProperty("X-Spire-Installed")));
                    return fault.equals("redirect") ? 302 : fault.equals("legacy") ? 404 : 200;
                }
                public String getContentType() { return fault.equals("html") ? "text/html" : "application/octet-stream"; }
                public String getContentEncoding() { return fault.equals("gzip") ? "gzip" : null; }
                public String getHeaderField(String name) {
                    if (name.equals("X-Spire-Installed")) return fault.equals("release") || (!meta && fault.equals("changed"))
                        || (fault.equals("race") && manifests >= 2) ? "other" : release.installed;
                    if (name.equals("X-Spire-Version")) return fault.equals("version") ? "1.0.0" : release.version;
                    return null;
                }
                public long getContentLengthLong() { return fault.equals("oversize") ? 999999999L : bytes.length; }
                public InputStream getInputStream() {
                    if (!meta && fault.equals("interrupted")) return new ByteArrayInputStream(bytes,0,bytes.length/2);
                    if (!meta && fault.equals("extra")) return new ByteArrayInputStream(Arrays.copyOf(bytes,bytes.length+1));
                    return new ByteArrayInputStream(bytes);
                }
            };
        }
    }
    public static void main(String[] args) throws Exception {
        root = Paths.get(args[0]); dir = root.resolve("private").toFile();
        pin = new UiManifest.Pin(data("ui.pin"));
        for (String invalid : new String[]{"channel","origin","traversal","duplicate","native","aggregate","oversized","reserved","overflow","5/manifest"})
            reject(()->new UiManifest(data(invalid),pin));
        for (String invalid : new String[]{"wrong","floor"}) reject(()->new UiManifest(data("1/manifest"),new UiManifest.Pin(data(invalid))));
        System.out.println("PASS pinned P-256, origin, channel, native API, sequence floor, signed path and size failures");
        UiStore fresh = store();
        Fixture one = new Fixture(1), two = new Fixture(2), three = new Fixture(3), four = new Fixture(4);
        running(fresh.start(one.transport),0);
        check(one.manifests == 0);
        reject(()->new UiTransport(pin,()->null,one).current());
        for (String fault : new String[]{"offline","legacy","signature","asset","release","version","changed","race","oversize","host","redirect","gzip","html","interrupted","extra"}) {
            one.fault = fault; one.manifests = 0;
            reject(()->fresh.stage(one.transport));
            check(!new File(dir,"part.pack").exists());
        }
        one.fault = "";
        running(store().start(one.transport),0);
        System.out.println("PASS legacy/offline, redirect, TLS origin, tamper, interrupted/extra bytes, installed release races");
        check(fresh.stage(one.transport));
        reject(()->fresh.start(one.transport)); // never switch in the same process
        one.fault = "offline"; running(store().start(one.transport),0);
        one.fault = "legacy"; running(store().start(one.transport),0);
        one.fault = ""; running(store().start(two.transport),0); // server moved before launch
        UiStore first = store(); UiStore.Bundle active = first.start(one.transport);
        running(active,1);
        check(!first.stage(two.transport)); // not healthy yet
        first.healthy(active);
        int requests = one.downloads;
        check(!first.stage(one.transport) && requests == one.downloads);
        // Power-loss boundary: immutable files moved, state pointer not yet replaced.
        UiStore syncFailure = new UiStore(dir,pin,directory -> { throw new IOException("fixture sync failure"); });
        running(syncFailure.start(one.transport),1);
        reject(()->syncFailure.stage(two.transport));
        running(store().start(two.transport),1);
        check(first.stage(two.transport)); running(active,1);
        two.fault = "offline"; running(store().start(two.transport),1);
        two.fault = ""; running(store().start(two.transport),2);
        // Deliberately omit the render acknowledgment: simulate death during trial.
        UiStore rollback = store(); running(rollback.start(two.transport),1);
        check(!rollback.stage(one.transport) && !rollback.stage(two.transport));
        System.out.println("PASS next-process-only, offline pending, first healthy trial, crash recovery, no replay or downgrade");
        check(rollback.stage(three.transport));
        Files.write(dir.toPath().resolve("part.pack"),new byte[]{1});
        Files.write(dir.toPath().resolve("state.new"),new byte[]{1});
        UiStore third = store(); UiStore.Bundle live = third.start(three.transport);
        running(live,3); third.healthy(live);
        check(!new File(dir,"part.pack").exists());
        three.fault = "offline"; running(store().start(three.transport),3);
        byte[] corrupt = three.payload.clone(); corrupt[0] ^= 1;
        Files.write(dir.toPath().resolve(live.manifest.id+".pack"),corrupt);
        reject(()->live.open("assets/main.js"));
        UiStore recovered = store(); running(recovered.start(three.transport),1);
        check(!recovered.stage(two.transport));
        check(recovered.stage(four.transport));
        Files.write(dir.toPath().resolve(four.release.id+".manifest"),new byte[]{1});
        running(store().start(four.transport),1);
        Files.write(dir.toPath().resolve(active.manifest.id+".pack"),new byte[]{1});
        UiStore bundled = store();
        running(bundled.start(four.transport),0);
        check(!bundled.stage(one.transport) && !bundled.stage(four.transport));
        Files.write(dir.toPath().resolve("state"),new byte[]{1});
        reject(UiStoreTest::store);
        System.out.println("PASS interrupted state write, per-read hash check, corrupt pending/active, LKG and bundled fallback, damaged ledger");
    }
}
