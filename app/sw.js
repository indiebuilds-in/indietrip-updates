importScripts('lang/translate.js')
const CACHE = 'indietrip-42'
const FILES = ['./', 'app.js', 'core.js', 'insights.js', 'pages.js', 'garage.js', 'vendor/inter.woff2', 'vendor/inter-money.woff2', 'names.js', 'where.js', 'fuel.js', 'account.js', 'push.js', 'walkie.js', 'mic.js', 'gauge.js', 'cluster.js', 'lang.js', 'lang/translate.js', 'lang/hi.txt', 'lang/changes.txt', 'news.js', 'dash.js', 'mapdash.js', 'guide.js', 'ride.js', 'tiles.js', 'camera.js', 'sky.js', 'skyview.js', 'skyart.js', 'routes.js', 'sync.js', 'cloud.js', 'totals.js', 'film.js', 'reel.js', 'more.js', 'block.js', 'motion.js', 'safe.js', 'native.js', 'style.css', 'manifest.webmanifest', 'icon.svg', 'icon-180.png', 'vendor/leaflet.js', 'vendor/leaflet.css']
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())))
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('indietrip-') && x !== CACHE).map(x => caches.delete(x)))).then(() => self.clients.claim())))
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url)
  if (e.request.method !== 'GET' || u.origin !== location.origin) return
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => { if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copy))) } return r })
    .catch(async () => await caches.match(e.request, { ignoreSearch: true }) ?? (e.request.mode === 'navigate' ? await caches.match('./') : undefined) ?? Response.error()))
})

