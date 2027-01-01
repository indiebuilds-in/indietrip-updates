// Everything the app works out from saved trips. Same rules as Insights.kt; insights.test.mjs compares the two.
import { U, haversine, stats, id as newId } from './core.js'

const DAY = 864e5, auto = /^(Trip|Drive) · /, mod = (a, b) => ((a % b) + b) % b
const offset = t => -new Date(t).getTimezoneOffset() * 60000
const total = (l, f) => l.reduce((a, x) => a + f(x), 0)
export function bearing(a, b, c, d) { const r = Math.PI / 180, x = a * r, y = c * r, z = (d - b) * r; return (Math.atan2(Math.sin(z) * Math.cos(y), Math.cos(x) * Math.sin(y) - Math.sin(x) * Math.cos(y) * Math.cos(z)) / r + 360) % 360 }

// ------------------------------------------------------------------ names and search
export function savedPlace(d, lat, lng) { return d.places.map(p => [haversine(p.lat, p.lng, lat, lng), p]).filter(([m, p]) => m <= p.radiusM).sort((a, b) => a[0] - b[0])[0]?.[1] ?? null }
const nameAt = (d, p, looked) => (p && savedPlace(d, p.lat, p.lng)?.name) || looked?.name || looked?.city || null
export const fromName = (d, t) => nameAt(d, t.points[0], t.from), toName = (d, t) => nameAt(d, t.points.at(-1), t.to)
/** "Home → Airport", or null while the places aren't known. */
export function route(d, t) { const a = fromName(d, t), b = toName(d, t); return !a || !b ? null : a === b ? 'Around ' + a : `${a} → ${b}` }
/** A name the user gave wins; a made-up one gives way to the places. */
export const title = (d, t) => auto.test(t.name) ? route(d, t) ?? t.name : t.name
const searchDate = t => { const x = new Date(t), f = o => x.toLocaleDateString(undefined, o); return `${f({ weekday: 'long' })} ${x.getDate()} ${f({ month: 'long' })} ${x.getFullYear()} ${x.getDate()} ${f({ month: 'short' })} ${new Date(t + offset(t)).toISOString().slice(0, 10)}` }
/** Every word has to be found somewhere: name, places, date, note, tags or vehicle. */
export function search(d, trips, query) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean); if (!words.length) return trips
  const cars = Object.fromEntries(d.vehicles.map(v => [v.id, v.name]))
  return trips.filter(t => { const hay = [t.name, fromName(d, t), toName(d, t), t.from?.name, t.from?.city, t.to?.name, t.to?.city, t.note, t.tag, cars[t.vehicleId], searchDate(t.startedAt), ...t.tags].filter(Boolean).join(' ').toLowerCase(); return words.every(w => hay.includes(w)) })
}

