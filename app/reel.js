// All trips in a video of 30 seconds: one glowing dot, no cuts, and home and work left out.
// The Android app has the same in util/Reel.kt, ui/ReelFilm.kt and ui/ReelDialog.kt; web/reel-cases.json is checked by both.
import { U, haversine } from './core.js'
import { T } from './lang.js'
import * as I from './insights.js'
import { GREY, tintAll } from './tiles.js'
export const month = t => { const d = new Date(t); return d.getFullYear() * 100 + d.getMonth() + 1 }
export const monthName = m => U.month(+new Date(Math.floor(m / 100), m % 100 - 1, 15))
export const months = l => [...new Set(l.filter(t => t.points.length > 1).map(t => month(t.startedAt)))].sort((a, b) => b - a)

const PRIVATE = /home|house|flat|apartment|residen|work|office|factory|job|घर|मकान|दफ़्तर|ऑफ़िस|ऑफिस|काम/i
/** The two places where trips start and end most are nearly always home and work, whatever they are called. */
export function hidden(d) {
  const spots = []
  for (const t of I.counted(d.trips)) if (t.points.length > 1) for (const p of [t.points[0], t.points.at(-1)]) { const s = spots.find(s => haversine(s.lat, s.lng, p.lat, p.lng) < 250); s ? s.n++ : spots.push({ lat: p.lat, lng: p.lng, n: 1 }) }
  const most = spots.filter(s => s.n >= 3).sort((a, b) => b.n - a.n).slice(0, 2), own = d.places.filter(p => !p.pump), near = (p, s) => haversine(p.lat, p.lng, s.lat, s.lng) < 350
  return [...own.map(p => ({ key: p.id, name: p.name, lat: p.lat, lng: p.lng, on: PRIVATE.test(p.name) || most.some(s => near(p, s)) })).sort((a, b) => b.on - a.on),
    ...most.filter(s => !own.some(p => near(p, s))).map((s, i) => ({ key: 'spot' + i, name: i ? 'Your second most common stop' : 'Where you start and stop most', lat: s.lat, lng: s.lng, on: true }))]
}
export const HIDE_M = 700
/** The hole around a hidden place isn't centred on it. The seed stays the same on this phone, so many reels together don't show the middle either. */
export const zones = (l, seed) => l.map(h => { let x = seed; for (let i = 0; i < h.key.length; i++) x = x * 31 + h.key.charCodeAt(i) & 0x7fffffff; const a = x % 360 * Math.PI / 180, r = 150 + Math.floor(x / 360) % 250; return [h.lat + r * Math.cos(a) / 111320, h.lng + r * Math.sin(a) / (111320 * Math.cos(h.lat * Math.PI / 180))] })

