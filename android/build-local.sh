#!/usr/bin/env bash
# Local development only. No release key, phone, service or Gradle cache required.
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
SDK=${ANDROID_SDK_ROOT:-${ANDROID_HOME:-$HOME/Android/Sdk}}
JAR="$SDK/platforms/android-35/android.jar"
TOOLS="$SDK/build-tools/35.0.0"
OUT=android/build
APK="$OUT/Spire-local.apk"
if [[ ${1:-} == --offline ]]; then
    # Payload-only verification. Never access a signing identity or a UI pin.
    unset SPIRE_UI_PIN
    APK="$OUT/Spire-offline-local-unsigned.apk"
fi
if [[ ! -s dist/index.html || ! -s dist/sw.js ]]; then printf 'Build the portal first.\n' >&2; exit 1; fi
mkdir -p "$OUT"
WORK=$(mktemp -d "$OUT/package.XXXXXXXX")
trap 'rm -rf -- "$WORK"' EXIT
mkdir -p "$WORK/compiled" "$WORK/bytecode" "$WORK/dex" "$WORK/res/drawable-nodpi"
cp public/spire-icon-512.png "$WORK/res/drawable-nodpi/spire.png"
aapt2 compile --dir android/res -o "$WORK/compiled"
aapt2 compile --dir "$WORK/res" -o "$WORK/compiled"
# Debian's arm64 aapt2 cannot read API 35 resource tables. Link with the SDK tool.
linker=("$TOOLS/aapt2")
if [[ $(uname -m) == aarch64 ]]; then linker=(box64 "${linker[@]}"); fi
BOX64_LOG=0 "${linker[@]}" link --manifest android/AndroidManifest.xml -I "$JAR" -o "$WORK/app.apk" "$WORK"/compiled/*.flat
javac --release 8 -classpath "$JAR" -d "$WORK/bytecode" android/src/com/tmwrath/spire/*.java
"$TOOLS/d8" --lib "$JAR" --min-api 26 --output "$WORK/dex" "$WORK"/bytecode/com/tmwrath/spire/*.class
python3 - "$WORK" <<'PY'
from pathlib import Path
import os,subprocess,sys,zipfile
work=Path(sys.argv[1]); root=Path('dist')
with zipfile.ZipFile(work/'app.apk','a',zipfile.ZIP_DEFLATED) as apk:
    apk.write(work/'dex/classes.dex','classes.dex')
    apk.write('android/assets/export-adapter.js','assets/export-adapter.js')
    if os.environ.get('SPIRE_UI_PIN'):
        # Pin is public and APK-authenticated. Never package a key file blindly.
        pin=Path(os.environ['SPIRE_UI_PIN']).read_bytes()
        subprocess.run(['node','--experimental-strip-types','--input-type=module','-e',
            "import {parseUiTrust} from './server/android-ui-format.ts'; import {readFileSync} from 'node:fs'; parseUiTrust(readFileSync(0))"],input=pin,check=True)
        apk.writestr('assets/ui.pin',pin)
    for path in sorted(root.rglob('*')):
        if path.is_file() and path.suffix!='.gz': apk.write(path,'assets/portal/'+str(path.relative_to(root)))
PY
zipalign -f 4 "$WORK/app.apk" "$WORK/aligned.apk"
if [[ ${1:-} == --offline ]]; then
    zipalign -c 4 "$WORK/aligned.apk"
    python3 android/verify.py "$WORK/aligned.apk" dist
    mv "$WORK/aligned.apk" "$APK"
    sha256sum "$APK"
    exit 0
fi
# A disposable local key, never an existing signing identity. Only its public certificate survives.
export LOCAL_PASS=$(openssl rand -hex 32)
keytool -genkeypair -alias local -keystore "$WORK/local.p12" -storetype PKCS12 -storepass:env LOCAL_PASS -keyalg RSA -keysize 3072 -validity 3650 -dname 'CN=Spire Local Test' -noprompt
"$TOOLS/apksigner" sign --ks "$WORK/local.p12" --ks-pass env:LOCAL_PASS --v4-signing-enabled false --out "$WORK/signed.apk" "$WORK/aligned.apk"
unset LOCAL_PASS
zipalign -c 4 "$WORK/signed.apk"
"$TOOLS/apksigner" verify --verbose --print-certs "$WORK/signed.apk"
aapt dump badging "$WORK/signed.apk" | awk '/^(package:|sdkVersion:|targetSdkVersion:|launchable-activity:|uses-permission:|application-label:)/'
python3 android/verify.py "$WORK/signed.apk" dist
mv "$WORK/signed.apk" "$APK"
sha256sum "$APK"
