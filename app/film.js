// Short videos of a trip, drawn frame by frame on a canvas. TripFilm.kt on Android draws the same.
import { U, haversine } from './core.js'
import { colors, drawFace } from './gauge.js'
export const W = 720, H = 1280, FPS = 30
export const canFilm = () => !!(HTMLCanvasElement.prototype.captureStream && window.MediaRecorder)
const ease = x => x * x * (3 - 2 * x)
/** kind: "trip" runs along the whole route, "top" shows ten seconds around the fastest moment as they happened. */
export function film({ t, title, under, s, type, kind }) {
  const p = t.points, c = colors(), far = [0]; for (let i = 1; i < p.length; i++) far.push(far[i - 1] + haversine(p[i - 1].lat, p[i - 1].lng, p[i].lat, p[i].lng))
  let peak = 0; p.forEach((q, i) => { if (q.kmh > p[peak].kmh) peak = i })
  const main = kind === 'top' ? 10 : 12, T0 = Math.max(p[0].t, Math.min(p[peak].t - 6000, p.at(-1).t - 10000)), k = Math.cos(p[0].lat * Math.PI / 180)
  const X = p.map(q => q.lng * k), Y = p.map(q => -q.lat), lo = a => a.reduce((m, v) => Math.min(m, v)), hi = a => a.reduce((m, v) => Math.max(m, v)), x0 = lo(X), x1 = hi(X), y0 = lo(Y), y1 = hi(Y)
  /** Where the car is at a moment: between point i and the next. */
  const place = (list, v) => { let a = 0, b = list.length - 1; while (b - a > 1) { const m = a + b >> 1; if (list[m] <= v) a = m; else b = m } const w = b > a && list[b] > list[a] ? Math.max(0, Math.min(1, (v - list[a]) / (list[b] - list[a]))) : 0; return [a, b, w] }
  const times = p.map(q => q.t), mix = (l, [a, b, w]) => l[a] + (l[b] - l[a]) * w, kmhs = p.map(q => q.kmh)
  const gauge = document.createElement('canvas'); Object.defineProperty(gauge, 'clientWidth', { value: 600 })
  return { seconds: main + 2.5, draw(g, at) {
    const text = (v, x, y, size, col, bold, align = 'left', max = 624) => { g.textAlign = align; g.fillStyle = col; do g.font = `${bold ? 700 : 500} ${size}px system-ui, sans-serif`; while (g.measureText(v).width > max && --size > 12); g.fillText(v, x, y) }
    const route = (bx, by, bw, bh, pos, thick) => {
      const z = Math.min(bw / (x1 - x0 || 1e-9), bh / (y1 - y0 || 1e-9)), ox = bx + bw / 2 - (x0 + x1) / 2 * z, oy = by + bh / 2 - (y0 + y1) / 2 * z, xy = i => [X[i] * z + ox, Y[i] * z + oy], [a] = pos, dot = [mix(X, pos) * z + ox, mix(Y, pos) * z + oy]
      g.lineCap = g.lineJoin = 'round'; g.lineWidth = thick; g.strokeStyle = c.border; g.beginPath(); for (let i = 0; i < p.length; i++) i ? g.lineTo(...xy(i)) : g.moveTo(...xy(i)); g.stroke()
      const part = (i, to) => { g.strokeStyle = c.fills[U.zone(p[i].kmh, s.speedLimitKmh)]; g.beginPath(); g.moveTo(...xy(i - 1)); g.lineTo(...to); g.stroke() }
      for (let i = 1; i <= a; i++) part(i, xy(i)); if (a + 1 < p.length) part(a + 1, dot)
      for (const [r, f] of [[thick * 1.5, c.text], [thick, c.accent]]) { g.fillStyle = f; g.beginPath(); g.arc(...dot, r, 0, 7); g.fill() }
    }
    g.globalAlpha = 1; g.fillStyle = c.bg; g.fillRect(0, 0, W, H); text(title, 48, 116, 46, c.text, 1); text(under, 48, 160, 27, c.muted)
    if (s.brand) text('indieTrip', 48, 1226, 30, c.accent, 1)
    const over = Math.max(0, Math.min(1, (at - main) / .5)), run = Math.max(0, Math.min(1, at / main))
    if (kind === 'top') {
      const pos = place(times, T0 + run * 10000), v = mix(kmhs, pos); drawFace(gauge, s.gaugeStyle, v, s, type, true); const gh = 600 * gauge.height / gauge.width, y = 220 + (560 - Math.min(560, gh)) / 2, gw = gh > 560 ? 600 * 560 / gh : 600; g.drawImage(gauge, (W - gw) / 2, y, gw, Math.min(560, gh))
      if (over < 1) { g.globalAlpha = 1 - over; route(110, 850, 500, 270, pos, 9) }
    } else {
      const pos = place(far, ease(run) * far.at(-1)); route(80, 230, 560, 560, pos, 12)
      if (over < 1) { g.globalAlpha = 1 - over; text(String(Math.round(U.speed(mix(kmhs, pos), s))), 360, 990, 150, c.text, 1, 'center'); text(U.speedUnit(s), 360, 1036, 30, c.muted, 0, 'center'); text(U.dist(mix(far, pos), s), 48, 1130, 40, c.text, 1); text(U.durShort((mix(times, pos) - p[0].t) / 1000), 672, 1130, 40, c.text, 1, 'right') }
    }
    if (over > 0) {
      g.globalAlpha = over;[['Distance', U.dist(t.distanceM, s)], ['Time', U.durShort(t.durationS)], ['Avg moving', U.spd(t.movingS > 0 ? t.distanceM / t.movingS * 3.6 : 0, s)], ['Top speed', U.spd(t.maxKmh, s)]].forEach(([l, v], i) => { const x = 48 + i % 2 * 324, y = 860 + (i >> 1) * 150; g.fillStyle = c.surface; g.beginPath(); g.roundRect(x, y, 300, 130, 24); g.fill(); text(l, x + 24, y + 46, 25, c.muted); text(v, x + 24, y + 100, 44, c.text, 1, 'left', 252) }); g.globalAlpha = 1
    }
  } }
}
/** Records it while it plays, so it takes as long as the video. The canvas is shown meanwhile. Gives null when stopped. */
export async function record(f, cv, on, stopped) {
  const g = cv.getContext('2d'); cv.width = W; cv.height = H; f.draw(g, 0)
  const type = ['video/mp4;codecs=avc1.42E01F', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find(x => MediaRecorder.isTypeSupported(x)), stream = cv.captureStream(FPS), r = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 5e6 }), parts = []
  r.ondataavailable = e => { if (e.data.size) parts.push(e.data) }
  const done = new Promise((ok, no) => { r.onstop = ok; r.onerror = e => no(e.error ?? Error('recorder')) }); r.start(1000)
  let at = 0, last = performance.now()
  try {
    // Time stands still while the page is hidden, so nothing is missing from the video.
    while (at < f.seconds && !stopped()) { await Promise.race([new Promise(requestAnimationFrame), done]); if (r.state === 'inactive') throw Error('recorder'); const n = performance.now(); at += Math.min(.1, (n - last) / 1000); last = n; f.draw(g, at); on(Math.min(1, at / f.seconds)) }
  } finally { if (r.state !== 'inactive') r.stop(); stream.getTracks().forEach(t => t.stop()) }
  await done; return stopped() || !parts.length ? null : new Blob(parts, { type: type.split(';')[0] })
}
