package com.tmwrath.spire;

import android.app.Activity;
import android.content.ClipData;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Looper;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.webkit.*;
import org.junit.*;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.android.controller.ActivityController;
import org.robolectric.annotation.Config;
import org.robolectric.annotation.ConscryptMode;
import org.robolectric.annotation.GraphicsMode;
import org.robolectric.annotation.Implementation;
import org.robolectric.annotation.Implements;
import org.robolectric.annotation.SQLiteMode;
import org.robolectric.fakes.RoboWebMessagePort;
import org.robolectric.shadows.ShadowActivity.IntentForResult;
import org.robolectric.shadows.ShadowWebView;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.Map;
import java.util.concurrent.atomic.AtomicReference;
import static org.junit.Assert.*;
import static org.robolectric.Shadows.shadowOf;

/** Android framework JVM tests, not an installed APK or Chromium renderer. */
@RunWith(RobolectricTestRunner.class)
@Config(sdk=35, shadows=SpireActivityTest.Workers.class)
@ConscryptMode(ConscryptMode.Mode.OFF) // No JNI for Linux ARM64; no networking in these tests.
@GraphicsMode(GraphicsMode.Mode.LEGACY)
@SQLiteMode(SQLiteMode.Mode.LEGACY)
public class SpireActivityTest {
    // Robolectric doesn't provide a service worker engine. Capture its registered
    // client so we can exercise the real request policy for both kinds of load.
    @Implements(ServiceWorkerController.class)
    public static class Workers {
        static ServiceWorkerClient client;
        @Implementation protected static ServiceWorkerController getInstance() {
            return new ServiceWorkerController() {
                final ServiceWorkerWebSettings settings = new ServiceWorkerWebSettings() {
                    boolean content = true, file = true, blocked;
                    int cache;
                    public void setAllowContentAccess(boolean value) { content = value; }
                    public boolean getAllowContentAccess() { return content; }
                    public void setAllowFileAccess(boolean value) { file = value; }
                    public boolean getAllowFileAccess() { return file; }
                    public void setBlockNetworkLoads(boolean value) { blocked = value; }
                    public boolean getBlockNetworkLoads() { return blocked; }
                    public void setCacheMode(int value) { cache = value; }
                    public int getCacheMode() { return cache; }
                };
                public ServiceWorkerWebSettings getServiceWorkerWebSettings() { return settings; }
                public void setServiceWorkerClient(ServiceWorkerClient value) { client = value; }
            };
        }
    }
    private ActivityController<SpireActivity> controller;
    private SpireActivity activity;
    private ViewGroup root;
    private WebView web;
    private ShadowWebView shadow;
    @Before public void create() {
        controller = Robolectric.buildActivity(SpireActivity.class).setup();
        activity = controller.get();
        ViewGroup content = activity.findViewById(android.R.id.content);
        root = (ViewGroup) content.getChildAt(0);
        assertEquals(1, root.getChildCount());
        web = (WebView) root.getChildAt(0);
        shadow = shadowOf(web);
    }
    @After public void destroy() {
        if (activity != null) controller.pause().stop().destroy();
    }
    @Test public void launchesOnlyPortalAndWakesOnResume() {
        assertEquals("com.tmwrath.spire", activity.getPackageName());
        assertEquals("https://spire.tmwrath.com/", shadow.getLastLoadedUrl());
        assertTrue(web.getSettings().getJavaScriptEnabled());
        assertTrue(web.getSettings().getDomStorageEnabled());
        assertFalse(web.getSettings().getAllowFileAccess());
        controller.pause().resume();
        assertTrue(shadow.wasOnResumeCalled());
        assertTrue(shadow.getLastEvaluatedJavascript().contains("spire-resume"));
        shadow.setCanGoBack(true);
        activity.onBackPressed();
        assertEquals(1, shadow.getGoBackInvocations());
        destroy(); activity = null;
        assertTrue(shadow.wasDestroyCalled());
    }
    @Test public void imeAndSystemBarsDoNotStack() {
        WindowInsets.Builder builder = new WindowInsets.Builder()
            .setInsets(WindowInsets.Type.systemBars(), Insets.of(0, 30, 0, 25))
            .setInsets(WindowInsets.Type.ime(), Insets.of(0, 0, 0, 370));
        root.dispatchApplyWindowInsets(builder.build());
        assertEquals(30, root.getPaddingTop());
        assertEquals(370, root.getPaddingBottom());
        root.dispatchApplyWindowInsets(builder.setInsets(WindowInsets.Type.ime(), Insets.NONE).build());
        assertEquals(25, root.getPaddingBottom());
    }
    @Test public void rotationAndBackgroundRetainTheWebView() throws Exception {
        assertNull(activity.getActionBar());
        assertNotNull(activity.getApplicationInfo().loadIcon(activity.getPackageManager()));
        assertTrue(activity.getApplicationInfo().theme != 0);
        Configuration changed = new Configuration(activity.getResources().getConfiguration());
        changed.orientation = Configuration.ORIENTATION_LANDSCAPE;
        changed.screenWidthDp = 900;
        changed.screenHeightDp = 390;
        controller.configurationChange(changed);
        assertSame(activity, controller.get());
        controller.pause().stop().restart().start().resume();
        assertSame(web, root.getChildAt(0));
        assertFalse(shadow.wasDestroyCalled());
        assertTrue(shadow.getLastEvaluatedJavascript().contains("spire-resume"));
    }
    private static class Capture extends PermissionRequest {
        final Uri origin;
        final String[] resources;
        boolean denied;
        String[] granted;
        Capture(String url, String... resources) { origin = Uri.parse(url); this.resources = resources; }
        public Uri getOrigin() { return origin; }
        public String[] getResources() { return resources; }
        public void grant(String[] value) { granted = value; }
        public void deny() { denied = true; }
    }
    @Test public void captureRequiresOriginAndAudioPermission() {
        WebChromeClient client = shadow.getWebChromeClient();
        String audio = PermissionRequest.RESOURCE_AUDIO_CAPTURE, video = PermissionRequest.RESOURCE_VIDEO_CAPTURE;
        String record = android.Manifest.permission.RECORD_AUDIO;
        Capture external = new Capture(Portal.ORIGIN + ".invalid", audio);
        Capture camera = new Capture(Portal.ORIGIN, video);
        client.onPermissionRequest(external);
        client.onPermissionRequest(camera);
        assertTrue(external.denied && camera.denied);
        shadowOf(activity.getApplication()).denyPermissions(record);
        Capture first = new Capture(Portal.ORIGIN, audio);
        client.onPermissionRequest(first);
        var prompt = shadowOf(activity).getLastRequestedPermission();
        assertArrayEquals(new String[]{record}, prompt.requestedPermissions);
        assertNull(first.granted);
        activity.onRequestPermissionsResult(prompt.requestCode, prompt.requestedPermissions,
            new int[]{PackageManager.PERMISSION_DENIED});
        assertTrue(first.denied);
        Capture canceled = new Capture(Portal.ORIGIN, audio);
        client.onPermissionRequest(canceled);
        client.onPermissionRequestCanceled(canceled);
        shadowOf(activity.getApplication()).grantPermissions(record);
        activity.onRequestPermissionsResult(prompt.requestCode, prompt.requestedPermissions,
            new int[]{PackageManager.PERMISSION_GRANTED});
        assertNull(canceled.granted);
        Capture valid = new Capture(Portal.ORIGIN, audio, video);
        client.onPermissionRequest(valid);
        assertArrayEquals(new String[]{audio}, valid.granted);
    }
    private static WebResourceRequest request(String url) {
        return request(url, true);
    }
    private static WebResourceRequest request(String url, boolean mainFrame) {
        return new WebResourceRequest() {
            public Uri getUrl() { return Uri.parse(url); }
            public boolean isForMainFrame() { return mainFrame; }
            public boolean isRedirect() { return false; }
            public boolean hasGesture() { return false; }
            public String getMethod() { return "GET"; }
            public Map<String,String> getRequestHeaders() { return Collections.emptyMap(); }
        };
    }
    @Test public void inlinePortalImagesStayAvailableWithoutAllowingDataNavigation() {
        WebViewClient client = shadow.getWebViewClient();
        for (String image : new String[]{"data:image/svg+xml,%3Csvg/%3E", "data:image/png;base64,iVBORw0KGgo="}) {
            assertNull(client.shouldInterceptRequest(web, request(image, false)));
            assertNull(Workers.client.shouldInterceptRequest(request(image, false)));
            assertEquals(403, client.shouldInterceptRequest(web, request(image)).getStatusCode());
            assertTrue(client.shouldOverrideUrlLoading(web, request(image)));
        }
        assertEquals(403, client.shouldInterceptRequest(web, request("data:text/html,hello", false)).getStatusCode());
    }
    @Test public void offlineBindingRequiresMatchingSessionAndNeverReturnsCookies() throws Exception {
        String value = java.util.UUID.randomUUID().toString();
        byte[] digest = java.security.MessageDigest.getInstance("SHA-256").digest(
                ("spire-offline-v1:" + value).getBytes(StandardCharsets.UTF_8));
        String marker = "spire_replica=" + java.util.HexFormat.of().formatHex(digest);
        assertFalse(Portal.boundSession(null));
        assertFalse(Portal.boundSession(marker));
        assertFalse(Portal.boundSession("spire_session=" + value));
        assertFalse(Portal.boundSession("spire_session=other; " + marker));
        assertTrue(Portal.boundSession(marker + "; spire_session=" + value));
        String url = Portal.ORIGIN + "/__spire/offline-binding";
        android.webkit.CookieManager jar = android.webkit.CookieManager.getInstance();
        try {
            jar.setCookie(Portal.ORIGIN, marker + "; Path=/; Secure");
            assertEquals(403, Workers.client.shouldInterceptRequest(request(url, false)).getStatusCode());
            jar.setCookie(Portal.ORIGIN, "spire_session=" + value + "; Path=/; Secure; HttpOnly");
            assertEquals(403, Workers.client.shouldInterceptRequest(request(url)).getStatusCode());
            WebResourceResponse proof = Workers.client.shouldInterceptRequest(request(url, false));
            assertEquals(200, proof.getStatusCode());
            assertEquals("no-store", proof.getResponseHeaders().get("Cache-Control"));
            assertEquals("bound", new String(proof.getData().readAllBytes(), StandardCharsets.UTF_8));
        } finally {
            jar.removeAllCookies(null);
        }
    }
    @Test public void readsPackagedPortalAndLeavesApiToBrowser() throws Exception {
        WebViewClient client = shadow.getWebViewClient();
        WebResourceResponse html = client.shouldInterceptRequest(web, request(Portal.ORIGIN + "/"));
        assertEquals(200, html.getStatusCode());
        assertEquals("text/html", html.getMimeType());
        assertTrue(html.getResponseHeaders().get("Content-Security-Policy").contains("connect-src 'self'"));
        String entry = new String(html.getData().readAllBytes(), StandardCharsets.UTF_8);
        String asset = entry.split("src=\"/assets/")[1].split("\"")[0];
        WebResourceResponse js = Workers.client.shouldInterceptRequest(request(Portal.ORIGIN + "/assets/" + asset));
        assertEquals("text/javascript", js.getMimeType());
        assertTrue(js.getData().readAllBytes().length > 0);
        WebResourceRequest stream = request(Portal.ORIGIN + "/api/live/events");
        assertNull(client.shouldInterceptRequest(web, stream));
        assertNull(Workers.client.shouldInterceptRequest(stream));
        for (String url : new String[]{"file:///index.html", "content://sample/test", "http://spire.tmwrath.com/",
            Portal.ORIGIN + ".invalid/", Portal.ORIGIN + "/%2e%2e/index.html", Portal.ORIGIN + "/missing.js"}) {
            assertEquals(403, client.shouldInterceptRequest(web, request(url)).getStatusCode());
            assertEquals(403, Workers.client.shouldInterceptRequest(request(url)).getStatusCode());
        }
    }
    @Test public void pinSelectsRetirementWithoutChangingRealtimeOrPageLifecycle() throws Exception {
        boolean pinned = java.util.Arrays.asList(activity.getAssets().list("")).contains("ui.pin");
        WebViewClient client = shadow.getWebViewClient();
        String rootUrl = Portal.ORIGIN + "/";
        WebResourceResponse page = client.shouldInterceptRequest(web, request(rootUrl));
        assertEquals(pinned ? "no-store" : "no-cache", page.getResponseHeaders().get("Cache-Control"));
        page.getData().close();
        WebResourceRequest script = request(rootUrl + "sw.js", false);
        for (WebResourceResponse sw : new WebResourceResponse[]{client.shouldInterceptRequest(web, script), Workers.client.shouldInterceptRequest(script)}) {
            assertEquals(200, sw.getStatusCode());
            assertEquals("text/javascript", sw.getMimeType());
            String worker = new String(sw.getData().readAllBytes(), StandardCharsets.UTF_8);
            if (pinned) {
                assertTrue(worker.contains("self.skipWaiting()"));
                assertTrue(worker.contains("self.registration.unregister()"));
                assertFalse(worker.contains("caches."));
                assertFalse(worker.contains("fetch"));
            } else assertTrue(worker.contains("self.clients.claim()"));
        }
        for (String endpoint : new String[]{"live/events", "live/previews", "live/files", "android-ui/manifest"}) {
            WebResourceRequest api = request(rootUrl + "api/" + endpoint, false);
            assertNull(client.shouldInterceptRequest(web, api));
            assertNull(Workers.client.shouldInterceptRequest(api));
        }
        client.onPageFinished(web, rootUrl);
        controller.pause();
        shadowOf(Looper.getMainLooper()).idleFor(java.time.Duration.ofSeconds(3));
        assertTrue(shadow.getLastEvaluatedJavascript().contains("__spireDocumentExport"));
        controller.resume();
        assertTrue(shadow.getLastEvaluatedJavascript().contains("spire-resume"));
        shadowOf(Looper.getMainLooper()).idleFor(java.time.Duration.ofSeconds(3));
        if (pinned) {
            String probe = shadow.getLastEvaluatedJavascript();
            assertTrue(probe.contains("#root > *"));
            assertTrue(probe.contains("navigator.serviceWorker.controller"));
            assertFalse(probe.contains("reload"));
        } else assertTrue(shadow.getLastEvaluatedJavascript().contains("spire-resume"));
        assertEquals(rootUrl, shadow.getLastLoadedUrl());
    }
    @Test public void filePickerFiltersResultsAndHandlesCancel() {
        WebChromeClient.FileChooserParams params = new WebChromeClient.FileChooserParams() {
            public int getMode() { return MODE_OPEN_MULTIPLE; }
            public String[] getAcceptTypes() { return new String[]{"image/*, video/*"}; }
            public boolean isCaptureEnabled() { return false; }
            public CharSequence getTitle() { return null; }
            public String getFilenameHint() { return null; }
            public Intent createIntent() { throw new AssertionError(); }
        };
        AtomicReference<Uri[]> received = new AtomicReference<>();
        WebChromeClient client = shadow.getWebChromeClient();
        assertTrue(client.onShowFileChooser(web, received::set, params));
        assertFalse(client.onShowFileChooser(web, received::set, params));
        IntentForResult first = shadowOf(activity).getNextStartedActivityForResult();
        assertEquals(Intent.ACTION_OPEN_DOCUMENT, first.intent.getAction());
        assertArrayEquals(new String[]{"image/*", "video/*"}, first.intent.getStringArrayExtra(Intent.EXTRA_MIME_TYPES));
        assertTrue(first.intent.getBooleanExtra(Intent.EXTRA_ALLOW_MULTIPLE, false));
        Uri photo = Uri.parse("content://sample/one"), video = Uri.parse("content://sample/two");
        ClipData clips = ClipData.newRawUri("one", photo);
        clips.addItem(new ClipData.Item(Uri.parse("file:///denied")));
        clips.addItem(new ClipData.Item(video));
        Intent result = new Intent(); result.setClipData(clips);
        activity.onActivityResult(first.requestCode, Activity.RESULT_OK, result);
        assertArrayEquals(new Uri[]{photo, video}, received.get());
        assertTrue(client.onShowFileChooser(web, received::set, params));
        activity.onActivityResult(first.requestCode, Activity.RESULT_CANCELED, null);
        assertNull(received.get());
    }
    @Test public void exportGoesToSelectedContentUri() throws Exception {
        shadow.getWebViewClient().onPageFinished(web, Portal.ORIGIN + "/");
        assertTrue(shadow.getLastEvaluatedJavascript().contains("__spireDocumentExport"));
        shadow.getLastEvaluatedJavascriptCallback().onReceiveValue("null");
        RoboWebMessagePort peer = shadow.getCreatedPorts().get(0)[1];
        peer.postMessage(new WebMessage("{\"type\":\"choose\",\"size\":3,\"name\":\"dir/a.txt\",\"mime\":\"text/plain;charset=utf-8\"}"));
        IntentForResult pick = shadowOf(activity).getNextStartedActivityForResult();
        assertEquals(Intent.ACTION_CREATE_DOCUMENT, pick.intent.getAction());
        assertEquals("dir_a.txt", pick.intent.getStringExtra(Intent.EXTRA_TITLE));
        assertEquals("text/plain", pick.intent.getType());
        Uri dest = Uri.parse("content://sample/saved");
        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        shadowOf(activity.getContentResolver()).registerOutputStream(dest, bytes);
        activity.onActivityResult(pick.requestCode, Activity.RESULT_OK, new Intent().setData(dest));
        awaitRead(peer, 1);
        peer.postMessage(new WebMessage("{\"type\":\"chunk\",\"bytes\":\"YWJj\"}"));
        awaitRead(peer, 2);
        peer.postMessage(new WebMessage("{\"type\":\"end\"}"));
        assertEquals("abc", bytes.toString("UTF-8"));
    }
    private void awaitRead(RoboWebMessagePort peer, int count) throws Exception {
        for (int i=0; i<100 && peer.getReceivedMessages().size()<count; i++) {
            Thread.sleep(10); shadowOf(Looper.getMainLooper()).idle();
        }
        assertEquals("{\"type\":\"read\"}", peer.getReceivedMessages().get(count-1));
    }
}