// ------------------------------------------------------------------ totals and periods
export const counted = trips => trips.filter(t => !t.imported && !t.skipStats)
export function sum(l) { const s = { trips: l.length, distanceM: total(l, t => t.distanceM), durationS: total(l, t => t.durationS), movingS: total(l, t => t.movingS), maxKmh: Math.max(0, ...l.map(t => t.maxKmh)), climbM: total(l, t => t.elevGainM), alerts: total(l, t => t.violations.length) }; s.idleS = Math.max(0, s.durationS - s.movingS); s.avgKmh = s.movingS > 0 ? s.distanceM / s.movingS * 3.6 : 0; return s }
/** Start and end (not included) of a day, week, month or year. `back` 0 is the current one. */
export function period(kind, back, now, weekStart = 1) {
  const n = new Date(now), y = n.getFullYear(), m = n.getMonth(), d = n.getDate(), at = (...a) => +new Date(...a)
  if (kind === 'day') return [at(y, m, d - back), at(y, m, d - back + 1)]
  if (kind === 'week') { const s = d - mod((n.getDay() + 6) % 7 + 1 - weekStart, 7) - 7 * back; return [at(y, m, s), at(y, m, s + 7)] }
  if (kind === 'month') return [at(y, m - back, 1), at(y, m - back + 1, 1)]
  if (kind === 'year') return [at(y - back, 0, 1), at(y - back + 1, 0, 1)]
  return [0, Number.MAX_SAFE_INTEGER]
}
export const within = (trips, [a, b]) => trips.filter(t => t.startedAt >= a && t.startedAt < b)
/** Starts of the equal steps a period is drawn in, ending with the end of the period. */
export function steps(kind, [a, b]) { const s = new Date(a), out = []; for (let i = 0; ; i++) { const t = kind === 'day' ? a + i * 36e5 : kind === 'year' ? +new Date(s.getFullYear(), i, 1) : +new Date(s.getFullYear(), s.getMonth(), s.getDate() + i); if (t >= b) break; out.push(t) } out.push(b); return out }
/** Days since 1970 on the calendar where the phone is. */
export const dayNo = t => Math.floor((t + offset(t)) / DAY)
function eachStep(trips, f) { for (const t of trips) { const off = offset(t.startedAt), p = t.points; for (let i = 1; i < p.length; i++) { const a = p[i - 1], b = p[i]; f(b.t + off, a.kmh > 0 || b.kmh > 0 ? haversine(a.lat, a.lng, b.lat, b.lng) : 0, b.kmh > 3 ? (b.t - a.t) / 1000 : 0) } } }
export const hourOf = local => mod(Math.floor(local / 36e5), 24)
export function hours(trips) { const o = Array(24).fill(0); eachStep(trips, (l, m) => { o[hourOf(l)] += m }); return o }
/** Minutes on the move by weekday (0 Monday) and hour. */
export function week(trips) { const o = Array.from({ length: 7 }, () => Array(24).fill(0)); eachStep(trips, (l, _, s) => { if (s > 0) o[mod(Math.floor(l / DAY) + 3, 7)][hourOf(l)] += s / 60 }); return o }
export function weekdays(trips) { const o = Array(7).fill(0); trips.forEach(t => { o[mod(dayNo(t.startedAt) + 3, 7)] += t.distanceM }); return o }
export function byDay(trips) { const o = new Map(); trips.forEach(t => { const k = dayNo(t.startedAt); o.set(k, (o.get(k) ?? 0) + t.distanceM) }); return o }
export function streak(trips, now) {
  const days = [...new Set(trips.map(t => dayNo(t.startedAt)))].sort((a, b) => a - b); let best = 0, run = 0, last = null
  for (const d of days) { run = d === last + 1 && last != null ? run + 1 : 1; best = Math.max(best, run); last = d }
  return { now: last != null && dayNo(now) - last <= 1 ? run : 0, best }
}

// ------------------------------------------------------------------ cities
/** Towns where trips started or ended. A trip counts once per town. */
export function cities(trips) {
  const out = new Map()
  for (const t of [...trips].sort((a, b) => a.startedAt - b.startedAt)) {
    const seen = new Set()
    for (const [p, at] of [[t.from, t.points[0]], [t.to, t.points.at(-1)]]) {
      const k = p?.city?.toLowerCase(); if (!k || !at || seen.has(k)) continue
      seen.add(k); const c = out.get(k); if (c) { c.visits++; c.lastAt = t.startedAt } else out.set(k, { name: p.city, lat: at.lat, lng: at.lng, visits: 1, firstAt: t.startedAt, lastAt: t.startedAt })
    }
  }
  return [...out.values()]
}
export const cityGoals = [3, 5, 10, 25, 50, 100, 250]

