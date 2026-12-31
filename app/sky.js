// Weather and air quality around the vehicle, and what to look out for. The Android app has the same in data/Weather.kt; both are tested with sky-cases.json.
// Weather comes from Open-Meteo.com, asked only while the app is open, with a rounded place (about 1 km) and nothing else.
// Air is what the nearest official station in India measures (push/api/air.js). Far from one, Open-Meteo's estimate stands in, marked with ~.
import { haversine } from './core.js'
export const SKY_URL = 'https://api.open-meteo.com/v1/forecast', AIR_URL = 'https://air-quality-api.open-meteo.com/v1/air-quality', STATIONS_URL = 'https://indietrip-push-indie-builds.vercel.app/api/air'
const MIN = 60000, HOUR = 60 * MIN
export const askSky = (lat, lng) => `${SKY_URL}?latitude=${lat.toFixed(2)}&longitude=${lng.toFixed(2)}&current=temperature_2m,apparent_temperature,relative_humidity_2m,is_day,precipitation,weather_code,wind_speed_10m,wind_gusts_10m,visibility,uv_index&minutely_15=precipitation&forecast_minutely_15=12&hourly=precipitation_probability&forecast_hours=3&daily=sunrise,sunset&forecast_days=2&timeformat=unixtime&timezone=auto`
export const askAir = (lat, lng) => `${AIR_URL}?latitude=${lat.toFixed(2)}&longitude=${lng.toFixed(2)}&current=us_aqi,pm2_5,pm10&hourly=pm2_5,pm10,nitrogen_dioxide,sulphur_dioxide,ozone,carbon_monoxide&past_hours=24&forecast_hours=1&timeformat=unixtime`

const num = v => typeof v === 'number' && Number.isFinite(v) ? v : null
export function skyOf(o) {
  const c = o?.current, temp = num(c?.temperature_2m); if (temp == null) throw Error('no weather')
  const row = (b, k) => (b?.time ?? []).map((t, i) => [t * 1000, num(b[k]?.[i])]).filter(x => x[1] != null)
  return { temp, feels: num(c.apparent_temperature), humidity: num(c.relative_humidity_2m), wind: num(c.wind_speed_10m), gust: num(c.wind_gusts_10m), wet: num(c.precipitation) ?? 0, code: num(c.weather_code) ?? -1, day: c.is_day !== 0, seeing: num(c.visibility), uv: num(c.uv_index),
    rain: row(o.minutely_15, 'precipitation'), chance: row(o.hourly, 'precipitation_probability'), sun: (o.daily?.sunrise ?? []).map((r, i) => [r * 1000, num(o.daily.sunset?.[i]) * 1000]).filter(x => x[0] && x[1]) }
}

// India's own index (CPCB) takes the worst of the averages: 24 hours, or 8 for ozone and carbon monoxide.
const STEPS = [0, 50, 100, 200, 300, 400, 500]
const LIMITS = { pm2_5: [0, 30, 60, 90, 120, 250, 380], pm10: [0, 50, 100, 250, 350, 430, 510], nitrogen_dioxide: [0, 40, 80, 180, 280, 400, 520], sulphur_dioxide: [0, 40, 80, 380, 800, 1600, 2400], ozone: [0, 50, 100, 168, 208, 748, 1000], carbon_monoxide: [0, 1000, 2000, 10000, 17000, 34000, 51000] }
export function indiaIndex(hourly) {
  let worst = null, dust = false
  for (const [k, lim] of Object.entries(LIMITS)) {
    const n = k === 'ozone' || k === 'carbon_monoxide' ? 8 : 24, l = (hourly?.[k] ?? []).slice(-n).filter(v => num(v) != null); if (l.length < n * 2 / 3) continue
    const x = l.reduce((a, b) => a + b, 0) / l.length; let i = 1; while (i < 6 && x > lim[i]) i++
    worst = Math.max(worst ?? 0, Math.min(500, Math.round(STEPS[i - 1] + (x - lim[i - 1]) / (lim[i] - lim[i - 1]) * (STEPS[i] - STEPS[i - 1])))); if (k.startsWith('pm')) dust = true
  }
  return dust ? worst : null
}
export function airOf(o) { const c = o?.current; if (!c) throw Error('no air'); return { pm25: num(c.pm2_5), pm10: num(c.pm10), us: num(c.us_aqi), in: indiaIndex(o.hourly) } }

