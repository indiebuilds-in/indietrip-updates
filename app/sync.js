// Keeps several phones the same. Sync.kt on Android follows the same rules and reads what this writes; sync.test.mjs and SyncTest.kt check it.
// Everything is sealed with a key made from the sync code before it leaves the phone. On the server there is a list with one sealed record per
// thing (a trip, a fill-up, a vehicle…). Small things sit inside their record; large ones are zipped and cut into pieces somewhere else.
import { DEFAULTS, NAMES, complete, seal } from './core.js'

const KINDS = { vehicle: 'vehicles', trip: 'trips', sprint: 'sprints', fuel: 'fuel', expense: 'expenses', reminder: 'reminders', place: 'places', doc: 'docs', workshop: 'workshops', rule: 'rules', segment: 'segments' }
const LISTS = ['tags', ...NAMES], PIECE = 800, SMALL = 560
/** Settings that depend on a permission of this very phone aren't synced. */
const OWN = ['backgroundDetect'], synced = k => Object.hasOwn(DEFAULTS, k) && !OWN.includes(k), same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
const fits = (k, v) => v === null ? DEFAULTS[k] === null : Array.isArray(DEFAULTS[k]) ? Array.isArray(v) : DEFAULTS[k] === null ? typeof v === (k === 'activeVehicleId' ? 'string' : 'number') : typeof v === typeof DEFAULTS[k]
/** The settings that aren't as usual. */
const prefs = s => Object.keys(DEFAULTS).filter(k => synced(k) && s[k] !== undefined && !same(s[k], DEFAULTS[k]))
/** The chosen vehicle if it was ever used, otherwise the one that was used last. Null when nothing was. */
export function used(d) {
  const l = [...d.trips.map(t => [t.vehicleId, t.startedAt]), ...d.fuel.map(x => [x.vehicleId, x.date]), ...d.expenses.map(x => [x.vehicleId, x.date]), ...d.reminders.map(x => [x.vehicleId, 0]), ...d.docs.map(x => [x.vehicleId, 0])].filter(x => d.vehicles.some(v => v.id === x[0]))
  const a = d.settings.activeVehicleId; return l.some(x => x[0] === a) ? a : l.sort((x, y) => y[1] - x[1])[0]?.[0] ?? null
}
/** An account that only knows the unused vehicle of a new phone doesn't take away the one that is driven here. */
const better = (d, x, o) => x.i === 'activeVehicleId' && !x.b && x.l && used(d) === x.l.o.v && used({ ...d, settings: { ...d.settings, activeVehicleId: o.v } }) !== o.v
const enc = new TextEncoder(), dec = new TextDecoder(), hex = b => [...b].map(x => x.toString(16).padStart(2, '0')).join(''), random = n => hex(crypto.getRandomValues(new Uint8Array(n)))
const sha = async t => hex(new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(t))).slice(0, 8))
const through = async (bytes, s) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(s)).arrayBuffer())
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'
export const SyncCode = {
  /** S and 15 characters: longer than a group's code, because it guards everything. */
  make() { let s = 'S'; while (s.length < 16) { const n = crypto.getRandomValues(new Uint8Array(1))[0]; if (n < 248) s += ALPHABET[n % 31] } return s.match(/.{4}/g).join('-') },
  find(text) { const m = text.toUpperCase().match(new RegExp(`(?<![A-Z0-9])(S[${ALPHABET}]{3})[- ]?([${ALPHABET}]{4})[- ]?([${ALPHABET}]{4})[- ]?([${ALPHABET}]{4})(?![A-Z0-9])`)); return m && m.slice(1).join('-') },
}