// ------------------------------------------------------------------ badges. Speed earns nothing on purpose.
export const levels = ['Bronze', 'Silver', 'Gold', 'Platinum', 'Diamond']
export const badges = [
  ['distance', 'Road miles', 'km driven in total', [100, 500, 1000, 5000, 10000]], ['longest', 'Long haul', 'km in one trip', [25, 100, 250, 500, 1000]],
  ['trips', 'Regular', 'trips recorded', [10, 50, 100, 500, 1000]], ['hours', 'Behind the wheel', 'hours on the move', [10, 50, 100, 250, 500]],
  ['climb', 'Climber', 'm climbed', [500, 2000, 5000, 10000, 25000]], ['cities', 'Explorer', 'towns visited', [3, 10, 25, 50, 100]],
  ['streak', 'Streak', 'days in a row', [3, 7, 14, 30, 100]], ['calm', 'Calm driver', 'trips of 5 km or more without a speed alert', [5, 25, 100, 250, 500]],
  ['early', 'Early start', 'trips begun between 4 and 7 am', [1, 5, 15, 40, 100]], ['night', 'Night owl', 'trips begun between 10 pm and 4 am', [1, 5, 15, 40, 100]],
  ['weekend', 'Weekender', 'weekend trips', [5, 20, 50, 100, 250]], ['logs', 'Record keeper', 'fill-ups and expenses logged', [5, 20, 50, 100, 250]],
].map(([id, title, what, goals]) => ({ id, title, what, goals }))
export function badgeValues(d, now) {
  const t = counted(d.trips), s = sum(t), hour = x => hourOf(x.startedAt + offset(x.startedAt)), n = f => t.filter(f).length
  return { distance: s.distanceM / 1000, longest: Math.max(0, ...t.map(x => x.distanceM)) / 1000, trips: t.length, hours: s.movingS / 3600, climb: s.climbM, cities: cities(t).length, streak: streak(t, now).best,
    calm: n(x => x.distanceM >= 5000 && !x.violations.length), early: n(x => hour(x) >= 4 && hour(x) < 7), night: n(x => hour(x) >= 22 || hour(x) < 4), weekend: n(x => mod(dayNo(x.startedAt) + 3, 7) >= 5), logs: d.fuel.length + d.expenses.length }
}

// ------------------------------------------------------------------ inside one trip
/** g from the speed over about two seconds, stops, turns and slopes. */
export function more(p) {
  const g = Array(p.length).fill(0), stops = []; let j = 0, still = -1, moved = false
  for (let i = 0; i < p.length; i++) {
    while (j < i && p[i].t - p[j + 1].t >= 2000) j++
    const dt = (p[i].t - p[j].t) / 1000; if (dt >= 1.5 && dt <= 4) g[i] = (p[i].kmh - p[j].kmh) / 3.6 / dt / 9.80665
    if (p[i].kmh > 3) { const s = p[still]; if (s && moved && p[i].t - s.t >= 10000) stops.push({ t: s.t, lat: s.lat, lng: s.lng, seconds: (p[i].t - s.t) / 1000 }); moved = true; still = -1 } else if (still < 0) still = i
  }
  let left = 0, right = 0, at = p[0], head = null, turn = 0, up = 0, flat = 0, down = 0, piece = 0, alt0 = p.find(x => x.alt != null)?.alt ?? null
  const done = () => { if (turn >= 45) right++; else if (turn <= -45) left++; turn = 0 }
  for (let i = 1; i < p.length; i++) {
    const a = p[i - 1], b = p[i]; if (a.kmh > 0 || b.kmh > 0) piece += haversine(a.lat, a.lng, b.lat, b.lng)
    if (piece >= 100 && b.alt != null && alt0 != null) { const k = (b.alt - alt0) / piece; if (k >= .01) up += piece; else if (k <= -.01) down += piece; else flat += piece; piece = 0; alt0 = b.alt }
    if (haversine(at.lat, at.lng, b.lat, b.lng) < 15) continue
    const h = bearing(at.lat, at.lng, b.lat, b.lng); at = b
    if (head != null) { const by = (h - head + 540) % 360 - 180; if (Math.abs(by) < 6) done(); else { if (turn * by < 0) done(); turn += by } }
    head = h
  }
  done(); const alts = p.map(x => x.alt).filter(x => x != null)
  return { g, peakAccelG: g.reduce((a, b) => Math.max(a, b), 0), peakBrakeG: -g.reduce((a, b) => Math.min(a, b), 0) || 0, stops, left, right, upM: up, flatM: flat, downM: down, maxAlt: alts.length ? alts.reduce((a, b) => Math.max(a, b)) : null }
}
/** Fastest time from a to b km/h while already rolling, or null. */
export function rolling(p, a, b) {
  let best = null, from = null
  for (let i = 1; i < p.length; i++) {
    const x = p[i - 1], y = p[i]; if (y.t - x.t > 5000 || y.kmh <= x.kmh) { from = null; continue }
    const cross = v => x.t + (y.t - x.t) * (v - x.kmh) / (y.kmh - x.kmh)
    if (x.kmh < a && y.kmh >= a) from = cross(a)
    if (from != null && x.kmh < b && y.kmh >= b) { const s = (cross(b) - from) / 1000; if (best == null || s < best) best = s; from = null }
  }
  return best
}

