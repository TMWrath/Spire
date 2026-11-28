"""Disposable Linux integration test; requires requests and pexpect. Run from repo root."""
import os, pathlib, secrets, socket, subprocess, tempfile, time
import pexpect, requests

with tempfile.TemporaryDirectory() as root:
    sock = socket.socket(); sock.bind(('127.0.0.1', 0)); port = sock.getsockname()[1]; sock.close()
    origin = f'http://127.0.0.1:{port}'
    env = dict(os.environ, SPIRE_DATA=root, SPIRE_ORIGIN=origin, HOST='127.0.0.1', PORT=str(port))
    args = ['node', '--import', 'tsx']
    old, new, reset = [secrets.token_hex(20) for _ in range(3)]
    def start():
        p = subprocess.Popen(args+['server/index.ts'], env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
        assert b'Spire listening' in p.stdout.readline(); return p
    def stop():
        p.terminate(); out=p.communicate(timeout=10)[0]; assert p.returncode==0 and not any(x.encode() in out for x in (old,new,reset))
    def req(route, body=None, session=('', '')):
        return requests.request('GET' if body is None else 'POST',origin+'/api/'+route,json=body,headers={'Origin':origin,'Cookie':session[0],'X-CSRF-Token':session[1]},timeout=10)
    def login(secret,setup=False):
        r=req('setup' if setup else 'login',dict(username='owner',password=secret,reliquary='Test')); assert r.ok
        return ('spire_session='+r.cookies['spire_session'],r.json()['csrf'])
    def rejected(secret): assert req('login',dict(username='owner',password=secret)).status_code==401
    def change(current,secret,confirm,session): return req('profile/password',dict(current=current,newPassword=secret,confirm=confirm),session).status_code
    p=start()
    try:
        a=login(old,True); b=login(old); owner=req('me',session=a).json()['owner']; snapshot=req('snapshot',session=a).json()
        assert change(new,new,new,a)==403 and change(old,'short','short',a)==400 and change(old,new,old,a)==400
        assert change(old,new,new,(a[0],''))==403
        from concurrent.futures import ThreadPoolExecutor
        with ThreadPoolExecutor(2) as pool: assert sorted(pool.map(lambda s:change(old,new,new,s),(a,b)))==[200,401]
        for s in (a,b): assert req('me',session=s).status_code==401
        rejected(old); c=login(new); d=login(new)
        cli=lambda: pexpect.spawn(args[0],args[1:]+['server/reset-password.ts'],env=env,encoding='utf8',timeout=10)
        blocked=cli(); blocked.expect(pexpect.EOF); blocked.close(); assert blocked.exitstatus!=0
    finally: stop()
    data=lambda:{str(f):f.read_bytes() for f in pathlib.Path(root).rglob('*') if f.is_file() and f.name!='auth.json'}
    before=data(); proc=cli();proc.expect_exact('New password: ');assert not proc.getecho();proc.sendline(reset);proc.expect_exact('Confirm new password: ');assert not proc.getecho();proc.sendline(reset);proc.expect_exact('All sessions revoked.');proc.expect(pexpect.EOF);proc.close();assert proc.exitstatus==0 and before==data()
    p=start()
    try:
        for s in (a,b,c,d): assert req('me',session=s).status_code==401
        rejected(old);rejected(new); fresh=login(reset);assert req('me',session=fresh).json()['owner']==owner and req('snapshot',session=fresh).json()==snapshot
        for _ in range(10): assert change(old,new,new,fresh)==403
        assert change(old,new,new,fresh)==429
    finally: stop()
print('PASS: password change, race, recovery, revocation, restart and preservation')
