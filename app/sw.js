// Opens without a connection. Online, the newest files always win.
const CACHE = 'indietrip-2'
const FILES = ['./', 'app.js', 'core.js', 'walkie.js', 'mic.js', 'gauge.js', 'style.css', 'manifest.webmanifest', 'icon.svg', 'icon-180.png', 'vendor/leaflet.js', 'vendor/leaflet.css']
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())))
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('indietrip-') && x !== CACHE).map(x => caches.delete(x)))).then(() => self.clients.claim())))
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url)
  if (e.request.method !== 'GET' || u.origin !== location.origin) return
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => { if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copy))) } return r })
    .catch(async () => await caches.match(e.request, { ignoreSearch: true }) ?? (e.request.mode === 'navigate' ? await caches.match('./') : undefined) ?? Response.error()))
})
