"""Offline JVM tests for the Java shell. Requires cached Robolectric 4.14.1/API 35.
No network resolver, WebView engine, adb, emulator or device. Run after build-local.sh.
"""
import os
from pathlib import Path
import subprocess
import tempfile
import zipfile

root = Path(__file__).resolve().parent
home = Path.home()
cache = Path(os.getenv('GRADLE_USER_HOME', home / '.gradle')) / 'caches/modules-2/files-2.1'
java = Path(os.getenv('JAVA_HOME', '/usr/lib/jvm/java-21-openjdk-arm64')) / 'bin'
api = home / '.m2/repository/org/robolectric/android-all-instrumented/15-robolectric-12650502-i7'
framework = api / ('android-all-instrumented-' + api.name + '.jar')
sdk = Path(os.getenv('ANDROID_HOME', home / 'Android/Sdk')) / 'platforms/android-35/android.jar'
apk = Path(os.getenv('SPIRE_TEST_APK', root / 'build/Spire-local.apk')).resolve()
for file in [framework, sdk, apk]:
    if not file.is_file():
        raise SystemExit(f'Missing local prerequisite: {file}')

with tempfile.TemporaryDirectory(dir=root / 'build') as work:
    out = Path(work)
    jars = [out]
    for spec in [
        'org.robolectric/*/4.14.1', 'org.robolectric/nativeruntime-dist-compat/1.0.16',
        'org.ow2.asm/*/9.7.1', 'junit/junit/4.13.2', 'org.hamcrest/hamcrest-core/1.3',
        'javax.inject/javax.inject/1', 'javax.annotation/javax.annotation-api/1.3.2',
        'com.google.guava/guava/33.3.1-jre', 'com.google.guava/failureaccess/1.0.2',
        'org.conscrypt/conscrypt-openjdk-uber/2.5.2', 'org.bouncycastle/bcprov-jdk18on/1.78.1',
        'org.jetbrains.kotlin/kotlin-stdlib/2.1.20', 'androidx.annotation/annotation-jvm/1.9.1',
        'com.almworks.sqlite4java/sqlite4java/1.0.392', 'com.ibm.icu/icu4j/75.1',
        'com.google.code.findbugs/jsr305/3.0.2', 'org.yaml/snakeyaml/2.3',
    ]:
        matches = sorted(cache.glob(spec + '/*/*.jar'))
        if not matches:
            raise SystemExit(f'Missing cached dependency: {spec}')
        jars.extend(matches)
    for coord in ['androidx.test/monitor/1.7.2', 'androidx.test.espresso/espresso-idling-resource/3.6.1']:
        aar, = cache.glob(coord + '/*/*.aar')
        with zipfile.ZipFile(aar) as archive:
            classes = out / (aar.stem + '.jar')
            classes.write_bytes(archive.read('classes.jar'))
            jars.append(classes)
    config = out / 'com/android/tools/test_config.properties'
    config.parent.mkdir(parents=True)
    config.write_text(f'android_resource_apk={apk}\nandroid_merged_manifest={root / "AndroidManifest.xml"}\n'
                      'android_custom_package=com.tmwrath.spire\n')
    # Instrumented classes implement Robolectric-only interfaces and must not
    # be on the javac classpath. Compile the Activity against the public SDK.
    compile_cp = os.pathsep.join(map(str, [sdk, *jars]))
    cp = os.pathsep.join(map(str, [framework, *jars]))
    rc = subprocess.run([java / 'javac', '-proc:none', '--release', '17', '-cp', compile_cp, '-d', out,
                         *sorted((root / 'src').rglob('*.java')), *sorted((root / 'test').rglob('*.java'))]).returncode
    if rc:
        raise SystemExit(rc)
    raise SystemExit(subprocess.run([java / 'java', '-Xmx768m', '-Djava.awt.headless=true',
                                     f'-Djava.io.tmpdir={out}', '-Drobolectric.offline=true',
                                     f'-Drobolectric.dependency.dir={api}', '-cp', cp,
                                     'org.junit.runner.JUnitCore', 'com.tmwrath.spire.SpireActivityTest']).returncode)
