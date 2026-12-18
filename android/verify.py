"""Check the complete signed payload against the web build; no re-bundling allowed."""
import os
import pathlib
import sys
import zipfile

apk, root = map(pathlib.Path, sys.argv[1:])
prefix = 'assets/portal/'
with zipfile.ZipFile(apk) as z:
    names = z.namelist()
    assert len(names) == len(set(names))
    assert z.read('classes.dex').startswith(b'dex\n')
    assert b'https://spire.tmwrath.com' in z.read('classes.dex')
    assert z.read('assets/export-adapter.js') == pathlib.Path('android/assets/export-adapter.js').read_bytes()
    pin = os.environ.get('SPIRE_UI_PIN')
    if pin:
        assert z.read('assets/ui.pin') == pathlib.Path(pin).read_bytes()
        print('Verified embedded UI public pin.')
    else:
        assert 'assets/ui.pin' not in names
    assert {s for s in names if s.startswith('assets/') and not s.startswith(prefix)} == (
        {'assets/export-adapter.js','assets/ui.pin'} if pin else {'assets/export-adapter.js'})
    paths = {str(p.relative_to(root)) for p in root.rglob('*') if p.is_file() and p.suffix != '.gz'}
    assert paths == {s[len(prefix):] for s in names if s.startswith(prefix)}
    assert {'index.html','sw.js','manifest.webmanifest','voice/manifest.json'} <= paths
    for path in paths:
        assert z.read(prefix+path) == (root/path).read_bytes(), path
    print(f'Verified classes.dex and {len(paths)} byte-identical portal assets (excluding HTTP gzip copies).')