const RUN = 26, FPS = 24, FRAMES = 720, BOX_W = 560, BOX_H = 640, MID_X = 360, MID_Y = 570, W = 720, H = 1280
const X = lng => lng / 360 + .5, Y = lat => { const s = Math.sin(lat * Math.PI / 180); return .5 - Math.log((1 + s) / (1 - s)) / 4 / Math.PI }, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lo = (l, k) => l.reduce((m, v) => Math.min(m, k(v)), 1), hi = (l, k) => l.reduce((m, v) => Math.max(m, k(v)), 0), id = v => v
/** One glowing dot runs through every trip without a cut. Places are on a world map one unit wide. */
export function plan(trips, holes) {
  const l = trips.filter(t => t.points.length > 1).sort((a, b) => a.startedAt - b.startedAt), most = clamp(Math.floor(9000 / Math.max(1, l.length)), 12, 700), out = [], dist = (a, b) => haversine(a.lat, a.lng, b.lat, b.lng)
  for (const t of l) {
    const runs = []; let now = null
    for (const p of t.points) { if (holes.some(z => haversine(z[0], z[1], p.lat, p.lng) < HIDE_M)) now = null; else { if (!now) runs.push(now = []); now.push(p) } }
    const long = runs.map(r => { let m = 0; for (let i = 1; i < r.length; i++) m += dist(r[i - 1], r[i]); return m }), sum = long.reduce((a, m) => a + (m >= 200 ? m : 0), 0), e = Math.max(1, Math.floor(t.points.length / most))
    runs.forEach((r, n) => { if (long[n] < 200) return; const q = r.filter((_, i) => i % e === 0 || i === r.length - 1), far = [0]; for (let i = 1; i < q.length; i++) far.push(far[i - 1] + dist(q[i - 1], q[i])); const x = q.map(p => X(p.lng)), y = q.map(p => Y(p.lat)); out.push({ x, y, far, trip: t, share: t.distanceM * long[n] / sum, box: [lo(x, id), lo(y, id), hi(x, id), hi(y, id)] }) })
  }
  // Longer trips take longer, but not in proportion, so that short ones are seen as well.
  const glide = out.length < 2 ? 0 : Math.min(.45, RUN * .2 / (out.length - 1)), left = RUN - glide * Math.max(0, out.length - 1), w = out.map(p => Math.sqrt(p.far.at(-1))), sum = w.reduce((a, b) => a + b, 0); let at = 0
  out.forEach((p, i) => { p.from = at; at += left * w[i] / sum; p.to = at; at += glide })
  const around = l => { const a = lo(l, p => p.box[0]), b = lo(l, p => p.box[1]), c = hi(l, p => p.box[2]), d = hi(l, p => p.box[3]); return [(a + c) / 2, (b + d) / 2, clamp(Math.log2(Math.min(BOX_W / Math.max(c - a, 1e-9), BOX_H / Math.max(d - b, 1e-9)) / 256), 2, 14)] }
  const all = out.length ? around(out) : [.5, .5, 3], cam = Array.from({ length: FRAMES + 1 }, () => [...all])
  if (out.length) {
    for (let k = 0; k <= FRAMES; k++) { const t = k / FPS; if (t > RUN - .4) continue; const near = out.filter(p => p.to > t - 1.6 && p.from < t + 1.6); cam[k] = around(near.length ? near : out) }
    // Smoothed forwards and backwards, twice: the camera never jumps and doesn't lag behind.
    for (let r = 0; r < 2; r++) { for (let k = 1; k <= FRAMES; k++) for (let j = 0; j < 3; j++) cam[k][j] = cam[k - 1][j] + (cam[k][j] - cam[k - 1][j]) * .07; for (let k = FRAMES - 1; k >= 0; k--) for (let j = 0; j < 3; j++) cam[k][j] = cam[k + 1][j] + (cam[k][j] - cam[k + 1][j]) * .07 }
  }
  /** The point before this part of the way, and how far it is to the next. */
  const along = (p, f) => { const v = f * p.far.at(-1); let a = 0, b = p.far.length - 1; while (b - a > 1) { const m = a + b >> 1; if (p.far[m] <= v) a = m; else b = m } return [a, p.far[b] > p.far[a] ? clamp((v - p.far[a]) / (p.far[b] - p.far[a]), 0, 1) : 0] }
  /** x, y, the piece it is on or came from, and how far along that is (0 to 1; above 1 on the way to the next). */
  const dot = t => {
    const i = Math.max(0, out.findLastIndex(p => p.from <= t)), p = out[i], f = p.to > p.from ? (t - p.from) / (p.to - p.from) : 1
    if (f >= 1) { const n = out[i + 1], a = p.x.at(-1), b = p.y.at(-1); if (!n) return [a, b, i, 1]; let g = n.from <= p.to ? 0 : clamp((t - p.to) / (n.from - p.to), 0, 1); g = g * g * (3 - 2 * g); return [a + (n.x[0] - a) * g, b + (n.y[0] - b) * g, i, 1 + g] }
    const [k, w] = along(p, Math.max(0, f)); return [p.x[k] + (p.x[k + 1] - p.x[k]) * w, p.y[k] + (p.y[k + 1] - p.y[k]) * w, i, Math.max(0, f)]
  }
  /** Middle and zoom. The dot always stays inside the frame, however fast it goes. */
  const view = t => {
    const v = clamp(t * FPS, 0, FRAMES), k = Math.min(FRAMES - 1, Math.floor(v)), c = cam[k].map((a, j) => a + (cam[k + 1][j] - a) * (v - k)); if (!out.length) return c
    const d = dot(t), z = 256 * 2 ** c[2], mx = BOX_W / 2 / z, my = BOX_H / 2 / z; c[0] = clamp(c[0], d[0] - mx, d[0] + mx); c[1] = clamp(c[1], d[1] - my, d[1] + my); return c
  }
  const whole = out.reduce((a, p) => a + p.share, 0)
  return { pieces: out, all, along, dot, view, metres: trips.reduce((a, t) => a + t.distanceM, 0), /** Driven so far, as a part of everything. */ done: t => { if (!out.length || whole <= 0) return 0; const d = dot(t); return (out.slice(0, d[2]).reduce((a, p) => a + p.share, 0) + out[d[2]].share * Math.min(1, d[3])) / whole } }
}