// The stations give India's index for each kind of dust. Backwards it is the dust in the air, and from that comes the American index.
const along = (x, from, to) => { let i = 1; while (i < from.length - 1 && x > from[i]) i++; return Math.min(to[to.length - 1], to[i - 1] + (x - from[i - 1]) / (from[i] - from[i - 1]) * (to[i] - to[i - 1])) }
const US_STEPS = [0, 50, 100, 150, 200, 300, 500], US = { pm2_5: [0, 9, 35.4, 55.4, 125.4, 225.4, 325.4], pm10: [0, 54, 154, 254, 354, 424, 604] }
export const inIndia = (lat, lng) => lat > 6 && lat < 38 && lng > 68 && lng < 98
/** What the nearest station measured in the last four hours, or null when none is within 30 km. */
export function nearest(o, lat, lng, now) {
  let best = null, far = 30000
  for (const [place, a, b, t, index, p25, p10] of o?.s ?? []) { const m = haversine(a, b, lat, lng), age = now - t * 1000; if (m > far || age < -HOUR || age >= 4 * HOUR) continue; far = m; best = { place, at: t * 1000, km: Math.round(m / 100) / 10, in: index, p25, p10 } }
  if (!best) return null; const { p25, p10, ...r } = best, pm25 = p25 == null ? null : along(p25, STEPS, LIMITS.pm2_5), pm10 = p10 == null ? null : along(p10, STEPS, LIMITS.pm10), us = [pm25 != null && along(pm25, US.pm2_5, US_STEPS), pm10 != null && along(pm10, US.pm10, US_STEPS)].filter(v => v !== false)
  return { ...r, pm25, pm10, us: us.length ? Math.max(...us) : null }
}
const BANDS = { in: [[50, 'Good', 'green'], [100, 'Satisfactory', 'green'], [200, 'Moderate', 'amber'], [300, 'Poor', 'red'], [400, 'Very poor', 'red'], [1e9, 'Severe', 'red']], us: [[50, 'Good', 'green'], [100, 'Moderate', 'amber'], [150, 'Unhealthy for some', 'amber'], [200, 'Unhealthy', 'red'], [300, 'Very unhealthy', 'red'], [1e9, 'Hazardous', 'red']] }
const HERE = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone } catch { return '' } })()
export const scaleOf = (s, zone = HERE) => s.aqiScale === 'in' || s.aqiScale === 'us' ? s.aqiScale : /^Asia\/(Kolkata|Calcutta)$/.test(zone) ? 'in' : 'us'
/** { value, text, word, color } or null. An estimate has a ~ in its text. */
export function aqi(air, scale) { const v = air?.[scale]; if (v == null) return null; const [, word, color] = BANDS[scale].find(b => v <= b[0]); return { value: Math.round(v), text: (air.place ? '' : '~') + Math.round(v), word, color } }

/** Words and a picture for a weather code. */
export function look(code, day = true) {
  const is = (...l) => l.includes(code)
  if (code === 0) return ['Clear sky', day ? 'sun' : 'moon']; if (code === 1) return ['Mostly clear', day ? 'sun' : 'moon']; if (code === 2) return ['Partly cloudy', 'cloud']; if (code === 3) return ['Cloudy', 'cloud']
  if (is(45, 48)) return ['Fog', 'fog']; if (is(51, 53, 55)) return ['Drizzle', 'rain']; if (is(56, 57, 66, 67)) return ['Freezing rain', 'ice']; if (is(61, 80)) return ['Light rain', 'rain']; if (is(63, 81)) return ['Rain', 'rain']; if (is(65, 82)) return ['Heavy rain', 'rain']
  if (is(71, 73, 75, 77, 85, 86)) return ['Snow', 'ice']; if (is(95)) return ['Thunderstorm', 'storm']; if (is(96, 99)) return ['Thunderstorm with hail', 'storm']; return ['Weather', 'cloud']
}