// ------------------------------------------------------------------ a trip's points as columns of small differences: a fifth of the size
const COLS = [['t', 't', 1], ['a', 'lat', 1e7], ['o', 'lng', 1e7], ['k', 'kmh', 100], ['h', 'alt', 10]]
export function pack(t) {
  const pk = {}
  for (const [c, f, by] of COLS) { let last = 0; pk[c] = t.points.map(p => { if (p[f] == null) return null; const v = Math.round(p[f] * by), d = v - last; last = v; return d }) }
  return { ...t, points: [], pk }
}
export function unpack({ pk, ...t }) {
  if (!pk) return t
  const cols = COLS.map(([c, f, by]) => { let last = 0; return [f, pk[c].map(d => d == null ? null : (last += d) / by)] })
  return { ...t, points: pk.t.map((_, i) => Object.fromEntries(cols.map(([f, v]) => [f, v[i]]))) }
}

// ------------------------------------------------------------------ what there is on this phone
/** The same thing always gives the same text, whichever version saved it. */
const tidy = (kind, o) => { if (kind === 'names' || kind === 'setting') return o; const l = KINDS[kind], n = l === 'vehicles' ? o : complete({ vehicles: [], [l]: [o] })[l][0]; return Object.fromEntries(Object.keys(n).sort().map(k => [k, k === 'photos' ? [] : n[k]])) }
const known = new WeakMap()      // trips are replaced, never changed, so their sums can be kept
/** Leaves out what is empty, so that a new version with more fields doesn't see a change in everything. Photos stay on their phone. */
async function sum(kind, o) {
  if (kind === 'trip' && known.has(o)) return known.get(o)
  const { points, ...n } = tidy(kind, o); let t = JSON.stringify(n, (k, v) => v == null || v === false && kind !== 'setting' || Array.isArray(v) && !v.length && kind !== 'names' && kind !== 'setting' ? undefined : v)
  if (points) { const f = new Float64Array(points.length * 5); points.forEach((p, i) => f.set([p.t, p.lat, p.lng, p.kmh, p.alt ?? NaN], i * 5)); t += hex(new Uint8Array(await crypto.subtle.digest('SHA-256', f))) }
  const h = await sha(t); if (kind === 'trip') known.set(o, h); return h
}
export const things = d => [...Object.entries(KINDS).flatMap(([k, l]) => d[l].map(o => [k, o.id, o])), ...LISTS.filter(l => d[l]?.length).map(l => ['names', l, { l: d[l] }]), ...prefs(d.settings).map(k => ['setting', k, { v: d.settings[k] }])]
const find = (d, kind, i) => kind === 'setting' ? (prefs(d.settings).includes(i) ? { v: d.settings[i] } : null) : kind === 'names' ? (d[i]?.length ? { l: d[i] } : null) : d[KINDS[kind]]?.find(o => o.id === i) ?? null
function put(d, kind, i, o) {
  if (kind === 'names') { if (LISTS.includes(i)) d[i] = o ? o.l.filter(x => typeof x === 'string') : i === 'tags' ? [] : null; return }
  if (kind === 'setting') { if (synced(i)) d.settings = { ...d.settings, [i]: structuredClone(o ? o.v : DEFAULTS[i]) }; return }
  const l = KINDS[kind]; if (!l) return
  if (l === 'trips' && o) o = { ...o, photos: d.trips.find(x => x.id === i)?.photos ?? [] }
  if (l === 'expenses' && o) { const mine = d.expenses.find(x => x.id === i)?.photos; o = { ...o }; delete o.photos; if (mine?.length) o.photos = mine }      // invoices stay on their phone too
  if (!o) { if (l === 'vehicles' && d.vehicles.length < 2) return; d[l] = d[l].filter(x => x.id !== i) }
  else d[l] = d[l].some(x => x.id === i) ? d[l].map(x => x.id === i ? o : x) : [...d[l], o]
  if (l === 'trips') d.trips.sort((a, b) => b.startedAt - a.startedAt)
  if (l === 'vehicles' && !d.vehicles.some(v => v.id === d.settings.activeVehicleId)) d.settings = { ...d.settings, activeVehicleId: d.vehicles[0]?.id ?? null }
}
/** Both sides have it, and neither may lose: mileage only grows, and lists are joined. */
const both = (kind, mine, theirs, prefer) => kind === 'vehicle' ? { ...prefer, odometerKm: Math.max(mine.odometerKm, theirs.odometerKm) } : kind === 'names' ? { l: [...new Set([...theirs.l, ...mine.l])] } : prefer

