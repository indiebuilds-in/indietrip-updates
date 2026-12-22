// Finds out what the start and end of each trip are called, from OpenStreetMap's search service (Nominatim).
// Its rules: at most one question a second, no bulk use, keep the answers. So answers stay with the trip and places nearby are reused.
import { haversine } from './core.js'
export const HOST = 'https://nominatim.openstreetmap.org'
export function placeOf(a = {}) {
  const city = a.city ?? a.town ?? a.village ?? a.municipality ?? a.city_district ?? a.county ?? a.state_district ?? a.state ?? ''
  return { name: a.road ?? a.neighbourhood ?? a.suburb ?? a.hamlet ?? city, city }
}
async function ask(lat, lng) {
  const r = await fetch(`${HOST}/reverse?format=jsonv2&zoom=17&lat=${lat.toFixed(5)}&lon=${lng.toFixed(5)}`, { credentials: 'omit', signal: AbortSignal.timeout?.(15000) })
  if (!r.ok) throw Error('names ' + r.status); return placeOf((await r.json()).address)      // the sea has no address: that is an answer too
}
/** `store.data()` is read, `store.save(id, from, to)` keeps an answer. At most `most` questions until the app is opened again. */
export class Names {
  constructor({ store, look = ask, wait = 1100, most = 60 }) { Object.assign(this, { store, look, wait, left: most, busy: false, last: 0 }) }
  near(p) {
    for (const t of this.store.data().trips) for (const [q, n] of [[t.points[0], t.from], [t.points.at(-1), t.to]]) if (n?.city && q && haversine(q.lat, q.lng, p.lat, p.lng) < 80) return n
  }
  async find(p) {
    const known = this.near(p); if (known) return known
    if (this.left <= 0) return null
    const pause = this.last + this.wait - Date.now(); if (pause > 0) await new Promise(r => setTimeout(r, pause))
    this.left--; this.last = Date.now(); return this.look(p.lat, p.lng)
  }
  async run() {
    if (this.busy) return; this.busy = true
    try {
      for (;;) {
        const d = this.store.data(), t = d.settings.placeNames && d.trips.filter(x => x.points.length && (!x.from || !x.to)).sort((a, b) => b.startedAt - a.startedAt)[0]; if (!t) return
        const from = t.from ?? await this.find(t.points[0]), to = from && (t.to ?? (haversine(t.points[0].lat, t.points[0].lng, t.points.at(-1).lat, t.points.at(-1).lng) < 80 ? from : await this.find(t.points.at(-1))))
        if (!this.store.data().settings.placeNames) return
        if (from) this.store.save(t.id, from, to)
        if (!from || !to) return
      }
    } catch { /* no connection: again next time */ } finally { this.busy = false }
  }
}
