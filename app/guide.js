// Where a ride goes: searching for places, the way there, the next turn, and the plan a group shares.
// The Android app does the same in live/Guide.kt; web/way-cases.json is checked by both.
import { haversine, U } from './core.js'
import { bearing } from './insights.js'
export const SEARCH = 'https://nominatim.openstreetmap.org', WAYS = 'https://routing.openstreetmap.de', SPARE = 'https://router.project-osrm.org'
/** The one record in a group's place for plans. Its name has the length the database asks for. */
export const PLAN = 'plan000000000000'
const DAYS = 7 * 86400000, OFF = 70

// ------------------------------------------------------------------ places
/** A position written as text, such as "12.9716, 77.5946" or a map link with it. */
export function readSpot(text) {
  const m = /(-?\d{1,2}\.\d{3,})\s*(?:,|%2C)\s*(-?\d{1,3}\.\d{3,})/i.exec(text); if (!m) return null
  const lat = +m[1], lng = +m[2]; return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { n: '', lat, lng } : null
}
let asked = 0
/** Asks OpenStreetMap's search service, only when the user taps Search: its rules forbid asking at every letter. */
export async function search(q, near, lang = globalThis.navigator?.language ?? 'en', get = (...a) => fetch(...a)) {
  const wait = asked + 1100 - Date.now(); if (wait > 0) await new Promise(r => setTimeout(r, wait)); asked = Date.now()
  const box = near ? `&viewbox=${[near.lng - 1, near.lat + 1, near.lng + 1, near.lat - 1].map(x => x.toFixed(2)).join()}` : ''
  const r = await get(`${SEARCH}/search?format=jsonv2&limit=8&accept-language=${encodeURIComponent(lang)}${box}&q=${encodeURIComponent(q)}`, { credentials: 'omit', signal: AbortSignal.timeout?.(15000) }); if (!r.ok) throw Error('search ' + r.status)
  return (await r.json()).map(x => { const all = String(x.display_name ?? ''), n = x.name || all.split(',')[0]; return { n, more: all.startsWith(n) ? all.slice(n.length).replace(/^[, ]+/, '') : all, lat: +x.lat, lng: +x.lon } }).filter(x => Number.isFinite(x.lat) && Number.isFinite(x.lng))
}

