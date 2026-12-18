package com.tmwrath.spire;

import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.io.RandomAccessFile;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.StandardCopyOption;
import java.security.MessageDigest;
import static com.tmwrath.spire.UiManifest.require;

/** One writer on the process IO queue. A single atomic pointer covers all
 * slots and the high-water mark. No archive paths ever become filenames. */
final class UiStore {
    interface DirectorySync { void sync(File directory) throws Exception; }
    interface Check { UiManifest current() throws Exception; }
    interface Source extends Check {
        void download(UiManifest manifest, OutputStream out) throws Exception;
    }
    private static final String NONE = "-", ID = "[1-9][0-9]{0,15}-" + UiManifest.HEX;
    private final File dir;
    private final UiManifest.Pin pin;
    private final DirectorySync directorySync;
    private long high;
    private String good = NONE, previous = NONE, pending = NONE;
    private boolean tried, started;

    UiStore(File dir, UiManifest.Pin pin, DirectorySync directorySync) throws Exception {
        this.dir = dir;
        this.pin = pin;
        this.directorySync = directorySync;
        require(dir.isDirectory() || dir.mkdir());
        File state = file("state");
        if (!state.exists()) {
            // Never infer a lower floor from surviving files after state loss.
            String[] names = dir.list();
            require(names != null && (names.length == 0 || (names.length == 1 && names[0].equals("state.new"))));
            commit(pin.floor,NONE,NONE,NONE,false);
            return;
        }
        String text = new String(read(state,512),StandardCharsets.US_ASCII);
        String[] fields = text.split(" ",-1);
        require(fields.length == 6 && fields[5].equals(checksum(text.substring(0,text.lastIndexOf(' ')))));
        high = UiManifest.number(fields[0]);
        for (int i=1; i<=3; i++) {
            if (NONE.equals(fields[i])) continue;
            require(fields[i].matches(ID) && UiManifest.number(fields[i].split("-")[0]) <= high);
        }
        good = fields[1]; previous = fields[2]; pending = fields[3];
        require(fields[4].equals("0") || fields[4].equals("1"));
        tried = fields[4].equals("1");
        require(NONE.equals(pending) ? !tried : pending.startsWith(high + "-"));
        high = Math.max(high,pin.floor);
    }
    private File file(String name) { return new File(dir,name); }
    private static byte[] read(File f, int limit) throws IOException {
        try (InputStream in = new FileInputStream(f)) { return UiManifest.read(in,limit); }
    }
    private static String checksum(String line) throws Exception {
        return UiManifest.hex(MessageDigest.getInstance("SHA-256").digest(line.getBytes(StandardCharsets.US_ASCII)));
    }
    private static void write(File f, byte[] bytes) throws IOException {
        try (FileOutputStream out = new FileOutputStream(f)) { out.write(bytes); out.getFD().sync(); }
    }
    private void move(String from, String to) throws IOException {
        Files.move(file(from).toPath(),file(to).toPath(),StandardCopyOption.ATOMIC_MOVE,StandardCopyOption.REPLACE_EXISTING);
    }
    private void commit(long floor, String active, String backup, String staged, boolean trial) throws Exception {
        String line = floor + " " + active + " " + backup + " " + staged + (trial ? " 1" : " 0");
        write(file("state.new"),(line + " " + checksum(line)).getBytes(StandardCharsets.US_ASCII));
        move("state.new","state");
        high = floor; good = active; previous = backup; pending = staged; tried = trial;
        directorySync.sync(dir);
    }
    private void clean() {
        String[] names = dir.list();
        if (names == null) return;
        for (String name : names) {
            if (!name.matches("(?:part|" + ID + ")\\.(?:pack|manifest)")) continue;
            String id = name.substring(0,name.indexOf('.'));
            if (!id.equals(good) && !id.equals(previous) && !id.equals(pending)) file(name).delete();
        }
    }

    static final class Bundle {
        final UiManifest manifest;
        private final File pack;
        Bundle(UiManifest manifest, File pack) throws Exception {
            this.manifest = manifest; this.pack = pack;
            require(pack.length() == manifest.total);
            byte[] buffer = new byte[32768];
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            try (InputStream in = new FileInputStream(pack)) {
                for (UiManifest.Asset asset : manifest.assets.values()) {
                    for (int left = asset.size; left > 0;) {
                        int n = in.read(buffer,0,Math.min(left,buffer.length));
                        require(n > 0);
                        digest.update(buffer,0,n);
                        left -= n;
                    }
                    require(asset.hash.equals(UiManifest.hex(digest.digest())));
                }
                require(in.read() == -1);
            }
        }
        // Bind the bytes actually served too. Never mix in a different build's
        // individual chunks if storage changes after startup validation.
        InputStream open(String name) throws IOException {
            UiManifest.Asset asset = manifest.assets.get(name);
            require(asset != null);
            byte[] data = new byte[asset.size];
            try (RandomAccessFile in = new RandomAccessFile(pack,"r")) {
                in.seek(asset.offset);
                in.readFully(data);
                require(asset.hash.equals(UiManifest.hex(MessageDigest.getInstance("SHA-256").digest(data))));
                return new ByteArrayInputStream(data);
            } catch (java.security.NoSuchAlgorithmException e) { throw new IOException(e); }
        }
    }
    private Bundle load(String id) {
        if (NONE.equals(id)) return null;
        try {
            UiManifest manifest = new UiManifest(read(file(id+".manifest"),UiManifest.LIMIT),pin);
            require(id.equals(manifest.id));
            return new Bundle(manifest,file(id+".pack"));
        } catch (Exception invalid) { return null; }
    }
    // Called only once per process. A failed trial is never automatically
    // retried at the same sequence, even if it has a different signature.
    Bundle start(Check source) throws Exception {
        require(!started); started = true;
        clean();
        Bundle local = load(good);
        if (local == null && !NONE.equals(good)) {
            local = load(previous);
            commit(high,local == null ? NONE : previous,NONE,pending,tried);
        }
        if (NONE.equals(pending)) return local;
        Bundle candidate = tried ? null : load(pending);
        if (candidate == null) {
            commit(high,good,previous,NONE,false);
            clean();
            return local;
        }
        // A later server upgrade, rollback, legacy server, logout or network
        // outage between download and launch must not authorize a new trial.
        try { if (!pending.equals(source.current().id)) return local; }
        catch (Exception unavailable) { return local; }
        commit(high,good,previous,pending,true);
        return candidate;
    }
    void healthy(Bundle running) throws Exception {
        if (tried && running != null && pending.equals(running.manifest.id)) {
            commit(high,pending,good,NONE,false);
            clean();
        }
    }
    boolean stage(Source source) throws Exception {
        if (!started || tried) return false;
        UiManifest next = source.current();
        if (next.sequence <= high) return false;
        clean();
        require(dir.getUsableSpace() > next.total + 32L*1024*1024);
        try {
            try (FileOutputStream out = new FileOutputStream(file("part.pack"))) {
                source.download(next,out);
                out.getFD().sync();
            }
            new Bundle(next,file("part.pack"));
            write(file("part.manifest"),next.encoded);
            require(next.id.equals(source.current().id));
            move("part.pack",next.id+".pack");
            move("part.manifest",next.id+".manifest");
            directorySync.sync(dir);
            commit(next.sequence,good,previous,next.id,false);
            return true;
        } finally { clean(); }
    }
}
