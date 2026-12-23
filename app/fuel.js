// Mileage, and noticing a stop at a petrol pump. The Android app has the same in util/Fuel.kt and data/Pumps.kt.
import { haversine } from './core.js'

// CNG is sold by weight: its amounts are kilograms, everything else is litres.
export const PER_KG = 1.39      // litres of petrol that hold as much energy as one kilogram of CNG
export const isKg = type => /\b(bio-?)?c[nb]g\b/i.test(type ?? '')
const sorted = l => l.filter(f => f.liters > 0).sort((a, b) => a.odometerKm - b.odometerKm || a.date - b.date), sum = l => l.reduce((a, f) => a + f.liters, 0)

/** From the first full tank to the last one, for litres and for kilograms. `shared`: two kinds were used, so the distance on each is worked out from the energy. */
export function mileage(fills) {
  const all = sorted(fills), energy = l => l.reduce((a, f) => a + f.liters * (isKg(f.fuelType) ? PER_KG : 1), 0)
  return [false, true].map(kg => {
    const is = f => isKg(f.fuelType) === kg, a = all.findIndex(f => f.full && is(f)), b = all.findLastIndex(f => f.full && is(f)); if (a < 0 || a === b) return null
    const span = all.slice(a + 1, b + 1), own = span.filter(is), other = span.filter(f => !is(f)), km = all[b].odometerKm - all[a].odometerKm
    return km > 0 ? { kg, km: km * energy(own) / (energy(own) + energy(other)), amount: sum(own), shared: other.length > 0 } : null
  }).filter(Boolean).sort((a, b) => b.km - a.km)
}
/** Kilometres on a litre or a kilogram: from the fill-ups, or else what the user says. */
export const usual = (fills, v, kg) => { const m = mileage(fills).find(x => x.kg === kg); return m ? m.km / m.amount : (kg ? v.perKg : v.perL) || null }
/** What should still be in the tank: it was full once, or the user read the gauge, and since then the vehicle burned its usual amount. For the kind that was filled or read last. Null when nobody can know. */
export function left(fills, v, odometerKm) {
  const all = sorted(fills), g = v.gauge, seen = g ? all.filter(f => f.odometerKm < g.km || f.odometerKm === g.km && f.date <= g.at).length : -1        // so many fill-ups came before the gauge was read
  if (!g && !all.length) return null
  const kg = g && seen === all.length ? g.kg : isKg(all.at(-1).fuelType), tank = kg ? v.tankKg : v.tankL, start = all.findLastIndex(f => f.full && isKg(f.fuelType) === kg), read = !!g && g.kg === kg && seen > start; if (!(tank > 0) || !read && start < 0) return null
  const after = all.slice(read ? seen : start + 1), per = usual(fills, v, kg); if (!per || after.some(f => isKg(f.fuelType) !== kg)) return null
  let level = read ? tank * g.percent / 100 : tank, at = read ? g.km : all[start].odometerKm
  for (const f of after) { level = Math.min(tank, Math.max(0, level - (f.odometerKm - at) / per) + f.liters); at = f.odometerKm }
  level = Math.max(0, level - Math.max(0, odometerKm - at) / per); return { kg, amount: level, tank, km: level * per }
}
/** Since the full tank before this one, or null. */
export function since(fills, f) {
  if (!f.full) return null
  const all = sorted(fills), kg = isKg(f.fuelType); let amount = f.liters
  for (let i = all.findIndex(x => x.id === f.id) - 1; i >= 0; i--) {
    const x = all[i]; if (isKg(x.fuelType) !== kg) return null
    if (x.full) return f.odometerKm > x.odometerKm ? { kg, km: f.odometerKm - x.odometerKm, amount } : null
    amount += x.liters
  }
  return null
}