// ------------------------------------------------------------------ changing trips. These return new lists; `d` stays as it is.
/** What the car said between two moments (only the Android app can record it). EngineLog.part does the same there. */
export function enginePart(e, from, to) {
  const l = e?.at.filter(x => x.t >= from && x.t <= to) ?? []; if (l.length < 2) return null; if (l.length === e.at.length) return e
  const a = l[0], b = l.at(-1), less = (x, y) => x == null ? null : Math.round((x - (y ?? 0)) * 1000) / 1000, temps = l.map(x => x.temp).filter(x => x != null)
  return { at: l.map(x => ({ ...x, fuel: less(x.fuel, a.fuel), km: less(x.km, a.km) })), maxRpm: Math.max(...l.map(x => x.rpm)), maxTemp: temps.length ? Math.max(...temps) : null, fuelL: less(b.fuel, a.fuel), km: less(b.km, a.km), idleS: Math.round(e.idleS * (b.t - a.t) / Math.max(1, e.at.at(-1).t - e.at[0].t)), kg: e.kg ?? false, fix: e.fix ?? 1 }
}
function part(t, from, to) {
  const p = t.points.slice(from, to + 1), a = p[0].t, b = p.at(-1).t
  return { ...t, ...stats(p), points: p, startedAt: a, endedAt: b, violations: t.violations.filter(v => v.t >= a && v.t <= b), from: from === 0 ? t.from : null, to: to === t.points.length - 1 ? t.to : null, ...(t.engine ? { engine: enginePart(t.engine, a, b) } : {}) }
}
export const trim = (d, id, from, to) => ({ ...d, trips: d.trips.map(t => t.id === id && to - from >= 1 ? part(t, Math.max(0, from), Math.min(to, t.points.length - 1)) : t) })
/** Point `at` ends the first trip and starts the second. */
export function split(d, id, at, second = newId()) {
  const t = d.trips.find(x => x.id === id); if (!t || at < 1 || at > t.points.length - 2) return d
  const a = part(t, 0, at), b = { ...part(t, at, t.points.length - 1), id: second, photos: [], name: auto.test(t.name) ? 'Trip · ' + U.time(t.points[at].t) : t.name + ' (2)' }
  return { ...d, trips: d.trips.flatMap(x => x.id === id ? [b, a] : [x]), sprints: d.sprints.map(x => x.tripId === id && x.at > a.endedAt ? { ...x, tripId: second } : x) }
}
export const refresh = d => ({ ...d, trips: d.trips.map(t => { if (t.points.length < 2) return t; const { durationS, ...s } = stats(t.points); return { ...t, ...s } }) })
/** What a rule gives: "work" or "personal", and the user's own tags. */
export const kindOf = r => r.tag === 'work' || r.tag === 'personal' ? r.tag : null
export const ownTags = r => [...new Set([r.tag, ...r.tags ?? []])].filter(t => t && t !== 'work' && t !== 'personal')
const KINDS = ['work', 'personal']
/** The vehicle that trips with this tag belong to, if the user has given it one. */
export const vehicleOf = (d, tag) => d.vehicles.find(v => v.tags?.includes(tag))?.id ?? null
/** The vehicle a rule gives: the one it names, else that of its tags. */
const ruleVehicle = (d, r) => d.vehicles.some(v => v.id === r.setVehicleId) ? r.setVehicleId : [...ownTags(r), kindOf(r)].map(t => t && vehicleOf(d, t)).find(Boolean) ?? null
const near = (d, id, p) => !!p && d.places.some(q => q.id === id && haversine(q.lat, q.lng, p.lat, p.lng) <= q.radiusM)
/** Day and time of a rule fit. */
function inTime(r, at) {
  const n = new Date(at), day = (n.getDay() + 6) % 7 + 1, minute = n.getHours() * 60 + n.getMinutes(), a = r.fromHour == null ? 0 : r.fromHour * 60 + (r.fromMin ?? 0), b = r.toHour == null ? 1440 : r.toHour * 60 + (r.toMin ?? 0)
  return (!r.days?.length || r.days.includes(day)) && (a <= b ? minute >= a && minute < b : minute >= a || minute < b)
}
/** Every rule looks at the trip as it was recorded, so their order doesn't matter much. */
const apply = (d, t, hit) => d.rules.reduce((x, r) => r.off || !hit(r) ? x : { ...x, tag: kindOf(r) ?? x.tag, tags: [...new Set([...x.tags, ...ownTags(r)])], vehicleId: ruleVehicle(d, r) ?? x.vehicleId, ...(r.fav && { fav: true }), ...(r.noStats && { skipStats: true }) }, t)
/** Applies the user's rules to a new trip. */
export function tagged(d, t) {
  const first = t.points[0], last = t.points.at(-1), way = (a, b) => (a == null || near(d, a, first)) && (b == null || near(d, b, last))
  return apply(d, t, r => (r.placeId == null || near(d, r.placeId, first) || near(d, r.placeId, last)) && (way(r.fromPlaceId, r.toPlaceId) || r.bothWays && way(r.toPlaceId, r.fromPlaceId)) &&
    (r.vehicleId == null || r.vehicleId === t.vehicleId) && (r.minKm == null || t.distanceM >= r.minKm * 1000) && (r.maxKm == null || t.distanceM <= r.maxKm * 1000) && inTime(r, t.startedAt))
}
/** What the rules say about a trip that has just begun: only those that don't wait for its end or its length. At the end `tagged` looks at all of them again. */
export const begun = (d, t) => apply(d, t, r => r.toPlaceId == null && r.minKm == null && (r.placeId == null || near(d, r.placeId, t.points[0])) && (r.fromPlaceId == null || near(d, r.fromPlaceId, t.points[0])) && (r.vehicleId == null || r.vehicleId === t.vehicleId) && inTime(r, t.startedAt))
/** Some rule starts trips by itself. */
export const starters = d => d.rules.some(r => r.start && !r.off)
/** A rule wants a drive recorded that began at `p`. Where it will end is not known yet. */
export const starts = (d, p, now, vehicleId) => d.rules.some(r => r.start && !r.off && (r.placeId == null || near(d, r.placeId, p)) && (r.fromPlaceId == null || near(d, r.fromPlaceId, p) || !!r.bothWays && near(d, r.toPlaceId, p)) && (r.vehicleId == null || r.vehicleId === vehicleId) && inTime(r, now))
/** Gives trips to another vehicle. Their 0-100 times go along, and with `km` so do their kilometres, from one odometer to the other. */
export function give(d, ids, vehicleId, km = true) {
  const go = d.trips.filter(t => ids.has(t.id) && t.vehicleId !== vehicleId); if (!go.length || !d.vehicles.some(v => v.id === vehicleId)) return d
  const moved = new Set(go.map(t => t.id)), far = km ? go.filter(t => !t.imported) : [], to = x => ({ ...x, vehicleId }), sum = l => l.reduce((a, t) => a + t.distanceM, 0)
  return { ...d, trips: d.trips.map(t => moved.has(t.id) ? to(t) : t), sprints: d.sprints.map(x => moved.has(x.tripId) ? to(x) : x),
    vehicles: d.vehicles.map(v => { const by = v.id === vehicleId ? sum(far) : -sum(far.filter(t => t.vehicleId === v.id)); return by ? { ...v, odometerKm: Math.max(0, v.odometerKm + by / 1000) } : v }) }
}
/** Gives a tag to trips or takes it away. "work" and "personal" take each other's place. Trips that get a tag with a vehicle go to that vehicle, with their kilometres. */
export function tag(d, ids, name, on = true) {
  const kind = KINDS.includes(name), has = t => kind ? t.tag === name : t.tags.includes(name), change = new Set(d.trips.filter(t => ids.has(t.id) && has(t) !== on).map(t => t.id)); if (!change.size || kind && !on) return d
  const x = { ...d, trips: d.trips.map(t => !change.has(t.id) ? t : kind ? { ...t, tag: name } : { ...t, tags: on ? [...t.tags, name] : t.tags.filter(y => y !== name) }) }, v = on && vehicleOf(d, name)
  return v ? give(x, change, v) : x
}
/** The vehicle for a tag, or none. A tag has one at most. */
export const link = (d, name, vehicleId) => ({ ...d, vehicles: d.vehicles.map(v => { const on = v.id === vehicleId, l = v.tags ?? []; return l.includes(name) === on ? v : { ...v, tags: on ? [...l, name] : l.filter(t => t !== name) } }) })
/** It does something. */
export const useful = r => !!(kindOf(r) || ownTags(r).length || r.setVehicleId || r.fav || r.noStats || r.start)
/** Another name for a tag, or none to delete it: on the trips, in the rules and at the vehicles. */
export function renameTag(d, old, name) {
  const swap = l => [...new Set((l ?? []).map(t => t === old ? name : t).filter(t => t != null))], some = l => l.map(x => x.tags?.includes(old) ? { ...x, tags: swap(x.tags) } : x)
  return { ...d, tags: swap(d.tags), trips: some(d.trips), vehicles: some(d.vehicles), rules: d.rules.map(r => ownTags(r).includes(old) ? { ...r, tag: r.tag === old ? name ?? '' : r.tag, tags: swap(r.tags) } : r).filter(useful) }
}
/** What may be shared: without the first and last 500 m when the user wants those kept private. */
export function shareable(t, s) {
  if (!s.hideEnds || t.points.length < 2) return t
  const p = t.points, far = q => x => haversine(q.lat, q.lng, x.lat, x.lng) > 500, a = p.findIndex(far(p[0])), b = p.findLastIndex(far(p.at(-1)))
  return { ...t, points: a < 0 || b <= a ? [] : p.slice(a, b + 1), from: null, to: null }
}
export function costs(d, [a, b], vehicleId = null) {
  const mine = l => l.filter(x => x.date >= a && x.date < b && (!vehicleId || x.vehicleId === vehicleId)), e = mine(d.expenses), fuel = total(mine(d.fuel), x => x.totalCost), service = total(e.filter(x => x.category === 'service' || x.category === 'repair'), x => x.amount), other = total(e, x => x.amount) - service
  return { fuel, service, other, total: fuel + service + other }
}

