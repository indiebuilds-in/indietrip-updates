// Inside the iPhone app (ios/) these screens run in a web view. This is the way to the parts that Safari has no access to: the GPS with
// the screen off, the share sheet, the Google login. ios/Sources/IndieTrip/Bridge.swift answers. In a browser `native` is null.
const door = globalThis.webkit?.messageHandlers?.indie
const ask = (what, more) => door.postMessage({ do: what, ...more })
const b64 = f => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.slice(r.result.indexOf(',') + 1)); r.onerror = () => no(r.error); r.readAsDataURL(f) })
/** The pages of the website. Inside the app the address of this page leads nowhere for others. */
export const SITE = 'https://indiebuilds-in.github.io/indietrip-updates/'

/** Positions older than this were heard while the screens slept. */
const LATE = 5000
/**
 * Gives positions to the app in their order. For late ones the recorder's clock is set to their time, so a trip gets the
 * same start, end and length as if the screens had been awake. `hear(fix, late)` is `heardGps` in app.js.
 */
export function replay(rec, list, hear, now = Date.now()) {
  const clock = rec.now
  try { for (const f of list) { const late = now - f.t > LATE; rec.now = late ? () => f.t : clock; hear(f, late) } } finally { rec.now = clock }
}
/** iOS ended the page (or the app) during a trip, and positions went on: the trip isn't "unfinished", it still runs. */
export const goesOn = ({ was, first }, draft) => was === 'recording' && first > 0 && !!draft?.points?.length && first - draft.points.at(-1).t < 900000

/** What the GPS has to know while the screens sleep. See Wish in Watch.swift. */
export const wish = (rec, s, { gps, detect, above, words, look = s.autoStart }) => ({ status: rec.status, gps, detect: detect && look, startAbove: above, autoStop: s.autoStop, autoStopMinutes: s.autoStopMinutes, limit: s.alertsOn ? s.speedLimitKmh : null, words })

export const native = door ? {
  hear: null, refuse: null, said: '',
  /** Tells the app that this page takes positions now. */
  ready: () => ask('ready'),
  state(w) { const t = JSON.stringify(w); if (t === this.said) return; this.said = t; ask('state', { wish: t }).catch(() => { this.said = '' }) },
  awake: on => ask('awake', { on }), buzz: () => ask('buzz').catch(() => {}), settings: () => ask('settings'),
  always: () => ask('always'), permission: () => ask('permission'),
  /** Opens Google's login and gives back its answer; '' when the window was closed. */
  login: url => ask('login', { url }),
  /** Our notification server only knows the website, so the app asks it. */
  push: async (_, o) => { const r = await ask('push', { body: o.body, who: o.headers.authorization }); return { ok: r.status >= 200 && r.status < 300, status: r.status, json: async () => JSON.parse(r.body) } },
} : null

if (native) {
  window.indie = { fixes(l) { if (!native.hear) return false; native.hear(l); return true }, refused() { native.refuse?.() } }
  navigator.canShare = () => true
  navigator.share = async ({ text, title, url, files = [] }) => { await ask('share', { text: text ?? title, url, files: await Promise.all([...files].map(async f => ({ name: f.name, data: await b64(f) }))) }) }
}