// ------------------------------------------------------------------ petrol pumps, from OpenStreetMap
const RADIUS = 3000, KEEP = 21 * 864e5, OWN = /petrol|pump|fuel|cng|gas station|bunk/i, clamp = (v, a, b) => Math.max(a, Math.min(b, v))
export const metres = (p, lat, lng) => p.box ? haversine(clamp(lat, p.box[0], p.box[2]), clamp(lng, p.box[1], p.box[3]), lat, lng) : haversine(p.lat, p.lng, lat, lng)
export const reach = p => p.box ? 20 : 45      // a point is the middle of the forecourt, an area has its real edge
export function pumpsOf(o) {
  if (o.remark && !o.elements.length) throw Error('busy')      // Overpass gave up: that isn't "no pumps here"
  return o.elements.filter(x => x.bounds || x.lat != null).map(x => {
    const t = x.tags ?? {}, b = x.bounds, name = t['name:en'] ?? t.name ?? t.brand ?? t.operator ?? '', sells = k => t[k] != null && t[k] !== 'no'
    const cng = !Object.keys(t).some(k => k.startsWith('fuel:') && k !== 'fuel:cng' && sells(k)) && (sells('fuel:cng') || isKg(name))
    return b ? { name, lat: (b.minlat + b.maxlat) / 2, lng: (b.minlon + b.maxlon) / 2, box: [b.minlat, b.minlon, b.maxlat, b.maxlon], cng } : { name, lat: x.lat, lng: x.lon, box: null, cng }
  })
}
const get = async url => { const r = await fetch(url, { credentials: 'omit', signal: AbortSignal.timeout?.(25000) }); if (!r.ok) throw Error('pumps ' + r.status); return r.json() }
export const ask = {
  /** All pumps in the area, from a place rounded to about 1 km. */
  around: async (lat, lng) => pumpsOf(await get('https://overpass-api.de/api/interpreter?data=' + encodeURIComponent(`[out:json][timeout:20];nwr[amenity=fuel](around:${RADIUS},${lat.toFixed(2)},${lng.toFixed(2)});out body bb;`))),
  /** When Overpass is down: the one thing on the map that is closest to here. */
  nearest: async (lat, lng) => {
    const o = await get(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&layer=poi&lat=${lat.toFixed(5)}&lon=${lng.toFixed(5)}`); if (o.category !== 'amenity' || o.type !== 'fuel') return null
    const b = o.osm_type !== 'node' && o.boundingbox?.map(Number); return { name: o.name ?? '', lat: +o.lat, lng: +o.lon, box: b ? [b[0], b[2], b[1], b[3]] : null, cng: isKg(o.name) }
  },
}
/** `data()` is read, `vehicle()` is the one moving, `save(v)` keeps the areas and the last stop, `found(at)` is told of a stop at a pump. */
export class Pumps {
  constructor({ data, vehicle, load, save = () => {}, found, look = ask, now = () => Date.now() }) { Object.assign(this, { data, vehicle, save, found, look, now, areas: load?.areas ?? [], last: load?.last ?? null, drove: 0, tries: 0, nextTry: 0, still: null, busy: false }) }
  async fix(lat, lng, kmh, t) {
    if (kmh >= 15) this.drove = t
    if (kmh > 5) { this.still = null; this.tries = 0; this.nextTry = 0; return }
    if (kmh < 3) this.still ??= t
    const since = this.still, d = this.data(); if (since == null || t - since < 60000 || t < this.nextTry || since - this.drove > 600000 || this.tries >= 3 || this.busy || !d.settings.pumpCheck) return
    const v = this.vehicle(); if (!v || v.type === 'bicycle') return
    const l = this.last; if (l && haversine(l.lat, l.lng, lat, lng) < 300 && since - l.at < 7200000) return
    if (d.fuel.some(f => f.vehicleId === v.id && Math.abs(since - f.date) < 1200000)) return
    this.tries++; this.nextTry = t + 20000; this.busy = true
    try {
      const p = await this.find(lat, lng); this.tries = 3
      if (p) { this.last = { name: p.name, lat, lng, at: since, vehicleId: v.id, cng: p.cng }; this.keep(); this.found(this.last) }
    } catch { /* no connection: twice more while it stands here */ } finally { this.busy = false }
  }
  keep() { this.save({ areas: this.areas, last: this.last }) }
  async find(lat, lng) {
    const own = this.data().places.filter(p => OWN.test(p.name)).map(p => [haversine(p.lat, p.lng, lat, lng), p]).filter(([m, p]) => m <= Math.min(100, p.radiusM)).sort((a, b) => a[0] - b[0])[0]?.[1]
    if (own) return { name: own.name, cng: isKg(own.name) }
    const now = this.now(), good = a => now - a.at >= 0 && now - a.at < KEEP, near = p => metres(p, lat, lng) <= reach(p)
    let area = this.areas.find(a => good(a) && haversine(a.lat, a.lng, lat, lng) < RADIUS - 300)
    if (!area) {
      const la = Math.round(lat * 100) / 100, ln = Math.round(lng * 100) / 100
      try { area = { lat: la, lng: ln, at: now, pumps: await this.look.around(la, ln) } } catch { const p = await this.look.nearest(lat, lng); return p && near(p) ? p : null }
      this.areas = [area, ...this.areas.filter(good)].slice(0, 80); this.keep()
    }
    return area.pumps.filter(near).sort((a, b) => metres(a, lat, lng) - metres(b, lat, lng))[0] ?? null
  }
}