// ------------------------------------------------------------------ segments: the same stretch of road over many trips
const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
export function segment(id, name, points, from, to) {
  const l = points.slice(from, to + 1), at = [0], n = 40, path = []; let j = 1
  for (let i = 1; i < l.length; i++) at[i] = at[i - 1] + haversine(l[i - 1].lat, l[i - 1].lng, l[i].lat, l[i].lng)
  for (let k = 0; k <= n; k++) {
    const want = at.at(-1) * k / n; while (j < l.length - 1 && at[j] < want) j++
    const f = at[j] > at[j - 1] ? clamp((want - at[j - 1]) / (at[j] - at[j - 1]), 0, 1) : 0
    path.push({ lat: l[j - 1].lat + (l[j].lat - l[j - 1].lat) * f, lng: l[j - 1].lng + (l[j].lng - l[j - 1].lng) * f })
  }
  return { id, name, path, lengthM: at.at(-1) }
}
/** Every time these points follow the segment from start to end: past each quarter of it, over about the same distance. */
export function runs(s, p) {
  if (s.path.length < 2 || p.length < 2) return []
  const marks = [0, 1, 2, 3, 4].map(k => s.path[Math.floor(k * (s.path.length - 1) / 4)]), out = []; let i = 1
  while (i < p.length) {
    const a = passing(p, i, marks[0], 40, Infinity, true); if (!a) break
    let at = a; for (let k = 1; k < 5 && at; k++) at = passing(p, at.i, marks[k], 50, s.lengthM * .45 + 150, false, at.f)
    if (!at) { i = a.out; continue }
    const when = x => p[x.i - 1].t + (p[x.i].t - p[x.i - 1].t) * x.f, t0 = when(a), t1 = when(at); let m = 0, maxKmh = p[a.i].kmh
    for (let k = a.i; k < at.i; k++) { m += haversine(p[k].lat, p[k].lng, p[k + 1].lat, p[k + 1].lng); maxKmh = Math.max(maxKmh, p[k + 1].kmh) }
    if (t1 > t0 && m >= s.lengthM * .8 - 60 && m <= s.lengthM * 1.2 + 60) { out.push({ t: Math.trunc(t0), seconds: (t1 - t0) / 1000, maxKmh, from: a.i }); i = at.i + 1 } else i = a.out
  }
  return out
}
/** Where the track comes closest to `q`, the first time it is within `near` metres. `late`: of equal moments, the last. */
function passing(p, from, q, near, within, late, f0 = 0) {
  const kx = 111320 * Math.cos(q.lat * Math.PI / 180); let best = null, least = near, gone = 0
  for (let i = from; i < p.length; i++) {
    const ax = (p[i - 1].lng - q.lng) * kx, ay = (p[i - 1].lat - q.lat) * 111320, dx = (p[i].lng - q.lng) * kx - ax, dy = (p[i].lat - q.lat) * 111320 - ay, len = dx * dx + dy * dy
    const lo = i === from ? f0 : 0, f = len > 0 ? clamp(-(ax * dx + ay * dy) / len, lo, 1) : late ? 1 : lo, d = Math.hypot(ax + dx * f, ay + dy * f)
    if (d < least || (late && d <= least + .5 && d <= near)) { best = { i, f }; least = Math.min(least, d) } else if (best && d > least + 15) return { ...best, out: i + 1 }
    gone += Math.sqrt(len); if (!best && gone > within) return null
  }
  return best && { ...best, out: p.length }
}

