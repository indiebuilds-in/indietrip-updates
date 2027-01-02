// Where we are, in words: the area, the city and the state. Shown on the dashboard, and said when we come into a new one.
// The Android app has the same in live/Whereabouts.kt and the iPhone app in TripCore/Where.swift; web/where-cases.json is checked by all three.
import { haversine } from './core.js'
import { HOST } from './names.js'
const first = (a, ...k) => { for (const x of k) if (a[x]) return a[x]; return '' }
/** From an address of OpenStreetMap. A village has no city, so its district stands there. */
export function spotOf(a = {}) {
  const city = first(a, 'city', 'town', 'municipality', 'state_district', 'county'), area = first(a, 'suburb', 'village', 'quarter', 'neighbourhood', 'hamlet', 'city_district')
  return { area: area === city ? '' : area, city, state: first(a, 'state', 'region') }
}
/** What is known of a place, from small to big and nothing twice. */
export const wordsOf = (p, area = true) => [area && p.area, p.city, p.state].filter((x, i, l) => x && l.indexOf(x) === i)

/** Decides what is said. `mode`: area (every new one), city (only a new city or state) or off. Times in milliseconds. */
export class Teller {
  constructor() { this.last = null; this.at = this.seen = -Infinity; this.told = new Map() }
  next(p, mode, t) {
    if (t - this.seen > 1800000) this.last = null; this.seen = t
    const small = mode === 'area', l = this.last, all = wordsOf(p, small); if (mode === 'off' || !all.length) return null
    const state = l && p.state && p.state !== l.state, city = l && p.city && p.city !== l.city, area = l && small && p.area && p.area !== l.area
    if (l && !state && !city && !area) return null
    const big = state || city, key = big ? p.city + '|' + p.state : p.area
    // Not too often, and not again and again along the border of two places
    if (l && (t - this.at < (big ? 30000 : 120000) || t - (this.told.get(key) ?? -Infinity) < 900000)) return null
    const say = !l ? `You are in ${all.join(', ')}` : `Now in ${state ? all.join(', ') : city ? wordsOf({ ...p, state: '' }, small).join(', ') : p.area}`
    this.last = { area: p.area, city: p.city || l?.city || '', state: p.state || l?.state || '' }; this.at = t
    this.told.set(p.city + '|' + p.state, t); if (p.area) this.told.set(p.area, t); return say
  }
}

/** Looks the place up again after every kilometre, at most once a minute. `look(lat, lng)` answers with {area, city, state}. */
export class Where {
  constructor({ look, on = () => {}, now = Date.now, most = 300 }) { Object.assign(this, { look, on, now, left: most, kept: [], at: null, next: 0, bad: 0, busy: false, teller: new Teller() }) }
  async fix(lat, lng) {
    const t = this.now(), far = (p, m) => haversine(p.lat, p.lng, lat, lng) <= m; if (this.busy || this.at && far(this.at, 1000)) return
    const old = this.kept.findLast(p => far(p, 400)); if (old) { this.at = { ...old, lat, lng }; return this.on() }
    if (t < this.next || this.left <= 0) return
    this.busy = true; this.left--
    try { const p = await this.look(lat, lng); this.at = { lat, lng, ...p }; this.kept.push(this.at); if (this.kept.length > 200) this.kept.shift(); this.bad = 0; this.next = t + 60000 } catch { this.next = t + 60000 * 2 ** Math.min(++this.bad, 5) } finally { this.busy = false }
    this.on()
  }
  /** What is shown here. An answer from far away is no answer. */
  here(lat, lng, reach = 4000) { const a = this.at; return a && lat != null && haversine(a.lat, a.lng, lat, lng) <= reach && wordsOf(a).length ? a : null }
  /** What to say now, if anything. */
  news(lat, lng, mode) { const a = this.here(lat, lng, 2000); return a && this.teller.next(a, mode, this.now()) }
}
/** About 100 m is exact enough for an area, so no more than that is sent. */
export const askWhere = lang => async (lat, lng) => {
  const r = await fetch(`${HOST}/reverse?format=jsonv2&zoom=14&lat=${lat.toFixed(3)}&lon=${lng.toFixed(3)}&accept-language=${lang() === 'hi' ? 'hi,en' : 'en'}`, { credentials: 'omit', signal: AbortSignal.timeout?.(15000) })
  if (!r.ok) throw Error('where ' + r.status); return spotOf((await r.json()).address)
}

/** The welcome: the user's own words, or ours by the time of day. Own words in Hindi letters are read by the Hindi voice. */
export const welcomeOf = (text, hour) => text?.trim() || `Good ${hour >= 4 && hour < 12 ? 'morning' : hour >= 12 && hour < 17 ? 'afternoon' : 'evening'}. Welcome to indieTrip. Have a safe journey.`
export const scriptOf = text => /[\u0900-\u097f]/.test(text) ? 'hi' : 'en'
/** The app was away for so long that opening it counts as coming back. */
export const AWAY = 30 * 60000

/** The phone's own voice. Hindi when the app is in Hindi and the phone can speak it. */
const voices = l => { const all = globalThis.speechSynthesis?.getVoices() ?? [], of = x => all.filter(v => v.lang.replace('_', '-').toLowerCase().startsWith(x)); return l === 'hi' ? of('hi')[0] : of('en-in')[0] ?? of('en')[0] }
export const speaks = lang => lang === 'hi' && !voices('hi') && globalThis.speechSynthesis?.getVoices().length ? 'en' : lang
export const speak = (text, T, lang) => { const l = speaks(lang); return utter(l === 'hi' ? T(text) : text, l) }
/** The user's own words, as they are. */
export const speakOwn = text => utter(text, scriptOf(text))
function utter(text, l) {
  const s = globalThis.speechSynthesis; if (!s) return false; const u = new SpeechSynthesisUtterance(text); u.lang = l === 'hi' ? 'hi-IN' : 'en-IN'; const v = voices(l); if (v) u.voice = v
  s.speak(u); return true
}
export const hush = () => globalThis.speechSynthesis?.cancel()
/** iPhones only speak after a finger has asked for it once. */
export const wakeVoice = () => { const s = globalThis.speechSynthesis; if (!s) return; s.getVoices(); addEventListener('pointerup', () => { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; s.speak(u) }, { once: true }) }
