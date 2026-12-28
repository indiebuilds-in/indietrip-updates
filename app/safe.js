// What keeps the data safe: deleted trips for a month, one copy a day, and a note of what went wrong. Safe.kt is the same for Android.
import { activeVehicle } from './core.js'

export const DAYS = 30, KEEP = 7
const LONG = DAYS * 86400000
// ------------------------------------------------------------------ deleted trips
/** Moves trips to the deleted ones, which stay on this phone. */
export function drop(d, ids, now = Date.now()) {
  d.trash = [...d.trips.filter(t => ids.has(t.id)).map(trip => ({ trip, at: now, sprints: d.sprints.filter(s => s.tripId === trip.id).map(s => s.id) })), ...d.trash.filter(x => !ids.has(x.trip.id))]
  d.trips = d.trips.filter(t => !ids.has(t.id)); d.sprints = d.sprints.map(x => ids.has(x.tripId) ? { ...x, tripId: null } : x); old(d, now)
}
export function back(d, id) {
  const x = d.trash.find(x => x.trip.id === id); if (!x) return
  const t = d.vehicles.some(v => v.id === x.trip.vehicleId) ? x.trip : { ...x.trip, vehicleId: activeVehicle(d)?.id ?? x.trip.vehicleId }
  d.trash = d.trash.filter(o => o !== x); d.trips = [...d.trips.filter(o => o.id !== id), t].sort((a, b) => b.startedAt - a.startedAt); d.sprints = d.sprints.map(s => x.sprints.includes(s.id) && s.tripId == null ? { ...s, tripId: id } : s)
}
/** True when something was too old. */
export function old(d, now = Date.now()) { const n = d.trash.length; if (d.trash.some(x => now - x.at > LONG)) d.trash = d.trash.filter(x => now - x.at <= LONG); return n !== d.trash.length }
export const left = (x, now = Date.now()) => Math.min(DAYS, Math.max(1, Math.floor((LONG - (now - x.at)) / 86400000) + 1))

// ------------------------------------------------------------------ one copy a day
const through = (b, s) => new Response(new Blob([b]).stream().pipeThrough(s)).arrayBuffer()
/** `db` is {get, write, keys(from, to)}. The copies lie under "stash:", which isn't read when the app starts. */
export class Copies {
  constructor(db, day) { this.db = db; this.day = day; this.done = null }
  at(uid) { return `stash:copy:${uid || 'phone'}:` }
  async list(uid) { const a = this.at(uid); return (await this.db.keys(a, a + ';')).map(k => ({ key: k, day: k.slice(a.length) })).sort((x, y) => x.day < y.day ? 1 : -1) }
  /** Keeps the first version of each day. */
  async keep(data, uid) {
    const key = this.at(uid) + this.day(Date.now()); if (this.done === key || !globalThis.CompressionStream) return; this.done = key
    try { const text = JSON.stringify(data), l = await this.list(uid); if (l.some(x => x.key === key)) return
      await this.db.write({ [key]: await through(text, new CompressionStream('gzip')) }, l.slice(KEEP - 1).map(x => x.key)) } catch { /* no room: the data itself comes first */ }
  }
  async read(key) { try { return await new Response(new Blob([await this.db.get(key)]).stream().pipeThrough(new DecompressionStream('gzip'))).text() } catch { return null } }
  async clear(uid) { await this.db.write({}, (await this.list(uid)).map(x => x.key)); this.done = null }
}

// ------------------------------------------------------------------ what went wrong
/** Only where in the code: a message could hold a place or a name, so it stays out unless the browser wrote it about the code itself. */
export function report(e, version, agent, when) {
  const name = String(e?.name ?? 'Error').slice(0, 40), own = /^(TypeError|ReferenceError)$/.test(name) && !/:\/\//.test(e.message) ? ': ' + String(e.message).slice(0, 160) : ''
  const at = String(e?.stack ?? '').split('\n').map(l => l.replace(/^ *at /, '').match(/([\w$.<>]*)[^\w$.<>]*(?:https?:\/\/\S*\/)([\w.-]+\.js)[^:]*:(\d+):(\d+)/)).filter(Boolean).slice(0, 25).map(m => `  at ${m[1] || '?'} ${m[2]}:${m[3]}:${m[4]}`)
  return [`indieTrip web ${version}`, agent, when, '', name + own, ...at].join('\n')
}
/** Being offline isn't a fault of the app. */
export const minor = e => !e || ['AbortError', 'NetworkError', 'TimeoutError', 'NotAllowedError', 'Trouble'].includes(e.name) || /failed to fetch|load failed|networkerror|dynamically imported/i.test(e.message ?? '')