const DARK = '#0b0e11', LIME = '#c6f432', INK = '#f4f6f2', GRAY = '#9aa5ad'
/** What record() in film.js wants. `mapped`: with OpenStreetMap behind it; load() gets that first. */
export function reel(trips, title, holes, s, mapped) {
  const p = plan(trips, holes), tiles = new Map(), scale = 256 * 2 ** p.all[2], lx = x => (x - p.all[0]) * scale, ly = y => (y - p.all[1]) * scale, paths = p.pieces.map(q => { const c = new Path2D(); q.x.forEach((x, i) => i ? c.lineTo(lx(x), ly(q.y[i])) : c.moveTo(lx(x), ly(q.y[i]))); return c }), moving = trips.reduce((a, t) => a + (t.movingS > 0 ? t.movingS : t.durationS), 0)
  let less = 0, behind = new Path2D(), added = 0
  const levels = zoom => { const v = zoom - .1 - less, b = Math.floor(v), d = v - b; return d < .15 ? [b - 1, .5 + d / .3] : d > .85 ? [b, (d - .85) / .3] : [b, 0] }
  const each = (v, z, act) => { const n = 2 ** z, big = 256 * 2 ** v[2], size = big / n, x0 = v[0] * big - MID_X, y0 = v[1] * big - MID_Y; for (let x = Math.max(0, Math.floor(x0 / size)); x <= Math.min(n - 1, Math.floor((x0 + W) / size)); x++) for (let y = Math.max(0, Math.floor(y0 / size)); y <= Math.min(n - 1, Math.floor((y0 + H) / size)); y++) act(x, y, x * size - x0, y * size - y0, size) }
  const needed = () => { const all = new Set(); for (let k = 0; k <= FRAMES; k += 4) { const v = p.view(k / FPS), [z, more] = levels(v[2]); for (const l of more > 0 ? [z, z + 1] : [z]) if (l >= 0 && l <= 16) each(v, l, (x, y) => all.add(`${l}/${x}/${y}`)) } return all }
  const text = (g, v, x, y, size, col, bold, align = 'left', max = 624) => { g.textAlign = align; g.fillStyle = col; do g.font = `${bold ? 700 : 500} ${size}px Inter, system-ui, sans-serif`; while (g.measureText(v).width > max && --size > 12); g.fillText(v, x, y) }
  const shade = (g, a, b, down) => { const l = g.createLinearGradient(0, a, 0, b); l.addColorStop(down ? 0 : 1, DARK); l.addColorStop(down ? 1 : 0, DARK + '00'); g.fillStyle = l; g.fillRect(0, a, W, b - a) }
  return { seconds: 30, plan: p, tiles,
    /** Two pictures at a time, as OpenStreetMap asks. Without a connection only the lines are drawn. */
    async load(on, stopped) {
      if (!mapped || !p.pieces.length) return; let want = needed(); while (want.size > 180 && less < 4) { less++; want = needed() }
      const left = [...want], whole = left.length; let got = 0, lost = 0
      const one = k => new Promise(ok => { const i = new Image(), late = setTimeout(() => { i.src = ''; ok(null) }, 15000); i.crossOrigin = 'anonymous'; i.onload = () => { clearTimeout(late); try { const c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true }); c.width = c.height = 256; x.drawImage(i, 0, 0, 256, 256); const q = x.getImageData(0, 0, 256, 256); tintAll(q.data, GREY); x.putImageData(q, 0, 0); ok(c) } catch { ok(null) } }; i.onerror = () => { clearTimeout(late); ok(null) }; i.src = `https://tile.openstreetmap.org/${k}.png` })
      const work = async () => { while (left.length && lost < 8 && !stopped()) { const k = left.pop(), c = await one(k); c ? tiles.set(k, c) : lost++; on(++got / whole) } }; await Promise.all([work(), work()])
    },
    draw(g, t) {
      g.globalAlpha = 1; g.fillStyle = DARK; g.fillRect(0, 0, W, H); if (!p.pieces.length) return
      const v = p.view(t), big = 256 * 2 ** v[2]
      if (tiles.size) { const [z, more] = levels(v[2]), level = (l, a) => { g.globalAlpha = a * .65; each(v, l, (x, y, px, py, size) => { const c = tiles.get(`${l}/${x}/${y}`); if (c) g.drawImage(c, px, py, size + .5, size + .5) }) }; level(z, 1); if (more > 0) level(z + 1, more); g.globalAlpha = 1 }
      const d = p.dot(t), i = d[2], f = d[3], q = p.pieces[i], [k, w] = p.along(q, Math.min(1, f)), m = big / scale
      // Finished routes stay behind the dot
      if (added > i) { behind = new Path2D(); added = 0 } while (added < i) behind.addPath(paths[added++])
      const now = new Path2D(behind); now.moveTo(lx(q.x[0]), ly(q.y[0])); for (let n = 1; n <= k; n++) now.lineTo(lx(q.x[n]), ly(q.y[n])); now.lineTo(lx(q.x[k] + (q.x[k + 1] - q.x[k]) * w), ly(q.y[k] + (q.y[k + 1] - q.y[k]) * w))
      g.save(); g.translate(MID_X + (p.all[0] - v[0]) * big, MID_Y + (p.all[1] - v[1]) * big); g.scale(m, m); g.lineCap = g.lineJoin = 'round'; g.strokeStyle = LIME; for (const [wide, a] of [[16, .1], [7, .27], [3, .92]]) { g.lineWidth = wide / m; g.globalAlpha = a; g.stroke(now) } g.restore(); g.globalAlpha = 1
      const sx = x => MID_X + (x - v[0]) * big, sy = y => MID_Y + (y - v[1]) * big; let o = d
      // The bright tail right behind it
      g.lineCap = 'round'; g.strokeStyle = '#fff'; for (let n = 1; n <= 22; n++) { const b = p.dot(Math.max(0, t - n * .035)); if (b[2] === o[2] && b[3] <= 1 && o[3] <= 1) { g.globalAlpha = .75 * (1 - n / 23); g.lineWidth = 9 - n * .3; g.beginPath(); g.moveTo(sx(o[0]), sy(o[1])); g.lineTo(sx(b[0]), sy(b[1])); g.stroke() } o = b }
      const calm = f > 1 && f < 2 ? .45 + .55 * Math.abs(1 - 2 * (f - 1)) : 1, x = sx(d[0]), y = sy(d[1]), far = 64 * (1 + .12 * Math.sin(t * 5)), r = g.createRadialGradient(x, y, 0, x, y, far)
      g.globalAlpha = calm; r.addColorStop(0, LIME + 'c8'); r.addColorStop(.35, LIME + '46'); r.addColorStop(1, LIME + '00'); g.fillStyle = r; g.beginPath(); g.arc(x, y, far, 0, 7); g.fill(); for (const [n, c] of [[13, LIME], [8, '#fff']]) { g.fillStyle = c; g.beginPath(); g.arc(x, y, n, 0, 7); g.fill() } g.globalAlpha = 1
      shade(g, 0, 250, true); shade(g, 850, 1010, false); g.fillStyle = DARK; g.fillRect(0, 1009, W, H)
      const over = clamp((t - RUN - .4) / .6, 0, 1); text(g, title, 48, 118, 48, INK, 1)
      g.globalAlpha = 1 - over; if (over < 1) { text(g, U.day(q.trip.startedAt), 48, 162, 28, GRAY); text(g, U.dist(p.metres * p.done(t), s), 360, 1050, 84, INK, 1, 'center') }
      g.globalAlpha = over; if (over > 0) { text(g, T('Every road in 30 seconds'), 48, 162, 28, GRAY);[['Distance', U.dist(p.metres, s)], ['Trips', String(trips.length)], ['Driving time', U.durShort(moving)]].forEach(([l, a], n) => { text(g, a, 140 + n * 220, 1030, 44, LIME, 1, 'center', 200); text(g, T(l), 140 + n * 220, 1068, 24, GRAY, 0, 'center', 200) }) } g.globalAlpha = 1
      if (s.brand) text(g, 'indieTrip', 48, 1180, 28, LIME, 1); if (tiles.size) text(g, '© OpenStreetMap', 672, 1180, 19, GRAY, 0, 'right')
    }, free() { for (const c of tiles.values()) c.width = c.height = 0; tiles.clear() } }
}