// ------------------------------------------------------------------ notifications
// What arrives is sealed with the group's code, which only the phones have. So it is opened here.
const db = () => new Promise((ok, no) => { const r = indexedDB.open('indietrip', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error) })
const ask = (d, mode, fn) => new Promise((ok, no) => { const t = d.transaction('kv', mode), r = fn(t.objectStore('kv')); t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => no(t.error) })
const text = s => new TextEncoder().encode(s), bytes = s => Uint8Array.from(atob(s), c => c.charCodeAt(0))
async function open(circles, { g, m, d }) {
  for (const c of circles) {
    const k = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: text('indietrip-live-1'), iterations: 100000 }, await crypto.subtle.importKey('raw', text(c.code), 'PBKDF2', false, ['deriveBits']), 384))
    if ([...k.slice(0, 16)].map(x => x.toString(16).padStart(2, '0')).join('') !== g) continue
    const b = bytes(d), key = await crypto.subtle.importKey('raw', k.slice(16), 'AES-GCM', false, ['decrypt'])
    return { c, note: JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12), additionalData: text(m + '/push') }, key, b.slice(12)))) }
  }
}
const WORDS = { fuel: 'Need fuel', food: 'Food break', rest: 'Need a short break', wait: 'Wait for me', slow: 'Slow down', trouble: 'Vehicle problem', hazard: 'Danger on the road', ok: 'All OK' }
async function received(msg) {
  const x = await db(), get = k => ask(x, 'readonly', s => s.get(k)), user = await get('account'), found = user?.verified ? await open((await get('live'))?.circles ?? [], msg) : null
  if (!found || found.c.me === msg.m) return null
  if (found.c.blocked?.some(b => b.id === msg.m)) return { title: 'indieTrip', body: 'A message from someone you blocked was hidden', tag: 'hidden', silent: true, hide: true }
  const { c, note: n } = found, who = String(n.n ?? '').slice(0, 24) || 'Someone', at = Number.isFinite(n.lat) && Number.isFinite(n.lng) && Math.abs(n.lat) <= 90 && Math.abs(n.lng) <= 180 ? { lat: n.lat, lng: n.lng } : null
  if (Date.now() - n.at > 3600000) return null
  const make = (title, body, more) => ({ title, body, tag: msg.m + n.k, keep: { k: n.k, title, text: body, at: Date.now(), u: user.uid ?? null, ...(['sos', 'say', 'rest'].includes(n.k) && at) }, ...more })
  switch (n.k) {
    case 'talk': return make(`${who} is talking`, `${c.name} · Open indieTrip to listen`, { passing: true })
    case 'join': return make(`${who} joined`, c.name)
    case 'leave': return make(`${who} left the group`, c.name)
    case 'share': return make(`${who} is sharing their location`, c.name)
    case 'rest': return make(`${who} has stopped`, `${c.name} · Not moved for 15 minutes`)
    case 'plan': return n.x ? make(`${who} set the route`, `${c.name} · To: ${String(n.x).slice(0, 60)}`, { plan: true }) : null
    case 'say': return Object.hasOwn(WORDS, n.x) ? make(`${who}: ${WORDS[n.x]}`, c.name, { renotify: true, vibrate: [200, 100, 200], word: true }) : null
    case 'sos': {
      const h = { id: msg.g + msg.m, circle: c.name, name: who, at: n.at, ...at }, old = await get('help') ?? []
      await ask(x, 'readwrite', s => s.put([...old.filter(o => o.id !== h.id), h].slice(-20), 'help'))
      return make(`${who} needs help!`, at ? `${c.name} · Tap to see where they are` : `${c.name} · Their location isn't known`, { requireInteraction: true, renotify: true, vibrate: [600, 200, 600, 200, 600], sos: true })
    }
  }
}
/** For the Alerts tab. news.js writes to the same list. */
const remember = async n => { const t = (await db()).transaction('kv', 'readwrite'), s = t.objectStore('kv'), r = s.get('notices'); await new Promise((ok, no) => { r.onsuccess = () => s.put([n, ...r.result ?? []].slice(0, 300), 'notices'); t.oncomplete = ok; t.onerror = t.onabort = () => no(t.error) }) }
/** The words for notifications, in the language the app shows. */
async function tongue() {
  try { const l = languageOf((await ask(await db(), 'readonly', s => s.get('data')))?.settings?.language, navigator.language); return l === 'en' ? s => s : translator(await (await caches.match(`lang/${l}.txt`) ?? await fetch(`lang/${l}.txt`)).text()) } catch { return s => s }
}
self.addEventListener('push', e => e.waitUntil((async () => {
  let n = null; try { n = await received(e.data.json().data) } catch {}
  // Something must always be shown: an iPhone stops delivering to apps that stay silent.
  const { title, body, passing, sos, plan, word, keep, hide, ...rest } = n ?? { title: 'indieTrip', body: 'There is news in one of your groups', tag: 'news' }
  const seen = (await self.clients.matchAll({ type: 'window' })).filter(c => c.visibilityState === 'visible')
  const t = await tongue(); await self.registration.showNotification(t(title), { body: t(body), icon: 'icon-180.png', silent: seen.length > 0 && !rest.vibrate, ...rest })
  if (hide) return (await self.registration.getNotifications({ tag: rest.tag })).forEach(x => x.close())
  if (sos) seen.forEach(c => c.postMessage({ help: title }))
  if (plan || word) seen.forEach(c => c.postMessage({ said: t(title), plan: !!plan }))
  if (keep) { try { await remember(keep) } catch {} (await self.clients.matchAll({ type: 'window' })).forEach(c => c.postMessage({ news: true, note: keep })) }
  if (passing && seen.length) { await new Promise(r => setTimeout(r, 1500)); (await self.registration.getNotifications({ tag: rest.tag })).forEach(x => x.close()) }      // they hear it anyway
})()))
self.addEventListener('notificationclick', e => { e.notification.close(); e.waitUntil((async () => {
  const w = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true }))[0]
  if (e.notification.data?.pump) return w ? w.focus() : self.clients.openWindow('./')      // the question is on the screen there
  if (w) { w.postMessage({ live: true }); return w.focus() } return self.clients.openWindow('./#live')
})()) })
