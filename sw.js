// Работа без интернета. Код берём из сети, если она есть, иначе из кэша; pdf.js и шрифты — сразу из кэша.
// Запросы к базе сюда не попадают: данными занимается js/sync.js.
const CACHE = 'akoquiz-2';
const SHELL = ['./', 'privacy.html', 'app.css', 'manifest.webmanifest', 'icons/icon-192.png', 'pdfjs/pdf.js', 'pdfjs/pdf.worker.js', ...['account', 'ai', 'app', 'art', 'cards', 'config', 'core', 'i18n', 'ingest', 'learn', 'parse', 'play', 'reader', 'store', 'sync'].map(f => `js/${f}.js`)];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== CACHE).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url), own = u.origin === location.origin, font = /^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname);
  if (e.request.method !== 'GET' || !(own || font)) return;
  const key = e.request.mode === 'navigate' && !u.pathname.endsWith('privacy.html') ? './' : e.request;
  const save = r => { if (r.ok) { const c = r.clone(); e.waitUntil(caches.open(CACHE).then(k => k.put(key, c))); } return r; };
  if (font || u.pathname.includes('/pdfjs/')) { e.respondWith(caches.match(key).then(r => r || fetch(e.request).then(save))); return; }
  e.respondWith(new Promise(done => {
    const t = setTimeout(() => caches.match(key).then(r => r && done(r)), 3500);      // слабая сеть: не ждём
    fetch(e.request, e.request.mode === 'navigate' ? {} : { cache: 'no-cache' }).then(r => { clearTimeout(t); done(save(r)); }).catch(() => { clearTimeout(t); caches.match(key).then(r => done(r || Response.error())); });
  }));
});
