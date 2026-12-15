// Bluejai portal service worker: lets the portal be installed and opens it quickly.
// Always tries the network first, so updates arrive straight away; falls back to the
// last copy if there is no signal. Never stores anything from the database.
// It must never hand the browser an empty answer: that is what broke the portal on
// some iPhones ("Returned response is null").
const CACHE = 'bluejai-portal-v42';
self.addEventListener('install', e => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));

const offline = () => new Response(
  '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Bluejai portal</title>' +
  '<body style="font-family:system-ui,sans-serif;padding:32px;color:#131a33;text-align:center"><h1 style="font-size:22px">You appear to be offline</h1>' +
  '<p>Check your signal or Wi-Fi, then <a href="./">try again</a>.</p></body>',
  { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } });

self.addEventListener('fetch', e => {
  const req = e.request;
  const u = new URL(req.url);
  if (req.method !== 'GET' || u.origin !== self.location.origin) return;
  if (/\.(mp4|webm)$/i.test(u.pathname)) return; // videos stream straight from the network, never cached
  const isPage = req.mode === 'navigate';
  e.respondWith((async () => {
    try {
      const r = await fetch(req);
      if (r && r.ok && r.type === 'basic') { const c = r.clone(); caches.open(CACHE).then(x => x.put(req, c)).catch(() => {}); }
      if (r) return r;
    } catch (err) { /* no network: fall through to the saved copy */ }
    const saved = (await caches.match(req)) || (isPage ? (await caches.match('./index.html')) || (await caches.match('./')) : null);
    if (saved) return saved;
    return isPage ? offline() : Response.error();
  })());
});
