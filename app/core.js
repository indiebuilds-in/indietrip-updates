// Logic without any screen: units, distances, the trip recorder and live sharing. Same rules as the Android app.
import { T, locale } from './lang.js'
import { bearing, begun, starters, starts, tagged, vehicleOf } from './insights.js'
export const MI = 1.609344
export const DEFAULTS = {
  units: 'metric', speedLimitKmh: 80, alertsOn: true, currency: '₹', activeVehicleId: null, gaugeStyle: 'analog',
  autoStart: true, autoStartKmh: null, autoStop: true, autoStopMinutes: 3, backgroundDetect: false,
  keepScreenOn: true, mapStyle: 'standard', theme: 'system',
  placeNames: true, hideEnds: false, weekStart: 1, currencyAfter: false, currencyDecimals: 0, coordStyle: 'decimal', gaugeMaxKmh: null, gaugeColor: 'auto', showCompass: true, showCoords: false, showG: false,
  speedDecimals: false, startTab: 'speedo', pip: true, pumpCheck: true, pumpAfterS: 60, dueNotes: true, economy: 'perUnit', brand: true,
  stats: ['distance', 'time', 'avg', 'max', 'alt', 'alerts'], statsBig: false, weather: true, skyArt: true, aqiScale: 'auto', dashTurn: true, dashStyle: 'map', dashNorth: false, language: 'auto', voice: true, sayPlace: 'area', welcome: 'open', welcomeText: '',
}
/** Fields that came later get their usual value, so older data and backups keep working. */
const NEW = { trips: { tag: 'personal', auto: false, imported: false, from: null, to: null, note: null, fav: false, skipStats: false, engine: null }, fuel: { fuelType: null, paidWith: null }, expenses: { paidWith: null, workshopId: null } }
export const LISTS = ['trips', 'sprints', 'fuel', 'expenses', 'reminders', 'places', 'docs', 'workshops', 'tags', 'rules', 'segments']
/** The user's own names. null: the usual ones, see names() in insights.js. */
export const NAMES = ['fuelTypes', 'payTypes', 'stations']
export function complete(d) {
  const out = { vehicles: d.vehicles.map(v => ({ tankL: null, tankKg: null, perL: null, perKg: null, gauge: null, levelL: null, levelKg: null, onPetrol: false, tags: [], ...v })), settings: { ...DEFAULTS, ...d.settings } }
  for (const k of LISTS) out[k] = (Array.isArray(d[k]) ? d[k] : []).filter(Boolean).map(x => NEW[k] ? { ...NEW[k], ...x } : x)
  for (const t of out.trips) { t.points ??= []; t.violations ??= []; t.tags ??= []; t.photos ??= []; t.engine ??= null }
  for (const k of NAMES) out[k] = Array.isArray(d[k]) ? d[k].filter(x => typeof x === 'string' && x) : null
  for (const r of out.rules) r.days ??= []
  out.trash = (Array.isArray(d.trash) ? d.trash : []).filter(x => x?.trip?.id && Number.isFinite(x.at)).map(x => ({ sprints: [], ...x, trip: { ...NEW.trips, points: [], violations: [], tags: [], photos: [], ...x.trip } }))
  return out
}
export const id = () => crypto.randomUUID().slice(0, 12)
export function emptyData() {
  const v = { id: id(), name: 'My car', type: 'car', plate: null, odometerKm: 0, tankL: null, tankKg: null, perL: null, perKg: null, gauge: null, levelL: null, levelKg: null, onPetrol: false }
  return complete({ vehicles: [v], settings: { activeVehicleId: v.id } })
}