export class Gone extends Error {}
class Stopped extends Error {}
/** What the cloud has can't be read, so it is left alone. */
class Unread extends Error {}
/** Vehicles first and trips late: a long trip on a weak connection mustn't keep a fill-up waiting. Settings last, as one of them names a vehicle. */
const rank = x => ({ vehicle: 0, trip: 2, setting: 3 })[x.k] ?? 1
export class Sync {
  /** `change(fn)` changes the app's data and gives true once it is stored: noting it any earlier could make something lost look deleted. `load`/`save` keep {code, base, at, mode}. */
  constructor({ url, load, save, data, change, on = () => {}, removed = () => {}, fetch: f = (...a) => fetch(...a), now = () => Date.now() }) {
    Object.assign(this, { url, persist: save, data, change, on, removed, fetch: f, now }); this.state = load ?? null; this.busy = null; this.again = false; this.problem = null; this.done = 0; this.total = 0; this.unread = 0; this.seals = {}
  }
  get code() { return this.state?.code ?? null }
  save() { this.persist(this.state && structuredClone(this.state)) }
  start(code, mode = 'join') { this.state = { code, base: {}, at: 0, mode }; this.problem = null; this.save(); this.on(); return this.run() }
  /** Stops here. The copy on the server and the other phones stay as they are. */
  stop() { this.state = null; this.problem = null; this.save(); this.on() }

  async ask(path, how) { const r = await this.fetch(`${this.url}/g/${path}.json${how ? '?print=silent' : ''}`, { ...how, signal: AbortSignal.timeout?.(30000) }); if (!r.ok) throw Error('server answered ' + r.status); return how ? null : await r.json() }
  patch(group, o) { return this.ask(group, { method: 'PATCH', body: JSON.stringify(Object.fromEntries(Object.entries(o).map(([k, d]) => [k, d == null ? null : { d, t: { '.sv': 'timestamp' } }]))) }) }
  async keys(code) { return this.seals[code] ??= await (async () => { const s = await seal(code); return { s, list: await s.place('sync') } })() }
  /** Everything the server has: key → record. */
  async list(code) {
    const { s, list } = await this.keys(code), out = new Map()
    for (const [k, r] of Object.entries(await this.ask(list) ?? {})) { const t = typeof r?.d === 'string' && await s.open(r.d, k); try { const o = JSON.parse(t); if (o.k && o.i && o.r) out.set(k, o) } catch {} }
    return out
  }
  /** How many trips and other things a code leads to, before joining. A vehicle and settings are all that a new phone has: nothing to ask about. */
  async look(code) { const l = [...(await this.list(code)).values()].filter(r => !r.x); return { trips: l.filter(r => r.k === 'trip').length, all: l.filter(r => r.k !== 'setting' && r.k !== 'vehicle').length } }
  /** Null: a piece is missing, because another phone is replacing it right now. */
  async read(c) {
    const { s } = await this.keys(this.code), parts = c.d ? null : await this.ask(c.v), t = parts && Array.from({ length: c.n }, (_, i) => parts['c' + String(i).padStart(15, '0')]?.d); if (!c.d && (!t || t.includes(undefined))) return null
    try {
      const o = JSON.parse(c.d ?? dec.decode(await through(await s.openBytes(t.join(''), c.v), new DecompressionStream('gzip')))), x = c.k === 'trip' ? unpack(o) : o
      if (c.k === 'setting' ? !('v' in x) || !fits(c.i, x.v) : c.k === 'names' ? !Array.isArray(x.l) : x.id !== c.i || [['trip', 'startedAt'], ['fuel', 'date'], ['expense', 'date']].some(([k, f]) => c.k === k && !Number.isFinite(x[f]))) throw 0
      return x
    } catch { throw new Unread() }
  }
  async write(key, kind, i, o, old) {
    const { s, list } = await this.keys(this.code), r = { k: kind, i, r: random(8) }
    if (!o) r.x = 1
    else {
      const t = JSON.stringify(kind === 'trip' ? pack(tidy(kind, o)) : tidy(kind, o)), whole = JSON.stringify({ ...r, d: t })
      if (enc.encode(whole).length <= SMALL) r.d = t
      else {
        r.v = random(16); const text = await s.lockBytes(await through(enc.encode(t), new CompressionStream('gzip')), r.v); r.n = Math.ceil(text.length / PIECE)
        for (let a = 0; a < r.n; a += 200) await this.patch(r.v, Object.fromEntries(Array.from({ length: Math.min(200, r.n - a) }, (_, j) => ['c' + String(a + j).padStart(15, '0'), text.slice((a + j) * PIECE, (a + j + 1) * PIECE)])))
      }
    }
    await this.patch(list, { [key]: await s.lock(JSON.stringify(r), key) }); if (old?.v) await this.drop([old]).catch(() => {}); return r.r
  }
  async drop(l) { for (const c of l) if (c.v) for (let a = 0; a < c.n; a += 500) await this.patch(c.v, Object.fromEntries(Array.from({ length: Math.min(500, c.n - a) }, (_, j) => ['c' + String(a + j).padStart(15, '0'), null]))) }
  /** Deletes the copy on the server, for every phone. The list goes first, so nobody sees half of it. */
  async erase(code = this.code) { const l = await this.list(code), { list } = await this.keys(code); if (l.size) await this.patch(list, Object.fromEntries([...l.keys()].map(k => [k, null]))); this.stop(); await this.drop([...l.values()]) }