// ------------------------------------------------------------------ the way
export function unpack(s) { const out = []; let i = 0, a = 0, b = 0; const next = () => { let r = 0, k = 0, c; do { c = s.charCodeAt(i++) - 63; r |= (c & 31) << k; k += 5 } while (c >= 32); return r & 1 ? ~(r >> 1) : r >> 1 }; while (i < s.length) { a += next(); b += next(); out.push([a / 1e5, b / 1e5]) } return out }
const SKIP = ['depart', 'exit roundabout', 'exit rotary', 'notification', 'new name'], ROUND = ['roundabout', 'rotary', 'roundabout turn']
function kindOf({ type, modifier: m = '' }) {
  if (type === 'arrive') return 'arrive'; if (SKIP.includes(type)) return null; if (ROUND.includes(type)) return 'round'
  return !m || m === 'straight' ? null : m.replace(' ', '-')
}
/** An answer of the routing service (OSRM) as {pts, cum, length, secs, turns: [{at, kind, exit, name}]}. Null when there is no way. */
export function readWay(o) {
  const r = o?.routes?.[0]; if (!r) return null; const pts = [], cum = [], turns = []
  for (const [leg, s] of r.legs.flatMap((l, i) => l.steps.map(s => [i, s]))) {
    const k0 = kindOf(s.maneuver), kind = k0 === 'arrive' && leg < r.legs.length - 1 ? 'stop' : k0, line = unpack(s.geometry)
    for (const p of line) { const q = pts.at(-1); if (q && q[0] === p[0] && q[1] === p[1]) continue; cum.push(q ? cum.at(-1) + haversine(...q, ...p) : 0); pts.push(p) }
    if (kind) { const first = line[0], k = k0 === 'arrive' ? pts.length - 1 : pts.findLastIndex(p => first && p[0] === first[0] && p[1] === first[1]); turns.push({ at: cum[k] ?? 0, kind, exit: s.maneuver.exit ?? 0, name: s.name || s.ref || '' }) }
  }
  return pts.length > 1 ? { pts, cum, length: cum.at(-1), secs: r.duration, turns } : null
}
/** Where on the way a position is: {along, off} in metres. `last` keeps it from jumping to another part of the way that passes nearby. */
export function locate(way, lat, lng, last = null) {
  const kx = 111320 * Math.cos(lat * Math.PI / 180), ky = 110574; let best = null, low = Infinity
  for (let i = 1; i < way.pts.length; i++) {
    const ax = (way.pts[i - 1][1] - lng) * kx, ay = (way.pts[i - 1][0] - lat) * ky, dx = (way.pts[i][1] - lng) * kx - ax, dy = (way.pts[i][0] - lat) * ky - ay, l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / l)) : 0
    const off = Math.hypot(ax + t * dx, ay + t * dy), along = way.cum[i - 1] + t * (way.cum[i] - way.cum[i - 1]), cost = off + (last == null ? 0 : Math.min(60, Math.abs(along - last) * .05))
    if (cost < low) { low = cost; best = { along, off } }
  }
  return best
}
/** The next turn from there: {turn, dist, left, secs}. */
export function ahead(way, along) { const turn = way.turns.find(t => t.at > along + 8) ?? way.turns.at(-1), left = Math.max(0, way.length - along); return { turn, dist: Math.max(0, (turn?.at ?? way.length) - along), left, secs: way.length ? way.secs * left / way.length : 0 } }
/** The rest of the way as a line, for the map. */
export function rest(way, along, max = 1500) { const i = way.cum.findIndex(c => c > along), l = i < 0 ? [] : way.pts.slice(i), step = Math.max(1, Math.ceil(l.length / max)); return l.filter((_, k) => k % step === 0 || k === l.length - 1) }
/** The place that far along, and the direction the way has there. */
export function placeOn(way, along) {
  let i = way.cum.findIndex(c => c > along); if (i < 1) i = along <= 0 ? 1 : way.pts.length - 1
  const a = way.pts[i - 1], b = way.pts[i], l = way.cum[i] - way.cum[i - 1], t = l > 0 ? Math.max(0, Math.min(1, (along - way.cum[i - 1]) / l)) : 0
  return { lat: a[0] + (b[0] - a[0]) * t, lng: a[1] + (b[1] - a[1]) * t, dir: bearing(a[0], a[1], b[0], b[1]) }
}
/** Goes on along the way while the GPS is silent, as in a tunnel, for two minutes with the last speed. Only for the picture; nothing is recorded with it. The Android app has the same in Guide.kt. */
export function coast(at, fixAt, kmh, now) {
  if (!at?.way || !fixAt || now - fixAt < 4000 || at.off > 70 || kmh < 5) return null
  return Math.min(at.way.length, at.along + kmh / 3.6 * Math.min(now - fixAt, 120000) / 1000)
}
const SAY = { left: 'Turn left', right: 'Turn right', 'slight-left': 'Keep left', 'slight-right': 'Keep right', 'sharp-left': 'Turn sharp left', 'sharp-right': 'Turn sharp right', uturn: 'Make a U-turn', arrive: 'Arrive at the destination', stop: 'Arrive at your stop' }
export const sayTurn = t => t.kind === 'round' ? t.exit ? `Roundabout: take exit ${t.exit}` : 'Enter the roundabout' : SAY[t.kind] ?? 'Go on'
/** A distance to a turn, rounded so it doesn't flicker. */
export function near(m, s) { if (U.metric(s)) return m < 950 ? `${Math.max(10, Math.round(m / 10) * 10)} m` : `${(m / 1000).toFixed(m < 9950 ? 1 : 0)} km`; const mi = m / 1609.344; return mi < .19 ? `${Math.max(50, Math.round(m * 3.28084 / 50) * 50)} ft` : `${mi.toFixed(mi < 9.95 ? 1 : 0)} mi` }
export const lasts = secs => { const m = Math.max(1, Math.round(secs / 60)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min` }

// ------------------------------------------------------------------ the plan
const spot = p => p && Number.isFinite(p.lat) && Number.isFinite(p.lng) && Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180 ? { n: String(p.n ?? '').slice(0, 60), lat: p.lat, lng: p.lng } : null
export function readPlan(text) { try { const o = JSON.parse(text); return Number.isFinite(o.at) ? { from: spot(o.from), to: spot(o.to), n: String(o.n ?? '').slice(0, 24), at: o.at, ...(Array.isArray(o.via) && o.via.length && { via: o.via.map(spot).filter(Boolean).slice(0, 5) }) } : null } catch { return null } }
/** The plan as text that fits in one record. */
export function writePlan(p) { for (let size = 60; ; size -= 10) { const cut = s => s && { n: [...s.n].slice(0, size).join(''), lat: +s.lat.toFixed(6), lng: +s.lng.toFixed(6) }, t = JSON.stringify({ from: cut(p.from), to: cut(p.to), n: p.n, at: p.at, ...(p.via?.length && { via: p.via.map(cut) }) }); if (size <= 0 || new TextEncoder().encode(t).length <= 560) return t } }

export class Guide {
  /** `kind()` says which roads to use: car or bike. `tell(circle, place)` lets the others know. */
  constructor({ url, live, load, save, on = () => {}, tell = () => {}, kind = () => 'car', fetch: f = (...a) => fetch(...a), now = () => Date.now() }) {
    Object.assign(this, { url, live, persist: save, on, tell, kind, fetch: f, now })
    this.state = { solo: null, plans: {}, off: {}, wait: [], ...load }; this.reset(); this.problem = null; this.queue = Promise.resolve(); this.busy = false; this.arrived = null
  }
  reset() { this.shared = this.own = null; this.key = null; this.at = null; this.astray = 0; this.triedAt = 0; this.pause = 15000; this.problem = null }
  save() { this.persist(structuredClone(this.state)) }
  /** The newest plan that holds for us, with the groups that have it. */
  get plan() {
    const { solo, plans, off } = this.state, all = this.live.circles.map(c => plans[c.code] && { ...plans[c.code], code: c.code }).filter(p => p?.to && p.at > (off[p.code] ?? 0) && this.now() - p.at < DAYS); if (solo?.to) all.push(solo)
    const p = all.sort((a, b) => b.at - a.at)[0]; return p ? { ...p, codes: all.filter(x => x.code && x.at === p.at).map(x => x.code) } : null
  }
  /** The stops still to come. Only the Android app sets them; here they are followed. */
  get stops() { const p = this.plan; return p?.via?.slice(this.state.done?.at === p.at ? this.state.done.n : 0) ?? [] }
  set(from, to, codes, via = []) {
    const at = Math.max(this.now(), ...Object.values(this.state.plans).map(p => p.at + 1)), p = { from: spot(from), to: spot(to), n: this.live.name, at, ...(via.length && { via }) }; this.reset()
    if (codes.length) { this.state.solo = null; for (const c of codes) this.state.plans[c] = p; this.state.wait = [...new Set([...this.state.wait, ...codes])] } else this.state.solo = p
    this.save(); this.on(); this.live.circles.filter(c => codes.includes(c.code)).forEach(c => this.tell(c, p.to.n)); this.work(); return this.send(true)
  }
  /** Ends the guidance, here or for the whole group. */
  end(everyone) {
    const p = this.plan; if (!p) return; this.state.solo = null
    if (everyone) { for (const c of p.codes) this.state.plans[c] = { from: null, to: null, n: this.live.name, at: Math.max(this.now(), p.at + 1) }; this.state.wait = [...new Set([...this.state.wait, ...p.codes])] }
    else for (const [c, x] of Object.entries(this.state.plans)) this.state.off[c] = x.at
    this.reset(); this.save(); this.on(); return this.send(true)
  }
  async where(code) { const s = await this.live.seal(code); return { s, at: `${this.url}/g/${await s.place('plan')}/${PLAN}.json` } }
  async read(s, at) { const r = await this.fetch(at, { signal: AbortSignal.timeout?.(12000) }); if (!r.ok) throw Error(r.status); const o = await r.json(), text = typeof o?.d === 'string' ? await s.open(o.d, PLAN) : null; return text && readPlan(text) }
  inOrder(fn) { return this.queue = this.queue.then(fn, fn) }
  /** `fresh`: it was decided just now, so it wins over what is there, whatever the clocks say. */
  send(fresh = false) {
    return this.inOrder(async () => { for (const code of [...this.state.wait]) { if (!this.live.circles.some(c => c.code === code)) { this.state.wait = this.state.wait.filter(x => x !== code); continue }
      let p = this.state.plans[code]
      try { const { s, at } = await this.where(code)
        if (fresh) { const o = await this.read(s, at); if (o && o.at >= p.at && this.state.plans[code] === p) { const old = p.at, on = this.key === old; for (const [c, x] of Object.entries(this.state.plans)) if (x === p) this.state.plans[c] = { ...x, at: o.at + 1 }; p = this.state.plans[code]; if (on) this.key = p.at } }
        const r = await this.fetch(at, { method: 'PUT', signal: AbortSignal.timeout?.(12000), body: JSON.stringify({ d: await s.lock(writePlan(p), PLAN), t: { '.sv': 'timestamp' } }) }); if (r.ok && this.state.plans[code] === p) { this.state.wait = this.state.wait.filter(x => x !== code); this.save() } } catch { /* tried again at the next look */ }
    } })
  }
  /** Looks whether someone in our groups has set or ended a plan. */
  look() {
    return this.inOrder(async () => { let news = false
      for (const c of [...this.live.circles]) try {
        const { s, at } = await this.where(c.code), p = await this.read(s, at), had = this.state.plans[c.code]
        if (p && (!had || p.at > had.at)) { this.state.plans[c.code] = p; this.state.wait = this.state.wait.filter(x => x !== c.code); news = true }
      } catch { /* no connection */ }
      if (news) { this.save(); if (this.key !== this.plan?.at) this.reset(); this.on() }
    }).then(() => this.state.wait.length && this.send())
  }
  fix(lat, lng, acc) { if (acc != null && acc > 60) return; this.here = { lat, lng }; this.work() }
  async load(a, b, via = []) {
    const bike = this.kind() === 'bike', at = `/route/v1/driving/${[a, ...via, b].map(p => p.lng.toFixed(5) + ',' + p.lat.toFixed(5)).join(';')}?overview=false&steps=true&geometries=polyline`; let far = null
    for (const root of [`${WAYS}/routed-${bike ? 'bike' : 'car'}`, ...(bike ? [] : [SPARE])]) try {
      const r = await this.fetch(root + at, { credentials: 'omit', signal: AbortSignal.timeout?.(20000) }), o = await r.json(); if (o.code === 'NoRoute' || o.code === 'NoSegment') { far = 'No road leads there.'; continue } const w = r.ok && readWay(o); if (w) return w
    } catch { /* the other one */ }
    throw Error(far ?? "The way couldn't be loaded. indieTrip tries again by itself.")
  }
  /** Follows the way, and fetches one when there is none or we have left it. */
  async work() {
    const p = this.plan; if (!p) { if (this.key != null) this.reset(); return } if (this.key !== p.at) { this.reset(); this.key = p.at }
    const here = this.here; let way = this.own ?? this.shared
    if (way && here) {
      let f = locate(way, here.lat, here.lng, this.at?.along)
      if (this.own && this.shared) { const g = locate(this.shared, here.lat, here.lng); if (g.off < 25) { this.own = null; way = this.shared; f = g } }       // back on the way that everyone has
      // A stop counts when we were at it, or have driven past it
      const from = this.own ? this.base ?? 0 : 0, was = this.at?.way === way ? this.at.along : null
      way.turns.filter(t => t.kind === 'stop').forEach((t, i) => { const n = this.state.done?.at === p.at ? this.state.done.n : 0; if (from + i !== n) return; const q = placeOn(way, t.at)
        if (haversine(q.lat, q.lng, here.lat, here.lng) < 60 || was != null && was < t.at && f.along >= t.at && f.along - was < 500) { this.state.done = { at: p.at, n: n + 1 }; this.save() } })
      this.at = { ...f, way, ...ahead(way, f.along) }; this.astray = f.off > OFF ? this.astray + 1 : 0
      if (!this.arrived && this.at.left < 40 && f.off < OFF) this.arrived = p.at
    }
    const need = !this.shared && p.from ? 'shared' : here && (!way || this.astray >= 3) && this.arrived !== p.at ? 'own' : null
    if (!need || this.busy || this.now() - this.triedAt < this.pause) return this.on()
    this.busy = true; this.triedAt = this.now(); let w = null, trouble = null; const done = p.via?.length && this.state.done?.at === p.at ? this.state.done.n : 0
    try { w = await this.load(need === 'shared' ? p.from : here, p.to, (p.via ?? []).slice(need === 'shared' ? 0 : done)) } catch (e) { trouble = e.message }
    this.busy = false; if (this.plan?.at !== p.at) { this.triedAt = 0; return this.work() }       // another plan came meanwhile
    this.problem = trouble; if (w) { this[need] = w; if (need === 'own') this.base = done; this.astray = 0; this.at = null; this.pause = 15000; if (need === 'shared') this.triedAt = 0 } else this.pause = Math.min(300000, this.pause * 2)
    return w ? this.work() : this.on()
  }
}