// ------------------------------------------------------------------ units
const n0 = v => Math.round(v).toLocaleString('en-US')
export const U = {
  metric: s => s.units === 'metric',
  speed: (k, s) => s.units === 'metric' ? k : k / MI,
  toKmh: (v, s) => s.units === 'metric' ? v : v * MI,
  speedUnit: s => s.units === 'metric' ? 'km/h' : 'mph',
  temp: (v, s) => s.units === 'metric' ? [Math.round(v), '°C'] : [Math.round(v * 9 / 5 + 32), '°F'],
  distVal: (m, s) => s.units === 'metric' ? m / 1000 : m / 1000 / MI,
  distUnit: s => s.units === 'metric' ? 'km' : 'mi',
  dist(m, s) { const v = U.distVal(m, s); return v.toFixed(v < 10 ? 2 : v < 100 ? 1 : 0) + ' ' + U.distUnit(s) },
  odo: (km, s) => n0(s.units === 'metric' ? km : km / MI) + ' ' + U.distUnit(s),
  alt: (m, s) => s.units === 'metric' ? Math.round(m) + ' m' : Math.round(m * 3.28084) + ' ft',
  spd: (k, s) => Math.round(U.speed(k, s)) + ' ' + U.speedUnit(s),
  dur(sec) { const t = Math.max(0, Math.floor(sec)), h = Math.floor(t / 3600), m = Math.floor(t % 3600 / 60), x = String(t % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${x}` : `${m}:${x}` },
  durShort(sec) { const t = Math.max(0, Math.floor(sec)), h = Math.floor(t / 3600), m = Math.floor(t % 3600 / 60); return h ? `${h}h ${String(m).padStart(2, '0')}m` : `${m} min` },
  economyUnit: (s, kg) => s.units !== 'metric' ? kg ? 'mi/kg' : 'MPG' : s.economy === 'per100' ? kg ? 'kg/100' : 'L/100' : kg ? 'km/kg' : 'km/L',
  /** The number and its unit; the amount is in litres, or in kilograms with `kg`. */
  economy(km, l, s, kg = false) { return [!(km > 0 && l > 0) ? '—' : (s.units !== 'metric' ? km / MI / (kg ? l : l / 3.78541) : s.economy === 'per100' ? l / km * 100 : km / l).toFixed(1), U.economyUnit(s, kg)] },
  /** From km on a litre or kilogram to the number people use, and back: both ways are the same sum for L/100 km. */
  perAmount(x, s, kg, back) { const k = MI / (kg ? 1 : 3.78541); return s.units !== 'metric' ? back ? x * k : x / k : s.economy === 'per100' ? 100 / x : x },
  money(v, s) { const n = v.toLocaleString('en-US', { minimumFractionDigits: s.currencyDecimals, maximumFractionDigits: s.currencyDecimals }); return s.currencyAfter ? `${n} ${s.currency}` : s.currency + n },
  coords(lat, lng, s) { const one = (v, a, b) => { const t = Math.round(Math.abs(v) * 36000); return `${Math.floor(t / 36000)}°${String(Math.floor(t / 600) % 60).padStart(2, '0')}′${(t % 600 / 10).toFixed(1).padStart(4, '0')}″${v < 0 ? b : a}` }; return s.coordStyle === 'dms' ? one(lat, 'N', 'S') + ' ' + one(lng, 'E', 'W') : `${lat.toFixed(5)}, ${lng.toFixed(5)}` },
  compass: d => ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(d / 45) % 8],
  month: t => new Date(t).toLocaleDateString(locale(), { month: 'long', year: 'numeric' }),
  date: t => new Date(t).toLocaleDateString(locale(), { day: 'numeric', month: 'short', year: 'numeric' }),
  day: t => new Date(t).toLocaleDateString(locale(), { weekday: 'short', day: 'numeric', month: 'short' }),
  time: t => new Date(t).toLocaleTimeString(locale(), { hour: 'numeric', minute: '2-digit' }),
  zone: (k, lim) => k > lim ? 3 : k > lim * .85 ? 2 : k > lim * .45 ? 1 : 0,
}
export const startAbove = (s, type) => s.autoStartKmh ?? (type === 'bicycle' ? 12 : 20)
/** Drives are looked for: every one, or those that a rule of the user starts. */
export const looking = d => d.settings.autoStart || starters(d)
export const activeVehicle = d => d.vehicles.find(v => v.id === d.settings.activeVehicleId) ?? d.vehicles[0]

// ------------------------------------------------------------------ distances and trip numbers
const rad = x => x * Math.PI / 180
export function haversine(a, b, c, d) {
  const p = Math.sin(rad(c - a) / 2) ** 2 + Math.cos(rad(a)) * Math.cos(rad(c)) * Math.sin(rad(d - b) / 2) ** 2
  return 2 * 6371000 * Math.asin(Math.sqrt(Math.min(1, p)))
}
export function stats(p) {
  let dist = 0, moving = 0, max = 0, gain = 0, ref = null
  p.forEach((a, i) => {
    max = Math.max(max, a.kmh)
    if (i) { const b = p[i - 1]; if (a.kmh > 0 || b.kmh > 0) dist += haversine(b.lat, b.lng, a.lat, a.lng); if (a.kmh > 3) moving += (a.t - b.t) / 1000 }
    if (a.alt != null) { if (ref == null) ref = a.alt; else if (a.alt - ref > 2) { gain += a.alt - ref; ref = a.alt } else if (ref - a.alt > 2) ref = a.alt }
  })
  return { distanceM: dist, durationS: p.length > 1 ? (p.at(-1).t - p[0].t) / 1000 : 0, movingS: moving, maxKmh: max, elevGainM: gain }
}
export function detail(p) {
  const r = { moving: 0, stopped: 0, stops: 0, minAlt: null, maxAlt: null, climb: 0, descent: 0, acc: 0, brk: 0, peak: 0, avgAll: 0, avgMoving: 0 }
  let dist = 0, still = 0, was = false, ref = null
  const rate = i => (p[i].kmh - p[i - 1].kmh) / Math.max(.5, (p[i].t - p[i - 1].t) / 1000)
  p.forEach((a, i) => {
    if (a.kmh > p[r.peak].kmh) r.peak = i
    if (a.alt != null) {
      r.minAlt = Math.min(r.minAlt ?? a.alt, a.alt); r.maxAlt = Math.max(r.maxAlt ?? a.alt, a.alt)
      if (ref == null) ref = a.alt; else if (a.alt - ref > 2) { r.climb += a.alt - ref; ref = a.alt } else if (ref - a.alt > 2) { r.descent += ref - a.alt; ref = a.alt }
    }
    if (!i) return
    const b = p[i - 1], dt = (a.t - b.t) / 1000
    if (dt <= 0) return
    if (a.kmh > 0 || b.kmh > 0) dist += haversine(b.lat, b.lng, a.lat, a.lng)
    if (a.kmh > 3) { r.moving += dt; if (!was && still >= 10 && i > 1) r.stops++; was = true; still = 0 } else { r.stopped += dt; still += dt; if (still >= 10) was = false }
    if (dt <= 2.5) { const now = (a.kmh - b.kmh) / dt, before = i < 2 ? 0 : rate(i - 1); if (now >= 11 && before < 11) r.acc++; if (-now >= 11 && -before < 11) r.brk++ }
  })
  const total = p.length > 1 ? (p.at(-1).t - p[0].t) / 1000 : 0
  r.avgAll = total > 0 ? dist / total * 3.6 : 0; r.avgMoving = r.moving > 0 ? dist / r.moving * 3.6 : 0
  return r
}
export function histogram(trips, bin, bins) {
  const out = Array(bins).fill(0)
  for (const p of trips) for (let i = 1; i < p.length; i++) { const dt = (p[i].t - p[i - 1].t) / 1000, k = p[i].kmh; if (dt > 0 && dt <= 30 && k > 3) out[Math.min(bins - 1, Math.floor(k / bin))] += dt }
  return out
}

// ------------------------------------------------------------------ recorder
const DIP = 12000
export const GAP = 60000      // longer than this without GPS: the screen was off or the app was left
/** Fed with GPS fixes. `store` gives data() and update(fn); `on` hears state changes. */
export class Recorder {
  constructor(store, on, now = () => Date.now()) {
    this.store = store; this.on = on; this.now = now
    this.live = { kmh: 0, alt: null, acc: null, at: 0, lat: null, lng: null, heading: null, g: 0 }; this.headFrom = null; this.last = null; this.buffer = []; this.above = null; this.aboveLast = 0
    this.armed = false; this.sprintT = null; this.sprintPeak = 0; this.sprintNext = 0; this.prevS = null; this.lastSprint = null
    this.over = null; this.overPeak = 0; this.message = null; this.pending = 0; this.parked = 0; this.reset(); this.status = 'idle'
  }
  reset() { this.points = []; this.cum = []; this.viol = []; this.lastRec = null; this.ref = null; this.distance = 0; this.moving = 0; this.max = 0; this.gain = 0; this.activeMs = 0; this.seg = 0; this.startedAt = 0; this.still = null; this.above = null; this.auto = false; this.gapS = 0; this.parked = 0; this.pending = 0; this.restored = false; this.tripId = ''; this.vehicleId = ''; this.firstVehicle = ''; this.tag = 'personal'; this.tags = []; this.byHand = false; this.planned = false }
  get s() { return this.store.data().settings }
  /** The vehicle of the trip that is being recorded, otherwise the chosen one. */
  get vehicle() { const d = this.store.data(); return this.status !== 'idle' && d.vehicles.find(v => v.id === this.vehicleId) || activeVehicle(d) }
  /** A rule has changed something about this trip. */
  get byRule() { return !this.byHand && (this.vehicleId !== this.firstVehicle || this.tag !== 'personal' || this.tags.length > 0) }
  /** What this trip is, in words. `say` translates. */
  chosen(say = x => x) { const d = this.store.data(); return [this.tag === 'work' && 'Work', ...this.tags, d.vehicles.length > 1 && this.vehicle?.name].filter(Boolean).map(say).join(' · ') }
  /** Asks the rules as soon as the first place is known. They can give tags and a vehicle right away; the rest follows when the trip ends. */
  plan() {
    if (this.planned || !this.points.length) return; this.planned = true; if (this.byHand) return
    const x = begun(this.store.data(), { tag: 'personal', tags: [], vehicleId: this.firstVehicle, startedAt: this.startedAt, points: [this.points[0]], distanceM: 0 }); this.tag = x.tag; this.tags = x.tags; this.vehicleId = x.vehicleId
  }
  /** The user says what this trip is. From then on the rules leave it alone. */
  choose({ vehicle, kind, own }) {
    if (this.status === 'idle') return
    const d = this.store.data(); let to = vehicle; this.byHand = true
    if (kind && kind !== this.tag) { this.tag = kind; to = vehicleOf(d, kind) }
    if (own) { if (this.tags.includes(own)) this.tags = this.tags.filter(t => t !== own); else { this.tags = [...this.tags, own]; to = vehicleOf(d, own) } }
    if (to && d.vehicles.some(v => v.id === to)) this.vehicleId = to
    this.on('choose')
  }
  elapsed() { return (this.activeMs + (this.status === 'recording' ? this.now() - this.seg : 0)) / 1000 }

  start(auto = false, seed = []) {
    if (this.status !== 'idle') return
    this.reset(); this.tripId = id(); this.vehicleId = this.firstVehicle = this.vehicle?.id ?? ''; this.auto = auto
    const now = this.now(); this.startedAt = seed[0]?.t ?? now; this.activeMs = seed.length ? now - this.startedAt : 0; this.seg = now
    this.status = 'recording'; seed.forEach(p => this.record(p)); this.plan()
    if (seed.length) this.store.update(d => d.sprints.forEach(x => { if (!x.tripId && x.at >= this.startedAt) x.tripId = this.tripId }))
    this.message = auto ? 'Drive detected — recording started' : null; this.on('start')
  }
  pause() { if (this.status !== 'recording') return; this.activeMs += this.now() - this.seg; this.lastRec = null; this.status = 'paused'; this.on('pause') }
  resume() { if (this.status !== 'paused') return; this.seg = this.now(); this.still = null; this.restored = false; this.status = 'recording'; this.on('resume') }
  stop(trimAfter = null) {
    if (this.status === 'idle') return null
    if (this.status === 'recording') this.activeMs += this.now() - this.seg
    let keep = this.points.length
    if (trimAfter != null) keep = this.points.findLastIndex(p => p.t <= trimAfter) + 1
    const pts = this.points.slice(0, keep), st = stats(pts)
    if (keep) { st.distanceM = this.cum[keep - 1][0]; st.movingS = this.cum[keep - 1][1] }
    const min = startAbove(this.s, this.vehicle?.type) < 10 ? 100 : 300
    let trip = null
    if (pts.length >= 2 && !(this.auto && st.distanceM < min)) {
      trip = { id: this.tripId, vehicleId: this.byHand ? this.vehicleId : this.firstVehicle, name: (this.auto ? 'Drive' : 'Trip') + ' · ' + U.time(this.startedAt), tag: this.byHand ? this.tag : 'personal', startedAt: this.startedAt, endedAt: pts.at(-1).t,
        distanceM: st.distanceM, durationS: trimAfter != null ? st.durationS : this.activeMs / 1000, movingS: st.movingS, maxKmh: st.maxKmh, elevGainM: st.elevGainM, points: pts,
        violations: this.viol.filter(v => trimAfter == null || v.t <= trimAfter), auto: this.auto, imported: false, from: null, to: null, note: null, fav: false, tags: this.byHand ? this.tags : [], skipStats: false, engine: null }
      if (!this.byHand) trip = tagged(this.store.data(), trip)
      this.store.update(d => { d.trips.unshift(trip); d.sprints = d.sprints.map(x => x.tripId === trip.id && x.vehicleId !== trip.vehicleId ? { ...x, vehicleId: trip.vehicleId } : x); const v = d.vehicles.find(x => x.id === trip.vehicleId); if (v) v.odometerKm += st.distanceM / 1000 })
    }
    const gap = this.gapS
    this.reset(); this.status = 'idle'
    this.message = !trip ? 'Trip too short — not saved' : (trimAfter != null ? 'Parked — trip saved automatically' : 'Trip saved') +
      (gap ? `. GPS was off for ${U.durShort(gap)} while the screen was off or the app was closed, so part of the route is a straight line.` : '')
    this.done = trip; this.on('stop'); return trip?.id ?? null
  }

  fix(lat, lng, mps, alt, acc, t) {
    this.live.at = this.now(); this.live.acc = acc
    if (acc != null && acc > 40) return this.on('fix')
    if (this.last && t <= this.last.t) return
    const prev = this.last; this.live.good = this.now()
    let kmh = mps != null && mps >= 0 ? mps * 3.6 : prev ? haversine(prev.lat, prev.lng, lat, lng) / ((t - prev.t) / 1000) * 3.6 : 0
    if (kmh < 1.5 || kmh > 400) kmh = 0
    const p = { t: Math.round(t), lat, lng, kmh, alt: alt ?? null }
    this.last = p; this.live.kmh = kmh; if (alt != null) this.live.alt = alt
    const h = this.headFrom, w = this.buffer.findLast(x => p.t - x.t >= 1900); this.live.lat = lat; this.live.lng = lng
    if (!h || p.t - h.t > 60000) this.headFrom = p; else if (haversine(h.lat, h.lng, lat, lng) >= 10) { this.live.heading = bearing(h.lat, h.lng, lat, lng); this.headFrom = p }
    this.live.g = w && p.t - w.t <= 4000 ? (kmh - w.kmh) / 3.6 / ((p.t - w.t) / 1000) / 9.80665 : 0
    this.sprint(p)
    const started = this.autoStart(p)
    if (this.status === 'recording' && !started) { this.record(p); if (!this.planned) { this.plan(); if (this.byRule) { this.message = 'By your rule: ' + this.chosen(T); this.on('choose') } } }
    this.alerts(p)
    this.parked = 0
    if (this.status === 'recording' && this.s.autoStop) {
      if (kmh < 3) { this.still ??= t; this.parked = (t - this.still) / 1000; if (this.parked >= this.s.autoStopMinutes * 60) { this.stop(this.still); return } } else this.still = null
    }
    this.pending = this.above == null ? 0 : (t - this.above) / 1000
    this.on('fix')
  }
  record(p) {
    const l = this.lastRec
    if (l) { const dt = p.t - l.t; if (dt > GAP) this.gapS += dt / 1000; if (p.kmh > 0 || l.kmh > 0 || dt > GAP) this.distance += haversine(l.lat, l.lng, p.lat, p.lng); if (p.kmh > 3) this.moving += dt / 1000 }
    this.max = Math.max(this.max, p.kmh)
    if (p.alt != null) { if (this.ref == null) this.ref = p.alt; else if (p.alt - this.ref > 2) { this.gain += p.alt - this.ref; this.ref = p.alt } else if (this.ref - p.alt > 2) this.ref = p.alt }
    this.points.push(p); this.cum.push([this.distance, this.moving]); this.lastRec = p
  }
  autoStart(p) {
    this.buffer.push(p); while (this.buffer.length && this.buffer[0].t < p.t - 120000) this.buffer.shift()
    if (this.status !== 'idle' || !looking(this.store.data())) { this.above = null; return false }
    const min = startAbove(this.s, this.vehicle?.type)
    if (p.kmh < min) { if (this.above != null && p.t - this.aboveLast > DIP) this.above = null; return false }
    if (this.above != null && p.t - this.aboveLast > GAP) this.above = null
    if (this.above == null) { this.above = p.t; this.from = null }; this.aboveLast = p.t
    if (p.t - this.above < 15000) return false
    const b = this.buffer; let i = Math.max(0, b.findIndex(x => x.t >= this.above))
    if (haversine(b[i].lat, b[i].lng, p.lat, p.lng) < min / 3.6 * 7.5) return false
    while (i > 0 && b[i - 1].kmh > 0 && b[i - 1].t >= this.above - 60000) i--
    if (i > 0) i--
    // With auto-start off only the drives that a rule asks for are recorded. Passing a place on the way isn't starting there.
    if (!this.s.autoStart && !starts(this.store.data(), this.from ??= b[i], p.t, this.vehicle?.id)) return false
    this.above = null; this.start(true, b.slice(i)); return true
  }
  sprint(p) {
    const prev = this.prevS; this.prevS = p
    if (this.sprintT == null) {
      if (p.kmh < 2) { this.armed = true; return }
      if (this.armed && p.kmh >= 3 && prev) { this.sprintT = prev.t; this.sprintPeak = p.kmh; this.sprintNext = 0; this.armed = false }
      if (this.sprintT == null) return
    }
    this.sprintPeak = Math.max(this.sprintPeak, p.kmh)
    const goals = U.metric(this.s) ? [[60, '0–60 km/h'], [100, '0–100 km/h']] : [[48.28, '0–30 mph'], [96.56, '0–60 mph']]
    while (this.sprintNext < goals.length && p.kmh >= goals[this.sprintNext][0]) {
      const [g, label] = goals[this.sprintNext++]
      const cross = prev && p.kmh > prev.kmh && prev.kmh < g ? prev.t + (p.t - prev.t) * (g - prev.kmh) / (p.kmh - prev.kmh) : p.t
      const x = { id: id(), tripId: this.status !== 'idle' ? this.tripId : null, vehicleId: this.vehicle?.id ?? '', targetKmh: g, label, seconds: (cross - this.sprintT) / 1000, peakKmh: this.sprintPeak, at: p.t }
      this.lastSprint = x; this.store.update(d => d.sprints.unshift(x))
    }
    if (this.sprintNext >= goals.length || p.kmh < this.sprintPeak - 15 || p.t - this.sprintT > 60000) { this.sprintT = null; this.armed = p.kmh < 2 }
  }
  alerts(p) {
    const lim = this.s.speedLimitKmh
    if (!this.s.alertsOn) { this.over = null; return }
    if (!this.over) { if (p.kmh > lim + 1) { this.over = p; this.overPeak = p.kmh; this.on('alert') } }
    else { this.overPeak = Math.max(this.overPeak, p.kmh); if (p.kmh < lim - 2) { if (this.status === 'recording') this.viol.push({ t: this.over.t, lat: this.over.lat, lng: this.over.lng, peakKmh: this.overPeak, limitKmh: lim }); this.over = null; if (this.status === 'recording') { this.fast = { peak: this.overPeak, limit: lim }; this.on('calm') } } }
  }
  draft() { return this.status === 'idle' || !this.points.length ? null : { tripId: this.tripId, vehicleId: this.vehicleId, firstVehicle: this.firstVehicle, tag: this.tag, tags: this.tags, byHand: this.byHand, startedAt: this.startedAt, activeMs: this.elapsed() * 1000, auto: this.auto, points: this.points, viol: this.viol } }
  restore(d) {
    if (!d?.points?.length || this.status !== 'idle') return
    this.reset(); this.tripId = d.tripId; this.vehicleId = d.vehicleId; this.firstVehicle = d.firstVehicle ?? d.vehicleId; this.tag = d.tag ?? 'personal'; this.tags = d.tags ?? []; this.byHand = !!d.byHand; this.planned = true; this.startedAt = d.startedAt; this.auto = d.auto
    d.points.forEach(p => this.record(p)); this.lastRec = null; this.viol = d.viol ?? []; this.activeMs = d.activeMs; this.gapS = 0; this.restored = true; this.status = 'paused'
    this.message = 'Recovered an unfinished trip'; this.on('pause')
  }
}

// ------------------------------------------------------------------ invite codes and encryption (see Seal.kt)
const ABC = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'
const SYNC = new RegExp(`S[${ABC}]{3}(-[${ABC}]{4}){3}`, 'g')      // a sync code can hold something that looks like an invite
const SHAPE = new RegExp(`(?:^|[^A-Z0-9])([TF][${ABC}]{3})[- ]?([${ABC}]{4})[- ]?([${ABC}]{4})(?![A-Z0-9])`)
const hex = b => [...b].map(x => x.toString(16).padStart(2, '0')).join('')
const b64 = b => { let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s) }, un64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0))
const enc = new TextEncoder(), dec = new TextDecoder()
export const Codes = {
  make(friend) { let s = friend ? 'F' : 'T'; while (s.length < 12) { const r = crypto.getRandomValues(new Uint8Array(1))[0]; if (r < 248) s += ABC[r % 31] } return s.match(/.{4}/g).join('-') },
  find: t => t.toUpperCase().replace(SYNC, '').match(SHAPE)?.slice(1).join('-') ?? null,
  isFriend: c => c[0] === 'F',
  member: () => hex(crypto.getRandomValues(new Uint8Array(8))),
}
export async function seal(code) {
  const base = await crypto.subtle.importKey('raw', enc.encode(code), 'PBKDF2', false, ['deriveBits'])
  const b = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode('indietrip-live-1'), iterations: 100000 }, base, 384))
  const key = await crypto.subtle.importKey('raw', b.slice(16), 'AES-GCM', false, ['encrypt', 'decrypt'])
  /** Another place on the server that only the code leads to. */
  const place = async name => { const n = enc.encode(name), more = new Uint8Array(48 + n.length); more.set(b); more.set(n, 48); return hex(new Uint8Array(await crypto.subtle.digest('SHA-256', more)).slice(0, 16)) }
  return {
    group: hex(b.slice(0, 16)), voice: await place('voice'), place,
    lock(text, member) { return this.lockBytes(enc.encode(text), member) },
    async lockBytes(data, member) { const iv = crypto.getRandomValues(new Uint8Array(12)); const c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(member) }, key, data)); const o = new Uint8Array(12 + c.length); o.set(iv); o.set(c, 12); return b64(o) },
    async open(data, member) { const b = await this.openBytes(data, member); return b && dec.decode(b) },
    async openBytes(data, member) { try { const b = un64(data); return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12), additionalData: enc.encode(member) }, key, b.slice(12))) } catch { return null } },
  }
}
/** Applies one change event from the server to the records known so far. */
export function merge(all, event, text) {
  let o; try { o = JSON.parse(text) } catch { return all }
  if (!o || typeof o.path !== 'string') return all
  const path = o.path.split('/').filter(Boolean), v = o.data, isObj = x => x && typeof x === 'object', out = { ...all }
  if (!path.length) { const r = event === 'patch' ? out : {}; if (isObj(v)) for (const [k, x] of Object.entries(v)) if (isObj(x)) r[k] = x; else delete r[k]; return r }
  if (path.length === 1) { if (isObj(v)) out[path[0]] = event === 'patch' ? { ...all[path[0]], ...v } : v; else delete out[path[0]]; return out }
  out[path[0]] = { ...all[path[0]], [path[1]]: v }; return out
}

// ------------------------------------------------------------------ live sharing (see LiveShare.kt)
/** "Until I stop". Not the largest number the Android app uses: JavaScript would round that to one it can't read. */
export const FOREVER = 4102444800000
const OLD = 7 * 86400000
const SAID = 1800000
/**
 * Shows our database who we are; it only lets people in who are logged in. Other servers never get to see that.
 * Gives a `fetch` and an `EventSource` that do it by themselves. `token()` gives the proof, or null when nobody is logged in.
 */
export function door(url, token, get = (...a) => fetch(...a), Native = globalThis.EventSource) {
  const sign = async u => { if (!u.startsWith(url + '/')) return u; const t = await token(); return t ? u + (u.includes('?') ? '&' : '?') + 'auth=' + encodeURIComponent(t) : u }
  return {
    fetch: async (u, o) => get(await sign(String(u)), o),
    Source: class {
      constructor(u) {
        this.readyState = 0; this.heard = []
        const over = () => { this.src?.close(); if (this.readyState !== 2) { this.readyState = 2; this.onerror?.() } }
        sign(u).then(at => {
          if (this.readyState === 2) return
          const s = this.src = new Native(at); this.heard.forEach(l => s.addEventListener(...l))
          s.addEventListener('auth_revoked', over)      // the proof lasts an hour; whoever listens opens a new one
          s.onerror = () => { if (s.readyState === 2) over(); else this.onerror?.() }
        }).catch(over)
      }
      addEventListener(...l) { this.heard.push(l); this.src?.addEventListener(...l) }
      close() { this.readyState = 2; this.src?.close() }
    },
  }
}

export class Live {
  constructor({ url, load, save, on, fetch: f = (...a) => fetch(...a), Source = globalThis.EventSource, now = () => Date.now() }) {
    this.url = url; this.persist = save; this.on = on; this.fetch = f; this.Source = Source; this.now = now
    const s = load ?? {}; this.name = s.name ?? ''; this.circles = s.circles ?? []; this.pending = s.pending ?? []
    this.people = {}; this.here = null; this.key = null; this.tell = () => {}; this.joined = {}; this.sent = null; this.sentAt = 0; this.triedAt = 0; this.problem = null; this.lead = 0; this.heard = () => {}
    this.seals = {}; this.queue = Promise.resolve(); this.sources = new Map()
  }
  save() { this.persist({ name: this.name, circles: this.circles, pending: this.pending }) }
  seal(code) { return this.seals[code] ??= seal(code) }
  sharing(c) { return c.until > this.now() }
  get active() { return this.circles.some(c => this.sharing(c)) }
  /** Network writes run one after another, so "off" can never be overtaken by an older position. */
  inOrder(fn) { return this.queue = this.queue.then(fn, fn) }

  create(friend, title, me) { return this.add(Codes.make(friend), title.trim() || (friend ? 'New friend' : 'Our trip'), me) }
  join(text, me) { const code = Codes.find(text); if (!code) return null; return this.circles.find(c => c.code === code) ?? this.enter(code, me) }
  enter(code, me) { const c = this.add(code, Codes.isFriend(code) ? 'New friend' : 'Group trip', me); this.joined[code] = this.now(); this.tell(c, 'join'); return c }
  add(code, name, me) {
    this.name = me.trim().slice(0, 24) || 'Friend'
    const c = { code, name: name.slice(0, 40), me: Codes.member(), until: 0, hours: 0 }
    this.circles.push(c); this.save(); this.clear(c, false); if (this.watching) this.watch(true); this.on(); return c
  }
  share(code, hours) {
    const c = this.circles.find(x => x.code === code); if (!c) return
    const was = this.sharing(c)
    c.until = hours === 0 ? 0 : hours < 0 ? FOREVER : this.now() + hours * 3600000; c.hours = hours
    if (hours === 0) { if (was) this.clear(c, false); if (!this.active) this.problem = null }
    else { this.pending = this.pending.filter(p => p.me !== c.me); this.push(true); if (!was && this.now() - (this.joined[code] ?? 0) > 60000) this.tell(c, 'share') }
    this.save(); this.on()
  }
  /** Turns the walkie-talkie on or off in a circle, and lets the others know. */
  talk(code, on) { const c = this.circles.find(x => x.code === code); if (!c) return; c.talk = on; this.save(); if (this.sharing(c) && this.here) this.push(true); else this.clear(c, false); this.on() }
  /** Sends every circle our report again, because something in it changed. */
  announce() { if (this.active && this.here) this.push(true); this.circles.filter(c => !this.sharing(c)).forEach(c => this.clear(c, false)) }
  /** What we told these groups with a button. It is part of our report for half an hour, so those without notifications see it too. */
  say(what, codes) { this.said = { what, codes, at: this.now() }; this.announce() }
  words(code) { const s = this.said; return s && s.codes.includes(code) && this.now() - s.at < SAID ? { s: s.what, st: s.at } : {} }
  /** Asks the server once who else is in a circle. */
  async others(c) { const s = await this.seal(c.code), r = await this.fetch(`${this.url}/g/${s.group}.json`, { signal: AbortSignal.timeout?.(12000) }); if (!r.ok) throw Error(r.status); return this.sift(c, await this.read(await r.json() ?? {}, s, c.me)) }
  /** Without those we blocked. Someone who came back under a new id is known by their phone, and the new id is kept too: speech and notifications only carry that. */
  sift(c, list) {
    const own = this.circles.find(x => x.code === c.code), old = own?.blocked; if (!old?.length) return list
    const shut = list.filter(p => old.some(b => b.id === p.id || (b.key && b.key === p.key))), news = shut.filter(p => !old.some(b => b.id === p.id && (!p.key || b.key === p.key)))
    if (news.length) { own.blocked = [...old.filter(b => !news.some(p => p.id === b.id)), ...news.map(({ id, name, key }) => ({ id, name, key }))].slice(-100); this.save() }
    return list.filter(p => !shut.includes(p))
  }
  /** `id` can be a whole member id, or the first 12 letters that stand in front of speech. */
  blocks(code, id) { return !!this.circles.find(c => c.code === code)?.blocked?.some(b => b.id === id || b.id.slice(0, 12) === id) }
  /** From now on nothing of theirs is shown, heard or announced here, and our messages don't go to them. A friend is removed altogether. */
  block(code, { id, name, key }) {
    const c = this.circles.find(x => x.code === code); if (!c) return; if (Codes.isFriend(code)) return this.leave(code)
    c.blocked = [...(c.blocked ?? []).filter(b => b.id !== id), { id, name, key }]; if (this.people[code]) this.people[code] = this.sift(c, this.people[code]); this.save(); this.on()
  }
  async unblock(code, b) {
    const c = this.circles.find(x => x.code === code); if (!c) return
    c.blocked = (c.blocked ?? []).filter(x => x.id !== b.id && !(b.key && x.key === b.key)); this.save(); this.on()
    try { const l = await this.others(c); if (this.circles.includes(c)) { this.people[code] = l; this.on() } } catch {}
  }
  stopAll() { this.circles.filter(c => c.until).forEach(c => this.share(c.code, 0)) }
  leave(code) {
    const c = this.circles.find(x => x.code === code); if (!c) return
    this.circles = this.circles.filter(x => x !== c); delete this.people[code]; c.until = 0
    this.clear(c, true); this.tell(c, 'leave'); if (this.watching) this.watch(true); this.on()
  }
  expire() { for (const c of this.circles) if (c.until && !this.sharing(c)) { c.until = 0; c.hours = 0; this.clear(c, false); this.on() } }

  fix(lat, lng, kmh, acc) { if (acc != null && acc > 100) return; this.here = { lat, lng, kmh }; this.expire(); this.push(false) }
  push(force) {
    const h = this.here, now = this.now()
    if (!h || !this.active || (!force && now - this.triedAt < 10000)) return
    const moved = !this.sent || haversine(this.sent.lat, this.sent.lng, h.lat, h.lng) > 15
    if (!force && !moved && now - this.sentAt < 60000) return
    this.triedAt = now
    return this.inOrder(async () => {
      let failed = false
      for (const c of [...this.circles]) if (this.sharing(c) && this.circles.includes(c) && !await this.write(c, { n: this.name, lat: h.lat, lng: h.lng, kmh: h.kmh, until: c.until, w: !!c.talk, k: this.key, ...this.words(c.code) })) failed = true
      if (!failed) { this.sent = h; this.sentAt = now }
      this.problem = failed && this.active ? 'No connection. Others see where you were last.' : null
      if (!failed) await this.flush()
      this.on()
    })
  }
  async write(c, report) {
    try {
      const s = await this.seal(c.code), at = `${this.url}/g/${s.group}/${c.me}.json`
      const opts = { signal: AbortSignal.timeout?.(12000) }
      const r = report ? await this.fetch(at, { ...opts, method: 'PUT', body: JSON.stringify({ d: await s.lock(JSON.stringify(report), c.me), t: { '.sv': 'timestamp' } }) }) : await this.fetch(at, { ...opts, method: 'DELETE' })
      if (!r.ok) return false
      if (report) { const t = (await r.json())?.t; if (typeof t === 'number') this.lead = t - this.now() }
      return true
    } catch { return false }
  }
  clear(c, leave) { this.pending = [...this.pending.filter(p => p.me !== c.me), { code: c.code, me: c.me, leave }]; this.save(); return this.inOrder(() => this.flush()) }
  async flush() { for (const p of [...this.pending]) if (this.pending.includes(p) && await this.write(p, p.leave ? null : { n: this.name, w: this.circles.some(c => c.me === p.me && c.talk), k: this.key, ...this.words(p.code) })) { this.pending = this.pending.filter(x => x !== p); this.save() } }
  retry() { if (this.pending.length) this.inOrder(() => this.flush()) }

  /** Follows everyone while the live screen is showing. `again` reopens connections the phone may have cut. */
  async watch(again = false) {
    this.watching = true
    if (again) this.close()
    this.retry()
    for (const c of this.circles) {
      if (this.sources.has(c.code)) continue
      this.sources.set(c.code, null)
      const s = await this.seal(c.code)
      if (!this.watching || !this.circles.includes(c) || this.sources.get(c.code)) continue
      const src = new this.Source(`${this.url}/g/${s.group}.json`); this.sources.set(c.code, src)
      let all = {}, turn = 0
      const hear = async e => {
        all = merge(all, e.type, e.data); const mine = ++turn, list = this.sift(c, await this.read(all, s, c.me))
        if (mine !== turn || this.sources.get(c.code) !== src) return
        const before = this.people[c.code]; this.people[c.code] = list; if (before) this.heard(c, before, list)
        if (c.name !== list[0]?.name && Codes.isFriend(c.code) && list.length === 1) { c.name = list[0].name; this.save() }
        this.on()
      }
      src.addEventListener('put', hear); src.addEventListener('patch', hear)
      src.onerror = () => { if (src.readyState === 2) setTimeout(() => { if (this.sources.get(c.code) === src) { this.sources.delete(c.code); if (this.watching) this.watch() } }, 5000) }
    }
  }
  async read(all, s, me) {
    const now = this.now(), out = []
    for (const [id, r] of Object.entries(all)) {
      if (id === me) continue
      const at = (r.t ?? 0) - this.lead
      if (now - at > OLD) { this.fetch(`${this.url}/g/${s.group}/${id}.json`, { method: 'DELETE' }).catch(() => {}); continue }
      const text = typeof r.d === 'string' ? await s.open(r.d, id) : null; if (!text) continue
      let p; try { p = JSON.parse(text) } catch { continue }
      const ok = p.until > now && Number.isFinite(p.lat) && Number.isFinite(p.lng) && Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180
      out.push({ id, name: String(p.n ?? '').slice(0, 24) || '?', lat: ok ? p.lat : null, lng: ok ? p.lng : null, kmh: Number(p.kmh) || 0, at, talk: p.w === true, key: typeof p.k === 'string' && p.k.length <= 400 ? p.k : null, said: typeof p.s === 'string' && Number.isFinite(p.st) && Math.abs(now - p.st) < SAID ? { what: p.s, at: Math.min(p.st, now), st: p.st } : null })
    }
    return out.sort((a, b) => a.name.localeCompare(b.name))
  }
  close() { for (const s of this.sources.values()) s?.close(); this.sources.clear() }
  unwatch() { this.watching = false; this.close() }
}

// ------------------------------------------------------------------ files
const iso = t => new Date(t).toISOString().slice(0, 19) + 'Z', x = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const cell = s => /[,"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s
export const gpx = t => `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="indieTrip" xmlns="http://www.topografix.com/GPX/1/1">\n<metadata><name>${x(t.name)}</name><time>${iso(t.startedAt)}</time></metadata>\n<trk><name>${x(t.name)}</name><trkseg>\n` +
  t.points.map(p => `<trkpt lat="${p.lat.toFixed(7)}" lon="${p.lng.toFixed(7)}">${p.alt == null ? '' : `<ele>${p.alt.toFixed(1)}</ele>`}<time>${iso(p.t)}</time><extensions><speed>${(p.kmh / 3.6).toFixed(2)}</speed></extensions></trkpt>\n`).join('') + '</trkseg></trk>\n</gpx>\n'
export const tripsCsv = d => 'id,name,vehicle,tag,started,ended,distance_km,duration_s,moving_s,max_kmh,avg_kmh,elev_gain_m,alerts,auto\n' + d.trips.map(t =>
  [t.id, cell(t.name), cell(d.vehicles.find(v => v.id === t.vehicleId)?.name ?? ''), t.tag, iso(t.startedAt), iso(t.endedAt), (t.distanceM / 1000).toFixed(3), t.durationS.toFixed(0), t.movingS.toFixed(0), t.maxKmh.toFixed(1), (t.movingS > 0 ? t.distanceM / t.movingS * 3.6 : 0).toFixed(1), t.elevGainM.toFixed(0), t.violations.length, t.auto].join(',') + '\n').join('')
/** Track points read from a GPX document, as a trip that stays out of the statistics. */
export function tripFromPoints(raw, name, vehicleId) {
  const pts = raw.filter(p => Number.isFinite(p.lat) && Number.isFinite(p.lng) && Number.isFinite(p.t)).sort((a, b) => a.t - b.t).filter((p, i, a) => !i || p.t > a[i - 1].t)
  if (pts.length < 2) return null
  pts.forEach((p, i) => { p.kmh = Number.isFinite(p.kmh) ? p.kmh : i ? Math.min(400, haversine(pts[i - 1].lat, pts[i - 1].lng, p.lat, p.lng) / (p.t - pts[i - 1].t) * 3600) : 0; p.alt = Number.isFinite(p.alt) ? p.alt : null })
  return { id: id(), vehicleId, name: name || 'Imported trip', tag: 'personal', startedAt: pts[0].t, endedAt: pts.at(-1).t, ...stats(pts), points: pts, violations: [], auto: false, imported: true, from: null, to: null, note: null, fav: false, tags: [], skipStats: false, engine: null }
}
/** A backup from here or from the Android app. Returns null when it isn't one. */
export function readBackup(text) {
  let d; try { d = JSON.parse(text) } catch { return null }
  if (!d || typeof d !== 'object' || !Array.isArray(d.vehicles) || !Array.isArray(d.trips ?? [])) return null
  const out = complete(d); out.trips = out.trips.filter(t => t.id && Number.isFinite(t.startedAt))
  if (!out.vehicles.length) out.vehicles = emptyData().vehicles
  return out
}

// ------------------------------------------------------------------ the unfinished trip on the phone
export const BLOCK = 500
/** The trip so far, in blocks of 500 points. Full blocks are never written again, so a long trip costs no more than a short one. */
export const draftBlocks = (d, from) => { const sets = {}, n = Math.ceil(d.points.length / BLOCK); for (let i = Math.max(0, from); i < n; i++) sets['draft:' + i] = d.points.slice(i * BLOCK, (i + 1) * BLOCK); return { ...sets, draft: { ...d, points: null, blocks: n } } }
export const draftOf = kv => kv.draft && { ...kv.draft, points: kv.draft.points ?? Array.from({ length: kv.draft.blocks ?? 0 }, (_, i) => kv['draft:' + i] ?? []).flat() }