  /** One round. Calls that come while it runs lead to one more round. */
  run() {
    if (!this.state) return Promise.resolve(); if (this.busy) { this.again = true; return this.busy }
    return this.busy = (async () => {
      try { let n = 0; do { this.again = false; this.done = this.total = 0; this.on(); if (await this.round()) this.again = true } while (this.again && this.state && ++n < 6); this.problem = null; if (n > 5) this.again = false }
      catch (e) { if (e instanceof Gone) { this.state = null; this.save(); this.problem = 'The cloud copy was deleted. Everything is still on this phone.' } else if (!(e instanceof Stopped) && this.state) this.problem = 'No connection. Sync tries again later.' }
      finally { this.busy = null; this.done = this.total = 0; this.on() }
      if (this.again && this.state && !this.problem) return this.run()          // another code was entered meanwhile
    })()
  }
  async round() {
    const st = this.state, { list } = await this.keys(st.code), cloud = await this.list(st.code), here = new Map(), replace = st.mode === 'replace', key = async (k, i) => sha(`${list}:${k}:${i}`), live = () => { if (this.state !== st) throw new Stopped() }
    if (!cloud.size && Object.keys(st.base).length) throw new Gone()
    for (const [k, i, o] of things(this.data())) here.set(await key(k, i), { k, i, o, h: await sum(k, o) })
    const down = [], up = []; let more = false
    for (const id of new Set([...cloud.keys(), ...here.keys(), ...Object.keys(st.base)])) {
      const c = cloud.get(id), l = here.get(id), b = st.base[id], mine = l ? l.h !== b?.h : !!b?.h, theirs = !!c && c.r !== b?.r, x = { id, c, l, b, k: (c ?? l ?? b).k, i: (c ?? l ?? b).i }
      if (c && (c.k === 'setting' ? !synced(c.i) : !KINDS[c.k] && c.k !== 'names')) continue                       // from a newer version
      if (!c && !l) { delete st.base[id]; continue }
      // What was set on a new phone joins the account, unless the account says something else.
      if (x.k === 'setting' && l && !b && c) { if (c.x) x.away = true; down.push(x); continue }
      if (replace && l && !b && x.k !== 'setting') { if (!c || c.x) x.away = true; down.push(x); continue }
      if (theirs && c.x && !l) st.base[id] = { k: c.k, i: c.i, r: c.r, h: null }
      else if (theirs && c.x && mine) up.push(x)                              // changed here, deleted there: it stays
      else if (theirs) down.push(x)
      else if (mine || !c) up.push(x)
    }
    down.sort((a, b) => rank(a) - rank(b)); up.sort((a, b) => rank(a) - rank(b))
    this.total = down.length + up.length; this.on(); let since = 0, lost = 0; const failures = []
    const step = () => { this.done++; this.on(); if (++since >= 10) { since = 0; if (this.state === st) this.save() } }
    /** Puts something into the app's data, unless the user changed it in the meantime. */
    const take = async (x, o, r, h) => {
      const now = find(this.data(), x.k, x.i), is = now ? await sum(x.k, now) : null; live()
      if (is !== (x.l?.h ?? null) || find(this.data(), x.k, x.i) !== now && x.k !== 'names' && x.k !== 'setting') { more = true; return }
      if (await this.change(d => { live(); put(d, x.k, x.i, o) }) === false) throw Error('not stored'); live(); if (!o && now?.photos?.length) this.removed(now.photos); if (r) st.base[x.id] = { k: x.k, i: x.i, r, h }
    }
    const away = down.filter(x => x.away), each = async (l, n, fn) => { const q = [...l]; await Promise.all(Array.from({ length: n }, async () => {
      // One thing that fails doesn't stop the others. Several: there is no connection.
      while (q.length) { try { await fn(q.shift()) } catch (e) { if (e instanceof Stopped || e.message === 'not stored') throw e; if (e instanceof Unread) lost++; else { failures.push(e); if (failures.length >= 3) { q.length = 0; throw e } } } step() }
    })) }
    try {
      const get = l => each(l, 4, async x => {
        if (x.c.x) return take(x, null, x.c.r, null)
        let o = await this.read(x.c); live(); if (!o) { if (replace) throw Error('a piece is missing'); return }        // being replaced right now: next time
        if (x.k === 'setting' && same(o.v, DEFAULTS[x.i])) return take(x, null, x.c.r, null)
        if (x.k !== 'names') o = tidy(x.k, o); const h = await sum(x.k, o)
        const now = x.k === 'setting' && better(this.data(), x, o) ? x.l.o : !x.l || replace || (x.b && x.l.h === x.b.h) ? o : both(x.k, x.l.o, o, x.b && x.i !== 'activeVehicleId' ? x.l.o : o)
        if (await sum(x.k, now) !== h) more = true                                               // what is new here goes up in the next round
        await take(x, now, x.c.r, h)
      })
      await get(down.filter(x => !x.away && x.k !== 'setting')); if (replace && failures.length) throw failures[0]
      // Only once the cloud's things are all here. A phone always keeps one vehicle.
      for (const x of away) { await take(x, null, x.c?.r, null); step() }
      if (replace) { delete st.mode; this.save() }
      await get(down.filter(x => !x.away && x.k === 'setting'))
      // The account has no chosen vehicle yet: the one that is used, not one that only came with the app.
      const chosen = await key('setting', 'activeVehicleId'), free = !cloud.has(chosen) && !st.base[chosen], v = free ? used(this.data()) : null; live()
      if (v && v !== this.data().settings.activeVehicleId) { more = true; if (await this.change(d => { live(); d.settings = { ...d.settings, activeVehicleId: v } }) === false) throw Error('not stored'); live() }
      const send = l => each(l, 3, async x => { const r = await this.write(x.id, x.k, x.i, x.l?.o ?? null, x.c); live(); st.base[x.id] = { k: x.k, i: x.i, r, h: x.l?.h ?? null } })
      await send(up.filter(x => x.k !== 'setting')); if (!(more && free)) await send(up.filter(x => x.k === 'setting'))
      this.unread = lost; if (failures.length) throw failures[0]
      st.at = this.now(); if (st.mode) delete st.mode
    } finally { if (this.state === st) this.save() }
    return more
  }
}
