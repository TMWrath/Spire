package com.tmwrath.spire;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.security.KeyFactory;
import java.security.MessageDigest;
import java.security.PublicKey;
import java.security.Signature;
import java.security.spec.X509EncodedKeySpec;
import java.util.Arrays;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.regex.Pattern;

/** Mirrors server/android-ui-format.ts. Pin, origin and native API are APK inputs, never network inputs. */
final class UiManifest {
    static final int API = 1, LIMIT = 256 * 1024;
    static final String ORIGIN = "https://spire.tmwrath.com";
    static final String HEX = "[0-9a-f]{64}";
    private static final Pattern PATH = Pattern.compile("(?:[A-Za-z0-9_-][A-Za-z0-9_@.-]{0,79}/){0,7}[A-Za-z0-9_-][A-Za-z0-9_@.-]{0,79}");
    private static final Pattern WEB = Pattern.compile(".*\\.(?:js|mjs|css|svg|woff2?|ttf|png|jpg|jpeg|webp|gif|ico|webmanifest|json|txt|md|wasm|cact)");
    final String installed, version, id;
    final long sequence;
    final byte[] encoded;
    final Map<String,Asset> assets = new LinkedHashMap<>();
    int total;

    static void require(boolean condition) throws IOException {
        if (!condition) throw new IOException("Invalid Android UI data");
    }
    static String hex(byte[] bytes) {
        StringBuilder result = new StringBuilder(bytes.length * 2);
        for (byte b : bytes) result.append(Character.forDigit((b & 255) >>> 4,16)).append(Character.forDigit(b & 15,16));
        return result.toString();
    }
    static long number(String value) throws IOException {
        require(value.matches("0|[1-9][0-9]{0,15}"));
        long n = Long.parseLong(value);
        require(n <= 9007199254740991L);
        return n;
    }
    private static byte[] base64(String value) throws IOException {
        byte[] decoded = Base64.getDecoder().decode(value);
        require(Base64.getEncoder().encodeToString(decoded).equals(value));
        return decoded;
    }
    static byte[] read(InputStream in, int limit) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buffer = new byte[8192];
        for (int n; (n = in.read(buffer)) != -1;) {
            require(n > 0 && out.size() + n <= limit);
            out.write(buffer,0,n);
        }
        return out.toByteArray();
    }
    private static String[] lines(byte[] bytes, int limit) throws IOException {
        require(bytes.length > 0 && bytes.length <= limit && bytes[bytes.length-1] == '\n');
        for (byte b : bytes) require(b == '\n' || (b >= 32 && b < 127));
        return new String(bytes,0,bytes.length-1,StandardCharsets.US_ASCII).split("\n",-1);
    }
    static final class Pin {
        final PublicKey key;
        final String product;
        final long floor;
        Pin(byte[] bytes) throws Exception {
            String[] data = lines(bytes,512), fields = data[0].split(" ",-1);
            require(data.length == 1 && fields.length == 4 && fields[0].equals("spire-ui-pin-v1"));
            product = fields[1];
            require(product.equals("spire-server/stable") || product.equals("spire-server/naspi-test"));
            floor = number(fields[2]);
            byte[] spki = base64(fields[3]);
            // id-ecPublicKey + named curve prime256v1, uncompressed point.
            require(spki.length == 91 && hex(spki).startsWith("3059301306072a8648ce3d020106082a8648ce3d03010703420004"));
            key = KeyFactory.getInstance("EC").generatePublic(new X509EncodedKeySpec(spki));
            require(Arrays.equals(key.getEncoded(),spki));
        }
    }
    static final class Asset {
        final int offset, size;
        final String hash;
        Asset(int offset, int size, String hash) { this.offset = offset; this.size = size; this.hash = hash; }
    }
    UiManifest(byte[] bytes, Pin pin) throws Exception {
        String[] rows = lines(bytes,LIMIT);
        require(rows.length >= 4 && rows.length <= 1026 && rows[0].length() <= 96);
        int start = rows[0].length() + 1;
        Signature verifier = Signature.getInstance("SHA256withECDSA");
        verifier.initVerify(pin.key);
        verifier.update(bytes,start,bytes.length-start);
        require(verifier.verify(base64(rows[0])));
        String[] fields = rows[1].split(" ",-1);
        require(fields.length == 9 && fields[0].equals("spire-android-ui-v1") && fields[1].equals(ORIGIN));
        require(fields[2].equals(pin.product) && fields[7].equals(Integer.toString(API)));
        sequence = number(fields[3]); version = fields[4]; installed = fields[6];
        require(sequence > pin.floor && version.matches("[0-9]{1,8}\\.[0-9]{1,8}\\.[0-9]{1,8}"));
        require(fields[5].matches("sha256:" + HEX) && installed.matches(HEX) && fields[8].matches(HEX));
        encoded = bytes;
        MessageDigest digest = MessageDigest.getInstance("SHA-256");
        digest.update(bytes,start,bytes.length-start);
        id = sequence + "-" + hex(digest.digest());
        String previous = "";
        boolean script = false;
        for (int i = 2; i < rows.length; i++) {
            String[] parts = rows[i].split(" ",-1);
            require(parts.length == 3 && parts[0].matches(HEX));
            long size = number(parts[1]);
            require(size > 0 && size <= 24*1024*1024 && total + size <= 64*1024*1024);
            String name = parts[2];
            require(name.length() <= 180 && name.compareTo(previous) > 0 && !name.contains("..") && !name.startsWith("api/"));
            require(PATH.matcher(name).matches() && (name.equals("index.html") || WEB.matcher(name).matches()));
            assets.put(name,new Asset(total,(int)size,parts[0]));
            total += (int)size;
            previous = name;
            if (name.startsWith("assets/") && name.endsWith(".js")) script = true;
        }
        require(script && assets.containsKey("index.html"));
    }
}
