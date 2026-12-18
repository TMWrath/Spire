// Bound to a main-frame MessagePort by SpireActivity. No JavaScript interface.
(() => {
  if (window !== top || window.__spireDocumentExport) return;
  let port, pending;
  const send = data => port.postMessage(JSON.stringify(data));
  const error = () => { pending = null; send({type: 'error'}); };
  const localBlob = url => url.startsWith('blob:' + location.origin + '/');
  async function start(url, name) {
    if (pending) { send({type: 'busy'}); return; }
    const job = pending = {offset: 0};
    try {
      const link = new URL(url);
      if (!localBlob(url) && !(link.origin === location.origin && link.pathname === '/api/attachment')) throw Error();
      // Start reading synchronously with click(), before even a detached link is revoked.
      const response = await fetch(url, {redirect: 'error', credentials: 'same-origin'});
      if (!response.ok || Number(response.headers.get('content-length')) > 512 * 1024 * 1024) throw Error();
      job.blob = await response.blob();
      if (job.blob.size > 512 * 1024 * 1024) throw Error();
      if (pending === job) send({type: 'choose', name: name || 'Spire', mime: job.blob.type, size: job.blob.size});
    } catch { if (pending === job) error(); }
  }
  async function command(e) {
    if (typeof e.data !== 'string') return;
    const job = pending;
    try {
      const data = JSON.parse(e.data);
      if (data.type === 'download') return start(data.url, data.name);
      if (data.type === 'cancel') { pending = null; return; }
      if (data.type !== 'read' || !job || !job.blob || job.reading) return;
      job.reading = true;
      if (job.offset === job.blob.size) { pending = null; send({type: 'end'}); return; }
      const chunk = new Uint8Array(await job.blob.slice(job.offset, job.offset + 49152).arrayBuffer());
      if (pending !== job) return;
      let bytes = '';
      for (const b of chunk) bytes += String.fromCharCode(b);
      job.offset += chunk.length;
      job.reading = false;
      send({type: 'chunk', bytes: btoa(bytes)});
    } catch { if (pending === job) error(); }
  }
  window.addEventListener('message', e => {
    if (port || !e.isTrusted || e.data !== 'spire-export' || e.ports.length !== 1) return;
    if (e.source !== null && (e.source !== window || e.origin !== location.origin)) return;
    port = e.ports[0]; pending = null; port.onmessage = command;
  });
  function handle(a) {
    if (!port || !a || !a.hasAttribute('download') || !localBlob(a.href)) return false;
    start(a.href, a.download); return true;
  }
  const click = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () { if (!handle(this)) return click.call(this); };
  document.addEventListener('click', e => {
    if (!e.defaultPrevented && e.target instanceof Element && handle(e.target.closest('a'))) e.preventDefault();
  }, true);
  Object.defineProperty(window, '__spireDocumentExport', {value: true});
})();