/** What to look out for, the worst first: [id, words, colour]. `gust`: how to write a speed. */
export function warnings(sky, air, scale, now, gust = v => Math.round(v) + ' km/h') {
  const out = [], add = (id, words, color = 'amber') => out.push([id, words, color])
  if (sky) {
    const c = sky.code, cold = [56, 57, 66, 67].includes(c), snow = [71, 73, 75, 77, 85, 86].includes(c), fog = [45, 48].includes(c) || (sky.seeing != null && sky.seeing < 1000), wet = sky.wet >= .1 && !snow && !cold || [51, 53, 55, 61, 63, 65, 80, 81, 82].includes(c)
    if (c >= 95) add('storm', look(c)[0], 'red'); if (cold || snow) add('ice', cold ? 'Freezing rain. The road may be icy' : 'Snow. The road may be slippery', 'red'); else if (sky.temp <= 2) add('ice', 'Near freezing. The road may be icy')
    if (fog) add('fog', sky.seeing != null && sky.seeing < 200 ? 'Dense fog. Keep a long distance' : 'Fog. Keep your distance', sky.seeing != null && sky.seeing < 200 ? 'red' : 'amber')
    if (sky.gust >= 50) add('wind', 'Strong wind, gusts of ' + gust(sky.gust), sky.gust >= 75 ? 'red' : 'amber')
    if (c < 95 && !snow && !cold) { if (c === 65 || c === 82) add('rain', 'Heavy rain. The road is wet', 'red'); else if (wet) add('rain', 'Rain. The road is wet'); else { const next = sky.rain.find(([t, mm]) => t > now && t <= now + 2 * HOUR && mm >= .2); if (next) add('rain', `Rain in about ${Math.max(5, Math.round((next[0] - now) / MIN / 5) * 5)} min`) } }
    if ((sky.feels ?? sky.temp) >= 42) add('hot', 'Very hot outside. Take water along')
    const dusk = sky.sun.find(([, set]) => now >= set - 20 * MIN && now <= set + 20 * MIN); if (dusk) add('dusk', now < dusk[1] ? 'The sun sets soon. Lights on' : 'It is getting dark. Lights on')
  }
  const a = aqi(air, scale); if (a?.color === 'red') add('air', 'Poor air. Close the windows')
  return out.sort((x, y) => (y[2] === 'red') - (x[2] === 'red'))
}
/** The next sunrise or sunset: ['Sunset', time]. */
export function nextSun(sky, now) { for (const [r, s] of sky?.sun ?? []) { if (now < r) return ['Sunrise', r]; if (now < s) return ['Sunset', s] } return null }
/** How likely rain is in the next two hours, in percent. */
export const chance = (sky, now) => { const l = (sky?.chance ?? []).filter(([t]) => t > now - HOUR && t <= now + 2 * HOUR).map(x => x[1]); return l.length ? Math.max(...l) : null }

/** Time at the wheel since the last break. A quarter of an hour without driving is a break. */
export class Rest {
  constructor() { this.since = this.last = 0 }
  fix(t, kmh) { if (kmh < 5) return; if (t < this.last || t - this.last > 15 * MIN) this.since = t; this.last = t }
  /** Milliseconds, or null when nobody drives. */
  driven(now) { return this.last && now - this.last <= 15 * MIN ? this.last - this.since : null }
  due(now) { return (this.driven(now) ?? 0) >= 2 * HOUR }
}

/** Asks for the weather when it is time. `get(url)` gives the answer as an object. */
export class Weather {
  constructor({ load, save, get, on = () => {}, now = () => Date.now() }) { this.kept = load ?? {}; this.save = save; this.get = get; this.on = on; this.now = now; this.wait = {}; this.busy = {}; this.seen = new Map() }
  /** What is known and still true enough to show. */
  part(k, keep) { const p = this.kept[k], t = this.now(); return p && t - p.at >= -MIN && t - p.at < keep ? p.v : null }
  get sky() { return this.part('sky', 90 * MIN) }
  get air() { const v = this.part('air', 4 * HOUR); return v?.at && this.now() - v.at >= 4 * HOUR ? null : v }
  get at() { return this.kept.sky?.at ?? null }
  async check(lat, lng) { if (lat == null) return; await Promise.all([this.one('sky', lat, lng, 20 * MIN, askSky, skyOf), this.one('air', lat, lng, (this.kept.air?.v.place ? 30 : 60) * MIN, askAir, airOf)]) }
  async measured(la, ln) { if (!inIndia(la, ln)) return null; try { return nearest(await this.get(STATIONS_URL), la, ln, this.now()) } catch { return null } }
  async one(k, lat, lng, every, ask, read) {
    const p = this.kept[k], t = this.now(), age = p ? t - p.at : Infinity, w = this.wait[k]
    if (this.busy[k] || (w && t < w.until && t > w.until - 2 * HOUR)) return
    if (age >= 0 && age < every && (age < 5 * MIN || haversine(p.lat, p.lng, lat, lng) < 10000)) return
    this.busy[k] = true; const la = +lat.toFixed(2), ln = +lng.toFixed(2)
    try { const v = (k === 'air' && await this.measured(la, ln)) || read(await this.get(ask(la, ln))); this.kept = { ...this.kept, [k]: { at: this.now(), lat: la, lng: ln, v } }; delete this.wait[k]; this.save(this.kept); this.on() }
    catch (e) { const n = (w?.n ?? 0) + 1; this.wait[k] = { n, until: this.now() + (e?.status === 429 ? 60 : Math.min(30, 2 ** n)) * MIN } }
    finally { this.busy[k] = false }
  }
  clear() { this.kept = {}; this.wait = {}; this.save(null) }
  /** The one the dashboard shows in words now: each new one for twelve seconds, one after the other. The others are only a sign. */
  words(list) {
    const t = this.now(), ids = list.map(x => x[0]); for (const k of this.seen.keys()) if (!ids.includes(k)) this.seen.delete(k)
    const on = ids.find(k => this.seen.has(k) && t - this.seen.get(k) < 12000) ?? ids.find(k => !this.seen.has(k)); if (on && !this.seen.has(on)) this.seen.set(on, t); return on ?? null
  }
}
