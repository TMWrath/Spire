package com.tmwrath.spire;

import android.content.res.AssetManager;
import android.net.Uri;
import android.webkit.CookieManager;
import android.webkit.MimeTypeMap;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HashMap;
import java.util.Map;

/** The signed web build is served at the real HTTPS origin. Web API requests,
 * including streaming responses and all realtime traffic, stay in Chromium. */
final class Portal {
    static final String ORIGIN = UiManifest.ORIGIN;
    private static final String CSP = "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; "
        + "style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; "
        + "connect-src 'self' blob:; object-src 'none'; frame-src 'none'; base-uri 'self'; form-action 'self'; "
        + "font-src 'self' https: data:; frame-ancestors 'self'; upgrade-insecure-requests";
    private final AssetManager assets;
    private final AndroidUi updates;
    private final android.content.Context context;
    Portal(android.content.Context context, AndroidUi updates) { this.context=context; this.assets = context.getAssets(); this.updates = updates; }

    static boolean trusted(Uri uri) {
        return uri != null && "https".equals(uri.getScheme()) && "spire.tmwrath.com".equals(uri.getEncodedAuthority());
    }

    private static String mime(String path) {
        String ext = path.substring(path.lastIndexOf('.') + 1);
        switch (ext) {
            case "html": return "text/html";
            case "js": case "mjs": return "text/javascript";
            case "css": return "text/css";
            case "wasm": return "application/wasm";
            case "webmanifest": return "application/manifest+json";
            case "json": return "application/json";
            case "svg": return "image/svg+xml";
            case "woff2": return "font/woff2";
            default:
                String type = MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext);
                return type == null ? "application/octet-stream" : type;
        }
    }

    static WebResourceResponse deny() {
        return new WebResourceResponse("text/plain", "UTF-8", 403, "Forbidden", null, new ByteArrayInputStream(new byte[0]));
    }

    // Offline proof stays inside WebView. Never hand a session token to JS,
    // register a JS interface, or proxy an API request with native privileges.
    static boolean boundSession(String cookies) {
        if (cookies == null) return false;
        String session = null, marker = null;
        for (String part : cookies.split(";")) {
            String[] pair = part.trim().split("=", 2);
            if (pair.length != 2) continue;
            if (pair[0].equals("spire_session")) session = pair[1];
            if (pair[0].equals("spire_replica")) marker = pair[1];
        }
        if (session == null || session.isEmpty() || marker == null) return false;
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(("spire-offline-v1:" + session).getBytes(StandardCharsets.UTF_8));
            StringBuilder hex = new StringBuilder();
            for (byte b : digest) hex.append(String.format(java.util.Locale.ROOT, "%02x", b & 255));
            return hex.toString().equals(marker);
        } catch (java.security.NoSuchAlgorithmException unavailable) { return false; }
    }

    WebResourceResponse intercept(WebResourceRequest request) {
        Uri uri = request.getUrl();
        // WebView can intercept data: as well as HTTPS. The portal uses inline
        // SVG select arrows and local image backgrounds, never data: documents.
        if (!request.isForMainFrame() && "GET".equals(request.getMethod()) && "data".equals(uri.getScheme())) {
            String data = uri.getEncodedSchemeSpecificPart();
            if (data != null && data.startsWith("image/")) return null;
        }
        if (!trusted(uri)) return deny();
        if ("GET".equals(request.getMethod()) && uri.getPath()!=null && uri.getPath().matches("/api/android-app/local/[0-9a-f]{64}"))
            return AppUpdate.status(context,uri.getLastPathSegment());
        String path = uri.getPath();
        if (path == null || !path.startsWith("/") || path.contains("..") || path.contains("\\") || path.indexOf('\0') >= 0) return deny();
        if (path.startsWith("/api/")) return null;
        if (!"GET".equals(request.getMethod())) return deny();
        if (path.equals("/__spire/offline-binding")) {
            if (request.isForMainFrame() || !boundSession(CookieManager.getInstance().getCookie(ORIGIN + "/api/me"))) return deny();
            return new WebResourceResponse("text/plain", "UTF-8", 200, "OK", java.util.Collections.singletonMap("Cache-Control", "no-store"),
                    new ByteArrayInputStream("bound".getBytes(StandardCharsets.UTF_8)));
        }
        String name = path.equals("/") ? "index.html" : path.substring(1);
        try {
            InputStream stream = updates == null ? null : updates.open(name);
            if (stream == null) stream = assets.open("portal/" + name, AssetManager.ACCESS_STREAMING);
            Map<String,String> headers = new HashMap<>();
            headers.put("Content-Security-Policy", CSP);
            headers.put("X-Content-Type-Options", "nosniff");
            headers.put("Referrer-Policy", "no-referrer");
            headers.put("Cache-Control", updates == null ? "no-cache" : "no-store");
            String type = mime(name);
            return new WebResourceResponse(type, type.startsWith("text/") ? "UTF-8" : null, 200, "OK", headers, stream);
        } catch (IOException missing) {
            return deny();
        }
    }
}
