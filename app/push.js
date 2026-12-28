// Notifications: this phone's address for them, and sending them to the others. Shown by sw.js, even with the app closed.
const enc = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const dec = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))
export const pushable = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window

/** Registers with Firebase and returns this browser's address. `old` is what this returned before. */
export async function address(reg, { key, app, project, vapid }, old, now = Date.now(), post = fetch) {
  const sub = await reg.pushManager.getSubscription() ?? await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: dec(vapid) })
  if (old?.endpoint === sub.endpoint && now - old.at < 7 * 864e5) return old
  const ask = async (url, headers, body) => { const r = await post(url, { method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': key, ...headers }, body: JSON.stringify(body) }); if (!r.ok) throw Error('push setup: ' + r.status); return r.json() }
  const id = crypto.getRandomValues(new Uint8Array(17)); id[0] = 0x70 | id[0] & 15
  const inst = await ask(`https://firebaseinstallations.googleapis.com/v1/projects/${project}/installations`, {}, { fid: enc(id).slice(0, 22), authVersion: 'FIS_v2', appId: app, sdkVersion: 'w:0.6.9' })
  const { token } = await ask(`https://fcmregistrations.googleapis.com/v1/projects/${project}/registrations`, { 'x-goog-firebase-installations-auth': 'FIS ' + inst.authToken.token }, { web: { endpoint: sub.endpoint, p256dh: enc(sub.getKey('p256dh')), auth: enc(sub.getKey('auth')), applicationPubKey: vapid } })
  return { token, endpoint: sub.endpoint, at: now }
}

/** Tells when a journey has come to rest: at least one move of 150 m, then 15 minutes without one. */
export class Rest {
  constructor(distance) { this.distance = distance; this.reset() }
  reset() { this.at = null; this.moved = this.told = false }
  fix(lat, lng, now) {
    if (!this.at || this.distance(...this.at, lat, lng) > 150) { this.moved = !!this.at; this.told = false; this.at = [lat, lng]; this.since = now; return false }
    if (!this.moved || this.told || now - this.since < 900000) return false
    return this.told = true
  }
}

export class Alerts {
  constructor({ live, server, bearer, fetch: f = (...a) => fetch(...a), now = () => Date.now() }) { Object.assign(this, { live, server, bearer, fetch: f, now }); this.talked = {} }
  /** Goes to everyone else in the circle. Resolves to {people, phones}; the text is sealed, so the server can't read it. */
  async send(c, kind, at, x) {
    const s = await this.live.seal(c.code), others = await this.live.others(c), to = [...new Set(others.map(p => p.key).filter(k => k && k !== this.live.key))].slice(0, 50)
    if (!to.length) return { people: others.length, phones: 0 }
    const d = await s.lock(JSON.stringify({ k: kind, n: this.live.name, at: this.now(), ...(at && { lat: at.lat, lng: at.lng }), ...(x && { x }) }), c.me + '/push')
    const r = await this.fetch(this.server, { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + await this.bearer() }, body: JSON.stringify({ to, g: s.group, m: c.me, d, urgent: kind === 'sos' }), signal: AbortSignal.timeout?.(20000) })
    if (!r.ok) throw Error('push server: ' + r.status)
    return { people: others.length, phones: (await r.json()).sent ?? 0 }
  }
  /** For news that may get lost without harm. */
  tell(c, kind, at, x) { return this.send({ ...c }, kind, at, x).catch(() => {}) }
  /** At most once a minute per circle. */
  talking(c) { const now = this.now(); if (now - (this.talked[c.code] ?? 0) < 60000) return; this.talked[c.code] = now; return this.tell(c, 'talk') }
  sos(circles, at) { return this.all(circles, 'sos', at) }
  async all(circles, kind, at, x) {
    const all = await Promise.all(circles.map(c => this.send(c, kind, at, x).catch(() => null))), sum = k => all.reduce((a, r) => a + (r?.[k] ?? 0), 0)
    return { people: sum('people'), phones: sum('phones'), failed: all.includes(null), at }
  }
}
/** What changed in a group between two looks at it, for phones without notifications. The words are those of sw.js. */
export function changesIn(before, list, now) {
  const out = [], was = new Map(before.map(p => [p.id, p])), is = new Set(list.map(p => p.id))
  for (const p of list) {
    const o = was.get(p.id), at = p.lat != null ? { lat: p.lat, lng: p.lng } : {}
    if (!o) out.push({ k: 'join', title: `${p.name} joined` }); else if (o.lat == null && p.lat != null) out.push({ k: 'share', title: `${p.name} is sharing their location` })
    if (p.said && Object.hasOwn(WORDS, p.said.what) && p.said.st > (o?.said?.st ?? 0) && now - p.said.at < 120000) out.push({ k: 'say', title: `${p.name}: ${WORDS[p.said.what][0]}`, ...at })
  }
  for (const o of before) if (!is.has(o.id) && now - o.at < 43200000) out.push({ k: 'leave', title: `${o.name} left the group` })      // the others were only silent for a week
  return out
}
/** The buttons for the ride: what they say, and their pictures. sw.js and live/Alerts.kt know the same words. */
export const WORDS = { fuel: ['Need fuel', 'fuel'], food: ['Food break', 'plate'], rest: ['Need a short break', 'pause'], wait: ['Wait for me', 'clock'], slow: ['Slow down', 'speedo'], trouble: ['Vehicle problem', 'tool'], hazard: ['Danger on the road', 'bell'], ok: ['All OK', 'check'] }