// ------------------------------------------------------------------ the user's lists of fuels, ways to pay and stations
const USUAL = { fuel: ['Petrol', 'Diesel', 'CNG', 'LPG', 'Premium petrol'], pay: ['Cash', 'Card', 'UPI', 'Fuel card'], station: [] }, LIST = { fuel: 'fuelTypes', pay: 'payTypes', station: 'stations' }
const used = (d, kind) => (kind === 'fuel' ? d.fuel.map(f => f.fuelType) : kind === 'pay' ? [...d.fuel, ...d.expenses].map(f => f.paidWith) : d.fuel.map(f => f.station)).filter(x => x != null)
/** Each name and how often it was used, in the user's order. */
export const names = (d, kind) => { const u = used(d, kind); return [...new Set([...d[LIST[kind]] ?? USUAL[kind], ...u])].map(n => [n, u.filter(x => x === n).length]) }
/** Changes a name everywhere. No `old` adds one; no `now` takes it away. */
export function rename(d, kind, old, now) {
  const l = names(d, kind).map(x => x[0]), list = [...new Set(old == null ? [...l, now] : l.map(x => x === old ? now : x))].filter(Boolean), f = x => old != null && x === old ? now : x, key = { fuel: 'fuelType', pay: 'paidWith', station: 'station' }[kind], all = l => l.map(x => ({ ...x, [key]: f(x[key]) }))
  return { ...d, [LIST[kind]]: list, fuel: all(d.fuel), ...(kind === 'pay' && { expenses: all(d.expenses) }) }
}
