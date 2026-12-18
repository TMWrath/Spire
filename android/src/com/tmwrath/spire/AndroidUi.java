package com.tmwrath.spire;

import android.content.Context;
import android.system.Os;
import android.system.OsConstants;
import android.webkit.CookieManager;
import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileDescriptor;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.FutureTask;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import javax.net.ssl.HttpsURLConnection;

/** Process lifetime, not Activity lifetime: resume, rotation, page reload and
 * renderer recreation can stage an update but cannot switch the running UI. */
final class AndroidUi {
    private static AndroidUi instance;
    static synchronized AndroidUi forProcess(Context app) {
        if (instance == null) {
            try (InputStream in = app.getAssets().open("ui.pin")) {
                UiManifest.Pin pin = new UiManifest.Pin(UiManifest.read(in,512));
                instance = new AndroidUi(new File(app.getNoBackupFilesDir(),"android-ui-v1"),pin);
            } catch (Exception notProvisioned) { return null; }
        }
        return instance;
    }
    private final ExecutorService io = Executors.newSingleThreadExecutor();
    private final AtomicBoolean checking = new AtomicBoolean();
    private final Future<UiStore.Bundle> selected;
    private final UiTransport source;
    private UiStore store;
    private boolean ready;
    private long lastCheck;

    private AndroidUi(File dir, UiManifest.Pin pin) {
        source = new UiTransport(pin, () -> CookieManager.getInstance().getCookie(Portal.ORIGIN + "/api/android-ui/manifest"),
            url -> (HttpsURLConnection)url.openConnection());
        selected = io.submit(() -> {
            UiStore local = new UiStore(dir,pin,directory -> {
                FileDescriptor fd = Os.open(directory.getPath(),OsConstants.O_RDONLY,0);
                try { Os.fsync(fd); } finally { Os.close(fd); }
            });
            UiStore.Bundle active = local.start(() -> {
                // Only a pending trial requires fresh installed evidence. Bound
                // even DNS stalls; an offline launch keeps the known-good UI.
                FutureTask<UiManifest> probe = new FutureTask<>(source::current);
                new Thread(probe,"spire-ui-confirm").start();
                try { return probe.get(1800,TimeUnit.MILLISECONDS); }
                finally { probe.cancel(true); }
            });
            store = local;
            return active;
        });
    }
    // The browser build caches unversioned assets. In the APK the verified
    // snapshot is the offline cache. Retire the old worker without deleting
    // storage or letting CacheStorage shadow signed bytes across releases.
    private static final byte[] RETIRE = ("self.addEventListener('install',e=>e.waitUntil(self.skipWaiting()));" +
        "self.addEventListener('activate',e=>e.waitUntil(self.registration.unregister()));").getBytes(StandardCharsets.UTF_8);

    InputStream open(String name) throws IOException {
        if (name.equals("sw.js")) return new ByteArrayInputStream(RETIRE);
        UiStore.Bundle active;
        try { active = selected.get(); } // WebView interception runs off the main thread.
        catch (java.util.concurrent.ExecutionException unavailable) { return null; }
        catch (InterruptedException e) { Thread.currentThread().interrupt(); throw new IOException(e); }
        return active == null ? null : active.open(name);
    }
    void rendered() {
        io.execute(() -> {
            if (store == null) return;
            try {
                store.healthy(selected.get());
                ready = true;
                // A completed server install can cause a fresh document load
                // sooner than the resume debounce interval.
                lastCheck = 0;
                check();
            } catch (Exception unavailable) { /* Never acknowledge an uncommitted trial. */ }
        });
    }
    void check() {
        if (!checking.compareAndSet(false,true)) return;
        io.execute(() -> {
            try {
                long now = System.nanoTime();
                if (!ready || (lastCheck != 0 && now-lastCheck < TimeUnit.SECONDS.toNanos(30))) return;
                lastCheck = now;
                store.stage(source);
            } catch (Exception unavailable) { /* Legacy, offline or invalid: keep this immutable session. */ }
            finally { checking.set(false); }
        });
    }
}
